-- Phase 4. Review before deploying. This migration preserves historical rows.
begin;

alter table public.bug_reports add column if not exists environment text not null default '';
alter table public.bug_reports add column if not exists evidence_url text;
alter table public.bug_reports add column if not exists request_id uuid;
create unique index if not exists report_request_once on public.bug_reports(user_id,request_id) where request_id is not null;
create index if not exists report_owner_challenge_history on public.bug_reports(user_id,challenge_id,created_at desc nulls last,id desc);
create index if not exists report_attempt_history on public.bug_reports(attempt_id);
create unique index if not exists challenge_one_open_attempt on public.challenge_attempts(user_id,challenge_id)
  where status in ('started','submitted','reviewing');

-- Restore the existing prerequisite rule from 029 with archive guards.
create or replace function public.curriculum_can_enter_lab(p_challenge uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.challenges c where c.id=p_challenge and c.is_active and c.status='published'
      and (
        (c.module_id is null and (c.lesson_id is null or
          (public.curriculum_can_read_lesson(c.lesson_id) and exists(select 1 from public.lesson_progress p
            where p.lesson_id=c.lesson_id and p.user_id=auth.uid() and p.completed_at is not null))))
        or (c.module_id is not null and public.curriculum_can_read_module(c.module_id)
          and exists(select 1 from public.lessons l where l.module_id=c.module_id and l.archived_at is null)
          and not exists(select 1 from public.lessons l where l.module_id=c.module_id and l.archived_at is null and
            (not l.is_published or not exists(select 1 from public.lesson_progress p
              where p.lesson_id=l.id and p.user_id=auth.uid() and p.completed_at is not null))))
      )
  )
$$;
revoke all on function public.curriculum_can_enter_lab(uuid) from public,anon;
grant execute on function public.curriculum_can_enter_lab(uuid) to authenticated;

-- The shared authenticated role may read safe columns. Keep existing row policies.
do $$
declare target record; safe_columns text; private_name text;
begin
  for target in select * from (values
    ('bug_reports',array['matched_hidden_bug_id']),
    ('challenges',array['practical_app_config','test_data','expected_behavior']),
    ('ai_evaluations',array['matched_hidden_bug_id']),
    ('xp_transactions',array['metadata'])
  ) as protected(table_name,private_columns) loop
    select string_agg(quote_ident(column_name),',') into safe_columns
      from information_schema.columns where table_schema='public' and table_name=target.table_name
      and not column_name=any(target.private_columns);
    if safe_columns is null then raise exception 'Missing required table %',target.table_name; end if;
    execute format('revoke select on public.%I from public,anon,authenticated',target.table_name);
    for private_name in select column_name from information_schema.columns where table_schema='public'
      and table_name=target.table_name and column_name=any(target.private_columns) loop
      execute format('revoke select(%I) on public.%I from public,anon,authenticated',private_name,target.table_name);
    end loop;
    execute format('grant select(%s) on public.%I to authenticated',safe_columns,target.table_name);
  end loop;
end $$;

create schema if not exists testcraft_review_private;
revoke all on schema testcraft_review_private from public,anon;
grant usage on schema testcraft_review_private to authenticated;

-- Admin-only records. Keep private columns available to existing edit/duplicate/review screens.
create or replace function testcraft_review_private.admin_challenges(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.curriculum_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.title),'[]'::jsonb)
    from public.challenges c where p_id is null or c.id=p_id);
end $$;
create or replace function public.curriculum_admin_challenges(p_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select testcraft_review_private.admin_challenges(p_id)
$$;

create or replace function testcraft_review_private.admin_review_details(p_attempt uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.curriculum_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  return jsonb_build_object(
    'reports',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.bug_reports r where r.attempt_id=p_attempt),'[]'),
    'awarded_bug_ids',coalesce((select jsonb_agg(metadata->>'hiddenBugId') from public.xp_transactions
      where source_id=p_attempt and reason='bug_bonus' and metadata->>'hiddenBugId' is not null),'[]'));
