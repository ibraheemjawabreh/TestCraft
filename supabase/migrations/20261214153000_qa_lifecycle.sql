begin;
alter table tc_admin.events add column record_counts jsonb not null default '{}';
create table tc_admin.qa_deletions(
 target uuid primary key, actor uuid not null, ticket uuid unique not null, snapshot jsonb not null,
 expires_at timestamptz not null default now()+interval '90 seconds'
);
alter table tc_admin.qa_deletions enable row level security;
revoke all on tc_admin.qa_deletions from public,anon,authenticated,service_role;

-- A one-use reservation lets the Auth Admin API own the transaction. Do nothing
-- for unrelated deletes. A stale or changed target cannot consume a reservation.
create function tc_admin.qa_before_delete() returns trigger language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare job tc_admin.qa_deletions; state jsonb;
begin
 select * into job from tc_admin.qa_deletions where target=old.id for update;
 if not found then return old; end if;
 perform pg_advisory_xact_lock(5201401);
 if job.expires_at<=clock_timestamp() or old.deleted_at is not null or old.email_confirmed_at is null
    or old.invited_at is not null or coalesce(old.is_sso_user,false)
    or not exists(select from tc_admin.owners o join public.profiles p using(id)
      join auth.users u using(id) where o.id=job.actor and p.role='admin' and u.deleted_at is null and u.email_confirmed_at is not null for share of o,p,u)
    or exists(select from tc_admin.owners where id=old.id)
    or not exists(select from tc_admin.synthetic s join public.profiles p on p.id=s.account
      where s.account=old.id and p.role='tester' and s.email=old.email
        and s.generation::text=job.snapshot->>'generation' for update of p,s)
 then raise exception 'Protected QA identity'; end if;
 state:=tc_admin.qa_state(old.id,true,false);
 if state->>'blocked' is not null or state->>'digest' is distinct from job.snapshot->>'digest'
   or state->'counts' is distinct from job.snapshot->'counts' then raise exception 'Preview changed'; end if;
 perform tc_admin.qa_clear(old.id);
 delete from tc_admin.synthetic where account=old.id;
 delete from public.profiles where id=old.id and role='tester';
 if not found then raise exception 'QA profile changed'; end if;
 delete from auth.flow_state where user_id=old.id;
 delete from auth.refresh_tokens where user_id=old.id::text;
 delete from tc_admin.qa_deletions where target=old.id;
 insert into tc_admin.events(actor,target,action,previous_role,outcome,record_counts)
 values(job.actor,old.id,'qa-execute-delete','tester','ok',job.snapshot->'audit_counts');
 return old;
end $$;
create function tc_admin.qa_clear(subject uuid) returns void language plpgsql set search_path='' as $$
begin
 perform tc_admin.qa_state(subject,false,true);
 if exists(select from jsonb_each_text(tc_admin.qa_state(subject,false,false)->'counts') where value::bigint<>0)
 then raise exception 'Incomplete reset'; end if;
end $$;
revoke all on function tc_admin.qa_before_delete(),tc_admin.qa_clear(uuid) from public,anon,authenticated,service_role;
do $$ begin
 if to_regclass('auth.users') is not null then
   create trigger tc_qa_delete before delete on auth.users for each row execute function tc_admin.qa_before_delete();
 else
   -- Minimal offline test fixtures can lack Auth. Without the trigger deletion fails closed on the profile FK.
   raise notice 'Missing auth.users';
 end if;
end $$;

