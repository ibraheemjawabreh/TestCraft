begin;
create schema tc_admin;
revoke all on schema tc_admin from public, anon, authenticated, service_role;

-- Keep profiles.role compatible with all existing RLS and studio checks.
create table tc_admin.owners (
  id uuid primary key references public.profiles(id) on delete restrict
);
create table tc_admin.events (
  sequence bigint generated always as identity primary key,
  happened_at timestamptz not null default clock_timestamp(),
  actor uuid not null, target uuid, invitation uuid,
  action text not null, previous_role text, next_role text, outcome text not null
);
create table tc_admin.invites (
  id uuid primary key default gen_random_uuid(), email text not null,
  issuer uuid not null references tc_admin.owners(id), recipient uuid,
  intended_role text not null default 'admin' check(intended_role='admin'),
  created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
  state text not null check(state in ('sending','pending','accepted','failed','revoked','expired'))
);
create unique index admin_one_open on tc_admin.invites(email) where state in ('sending','pending');
alter table tc_admin.owners enable row level security;
alter table tc_admin.events enable row level security;
alter table tc_admin.invites enable row level security;
revoke all on all tables in schema tc_admin from public,anon,authenticated,service_role;

-- Even an admin passing is_admin() on the old UPDATE policy cannot change identities.
create function tc_admin.guard() returns trigger language plpgsql set search_path='' as $$
begin
 if new.id is distinct from old.id or new.role is distinct from old.role then
   if current_user <> 'postgres' and current_user <> pg_get_userbyid((select nspowner from pg_namespace where nspname='tc_admin')) then
     raise exception 'Access change requires owner workflow';
   end if;
   if exists(select from tc_admin.owners where id=old.id) then raise exception 'Protected owner'; end if;
 end if;
 return new;
end $$;
create trigger admin_identity before update on public.profiles for each row execute function tc_admin.guard();
revoke insert,delete,truncate on public.profiles from public,anon,authenticated;
revoke update(role,id) on public.profiles from public,anon,authenticated;
-- Remove broad UPDATE on production-shaped profiles. Legacy partial test schemas
-- receive the same identity guard above before profile fields are installed.
do $$ begin
 if exists(select from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='username') then
   revoke update on public.profiles from public,anon,authenticated;
   grant update(username,avatar_url) on public.profiles to authenticated;
 end if;
end $$;
-- Keep profile editing strictly self-scoped, including for admins.
create policy admin_self_profile on public.profiles as restrictive for update to authenticated
 using(id=auth.uid()) with check(id=auth.uid());

-- Only the database operator can run this once, with an independently confirmed UUID.
create function tc_admin.bootstrap(account uuid) returns void language plpgsql set search_path='' as $$
begin
 lock table tc_admin.owners in exclusive mode;
 if exists(select from tc_admin.owners) then raise exception 'Already configured'; end if;
 perform 1 from public.profiles p join auth.users u using(id)
   where p.id=account and p.role='admin' and u.email_confirmed_at is not null for update of p;
 if not found then raise exception 'Verified existing administrator required'; end if;
 insert into tc_admin.owners values(account);
 insert into tc_admin.events(actor,target,action,previous_role,next_role,outcome)
 values(account,account,'operator-bootstrap','admin','owner','ok');
end $$;

