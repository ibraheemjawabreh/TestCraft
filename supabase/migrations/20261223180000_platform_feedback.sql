-- Phase 6.2: Platform Feedback & Issue Reporting (additive only; separate from educational bug_reports).
-- Prepared for review; do not modify existing learning, assessment, XP, or QA account records.
begin;

create table public.platform_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (
    category in ('technical_issue', 'content_error', 'assessment_issue', 'feature_suggestion', 'general_feedback')
  ),
  subject text not null check (char_length(trim(subject)) between 4 and 160),
  description text not null check (char_length(trim(description)) between 10 and 4000),
  steps_to_reproduce text check (steps_to_reproduce is null or char_length(steps_to_reproduce) <= 3000),
  page_reference text check (page_reference is null or char_length(page_reference) <= 240),
  status text not null default 'submitted' check (
    status in ('submitted', 'in_review', 'in_progress', 'resolved', 'closed')
  ),
  priority text not null default 'medium' check (
    priority in ('low', 'medium', 'high', 'critical')
  ),
  public_response text check (public_response is null or char_length(public_response) <= 3000),
  public_responded_at timestamptz,
  public_responded_by uuid references public.profiles(id) on delete set null,
  context jsonb not null default '{}'::jsonb,
  request_id uuid not null,
  content_fingerprint text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, request_id)
);

create index platform_feedback_user_created on public.platform_feedback (user_id, created_at desc);
create index platform_feedback_status_priority_created on public.platform_feedback (status, priority, created_at desc);
create index platform_feedback_category_created on public.platform_feedback (category, created_at desc);
create index platform_feedback_dedup on public.platform_feedback (user_id, content_fingerprint, created_at desc);

