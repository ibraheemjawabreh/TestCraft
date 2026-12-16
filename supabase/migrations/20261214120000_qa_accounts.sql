begin;
-- Explicit operator attestation. There is no browser/API path to create a designation.
create table tc_admin.synthetic (
 account uuid primary key references public.profiles(id) on delete restrict,
 email text not null, designated_at timestamptz not null default now(),
 generation uuid not null default gen_random_uuid()
);
create table tc_admin.qa_previews (
 ticket uuid primary key default gen_random_uuid(), actor uuid not null, target uuid not null,
 operation text not null check(operation in ('reset','delete')), snapshot jsonb not null,
 expires_at timestamptz not null default now()+interval '5 minutes'
);
alter table tc_admin.synthetic enable row level security;
alter table tc_admin.qa_previews enable row level security;
revoke all on tc_admin.synthetic,tc_admin.qa_previews from public,anon,authenticated,service_role;

create function tc_admin.designate_synthetic(account_id uuid,attestation text)
returns void language plpgsql set search_path='' as $$
declare address text;
begin
 perform pg_advisory_xact_lock(5201401);
 select u.email into address from auth.users u join public.profiles p using(id)
 where u.id=account_id and p.role='tester' and u.deleted_at is null and u.invited_at is null
 and u.email_confirmed_at is not null and not coalesce(u.is_sso_user,false)
 and not exists(select from tc_admin.owners where id=account_id)
 and not exists(select from tc_admin.events where (actor=account_id or target=account_id)
   and outcome='ok' and (previous_role in ('admin','owner') or next_role in ('admin','owner')))
 and not exists(select from auth.identities where user_id=account_id and provider<>'email')
 for update of u,p;
 if address is null or attestation is distinct from 'SYNTHETIC ONLY '||account_id::text then
   raise exception 'Verified synthetic tester required';
 end if;
 insert into tc_admin.synthetic(account,email) values(account_id,address);
 insert into tc_admin.events(actor,target,action,outcome) values(account_id,account_id,'operator-designated-synthetic','ok');
end $$;

-- A role transition permanently retires any designation, even after demotion.
create function tc_admin.retire_synthetic() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from tc_admin.synthetic where account=old.id;
 delete from tc_admin.qa_previews where target=old.id;
 return new;
end $$;
create trigger qa_retire after update of role on public.profiles for each row
 when(old.role is distinct from new.role) execute function tc_admin.retire_synthetic();

-- Invalidate saved browser assessment drafts after a reset without changing ordinary learners' keys.
create function public.qa_draft_generation() returns uuid language sql stable security definer set search_path='' as $$
 select generation from tc_admin.synthetic where account=auth.uid()
$$;
revoke all on function public.qa_draft_generation() from public,anon;
grant execute on function public.qa_draft_generation() to authenticated;

-- These are fixed, audited relations. Older installations do not have both practical lab tables.
create function tc_admin.qa_state(subject uuid,removing boolean,apply_changes boolean) returns jsonb
language plpgsql set search_path='' as $$
declare
 relation text; n bigint; fingerprint text; counts jsonb:='{}'; hashes jsonb:='{}'; blocked text;
 owned text[]:=array['activity_attempts','lesson_progress','module_progress','learning_path_progress',
     'user_badges','practical_lab_events','practical_lab_sessions','challenge_progress','bug_reports',
     'challenge_attempts','xp_transactions','assessment_attempts'];