end $$;
create or replace function public.curriculum_admin_review_details(p_attempt uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select testcraft_review_private.admin_review_details(p_attempt)
$$;
revoke all on function testcraft_review_private.admin_challenges(uuid),testcraft_review_private.admin_review_details(uuid),
  public.curriculum_admin_challenges(uuid),public.curriculum_admin_review_details(uuid) from public,anon;
grant execute on function testcraft_review_private.admin_challenges(uuid),testcraft_review_private.admin_review_details(uuid),
  public.curriculum_admin_challenges(uuid),public.curriculum_admin_review_details(uuid) to authenticated;

-- Only the demonstration login credentials are intended for the student application.
create or replace function testcraft_review_private.public_lab_settings(p_challenge uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select case when c.practical_app_key='login_form' then jsonb_strip_nulls(jsonb_build_object(
    'validEmail',case when jsonb_typeof(c.practical_app_config->'validEmail')='string' then left(c.practical_app_config->>'validEmail',254) end,
    'validPassword',case when jsonb_typeof(c.practical_app_config->'validPassword')='string' then left(c.practical_app_config->>'validPassword',256) end,
    'passwordMinLength',case when jsonb_typeof(c.practical_app_config->'passwordMinLength')='number' then c.practical_app_config->'passwordMinLength' end)) else '{}'::jsonb end
  from public.challenges c where c.id=p_challenge and public.curriculum_can_enter_lab(c.id)
$$;
revoke all on function testcraft_review_private.public_lab_settings(uuid) from public,anon;
grant execute on function testcraft_review_private.public_lab_settings(uuid) to authenticated;

-- Restore the missing guard even for callers using the Data API directly.
create or replace function public.curriculum_protect_report_review()
returns trigger language plpgsql set search_path='' as $$
declare j jsonb:=to_jsonb(new);
begin
  if current_user in ('postgres','service_role','supabase_admin') or public.curriculum_is_admin() then return new; end if;
  if new.user_id is distinct from auth.uid() or tg_op='UPDATE' then
    raise exception 'Report review fields are admin-only' using errcode='42501';
  end if;
  if coalesce(j->>'status','Pending')<>'Pending' or j->>'admin_classification' is not null or j->>'admin_score' is not null
    or j->>'admin_feedback' is not null or j->>'reviewed_by' is not null or j->>'reviewed_at' is not null
    or j->>'matched_hidden_bug_id' is not null then raise exception 'Report review fields are admin-only' using errcode='42501'; end if;
  if not public.curriculum_can_enter_lab(new.challenge_id) then
    raise exception 'Challenge unavailable' using errcode='42501';
  end if;
  perform 1 from public.challenge_attempts a where a.id=new.attempt_id and a.user_id=auth.uid()
    and a.challenge_id=new.challenge_id and a.status in ('started','submitted') for update;
  if not found then raise exception 'Invalid active attempt' using errcode='42501'; end if;
  return new;
end $$;
drop trigger if exists curriculum_protect_report_review on public.bug_reports;
create trigger curriculum_protect_report_review before insert or update on public.bug_reports
  for each row execute function public.curriculum_protect_report_review();

create or replace function public.curriculum_start_challenge_attempt(p_challenge uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); attempt_id uuid; attempt_status text;
begin
  if uid is null or not exists(select 1 from public.profiles where id=uid and role::text in ('tester','student')) then
    raise exception 'Student required' using errcode='42501';
  end if;
  if not public.curriculum_can_enter_lab(p_challenge) then
    raise exception 'Challenge unavailable' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||p_challenge::text,4));
  select id,status into attempt_id,attempt_status from public.challenge_attempts
    where user_id=uid and challenge_id=p_challenge and status in ('started','submitted','reviewing')
    order by created_at desc nulls last,id desc limit 1 for update;
  if attempt_status='reviewing' then raise exception 'Attempt is under review' using errcode='PT409'; end if;
  if attempt_id is null then
    insert into public.challenge_attempts(user_id,challenge_id,status) values(uid,p_challenge,'started')
      returning id,status into attempt_id,attempt_status;
    insert into public.challenge_progress as cp(user_id,challenge_id,status,started_at)
      values(uid,p_challenge,'in_progress',now())
      on conflict(user_id,challenge_id) do update set status=excluded.status,started_at=excluded.started_at
      where cp.status='not_started' and cp.completed_at is null;
  end if;
  return jsonb_build_object('id',attempt_id,'status',attempt_status,
    'config',testcraft_review_private.public_lab_settings(p_challenge));
