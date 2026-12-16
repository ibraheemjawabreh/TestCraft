-- Allow ordinary email and OAuth (e.g. Google) student accounts to be designated as test accounts,
-- return exact ineligibility reasons on lookup/designation, and simplify UI designation confirmation to 'TEST'.
-- Enterprise SSO/SCIM, Owner, Admin, former Admin/Owner, invited, and unverified accounts remain protected.
begin;

create or replace function tc_admin.designate_synthetic(account_id uuid, attestation text)
returns void language plpgsql set search_path = '' as $$
declare
  address text;
  has_scim boolean := false;
begin
  perform pg_advisory_xact_lock(5201401);
  if to_regclass('auth.scim_users') is not null then
    execute 'select exists(select 1 from auth.scim_users where user_id = $1)' into has_scim using account_id;
  end if;
  select u.email into address
  from auth.users u
  join public.profiles p using (id)
  where u.id = account_id
    and p.role = 'tester'
    and u.deleted_at is null
    and u.invited_at is null
    and u.email_confirmed_at is not null
    and not coalesce(u.is_sso_user, false)
    and not has_scim
    and not exists (select from tc_admin.owners where id = account_id)
    and not exists (
      select from tc_admin.invites i
      where (i.recipient = account_id or lower(i.email) = lower(u.email))
        and i.state in ('sending', 'pending')
        and i.expires_at > now()
    )
    and not exists (
      select from tc_admin.events e
      where (e.actor = account_id or e.target = account_id)
        and e.outcome = 'ok'
        and (e.previous_role in ('admin', 'owner') or e.next_role in ('admin', 'owner'))
    )
    and not exists (
      select from auth.identities i
      where i.user_id = account_id
        and i.provider like 'sso:%'
    )
  for update of u, p;

  if address is null or attestation is distinct from 'SYNTHETIC ONLY ' || account_id::text then
    raise exception 'Verified synthetic tester required';
  end if;

  insert into tc_admin.synthetic (account, email) values (account_id, address);
  insert into tc_admin.events (actor, target, action, outcome)
  values (account_id, account_id, 'operator-designated-synthetic', 'ok');
end $$;