create table public.platform_feedback_notes (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.platform_feedback(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  note text not null check (char_length(trim(note)) between 1 and 3000),
  created_at timestamptz not null default clock_timestamp()
);

create index platform_feedback_notes_feedback on public.platform_feedback_notes (feedback_id, created_at desc);

create table public.platform_feedback_events (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.platform_feedback(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (
    event_type in ('submitted', 'status_changed', 'priority_changed', 'public_response_updated', 'internal_note_added')
  ),
  from_value text,
  to_value text,
  created_at timestamptz not null default clock_timestamp()
);

create index platform_feedback_events_feedback on public.platform_feedback_events (feedback_id, created_at desc);

-- Defense in depth: RLS + explicit column grants keep priority, fingerprints, internal notes,
-- and admin audit history inaccessible to learners.
alter table public.platform_feedback enable row level security;
alter table public.platform_feedback_notes enable row level security;
alter table public.platform_feedback_events enable row level security;

-- Admin access goes through the server-only workspace RPC. No client
-- policies on notes or events, including for signed-in administrators.
create policy platform_feedback_select_own on public.platform_feedback
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.platform_feedback, public.platform_feedback_notes, public.platform_feedback_events
  from public, anon, authenticated;

grant all on public.platform_feedback, public.platform_feedback_notes, public.platform_feedback_events
  to service_role;

grant select (
  id, user_id, category, subject, description, steps_to_reproduce,
  page_reference, status, public_response, public_responded_at, context, created_at, updated_at
) on public.platform_feedback to authenticated;

create or replace function public.submit_platform_feedback(
  p_request_id uuid,
  p_category text,
  p_subject text,
  p_description text,
  p_steps text default null,
  p_page_reference text default null,
  p_context jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  clean_subject text := trim(coalesce(p_subject, ''));
  clean_description text := trim(coalesce(p_description, ''));
  clean_steps text := nullif(trim(coalesce(p_steps, '')), '');
  clean_page text := nullif(trim(regexp_replace(regexp_replace(coalesce(p_page_reference, ''), '[?#].*$', ''), '^https?://[^/]*', '', 'i')), '');
  clean_context jsonb := '{}'::jsonb;
  fp text;
  existing_row record;
  recent_hour int;
  recent_day int;
  inserted_row record;
  ctx_path text;
  ctx_locale text;
  ctx_version text;
  ctx_browser text;
begin
  if actor is null or not exists (select 1 from public.profiles where id = actor) then
    return jsonb_build_object('error', 'unauthorized');
  end if;

  if clean_subject ~ '^[[:space:]]*$' or clean_description ~ '^[[:space:]]*$' then
    return jsonb_build_object('error', 'invalid_input');
  end if;

  if p_request_id is null then
    return jsonb_build_object('error', 'invalid_input');
  end if;

  if p_category is null or p_category not in (
    'technical_issue', 'content_error', 'assessment_issue', 'feature_suggestion', 'general_feedback'
  ) then
    return jsonb_build_object('error', 'invalid_input');
  end if;

  if char_length(clean_subject) < 4 or char_length(clean_subject) > 160
     or char_length(clean_description) < 10 or char_length(clean_description) > 4000
     or (clean_steps is not null and char_length(clean_steps) > 3000)
     or (clean_page is not null and char_length(clean_page) > 240) then
    return jsonb_build_object('error', 'invalid_input');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('platform-feedback:' || actor::text, 0));

  select id, status, created_at into existing_row
  from public.platform_feedback
  where user_id = actor and request_id = p_request_id;

  if found then
    return jsonb_build_object(
      'ok', true,
      'id', existing_row.id,
      'status', existing_row.status,
      'created_at', existing_row.created_at,
      'deduplicated', true
    );
  end if;

  fp := md5(p_category || '|' || lower(clean_subject) || '|' || lower(clean_description));

  if exists (
    select 1 from public.platform_feedback
    where user_id = actor
      and content_fingerprint = fp
      and created_at > clock_timestamp() - interval '10 minutes'
  ) then
    return jsonb_build_object('error', 'duplicate');
  end if;

  select count(*) into recent_hour
  from public.platform_feedback
  where user_id = actor and created_at > clock_timestamp() - interval '1 hour';

  if recent_hour >= 5 then
    return jsonb_build_object('error', 'rate_limited');
  end if;

  select count(*) into recent_day
  from public.platform_feedback
  where user_id = actor and created_at > clock_timestamp() - interval '24 hours';

  if recent_day >= 20 then
    return jsonb_build_object('error', 'rate_limited');
  end if;

  if p_context is not null and jsonb_typeof(p_context) = 'object' then
    ctx_path := left(nullif(trim(split_part(split_part(coalesce(p_context->>'page_path', ''), '?', 1), '#', 1)), ''), 240);
    ctx_locale := case when (p_context->>'locale') in ('en', 'ar') then p_context->>'locale' else null end;
    ctx_version := left(nullif(trim(coalesce(p_context->>'app_version', '')), ''), 32);
    ctx_browser := left(nullif(trim(coalesce(p_context->>'browser', '')), ''), 80);

    if ctx_path ~ '^/[^/]' then clean_context := clean_context || jsonb_build_object('page_path', ctx_path); end if;
    if ctx_locale is not null then clean_context := clean_context || jsonb_build_object('locale', ctx_locale); end if;
    if ctx_version ~ '^[0-9]+[.][0-9]+[.][0-9]+[-+a-zA-Z0-9.]*$' then clean_context := clean_context || jsonb_build_object('app_version', ctx_version); end if;
    if ctx_browser ~ '^(Browser|(Edge|Opera|Firefox|Chrome|Safari) [0-9]{1,5})( · (Android|iOS|Windows|macOS|Linux))?$' then clean_context := clean_context || jsonb_build_object('browser', ctx_browser); end if;
  end if;

  insert into public.platform_feedback (
    user_id, category, subject, description, steps_to_reproduce, page_reference,
    status, priority, context, request_id, content_fingerprint
  )
  values (
    actor, p_category, clean_subject, clean_description, clean_steps, clean_page,
    'submitted', 'medium', clean_context, p_request_id, fp
  )
  returning id, status, created_at into inserted_row;

  insert into public.platform_feedback_events (feedback_id, actor_id, event_type, to_value)
  values (inserted_row.id, actor, 'submitted', 'submitted');

  return jsonb_build_object(
    'ok', true,
    'id', inserted_row.id,
    'status', inserted_row.status,
    'created_at', inserted_row.created_at
  );
end $$;

create or replace function public.admin_feedback_workspace(
  p_actor uuid,
  p_action text,
  p_body jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  summary_data jsonb;
  target_id uuid;
  needle text := lower(trim(coalesce(p_body->>'q', '')));
  f_category text := nullif(trim(coalesce(p_body->>'category', '')), '');
  f_status text := nullif(trim(coalesce(p_body->>'status', '')), '');
  f_priority text := nullif(trim(coalesce(p_body->>'priority', '')), '');
  f_date_from date;
  f_date_to date;
  skip_rows int := greatest(0, least(1000000, coalesce((p_body->>'page')::int, 0))) * 20;
  current_row public.platform_feedback;
  next_status text;
  next_priority text;
  next_response text;
  has_response_field boolean;
  new_note text;
  item_username text := null;
  notes_json jsonb;
  events_json jsonb;
  item_json jsonb;
begin
  if p_actor is null or not exists (
    select 1 from public.profiles where id = p_actor and role = 'admin'
  ) then
    return '{"error":"forbidden"}'::jsonb;
  end if;

  if p_action in ('summary', 'list') then
  select jsonb_build_object(
    'total', count(*),
    'unresolved', count(*) filter (where status in ('submitted', 'in_review', 'in_progress')),
    'submitted', count(*) filter (where status = 'submitted'),
    'in_review', count(*) filter (where status = 'in_review'),
    'in_progress', count(*) filter (where status = 'in_progress'),
    'resolved', count(*) filter (where status = 'resolved'),
    'closed', count(*) filter (where status = 'closed')
  )
  into summary_data
  from public.platform_feedback;

  if p_action = 'summary' then
    return summary_data;
  end if;

  if p_action = 'list' then
    begin
      f_date_from := nullif(trim(coalesce(p_body->>'date_from', '')), '')::date;
      f_date_to := nullif(trim(coalesce(p_body->>'date_to', '')), '')::date;
    exception when others then
      return '{"error":"invalid_date"}'::jsonb;
    end;

    return jsonb_build_object(
      'summary', summary_data,
      'rows', coalesce((
        select jsonb_agg(r) from (
          select
            f.id,
            f.user_id,
            coalesce(p.username, f.user_id::text) as username,
            f.category,
            f.subject,
            f.page_reference,
            f.status,
            f.priority,
            (f.public_response is not null and char_length(trim(f.public_response)) > 0) as has_public_response,
            (select count(*)::int from public.platform_feedback_notes n where n.feedback_id = f.id) as notes_count,
            f.created_at,
            f.updated_at
          from public.platform_feedback f
          left join public.profiles p on p.id = f.user_id
          where (
            needle = ''
            or strpos(lower(f.subject), needle) > 0
            or strpos(lower(f.description), needle) > 0
            or strpos(lower(coalesce(f.page_reference, '')), needle) > 0
            or strpos(lower(coalesce(p.username, '')), needle) > 0
          )
            and (f_category is null or f_category = 'all' or f.category = f_category)
            and (
              f_status is null
              or f_status = 'all'
              or (f_status = 'unresolved' and f.status in ('submitted', 'in_review', 'in_progress'))
              or f.status = f_status
            )
            and (f_priority is null or f_priority = 'all' or f.priority = f_priority)
            and (f_date_from is null or (f.created_at at time zone 'UTC')::date >= f_date_from)
            and (f_date_to is null or (f.created_at at time zone 'UTC')::date <= f_date_to)
          order by
            case f.status when 'submitted' then 0 when 'in_review' then 1 when 'in_progress' then 2 when 'resolved' then 3 else 4 end,
            case f.priority when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
            f.created_at desc, f.id
          offset skip_rows limit 21
        ) r
      ), '[]'::jsonb)
    );
  end if;

  end if;

  begin
    target_id := (p_body->>'id')::uuid;
  exception when others then
    return '{"error":"invalid_id"}'::jsonb;
  end;

  if target_id is null then
    return '{"error":"invalid_id"}'::jsonb;
  end if;

  if p_action = 'update' then
    select * into current_row from public.platform_feedback where id = target_id for update;
    if not found then
      return '{"error":"not_found"}'::jsonb;
    end if;

    next_status := coalesce(nullif(trim(coalesce(p_body->>'status', '')), ''), current_row.status);
    next_priority := coalesce(nullif(trim(coalesce(p_body->>'priority', '')), ''), current_row.priority);

    if next_status not in ('submitted', 'in_review', 'in_progress', 'resolved', 'closed')
       or next_priority not in ('low', 'medium', 'high', 'critical') then
      return '{"error":"invalid_input"}'::jsonb;
    end if;

    has_response_field := p_body ? 'public_response';
    if has_response_field then
      next_response := nullif(trim(coalesce(p_body->>'public_response', '')), '');
      if next_response is not null and char_length(next_response) > 3000 then
        return '{"error":"invalid_input"}'::jsonb;
      end if;
    else
      next_response := current_row.public_response;
    end if;

    new_note := nullif(trim(coalesce(p_body->>'internal_note', '')), '');
    if new_note is not null and char_length(new_note) > 3000 then
      return '{"error":"invalid_input"}'::jsonb;
    end if;

    if next_status is distinct from current_row.status then
      insert into public.platform_feedback_events (feedback_id, actor_id, event_type, from_value, to_value)
      values (target_id, p_actor, 'status_changed', current_row.status, next_status);
    end if;

    if next_priority is distinct from current_row.priority then
      insert into public.platform_feedback_events (feedback_id, actor_id, event_type, from_value, to_value)
      values (target_id, p_actor, 'priority_changed', current_row.priority, next_priority);
    end if;

    if has_response_field and next_response is distinct from current_row.public_response then
      insert into public.platform_feedback_events (feedback_id, actor_id, event_type, from_value, to_value)
      values (
        target_id,
        p_actor,
        'public_response_updated',
        case when current_row.public_response is null then 'empty' else 'set' end,
        case when next_response is null then 'cleared' else 'updated' end
      );
    end if;

    if new_note is not null then
      insert into public.platform_feedback_notes (feedback_id, author_id, note)
      values (target_id, p_actor, new_note);

      insert into public.platform_feedback_events (feedback_id, actor_id, event_type, to_value)
      values (target_id, p_actor, 'internal_note_added', 'added');
    end if;

    update public.platform_feedback
    set
      status = next_status,
      priority = next_priority,
      public_response = next_response,
      public_responded_at = case
        when has_response_field and next_response is distinct from current_row.public_response then
          case when next_response is null then null else clock_timestamp() end
        else current_row.public_responded_at
      end,
      public_responded_by = case
        when has_response_field and next_response is distinct from current_row.public_response then
          case when next_response is null then null else p_actor end
        else current_row.public_responded_by
      end,
      updated_at = clock_timestamp()
    where id = target_id;
  elsif p_action <> 'detail' then
    return '{"error":"unknown"}'::jsonb;
  end if;

  select * into current_row from public.platform_feedback where id = target_id;
  if not found then
    return '{"error":"not_found"}'::jsonb;
  end if;

  select username into item_username from public.profiles where id = current_row.user_id;

  item_json := jsonb_build_object(
    'id', current_row.id,
    'user_id', current_row.user_id,
    'username', coalesce(item_username, current_row.user_id::text),
    'category', current_row.category,
    'subject', current_row.subject,
    'description', current_row.description,
    'steps_to_reproduce', current_row.steps_to_reproduce,
    'page_reference', current_row.page_reference,
    'context', current_row.context,
    'status', current_row.status,
    'priority', current_row.priority,
    'public_response', current_row.public_response,
    'public_responded_at', current_row.public_responded_at,
    'created_at', current_row.created_at,
    'updated_at', current_row.updated_at
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'author_id', n.author_id,
    'author_name', coalesce(ap.username, 'Admin'),
    'note', n.note,
    'created_at', n.created_at
  ) order by n.created_at desc, n.id), '[]'::jsonb)
  into notes_json
  from public.platform_feedback_notes n
  left join public.profiles ap on ap.id = n.author_id
  where n.feedback_id = target_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'actor_id', e.actor_id,
    'actor_name', coalesce(ap.username, 'System'),
    'event_type', e.event_type,
    'from_value', e.from_value,
    'to_value', e.to_value,
    'created_at', e.created_at
  ) order by e.created_at desc, e.id), '[]'::jsonb)
  into events_json
  from public.platform_feedback_events e
  left join public.profiles ap on ap.id = e.actor_id
  where e.feedback_id = target_id;

  return jsonb_build_object(
    'ok', true,
    'item', item_json,
    'notes', notes_json,
    'events', events_json
  );
end $$;

revoke all on function public.submit_platform_feedback(uuid, text, text, text, text, text, jsonb)
  from public, anon;
grant execute on function public.submit_platform_feedback(uuid, text, text, text, text, text, jsonb)
  to authenticated;

revoke all on function public.admin_feedback_workspace(uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_feedback_workspace(uuid, text, jsonb)
  to service_role;

notify pgrst, 'reload schema';
commit;