end $$;

create or replace function public.curriculum_submit_challenge_report(p_challenge uuid,p_attempt uuid,p_request uuid,p_report jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); existing record; attempt_id uuid:=p_attempt; attempt_status text; report_id uuid;
  severity public.bug_reports.reported_severity%type;
  report_title text:=btrim(p_report->>'title'); steps text:=btrim(p_report->>'steps_to_reproduce');
  expected text:=btrim(p_report->>'expected_result'); actual text:=btrim(p_report->>'actual_result');
  environment text:=coalesce(btrim(p_report->>'environment'),''); evidence text:=nullif(btrim(p_report->>'evidence_url'),'');
begin
  if uid is null or not exists(select 1 from public.profiles where id=uid and role::text in ('tester','student')) then
    raise exception 'Student required' using errcode='42501';
  end if;
  if p_request is null or p_challenge is null or jsonb_typeof(p_report) is distinct from 'object'
    or coalesce(length(report_title),0) not between 5 and 140 or coalesce(length(steps),0) not between 20 and 3000
    or coalesce(length(expected),0) not between 10 and 1500 or coalesce(length(actual),0) not between 10 and 1500
    or length(environment) not between 3 and 500 or (evidence is not null and (length(evidence)>2000 or evidence !~* '^https?://[^[:space:]]+$'))
    or coalesce(p_report->>'reported_severity','') not in ('Low','Medium','High','Critical') then
    raise exception 'Invalid report data' using errcode='22023';
  end if;
  severity:=p_report->>'reported_severity';
  perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||p_request::text,5));
  select id,challenge_id,bug_reports.attempt_id into existing from public.bug_reports where user_id=uid and request_id=p_request;
  if found then
    if existing.challenge_id is distinct from p_challenge or (p_attempt is not null and existing.attempt_id is distinct from p_attempt) then
      raise exception 'Request ID already used' using errcode='PT409';
    end if;
    return jsonb_build_object('id',existing.id,'attemptId',existing.attempt_id);
  end if;
  if not public.curriculum_can_enter_lab(p_challenge) then
    raise exception 'Challenge unavailable' using errcode='42501';
  end if;
  -- Older callers can submit without an attempt ID. The current form sends the explicit attempt.
  if attempt_id is null then attempt_id:=(public.curriculum_start_challenge_attempt(p_challenge)->>'id')::uuid; end if;
  select status into attempt_status from public.challenge_attempts where id=attempt_id and user_id=uid and challenge_id=p_challenge for update;
  if not found or attempt_status not in ('started','submitted') then
    raise exception 'Attempt is unavailable for reporting' using errcode='PT409';
  end if;
  insert into public.bug_reports(user_id,challenge_id,attempt_id,lab_template_id,request_id,title,steps_to_reproduce,expected_result,
      actual_result,environment,evidence_url,reported_severity,status)
    select uid,c.id,attempt_id,c.lab_template_id,p_request,report_title,steps,expected,actual,environment,evidence,severity,'Pending'
    from public.challenges c where c.id=p_challenge returning id into report_id;
  if attempt_status='started' then
    update public.challenge_attempts set status='submitted',submitted_at=now() where id=attempt_id;
    insert into public.challenge_progress as cp(user_id,challenge_id,status,started_at,submitted_at)
      values(uid,p_challenge,'submitted',now(),now())
      on conflict(user_id,challenge_id) do update set status=excluded.status,submitted_at=excluded.submitted_at
      where cp.status in ('not_started','in_progress') and cp.completed_at is null;
  end if;
  perform public.curriculum_badges(uid);
  return jsonb_build_object('id',report_id,'attemptId',attempt_id);
end $$;