create function public.admin_access(p_actor uuid,p_action text,p_body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target_id uuid:=(p_body->>'id')::uuid;
 address text:=lower(trim(p_body->>'email'));
 previous text; desired text; result text:='ok'; invitation tc_admin.invites;
 owner_access boolean; confirmed boolean; existing uuid;
begin
 if p_actor is null then return '{"error":"forbidden"}'; end if;
 perform pg_advisory_xact_lock(5201401);
 select exists(select from tc_admin.owners o join public.profiles p using(id)
   where o.id=p_actor and p.role='admin') into owner_access;
 if not owner_access and p_action <> 'accept' then
   result:='forbidden';
 elsif p_action in ('promote','revoke') then
   select p.role::text,u.email_confirmed_at is not null into previous,confirmed
     from public.profiles p join auth.users u using(id) where p.id=target_id for update of p,u;
   if previous is null or exists(select from tc_admin.owners where id=target_id) then result:='protected';
   elsif p_action='promote' and previous='tester' and confirmed then
     update public.profiles set role='admin' where id=target_id;
     desired:='admin';
   elsif p_action='revoke' and previous='admin' then
     update public.profiles set role='tester' where id=target_id;
     desired:='tester';
   else result:='conflict'; end if;
 elsif p_action in ('invite','resend') then
   if p_action='resend' then
     select * into invitation from tc_admin.invites where id=target_id for update;
     if not found or invitation.state not in ('pending','failed','expired') then result:='conflict'; end if;
     address:=invitation.email;
   end if;
   select id,email_confirmed_at is not null into existing,confirmed from auth.users where lower(email)=address;
   if result='ok' and existing is not null and (confirmed or p_action='invite' or invitation.recipient is distinct from existing)
     then result:='existing'; end if;
   if result='ok' and exists(select from tc_admin.invites where email=address and id is distinct from invitation.id
      and state in ('sending','pending') and expires_at>now()) then result:='duplicate'; end if;
   if result='ok' then
     update tc_admin.invites set state='expired' where email=address and state in ('pending','sending') and expires_at<=now();
     if p_action='resend' then update tc_admin.invites set state='revoked' where id=target_id; end if;
     if exists(select from tc_admin.invites where email=address and state in ('pending','sending')) then result:='duplicate';
     else
       insert into tc_admin.invites(email,issuer,state,recipient) values(address,p_actor,'sending',existing) returning * into invitation;
     end if;
   end if;
   target_id:=existing;
 elsif p_action in ('cancel','sent','failed','accept') then
   select * into invitation from tc_admin.invites where id=target_id for update;
   target_id:=invitation.recipient;
   if not found then result:='invalid';
   elsif p_action='cancel' and invitation.state in ('pending','sending','failed') then
     update tc_admin.invites set state='revoked' where id=invitation.id;
   elsif invitation.expires_at<=now() then result:='expired';
   elsif p_action in ('sent','failed') and invitation.state='sending' and invitation.issuer=p_actor then
     target_id:=(p_body->>'recipient')::uuid;
     if p_action='sent' and exists(select from auth.users where id=target_id and lower(email)=invitation.email
         and invited_at is not null and email_confirmed_at is null)
         and (invitation.recipient is null or invitation.recipient=target_id) then
       update tc_admin.invites set state='pending',recipient=target_id where id=invitation.id;
     else
       update tc_admin.invites set state='failed' where id=invitation.id;
       result:='delivery';
     end if;
   elsif p_action='accept' and invitation.state='pending' and target_id=p_actor
      and exists(select from tc_admin.owners o join public.profiles p using(id) where o.id=invitation.issuer and p.role='admin') then
     perform 1 from auth.users where id=p_actor and lower(email)=invitation.email and email_confirmed_at is not null
       and invited_at is not null for update;
     if found then
       update public.profiles set role='admin' where id=p_actor and role='tester';
       if found then
         previous:='tester'; desired:='admin';
         update tc_admin.invites set state='accepted' where id=invitation.id;
       else result:='conflict'; end if;
     else result:='invalid'; end if;
   else result:='invalid'; end if;
 else result:='invalid'; end if;
 insert into tc_admin.events(actor,target,invitation,action,previous_role,next_role,outcome)
 values(p_actor,target_id,invitation.id,p_action,previous,coalesce(desired,previous),result);
 if result<>'ok' then return jsonb_build_object('error',result); end if;
 return jsonb_build_object('ok',true,'id',invitation.id,'email',invitation.email);
end $$;

-- Admin projections: never return auth metadata, private keys or whole draft sheets.
create function public.admin_workspace(p_actor uuid,p_view text,p_body jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 own boolean:=exists(select from tc_admin.owners where id=p_actor);
 skip_rows integer:=greatest(0,least(1000000,coalesce((p_body->>'page')::int,0)))*20;
 needle text:=lower(coalesce(p_body->>'q',''));
 who uuid:=(p_body->>'id')::uuid;
 output jsonb;
begin
 if not exists(select from public.profiles where id=p_actor and role='admin') then return '{"error":"forbidden"}'; end if;
 if p_view='identity' then return jsonb_build_object('owner',own); end if;
 if p_view='invitations' then
   if not own then return '{"error":"forbidden"}'; end if;
   return jsonb_build_object('rows',coalesce((select jsonb_agg(r) from (
    select id,email,expires_at,case when state in ('sending','pending') and expires_at<=now() then 'expired' else state end status
    from tc_admin.invites order by created_at desc,id offset skip_rows limit 21)r),'[]'));
 end if;
 if p_view='users' then
   with directory as materialized (
    select p.id,p.username,u.email,p.created_at,case when o.id is not null then 'owner' else p.role::text end as role,
      u.email_confirmed_at is not null as verified
    from public.profiles p left join tc_admin.owners o using(id) left join auth.users u using(id)
    where (who is null or p.id=who)
    and (needle='' or strpos(lower(p.username),needle)>0 or strpos(lower(u.email),needle)>0)
    and case p_body->>'role' when 'admin' then p.role='admin' when 'tester' then p.role='tester' when 'owner' then o.id is not null else true end
    and case p_body->>'status' when 'verified' then u.email_confirmed_at is not null when 'unverified' then u.email_confirmed_at is null else true end
    order by case when p_body->>'sort'='name' then lower(p.username) end,
      case when p_body->>'sort'='oldest' then p.created_at end,p.created_at desc,p.id offset skip_rows limit 21
   ), done as (
    select lp.user_id,count(distinct lp.lesson_id) lessons from public.lesson_progress lp join directory d on d.id=lp.user_id
    join public.lessons l on l.id=lp.lesson_id join public.learning_modules m on m.id=l.module_id
    join public.learning_paths p on p.id=m.learning_path_id where lp.completed_at is not null and l.is_published and m.is_published
    and p.is_active and l.archived_at is null and m.archived_at is null and p.archived_at is null group by lp.user_id
   ), work as (
    select t.user_id,count(distinct assessment_id) submitted,sum(pending) pending from public.assessment_attempts t
    join directory d on d.id=t.user_id group by t.user_id
   )
   select jsonb_build_object('owner',own,'rows',coalesce(jsonb_agg(to_jsonb(d)||jsonb_build_object(
    'lessons',coalesce(l.lessons,0),'submitted',coalesce(w.submitted,0),'pending',coalesce(w.pending,0))
    order by case when p_body->>'sort'='name' then lower(d.username) end,
      case when p_body->>'sort'='oldest' then d.created_at end,d.created_at desc,d.id),'[]'))
    into output from directory d left join done l on l.user_id=d.id left join work w on w.user_id=d.id;
   if who is not null then
    output:=output||jsonb_build_object('awards',coalesce((select jsonb_agg(jsonb_build_object('name',b.name,'name_ar',b.name_ar,'earned_at',u.earned_at))
      from public.user_badges u join public.badges b on b.id=u.badge_id where u.user_id=who),'[]'));
   else return output; end if;
 elsif p_view='achievements' then
   return jsonb_build_object('definitions',coalesce((select jsonb_agg(r) from (
     select b.id,b.name,b.name_ar,b.description,b.description_ar,b.rule,b.target,b.path_slug,b.archived,count(u.user_id) earned
     from public.badges b left join public.user_badges u on b.id=u.badge_id group by b.id order by b.archived,b.name)r),'[]'),
     'rows',coalesce((select jsonb_agg(r) from (
       select u.user_id,p.username,u.earned_at,b.name,b.name_ar from public.user_badges u join public.profiles p on p.id=u.user_id
       join public.badges b on b.id=u.badge_id where who is null or b.id=who
       order by earned_at desc nulls last,u.user_id,b.id offset skip_rows limit 21)r),'[]'));
 elsif p_view='reviews' then
   return jsonb_build_object('rows',coalesce((select jsonb_agg(r) from (
     select o.*,t.submitted_at,t.version,t.pending,t.total,t.assessment_id,p.username student,v.context,v.sheet->'title' title,
       (select q from jsonb_array_elements(v.sheet->'tasks') q where (q->>'id')::uuid=o.task_id) task
     from public.assessment_outcomes o join public.assessment_attempts t on t.id=o.attempt_id
     join public.assessment_versions v on v.assessment_id=t.assessment_id and v.version=t.version
     join public.profiles p on p.id=t.user_id
     where o.manual and o.state<>'unanswered' and case p_body->>'status' when 'all' then true when 'graded' then o.state='graded' else o.state='pending' end
       and (who is null or t.user_id=who)
       and strpos(lower(p.username),needle)>0
       and strpos(lower(concat_ws(' ',v.context#>>'{path,en}',v.context#>>'{path,ar}')),lower(coalesce(p_body->>'path','')))>0
       and strpos(lower(concat_ws(' ',v.context#>>'{module,en}',v.context#>>'{module,ar}')),lower(coalesce(p_body->>'module','')))>0
       and strpos(lower(concat_ws(' ',v.sheet#>>'{title,en}',v.sheet#>>'{title,ar}')),lower(coalesce(p_body->>'assessment','')))>0
     order by t.submitted_at desc,t.id,o.task_id offset skip_rows limit 21)r),'[]'));
 elsif p_view in ('dashboard','assessments') then
   with units as materialized (
    select m.id,m.learning_path_id,m.title_en,m.title_ar,m.sort_order,m.is_published and p.is_active as live,m.is_published as published,
      a.published_version version,a.draft->'title' title,jsonb_array_length(a.draft->'tasks') tasks,
      a.draft is distinct from v.sheet and (a.published_version is not null or jsonb_array_length(a.draft->'tasks')>0) changed,
      v.published_at, count(l.id) filter(where l.is_published and m.is_published and p.is_active) lessons,
      count(l.id) filter(where not l.is_published) drafts
    from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
    left join public.module_assessments a on a.module_id=m.id
    left join public.assessment_versions v on v.assessment_id=a.id and v.version=a.published_version
    left join public.lessons l on l.module_id=m.id and l.archived_at is null
    where m.archived_at is null and p.archived_at is null
    group by m.id,p.id,a.id,v.sheet,v.published_at
   )
   select jsonb_build_object('paths',coalesce(jsonb_agg(r),'[]')) into output from (
    select p.id,p.title_en,p.title_ar,p.is_active,p.slug,coalesce(jsonb_agg(u order by u.sort_order,u.id) filter(where u.id is not null),'[]') modules
    from public.learning_paths p left join units u on u.learning_path_id=p.id where p.archived_at is null group by p.id order by p.sort_order,p.id
   )r;
   if p_view='assessments' then return output; end if;
   select output||jsonb_build_object('owner',own,'learners',(select count(*) from public.profiles where role='tester'),
     'invites',case when own then (select count(*) from tc_admin.invites where state='pending' and expires_at>now()) end,
     'participation',count(distinct (user_id,assessment_id)),'participants',count(distinct user_id),
     'assessed',count(distinct assessment_id),'attempts',count(*),'pending',coalesce(sum(pending),0),
     'finalized',count(*) filter(where pending=0)) into output from public.assessment_attempts;
 else return '{"error":"unknown"}'; end if;
 return output||jsonb_build_object('recent',coalesce((select jsonb_agg(r) from (
   select t.id,t.version,t.submitted_at,t.total,t.earned,t.pending,p.username student,v.sheet->'title' title,v.context,
    row_number() over(partition by t.user_id,t.assessment_id order by t.submitted_at desc,t.id desc)=1 latest,
    max(100.0*t.earned/t.total) filter(where t.pending=0) over(partition by t.user_id,t.assessment_id) best
   from public.assessment_attempts t join public.profiles p on p.id=t.user_id
   join public.assessment_versions v on v.assessment_id=t.assessment_id and v.version=t.version
   where who is null or t.user_id=who order by t.submitted_at desc,t.id desc limit case when who is null then 6 else 20 end
 )r),'[]'));
end $$;
revoke all on all functions in schema tc_admin from public,anon,authenticated,service_role;
revoke all on function public.admin_workspace(uuid,text,jsonb),public.admin_access(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.admin_workspace(uuid,text,jsonb),public.admin_access(uuid,text,jsonb) to service_role;
commit;