begin
 if apply_changes then
   delete from public.ai_evaluations e using public.bug_reports b where b.id=e.report_id and b.user_id=subject;
   -- The preview and all row locks are rechecked by the caller in this transaction.
   foreach relation in array owned loop
     if relation in ('practical_lab_events','practical_lab_sessions') and to_regclass('public.'||relation) is null then continue; end if;
     execute format('delete from public.%I where user_id=$1',relation) using subject;
   end loop;
   return null;
 end if;
 -- Lock parents before their children. Concurrent FK inserts wait until commit.
 perform 1 from public.assessment_attempts where user_id=subject for update;
 perform 1 from public.challenge_attempts where user_id=subject for update;
 perform 1 from public.bug_reports where user_id=subject for update;
 perform 1 from public.assessment_outcomes o join public.assessment_attempts a on a.id=o.attempt_id where a.user_id=subject for update of o;
 perform 1 from public.assessment_review_events e join public.assessment_attempts a on a.id=e.attempt_id where a.user_id=subject for update of e;
 if exists(select from public.bug_reports r join public.challenge_attempts a on a.id=r.attempt_id
   where a.user_id=subject and r.user_id is distinct from subject)
   or exists(select from public.challenge_progress c join public.challenge_attempts a on a.id=c.current_attempt_id
   where a.user_id=subject and c.user_id is distinct from subject) then blocked:='shared'; end if;
 foreach relation in array owned loop
   if relation in ('practical_lab_events','practical_lab_sessions') and to_regclass('public.'||relation) is null then continue; end if;
   execute format('select count(*),md5(string_agg(h,'''' order by h)) from
     (select md5(to_jsonb(r)::text) h from public.%I r where user_id=$1 for update) locked',relation)
     into n,fingerprint using subject;
   counts:=counts||jsonb_build_object(relation,n);
   hashes:=hashes||jsonb_build_object(relation,fingerprint);
 end loop;
 select counts||jsonb_build_object('assessment_outcomes',count(*)),
   hashes||jsonb_build_object('assessment_outcomes',md5(string_agg(md5(to_jsonb(o)::text),'' order by o.attempt_id,o.task_id)))
 into counts,hashes from public.assessment_outcomes o join public.assessment_attempts a on a.id=o.attempt_id where a.user_id=subject;
 select counts||jsonb_build_object('assessment_review_events',count(*)),
   hashes||jsonb_build_object('assessment_review_events',md5(string_agg(md5(to_jsonb(e)::text),'' order by e.attempt_id,e.task_id,e.revision)))
 into counts,hashes from public.assessment_review_events e join public.assessment_attempts a on a.id=e.attempt_id where a.user_id=subject;
 perform 1 from public.ai_evaluations e join public.bug_reports b on b.id=e.report_id where b.user_id=subject for update of e;
 select counts||jsonb_build_object('ai_evaluations',count(*)),
   hashes||jsonb_build_object('ai_evaluations',md5(string_agg(md5(to_jsonb(e)::text),'' order by e.id)))
 into counts,hashes from public.ai_evaluations e join public.bug_reports b on b.id=e.report_id where b.user_id=subject;
 if removing then
   if exists(select from public.assessment_review_events where reviewer=subject)
    or exists(select from public.assessment_withdrawals where withdrawn_by=subject)
    or exists(select from public.activity_attempts where reviewed_by=subject)
    or exists(select from public.bug_reports where reviewed_by=subject)
    or exists(select from public.challenge_attempts where reviewed_by=subject)
    or exists(select from public.curriculum_sources where created_by=subject)
    or exists(select from public.curriculum_versions where created_by=subject)
    or exists(select from public.curriculum_backups where created_by=subject)
    or exists(select from public.curriculum_jobs where created_by=subject)
    or exists(select from auth.identities where user_id=subject and provider<>'email')
    or exists(select from auth.flow_state where linking_target_id=subject and user_id is distinct from subject)
   then blocked:='shared'; end if;
   -- Auth schema varies by GoTrue version. Do not unlink a managed identity.
   if to_regclass('auth.scim_users') is not null then
     execute 'select count(*) from auth.scim_users where user_id=$1' into n using subject;
     if n>0 then blocked:='shared'; end if;
   end if;
   foreach relation in array array['oauth_authorizations','oauth_consents','webauthn_credentials',
      'webauthn_challenges','mfa_recovery_code_sets'] loop
     if to_regclass('auth.'||relation) is null then continue; end if;
     execute format('select count(*) from auth.%I where user_id=$1',relation) into n using subject;
     if n>0 then counts:=counts||jsonb_build_object(relation,n); end if;
   end loop;
   -- Storage has no user FK. Do not delete files through SQL or split a destructive operation across APIs.
   lock table storage.objects,storage.buckets,storage.s3_multipart_uploads,storage.s3_multipart_uploads_parts in share mode nowait;
   select count(*) into n from storage.objects where owner=subject or owner_id=subject::text
     or (bucket_id='avatars' and split_part(name,'/',1)=subject::text);
   if n>0 or exists(select from storage.buckets where owner=subject or owner_id=subject::text)
     or exists(select from storage.s3_multipart_uploads where owner_id=subject::text)
     or exists(select from storage.s3_multipart_uploads_parts where owner_id=subject::text)
   then blocked:='storage'; end if;
   counts:=counts||jsonb_build_object('auth_users',1,'profiles',1,
    'identities',(select count(*) from auth.identities where user_id=subject),
    'sessions',(select count(*) from auth.sessions where user_id=subject),
    'refresh_tokens',(select count(*) from auth.refresh_tokens where user_id=subject::text),
    'flow_state',(select count(*) from auth.flow_state where user_id=subject),
    'mfa_amr_claims',(select count(*) from auth.mfa_amr_claims c join auth.sessions s on s.id=c.session_id where s.user_id=subject),
    'mfa_challenges',(select count(*) from auth.mfa_challenges c join auth.mfa_factors f on f.id=c.factor_id where f.user_id=subject),
    'mfa_factors',(select count(*) from auth.mfa_factors where user_id=subject),
    'one_time_tokens',(select count(*) from auth.one_time_tokens where user_id=subject));
 end if;
 return jsonb_build_object('counts',counts,'digest',md5(hashes::text),'blocked',blocked);
end $$;

create function public.qa_accounts(p_actor uuid,p_action text,p_target uuid default null,p_operation text default null,
 p_ticket uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 address text; generation_id uuid; current_state jsonb; previous jsonb; nonce uuid; outcome text:='ok';
 answer jsonb; removing boolean:=p_operation='delete'; count_deleted int;
begin
 if p_actor is null or not exists(select from tc_admin.owners o join public.profiles p using(id)
    where o.id=p_actor and p.role='admin') then return '{"error":"forbidden"}'; end if;
 if p_action='list' then
   return jsonb_build_object('accounts',coalesce((select jsonb_agg(jsonb_build_object('id',s.account,'email',s.email,'name',p.username)
     order by s.designated_at desc) from tc_admin.synthetic s join public.profiles p on p.id=s.account join auth.users u on u.id=p.id
     where p.role='tester' and s.email=u.email and u.deleted_at is null
     and not exists(select from tc_admin.owners where id=p.id)),'[]'));
 end if;
 if p_action is null or p_action not in ('preview','execute') or p_operation is null or p_operation not in ('delete','reset')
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
     delete from tc_admin.qa_previews where expires_at<=clock_timestamp();
     current_state:=tc_admin.qa_state(p_target,removing,false)||jsonb_build_object('generation',generation_id);
     if current_state->>'blocked' is not null then outcome:=current_state->>'blocked';
     elsif p_action='preview' then
       insert into tc_admin.qa_previews(actor,target,operation,snapshot) values(p_actor,p_target,p_operation,current_state) returning ticket into nonce;
       answer:=jsonb_build_object('ticket',nonce,'counts',current_state->'counts','email',address);
     else
       delete from tc_admin.qa_previews where ticket=p_ticket and actor=p_actor and target=p_target and operation=p_operation
         and expires_at>clock_timestamp() returning qa_previews.snapshot into previous;
       if previous is distinct from current_state or p_confirmation is distinct from upper(p_operation)||' '||address
         then outcome:='stale';
       else
         perform tc_admin.qa_state(p_target,removing,true);
         delete from tc_admin.qa_previews where target=p_target;
         if removing then
           delete from tc_admin.synthetic where account=p_target;
           delete from public.profiles where id=p_target and role='tester';
           if not found then raise exception 'Protected account'; end if;
           delete from auth.flow_state where user_id=p_target;
           delete from auth.refresh_tokens where user_id=p_target::text;
           -- Hard-delete in the same transaction so Auth FK cascades and application cleanup commit together.
           delete from auth.users where id=p_target and email=address;
           get diagnostics count_deleted=row_count;
           if count_deleted<>1 or exists(select from auth.identities where user_id=p_target)
            or exists(select from auth.sessions where user_id=p_target) then raise exception 'Auth cleanup incomplete'; end if;
         else
           update tc_admin.synthetic set generation=gen_random_uuid() where account=p_target;
         end if;
         answer:='{"ok":true}';
       end if;
     end if;
   end if;
 exception when others then
   outcome:='rollback';
 end;
 insert into tc_admin.events(actor,target,action,previous_role,next_role,outcome)
 values(p_actor,p_target,'qa-'||p_action||'-'||p_operation,case when address is not null then 'tester' end,
    case when address is not null and not (removing and p_action='execute' and outcome='ok') then 'tester' end,outcome);
 return case when outcome='ok' then answer else jsonb_build_object('error',outcome) end;
end $$;
revoke all on function tc_admin.designate_synthetic(uuid,text),tc_admin.retire_synthetic(),tc_admin.qa_state(uuid,boolean,boolean),
 public.qa_accounts(uuid,text,uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.qa_accounts(uuid,text,uuid,text,uuid,text) to service_role;
commit;