create or replace function tc_admin.qa_state(subject uuid, removing boolean, apply_changes boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  relation text;
  n bigint;
  fingerprint text;
  counts jsonb := '{}';
  hashes jsonb := '{}';
  blocked text;
  owned text[] := array[
    'activity_attempts', 'lesson_progress', 'module_progress', 'learning_path_progress',
    'user_badges', 'practical_lab_events', 'practical_lab_sessions', 'challenge_progress', 'bug_reports',
    'challenge_attempts', 'xp_transactions', 'assessment_attempts'
  ];
begin
  if apply_changes then
    delete from public.ai_evaluations e using public.bug_reports b where b.id = e.report_id and b.user_id = subject;
    foreach relation in array owned loop
      if relation in ('practical_lab_events', 'practical_lab_sessions') and to_regclass('public.' || relation) is null then
        continue;
      end if;
      execute format('delete from public.%I where user_id = $1', relation) using subject;
    end loop;
    return null;
  end if;

  perform 1 from public.assessment_attempts where user_id = subject for update;
  perform 1 from public.challenge_attempts where user_id = subject for update;
  perform 1 from public.bug_reports where user_id = subject for update;
  perform 1 from public.assessment_outcomes o join public.assessment_attempts a on a.id = o.attempt_id where a.user_id = subject for update of o;
  perform 1 from public.assessment_review_events e join public.assessment_attempts a on a.id = e.attempt_id where a.user_id = subject for update of e;

  if exists (
    select from public.bug_reports r join public.challenge_attempts a on a.id = r.attempt_id
    where a.user_id = subject and r.user_id is distinct from subject
  ) or exists (
    select from public.challenge_progress c join public.challenge_attempts a on a.id = c.current_attempt_id
    where a.user_id = subject and c.user_id is distinct from subject
  ) then
    blocked := 'shared';
  end if;

  foreach relation in array owned loop
    if relation in ('practical_lab_events', 'practical_lab_sessions') and to_regclass('public.' || relation) is null then
      continue;
    end if;
    execute format(
      'select count(*), md5(string_agg(h, '''' order by h)) from (select md5(to_jsonb(r)::text) h from public.%I r where user_id = $1 for update) locked',
      relation
    ) into n, fingerprint using subject;
    counts := counts || jsonb_build_object(relation, n);
    hashes := hashes || jsonb_build_object(relation, fingerprint);
  end loop;

  select counts || jsonb_build_object('assessment_outcomes', count(*)),
    hashes || jsonb_build_object('assessment_outcomes', md5(string_agg(md5(to_jsonb(o)::text), '' order by o.attempt_id, o.task_id)))
  into counts, hashes
  from public.assessment_outcomes o join public.assessment_attempts a on a.id = o.attempt_id
  where a.user_id = subject;

  select counts || jsonb_build_object('assessment_review_events', count(*)),
    hashes || jsonb_build_object('assessment_review_events', md5(string_agg(md5(to_jsonb(e)::text), '' order by e.attempt_id, e.task_id, e.revision)))
  into counts, hashes
  from public.assessment_review_events e join public.assessment_attempts a on a.id = e.attempt_id
  where a.user_id = subject;

  perform 1 from public.ai_evaluations e join public.bug_reports b on b.id = e.report_id where b.user_id = subject for update of e;
  select counts || jsonb_build_object('ai_evaluations', count(*)),
    hashes || jsonb_build_object('ai_evaluations', md5(string_agg(md5(to_jsonb(e)::text), '' order by e.id)))
  into counts, hashes
  from public.ai_evaluations e join public.bug_reports b on b.id = e.report_id
  where b.user_id = subject;

  if removing then
    if exists (select from public.assessment_review_events where reviewer = subject)
      or exists (select from public.assessment_withdrawals where withdrawn_by = subject)
      or exists (select from public.activity_attempts where reviewed_by = subject)
      or exists (select from public.bug_reports where reviewed_by = subject)
      or exists (select from public.challenge_attempts where reviewed_by = subject)
      or exists (select from public.curriculum_sources where created_by = subject)
      or exists (select from public.curriculum_versions where created_by = subject)
      or exists (select from public.curriculum_backups where created_by = subject)
      or exists (select from public.curriculum_jobs where created_by = subject)
      or exists (select from auth.identities where user_id = subject and provider like 'sso:%')
      or exists (select from auth.flow_state where linking_target_id = subject and user_id is distinct from subject)
    then
      blocked := 'shared';
    end if;

    if to_regclass('auth.scim_users') is not null then
      execute 'select count(*) from auth.scim_users where user_id = $1' into n using subject;
      if n > 0 then
        blocked := 'shared';
      end if;
    end if;

    foreach relation in array array['oauth_authorizations', 'oauth_consents', 'webauthn_credentials', 'webauthn_challenges', 'mfa_recovery_code_sets'] loop
      if to_regclass('auth.' || relation) is null then
        continue;
      end if;
      execute format('select count(*) from auth.%I where user_id = $1', relation) into n using subject;
      if n > 0 then
        counts := counts || jsonb_build_object(relation, n);
      end if;
    end loop;

    lock table storage.objects, storage.buckets, storage.s3_multipart_uploads, storage.s3_multipart_uploads_parts in share mode nowait;
    select count(*) into n
    from storage.objects
    where owner = subject or owner_id = subject::text
      or (bucket_id = 'avatars' and split_part(name, '/', 1) = subject::text);
    if n > 0
      or exists (select from storage.buckets where owner = subject or owner_id = subject::text)
      or exists (select from storage.s3_multipart_uploads where owner_id = subject::text)
      or exists (select from storage.s3_multipart_uploads_parts where owner_id = subject::text)
    then
      blocked := 'storage';
    end if;

    counts := counts || jsonb_build_object(
      'auth_users', 1,
      'profiles', 1,
      'identities', (select count(*) from auth.identities where user_id = subject),
      'sessions', (select count(*) from auth.sessions where user_id = subject),
      'refresh_tokens', (select count(*) from auth.refresh_tokens where user_id = subject::text),
      'flow_state', (select count(*) from auth.flow_state where user_id = subject),
      'mfa_amr_claims', (select count(*) from auth.mfa_amr_claims c join auth.sessions s on s.id = c.session_id where s.user_id = subject),
      'mfa_challenges', (select count(*) from auth.mfa_challenges c join auth.mfa_factors f on f.id = c.factor_id where f.user_id = subject),
      'mfa_factors', (select count(*) from auth.mfa_factors where user_id = subject),
      'one_time_tokens', (select count(*) from auth.one_time_tokens where user_id = subject)
    );
  end if;

  return jsonb_build_object('counts', counts, 'digest', md5(hashes::text), 'blocked', blocked);
end $$;

create or replace function tc_admin.qa_before_delete() returns trigger
language plpgsql security definer set search_path = '' set lock_timeout = '3s' as $$
declare
  job tc_admin.qa_deletions;
  state jsonb;
begin
  select * into job from tc_admin.qa_deletions where target = old.id for update;
  if not found then
    return old;
  end if;
  perform pg_advisory_xact_lock(5201401);
  if job.expires_at <= clock_timestamp()
    or old.deleted_at is not null
    or old.email_confirmed_at is null
    or old.invited_at is not null
    or coalesce(old.is_sso_user, false)
    or not exists (
      select from tc_admin.owners o join public.profiles p using (id) join auth.users u using (id)
      where o.id = job.actor and p.role = 'admin' and u.deleted_at is null and u.email_confirmed_at is not null
      for share of o, p, u
    )
    or exists (select from tc_admin.owners where id = old.id)
    or not exists (
      select from tc_admin.synthetic s join public.profiles p on p.id = s.account
      where s.account = old.id and p.role = 'tester' and lower(s.email) = lower(old.email)
        and s.generation::text = job.snapshot->>'generation'
      for update of p, s
    )
  then
    raise exception 'Protected QA identity';
  end if;

  state := tc_admin.qa_state(old.id, true, false);
  if state->>'blocked' is not null
    or state->>'digest' is distinct from job.snapshot->>'digest'
    or state->'counts' is distinct from job.snapshot->'counts'
  then
    raise exception 'Preview changed';
  end if;

  perform tc_admin.qa_clear(old.id);
  delete from tc_admin.synthetic where account = old.id;
  delete from public.profiles where id = old.id and role = 'tester';
  if not found then
    raise exception 'QA profile changed';
  end if;
  delete from auth.flow_state where user_id = old.id;
  delete from auth.refresh_tokens where user_id = old.id::text;
  delete from tc_admin.qa_deletions where target = old.id;
  insert into tc_admin.events (actor, target, action, previous_role, outcome, record_counts)
  values (job.actor, old.id, 'qa-execute-delete', 'tester', 'ok', job.snapshot->'audit_counts');
  return old;
end $$;

create or replace function tc_admin.qa_lookup(p_actor uuid, p_email text default null, p_target uuid default null)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  u_id uuid;
  u_email text;
  u_name text;
  u_role text;
  u_confirmed boolean;
  u_invited boolean;
  u_sso boolean;
  has_scim boolean := false;
begin
  select u.id, u.email, p.username, p.role::text,
    u.email_confirmed_at is not null,
    u.invited_at is not null,
    coalesce(u.is_sso_user, false)
  into u_id, u_email, u_name, u_role, u_confirmed, u_invited, u_sso
  from auth.users u
  join public.profiles p using (id)
  where u.deleted_at is null
    and (
      (p_target is not null and u.id = p_target)
      or (p_target is null and p_email is not null and lower(u.email) = lower(trim(p_email)))
    )
  order by u.created_at desc
  limit 1;

  if u_id is null then
    return jsonb_build_object('error', 'ineligible', 'reason', 'not_found');
  end if;

  if u_id = p_actor or exists (select from tc_admin.owners where id = u_id) then
    return jsonb_build_object('error', 'protected', 'reason', 'owner');
  end if;

  if u_role <> 'tester' then
    return jsonb_build_object('error', 'protected', 'reason', 'admin');
  end if;

  if exists (
    select from tc_admin.events e
    where (e.actor = u_id or e.target = u_id)
      and e.outcome = 'ok'
      and (e.previous_role in ('admin', 'owner') or e.next_role in ('admin', 'owner'))
  ) then
    return jsonb_build_object('error', 'protected', 'reason', 'former_admin');
  end if;

  if u_invited or exists (
    select from tc_admin.invites i
    where (i.recipient = u_id or lower(i.email) = lower(u_email))
      and i.state in ('sending', 'pending')
      and i.expires_at > now()
  ) then
    return jsonb_build_object('error', 'protected', 'reason', 'invited');
  end if;

  if to_regclass('auth.scim_users') is not null then
    execute 'select exists(select 1 from auth.scim_users where user_id = $1)' into has_scim using u_id;
  end if;
  if u_sso or has_scim or exists (select from auth.identities where user_id = u_id and provider like 'sso:%') then
    return jsonb_build_object('error', 'protected', 'reason', 'sso');
  end if;

  if exists (select from tc_admin.synthetic where account = u_id) then
    return jsonb_build_object('error', 'ineligible', 'reason', 'already_designated');
  end if;

  if not u_confirmed then
    return jsonb_build_object('error', 'ineligible', 'reason', 'unverified');
  end if;

  return jsonb_build_object('id', u_id, 'name', u_name, 'email', u_email);
end $$;

create or replace function public.qa_accounts(
  p_actor uuid,
  p_action text,
  p_target uuid default null,
  p_operation text default null,
  p_ticket uuid default null,
  p_confirmation text default null
)
returns jsonb language plpgsql security definer set search_path = '' set lock_timeout = '3s' as $$
declare
  address text;
  generation_id uuid;
  current_state jsonb;
  previous jsonb;
  nonce uuid;
  outcome text := 'ok';
  answer jsonb;
  removing boolean := p_operation = 'delete';
  job tc_admin.qa_deletions;
  counts jsonb := '{}';
  eligibility jsonb;
begin
  if p_actor is null or not exists (
    select from tc_admin.owners o join public.profiles p using (id) join auth.users u using (id)
    where o.id = p_actor and p.role = 'admin' and u.email_confirmed_at is not null and u.deleted_at is null
  ) then
    return '{"error":"forbidden"}';
  end if;

  if p_action = 'list' then
    return jsonb_build_object(
      'accounts', coalesce((
        select jsonb_agg(jsonb_build_object('id', s.account, 'email', s.email, 'name', p.username) order by s.designated_at desc)
        from tc_admin.synthetic s
        join public.profiles p on p.id = s.account
        join auth.users u on u.id = p.id
        where p.role = 'tester'
          and lower(s.email) = lower(u.email)
          and u.deleted_at is null
          and not exists (select from tc_admin.owners where id = p.id)
      ), '[]'),
      'history', coalesce((
        select jsonb_agg(to_jsonb(h))
        from (
          select happened_at, action, target, actor, events.outcome, record_counts
          from tc_admin.events
          where action in ('qa-execute-reset', 'qa-execute-delete', 'qa-designate', 'qa-create', 'qa-reserved')
          order by sequence desc
          limit 50
        ) h
      ), '[]')
    );
  end if;

  if p_action = 'lookup' then
    return tc_admin.qa_lookup(p_actor, p_confirmation, null);
  end if;

  if p_target is null or p_target = p_actor then
    return '{"error":"forbidden"}';
  end if;

  perform pg_advisory_xact_lock(5201401);
  perform 1 from tc_admin.owners o join public.profiles p using (id) where o.id = p_actor and p.role = 'admin' for share of o, p;
  if not found then
    return '{"error":"forbidden"}';
  end if;

  if p_action in ('designate', 'create') then
    if p_confirmation is distinct from 'TEST' and p_confirmation is distinct from ('TEST ' || p_target::text) then
      insert into tc_admin.events (actor, target, action, outcome)
      values (p_actor, p_target, 'qa-' || p_action, 'confirmation_required');
      return '{"error":"invalid","reason":"confirmation_required"}';
    end if;

    eligibility := tc_admin.qa_lookup(p_actor, null, p_target);
    if eligibility ? 'error' then
      insert into tc_admin.events (actor, target, action, outcome)
      values (p_actor, p_target, 'qa-' || p_action, coalesce(eligibility->>'reason', 'protected'));
      return eligibility;
    end if;

    begin
      perform tc_admin.designate_synthetic(p_target, 'SYNTHETIC ONLY ' || p_target::text);
      update tc_admin.events
      set actor = p_actor, action = 'qa-' || p_action, record_counts = '{"accounts":1}'
      where sequence = currval(pg_get_serial_sequence('tc_admin.events', 'sequence'))
        and target = p_target
        and action = 'operator-designated-synthetic';
      if not found then
        raise exception 'Missing audit';
      end if;
      return '{"ok":true}';
    exception when others then
      insert into tc_admin.events (actor, target, action, outcome)
      values (p_actor, p_target, 'qa-' || p_action, 'protected');
      return '{"error":"protected","reason":"protected"}';
    end;
  end if;

  if p_action = 'verify' and p_ticket is not null then
    select * into job from tc_admin.qa_deletions where target = p_target and ticket = p_ticket and actor = p_actor for update;
    if found then
      delete from tc_admin.qa_deletions where target = p_target;
      insert into tc_admin.events (actor, target, action, outcome, record_counts)
      values (p_actor, p_target, 'qa-execute-delete', 'rollback', job.snapshot->'audit_counts');
      return '{"error":"rollback"}';
    end if;
    if exists (select from tc_admin.events ev where actor = p_actor and target = p_target and action = 'qa-execute-delete' and ev.outcome = 'ok')
      and not exists (select from auth.users where id = p_target)
      and not exists (select from public.profiles where id = p_target)
      and not exists (select from auth.identities where user_id = p_target)
      and not exists (select from auth.sessions where user_id = p_target)
      and not exists (select from auth.refresh_tokens where user_id = p_target::text)
    then
      return '{"ok":true}';
    end if;
    return '{"error":"unverified"}';
  end if;

  if p_action is null or p_action not in ('preview', 'execute', 'records')
    or p_operation is null or p_operation not in ('delete', 'reset')
    or p_target is null or p_target = p_actor
  then
    return '{"error":"forbidden"}';
  end if;

  begin
    perform pg_advisory_xact_lock(5201401);
    perform pg_advisory_xact_lock(hashtextextended('learning-completion:' || p_target::text, 0));
    perform pg_advisory_xact_lock(hashtextextended('assessment-submit:' || p_target::text, 0));
    perform 1 from tc_admin.owners o join public.profiles p using (id) where o.id = p_actor and p.role = 'admin' for share of o, p;
    if not found then
      return '{"error":"forbidden"}';
    end if;

    select s.email, s.generation into address, generation_id
    from tc_admin.synthetic s
    join public.profiles p on p.id = s.account
    join auth.users u on u.id = p.id
    where s.account = p_target
      and p.role = 'tester'
      and lower(s.email) = lower(u.email)
      and u.email_confirmed_at is not null
      and u.deleted_at is null
      and u.invited_at is null
      and not coalesce(u.is_sso_user, false)
      and not exists (select from tc_admin.owners where id = p_target)
      and not exists (select from auth.identities where user_id = p_target and provider like 'sso:%')
    for update of s, p, u;

    if not found then
      outcome := 'protected';
    else
      delete from tc_admin.qa_deletions where target = p_target and expires_at <= clock_timestamp() returning * into job;
      if found then
        insert into tc_admin.events (actor, target, action, outcome, record_counts)
        values (job.actor, p_target, 'qa-execute-delete', 'expired', job.snapshot->'audit_counts');
      end if;

      if exists (select from tc_admin.qa_deletions where target = p_target) then
        return '{"error":"busy"}';
      end if;

      delete from tc_admin.qa_previews where expires_at <= clock_timestamp();
      current_state := tc_admin.qa_state(p_target, removing, false) || jsonb_build_object('generation', generation_id);
      counts := (current_state->'counts') || jsonb_build_object(
        'completed_lessons',
        (select count(*) from public.lesson_progress where user_id = p_target and status = 'completed')
      );
      current_state := current_state || jsonb_build_object('audit_counts', counts);

      if p_action = 'records' then
        return jsonb_build_object(
          'counts', counts,
          'lessons', coalesce((
            select jsonb_agg(jsonb_build_object('title', l.title_en, 'ar', l.title_ar, 'status', lp.status))
            from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
            where lp.user_id = p_target
          ), '[]'),
          'attempts', coalesce((
            select jsonb_agg(jsonb_build_object('id', a.id, 'version', a.version, 'score', a.earned, 'total', a.total, 'pending', a.pending))
            from public.assessment_attempts a where a.user_id = p_target
          ), '[]')
        );
      end if;

      if current_state->>'blocked' is not null then
        outcome := current_state->>'blocked';
      elsif p_action = 'preview' then
        insert into tc_admin.qa_previews (actor, target, operation, snapshot)
        values (p_actor, p_target, p_operation, current_state)
        returning ticket into nonce;
        answer := jsonb_build_object('ticket', nonce, 'counts', counts, 'email', address);
      else
        delete from tc_admin.qa_previews
        where ticket = p_ticket and actor = p_actor and target = p_target and operation = p_operation
          and expires_at > clock_timestamp()
        returning qa_previews.snapshot into previous;

        if previous is distinct from current_state or p_confirmation is distinct from upper(p_operation) then
          outcome := 'stale';
        else
          delete from tc_admin.qa_previews where target = p_target;
          if removing then
            insert into tc_admin.qa_deletions (target, actor, ticket, snapshot)
            values (p_target, p_actor, p_ticket, current_state);
            answer := '{"reserved":true}';
          else
            perform tc_admin.qa_clear(p_target);
            update tc_admin.synthetic set generation = gen_random_uuid() where account = p_target;
            answer := '{"ok":true}';
          end if;
        end if;
      end if;
    end if;
  exception when others then
    outcome := 'rollback';
  end;

  insert into tc_admin.events (actor, target, action, outcome, record_counts)
  values (
    p_actor,
    p_target,
    case when answer ? 'reserved' then 'qa-reserved' else 'qa-' || p_action || '-' || p_operation end,
    outcome,
    counts
  );

  return case when outcome = 'ok' then answer else jsonb_build_object('error', outcome) end;
end $$;

revoke all on function tc_admin.qa_lookup(uuid, text, uuid) from public, anon, authenticated, service_role;
revoke all on function tc_admin.designate_synthetic(uuid, text), tc_admin.qa_state(uuid, boolean, boolean),
  tc_admin.qa_before_delete(), public.qa_accounts(uuid, text, uuid, text, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.qa_accounts(uuid, text, uuid, text, uuid, text) to service_role;

notify pgrst, 'reload schema';
commit;