-- Keep operator attestation for fixture provisioning. Attribute UI designations to the owner.
create or replace function public.qa_accounts(p_actor uuid,p_action text,p_target uuid default null,p_operation text default null,
 p_ticket uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 address text; generation_id uuid; current_state jsonb; previous jsonb; nonce uuid; outcome text:='ok';
 answer jsonb; removing boolean:=p_operation='delete'; job tc_admin.qa_deletions; counts jsonb:='{}';
begin
 if p_actor is null or not exists(select from tc_admin.owners o join public.profiles p using(id) join auth.users u using(id)
    where o.id=p_actor and p.role='admin' and u.email_confirmed_at is not null and u.deleted_at is null)
 then return '{"error":"forbidden"}'; end if;
 if p_action='list' then
   return jsonb_build_object('accounts',coalesce((select jsonb_agg(jsonb_build_object('id',s.account,'email',s.email,'name',p.username)
     order by s.designated_at desc) from tc_admin.synthetic s join public.profiles p on p.id=s.account join auth.users u on u.id=p.id
     where p.role='tester' and s.email=u.email and u.deleted_at is null
     and not exists(select from tc_admin.owners where id=p.id)),'[]'),
     'history',coalesce((select jsonb_agg(to_jsonb(h)) from (select happened_at,action,target,actor,events.outcome,record_counts
       from tc_admin.events where action in ('qa-execute-reset','qa-execute-delete','qa-designate','qa-create','qa-reserved')
       order by sequence desc limit 50) h),'[]'));
 end if;
 if p_action='lookup' then
   select jsonb_build_object('id',u.id,'name',p.username,'email',u.email) into answer
    from auth.users u join public.profiles p using(id)
    where u.email=lower(trim(p_confirmation)) and p.role='tester' and u.email_confirmed_at is not null
     and u.deleted_at is null and u.invited_at is null and not coalesce(u.is_sso_user,false)
     and not exists(select from tc_admin.synthetic where account=u.id)
     and not exists(select from tc_admin.owners where id=u.id)
     and not exists(select from auth.identities where user_id=u.id and provider<>'email')
     and not exists(select from tc_admin.events e where (actor=u.id or target=u.id) and e.outcome='ok'
       and (previous_role in ('admin','owner') or next_role in ('admin','owner')));
   return coalesce(answer,'{"error":"protected"}');
 end if;
 if p_target is null or p_target=p_actor then return '{"error":"forbidden"}'; end if;
 perform pg_advisory_xact_lock(5201401);
 perform 1 from tc_admin.owners o join public.profiles p using(id) where o.id=p_actor and p.role='admin' for share of o,p;
 if not found then return '{"error":"forbidden"}'; end if;
 if p_action in ('designate','create') then
   begin
     if p_confirmation is distinct from ('TEST '||p_target::text) then raise exception 'Missing confirmation'; end if;
     perform tc_admin.designate_synthetic(p_target,'SYNTHETIC ONLY '||p_target::text);
     -- Re-attribute this transaction's operator entry only.
     update tc_admin.events set actor=p_actor,action='qa-'||p_action,record_counts='{"accounts":1}'
      where sequence=currval(pg_get_serial_sequence('tc_admin.events','sequence'))
        and target=p_target and action='operator-designated-synthetic';
     if not found then raise exception 'Missing audit'; end if;
     return '{"ok":true}';
   exception when others then
     insert into tc_admin.events(actor,target,action,outcome) values(p_actor,p_target,'qa-'||p_action,'protected');
     return '{"error":"protected"}';
   end;
 end if;
 if p_action='verify' and p_ticket is not null then
   select * into job from tc_admin.qa_deletions where target=p_target and ticket=p_ticket and actor=p_actor for update;
   if found then
     delete from tc_admin.qa_deletions where target=p_target;
     insert into tc_admin.events(actor,target,action,outcome,record_counts)
       values(p_actor,p_target,'qa-execute-delete','rollback',job.snapshot->'audit_counts');
     return '{"error":"rollback"}';
   end if;
   if exists(select from tc_admin.events ev where actor=p_actor and target=p_target and action='qa-execute-delete' and ev.outcome='ok')
     and not exists(select from auth.users where id=p_target) and not exists(select from public.profiles where id=p_target)
     and not exists(select from auth.identities where user_id=p_target) and not exists(select from auth.sessions where user_id=p_target)
     and not exists(select from auth.refresh_tokens where user_id=p_target::text)
   then return '{"ok":true}'; end if;
   return '{"error":"unverified"}';
 end if;
 if p_action is null or p_action not in ('preview','execute','records') or p_operation is null or p_operation not in ('delete','reset')
   or p_target is null or p_target=p_actor then return '{"error":"forbidden"}'; end if;
 begin
   perform pg_advisory_xact_lock(5201401);
   perform pg_advisory_xact_lock(hashtextextended('learning-completion:'||p_target::text,0));
   perform pg_advisory_xact_lock(hashtextextended('assessment-submit:'||p_target::text,0));
   perform 1 from tc_admin.owners o join public.profiles p using(id) where o.id=p_actor and p.role='admin' for share of o,p;
   if not found then return '{"error":"forbidden"}'; end if;
   select s.email,s.generation into address,generation_id from tc_admin.synthetic s
     join public.profiles p on p.id=s.account join auth.users u on u.id=p.id
     where s.account=p_target and p.role='tester' and s.email=u.email and u.email_confirmed_at is not null
      and u.deleted_at is null and u.invited_at is null and not exists(select from tc_admin.owners where id=p_target)
      and not exists(select from auth.identities where user_id=p_target and provider<>'email')
     for update of s,p,u;
   if not found then outcome:='protected';
   else
     delete from tc_admin.qa_deletions where target=p_target and expires_at<=clock_timestamp() returning * into job;
     if found then
       insert into tc_admin.events(actor,target,action,outcome,record_counts)
         values(job.actor,p_target,'qa-execute-delete','expired',job.snapshot->'audit_counts');
     end if;
     if exists(select from tc_admin.qa_deletions where target=p_target) then return '{"error":"busy"}'; end if;
     delete from tc_admin.qa_previews where expires_at<=clock_timestamp();
     current_state:=tc_admin.qa_state(p_target,removing,false)||jsonb_build_object('generation',generation_id);
     counts:=(current_state->'counts')||jsonb_build_object('completed_lessons',
       (select count(*) from public.lesson_progress where user_id=p_target and status='completed'));
     current_state:=current_state||jsonb_build_object('audit_counts',counts);
     if p_action='records' then
       return jsonb_build_object('counts',counts,'lessons',coalesce((select jsonb_agg(jsonb_build_object(
         'title',l.title_en,'ar',l.title_ar,'status',lp.status)) from public.lesson_progress lp
         join public.lessons l on l.id=lp.lesson_id where lp.user_id=p_target),'[]'),
         'attempts',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'version',a.version,'score',a.earned,
          'total',a.total,'pending',a.pending)) from public.assessment_attempts a where a.user_id=p_target),'[]'));
     end if;
     if current_state->>'blocked' is not null then outcome:=current_state->>'blocked';
     elsif p_action='preview' then
       insert into tc_admin.qa_previews(actor,target,operation,snapshot) values(p_actor,p_target,p_operation,current_state) returning ticket into nonce;
       answer:=jsonb_build_object('ticket',nonce,'counts',counts,'email',address);
     else
       delete from tc_admin.qa_previews where ticket=p_ticket and actor=p_actor and target=p_target and operation=p_operation
         and expires_at>clock_timestamp() returning qa_previews.snapshot into previous;
       if previous is distinct from current_state or p_confirmation is distinct from upper(p_operation)
         then outcome:='stale';
       else
         delete from tc_admin.qa_previews where target=p_target;
         if removing then
           insert into tc_admin.qa_deletions(target,actor,ticket,snapshot) values(p_target,p_actor,p_ticket,current_state);
           answer:='{"reserved":true}';
         else
           perform tc_admin.qa_clear(p_target);
           update tc_admin.synthetic set generation=gen_random_uuid() where account=p_target;
           answer:='{"ok":true}';
         end if;
       end if;
     end if;
   end if;
 exception when others then
   outcome:='rollback';
 end;
 insert into tc_admin.events(actor,target,action,outcome,record_counts)
 values(p_actor,p_target,case when answer ? 'reserved' then 'qa-reserved' else 'qa-'||p_action||'-'||p_operation end,outcome,counts);
 return case when outcome='ok' then answer else jsonb_build_object('error',outcome) end;
end $$;
notify pgrst,'reload schema';
commit;