-- Serialize the final decision with submissions and preserve a completed review on retries.
create or replace function public.curriculum_finalize_challenge_review(
  p_attempt uuid,p_challenge uuid,p_status text,p_feedback text,p_passed boolean,p_updates jsonb,p_found uuid[]
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.challenge_attempts; entry jsonb; report_id uuid; match_id uuid; changed integer;
  report_state public.bug_reports.status%type; classification text; decision_time timestamptz:=now();
begin
  if auth.uid() is null or not public.curriculum_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if coalesce(p_status,'') not in ('approved','rejected') or p_passed is null or (p_status='rejected' and p_passed)
    or length(coalesce(p_feedback,''))>3000 or (p_status='rejected' and coalesce(btrim(p_feedback),'')='')
    or jsonb_typeof(p_updates) is distinct from 'array' or jsonb_array_length(p_updates)>250 or coalesce(cardinality(p_found),0)>250 then
    raise exception 'Invalid review data' using errcode='22023';
  end if;
  select * into a from public.challenge_attempts where id=p_attempt and challenge_id=p_challenge for update;
  if not found then raise exception 'Attempt not found' using errcode='PT404'; end if;
  if a.status in ('approved','rejected') then
    if a.status<>p_status then raise exception 'Attempt already reviewed' using errcode='PT409'; end if;
    -- An older approved attempt may still need its original XP operation retried.
    if a.status='approved' and not a.xp_awarded then perform public.curriculum_award_challenge(a.id,p_found); end if;
    return jsonb_build_object('userId',a.user_id,'passed',a.status='approved' and a.is_passed);
  end if;
  if a.status not in ('submitted','reviewing') then raise exception 'Attempt is not submitted' using errcode='PT409'; end if;

  for entry in select value from jsonb_array_elements(p_updates) loop
    report_id:=(entry->>'id')::uuid;
    match_id:=nullif(entry->>'matchedHiddenBugId','')::uuid;
    classification:=entry->>'adminClassification';
    report_state:=entry->>'status';
    if report_id is null or report_state is null or report_state::text not in ('Pending','Reviewed','Rejected')
      or length(coalesce(entry->>'feedback',''))>3000
      or (classification is not null and classification not in ('valid_bug','duplicate','not_a_bug','needs_improvement'))
      or (match_id is not null and not exists(select 1 from public.hidden_bugs where id=match_id and challenge_id=p_challenge)) then
      raise exception 'Invalid report review' using errcode='22023';
    end if;
    if report_state::text='Pending' then
      report_state:=case when classification='valid_bug' or p_status='approved' then 'Reviewed' else 'Rejected' end;
    end if;
    update public.bug_reports r set status=report_state,admin_feedback=coalesce(nullif(entry->>'feedback',''),p_feedback),
      reviewed_by=auth.uid(),reviewed_at=decision_time,
      admin_classification=coalesce(classification,r.admin_classification)
      where r.id=report_id and r.attempt_id=a.id and r.user_id=a.user_id and r.challenge_id=a.challenge_id;
    get diagnostics changed=row_count;
    if changed<>1 then raise exception 'Report is outside this attempt' using errcode='PT409'; end if;
    if entry?'matchedHiddenBugId' then
      update public.bug_reports set matched_hidden_bug_id=match_id where id=report_id;
    end if;
  end loop;
  if exists(select 1 from public.bug_reports where attempt_id=a.id and status='Pending') then
    raise exception 'Report list changed. Reload the review' using errcode='PT409';
  end if;
  update public.challenge_attempts set status=p_status,admin_feedback=p_feedback,is_passed=p_passed,reviewed_by=auth.uid(),
    reviewed_at=decision_time where id=a.id;
  if p_status='approved' then perform public.curriculum_award_challenge(a.id,p_found); end if;
  return jsonb_build_object('userId',a.user_id,'passed',p_status='approved' and p_passed);
end $$;

revoke all on function public.curriculum_start_challenge_attempt(uuid),
  public.curriculum_submit_challenge_report(uuid,uuid,uuid,jsonb),
  public.curriculum_finalize_challenge_review(uuid,uuid,text,text,boolean,jsonb,uuid[]) from public,anon;
grant execute on function public.curriculum_start_challenge_attempt(uuid),
  public.curriculum_submit_challenge_report(uuid,uuid,uuid,jsonb),
  public.curriculum_finalize_challenge_review(uuid,uuid,text,text,boolean,jsonb,uuid[]) to authenticated;
commit;
notify pgrst,'reload schema';
