begin;

create table public.module_assessments (
  id uuid primary key default gen_random_uuid(),
  module_id uuid unique references public.learning_modules(id) on delete set null,
  source_module_id uuid not null unique,
  revision integer not null default 0,
  draft jsonb not null default '{"title":{"en":"Module Assessment","ar":"تقييم الوحدة"},"tasks":[]}',
  published_version integer,
  check (revision >= 0),
  check (module_id is null or module_id=source_module_id)
);
create table public.assessment_versions (
  assessment_id uuid references public.module_assessments(id) on delete restrict,
  version integer not null,
  sheet jsonb not null,
  context jsonb not null,
  coverage text not null,
  approval text,
  published_at timestamptz not null default now(),
  primary key (assessment_id, version)
);
alter table public.module_assessments add foreign key (id, published_version)
  references public.assessment_versions(assessment_id, version);
create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null,
  version integer not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid not null,
  total integer not null check (total > 0),
  earned integer not null check (earned >= 0 and earned <= total),
  pending integer not null check (pending >= 0),
  submitted_at timestamptz not null default clock_timestamp(),
  unique (user_id, request_id),
  foreign key (assessment_id, version) references public.assessment_versions(assessment_id, version)
);
create index assessment_attempt_owner on public.assessment_attempts(user_id, assessment_id, submitted_at desc, id desc);
create index assessment_attempt_by_assessment on public.assessment_attempts(assessment_id, submitted_at desc, id desc);
create index assessment_attempt_throttle on public.assessment_attempts(user_id, submitted_at desc);
create table public.assessment_outcomes (
  attempt_id uuid references public.assessment_attempts(id) on delete cascade,
  task_id uuid,
  answer jsonb,
  max_points integer not null check (max_points between 1 and 100),
  points integer check (points between 0 and max_points),
  manual boolean not null,
  state text not null check (state in ('graded','pending','unanswered')),
  feedback text,
  revision integer not null default 0,
  primary key (attempt_id, task_id),
  check ((state = 'pending') = (points is null)),
  check (state <> 'pending' or manual)
);
create index assessment_outcome_pending on public.assessment_outcomes(attempt_id) where state = 'pending';
create table public.assessment_review_events (
  attempt_id uuid,
  task_id uuid,
  revision integer,
  reviewer uuid references public.profiles(id) on delete set null,
  points integer,
  feedback text not null,
  reviewed_at timestamptz not null default now(),
  primary key (attempt_id, task_id, revision),
  foreign key (attempt_id, task_id) references public.assessment_outcomes(attempt_id,task_id) on delete cascade
);

alter table public.module_assessments enable row level security;
alter table public.assessment_versions enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_outcomes enable row level security;
alter table public.assessment_review_events enable row level security;
revoke all on public.module_assessments,public.assessment_versions,public.assessment_attempts,
  public.assessment_outcomes,public.assessment_review_events from public,anon,authenticated,service_role;

create function public.assessment_seed_module() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.module_assessments(module_id,source_module_id) values(new.id,new.id)
  on conflict(source_module_id) do update set module_id=excluded.module_id
  where public.module_assessments.module_id is null;
  return new;
end $$;
revoke all on function public.assessment_seed_module() from public,anon,authenticated;
create trigger assessment_seed_module after insert on public.learning_modules
for each row execute function public.assessment_seed_module();
insert into public.module_assessments(module_id,source_module_id) select id,id from public.learning_modules
on conflict(source_module_id) do nothing;

-- Retain every legacy challenge and reward. The module gate depends on lesson completion.
create function public.assessment_module_access(actor uuid, module uuid) returns boolean
language sql stable set search_path='' as $$
  select actor is not null and exists(
    select 1 from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
    where m.id=module and m.is_published and m.archived_at is null and p.is_active and p.archived_at is null
      and not exists(
        select 1 from public.learning_modules prior join public.lessons l on l.module_id=prior.id
        where prior.learning_path_id=m.learning_path_id and prior.is_published and prior.archived_at is null
          and (prior.sort_order,prior.slug)<(m.sort_order,m.slug) and l.archived_at is null
          and (not l.is_published or not exists(
            select 1 from public.lesson_progress lp where lp.lesson_id=l.id and lp.user_id=actor and lp.completed_at is not null
          ))
      )
  )
$$;
revoke all on function public.assessment_module_access(uuid,uuid) from public,anon,authenticated;
create or replace function public.curriculum_can_read_module(p_module uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select public.assessment_module_access(auth.uid(),p_module)
$$;

-- Historical attempts and authorized reviews remain available. Block new student lab activity.
create or replace function public.curriculum_can_enter_lab(p_challenge uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select false
$$;

create function public.assessment_coverage_hash(p_module uuid) returns text
language sql stable set search_path='' as $$
  select md5(coalesce(jsonb_agg(jsonb_build_array(l.id,l.objectives_en,l.objectives_ar,l.is_published) order by l.id)::text,''))
  from public.lessons l where l.module_id=p_module and l.archived_at is null
$$;
revoke all on function public.assessment_coverage_hash(uuid) from public,anon,authenticated;

create function public.assessment_normalize(value text) returns text
language sql immutable set search_path='' as $$
  select trim(regexp_replace(regexp_replace(lower(normalize(coalesce(value,''),NFKC)), '[ـًٌٍَُِّْٰ]', '', 'g'), '[^[:alnum:]ء-ي]+',' ','g'))
$$;
create function public.assessment_similarity(a text,b text) returns boolean
language sql immutable set search_path='' as $$
  with x as (select distinct unnest(string_to_array(a,' ')) as word),
       y as (select distinct unnest(string_to_array(b,' ')) as word)
  select (select count(*) from x)>=4 and (select count(*) from y)>=4
    and (select count(*) from x join y using(word))*4 >= (select count(*) from (select word from x union select word from y) u)*3
$$;
create function public.assessment_duplicates(assessment uuid, tasks jsonb) returns jsonb
language sql stable set search_path='' as $$
  with registry as (
    select a.id aid, a.module_id, q task, a.revision recency
    from public.module_assessments a cross join lateral jsonb_array_elements(a.draft->'tasks') q
    union all
    select a.id, a.module_id, q, v.version-2147483647
    from public.assessment_versions v join public.module_assessments a on a.id=v.assessment_id
    cross join lateral jsonb_array_elements(v.sheet->'tasks') q
  ), candidates as (
    select q task, (q->>'id')::uuid tid, ord from jsonb_array_elements(tasks) with ordinality as t(q,ord)
  ), comparisons as (
    select c.tid task_id,r.aid assessment_id,r.module_id,r.task->>'id' other_id,r.recency,
      r.task->'prompt' prompt,jsonb_build_object('en',m.title_en,'ar',m.title_ar) module_title,
      case
        when (n.ce<>'' and c.task->'prompt'->>'en'=r.task->'prompt'->>'en')
          or (n.ca<>'' and c.task->'prompt'->>'ar'=r.task->'prompt'->>'ar') then 'exact'
        when nullif(n.ce,'')=n.re or nullif(n.ca,'')=n.ra then 'normalized'
        when nullif(public.assessment_normalize(c.task->>'skill'),'')=public.assessment_normalize(r.task->>'skill') and
             nullif(public.assessment_normalize(c.task->>'scenario'),'')=public.assessment_normalize(r.task->>'scenario') then 'skill-scenario'
        when c.task->>'kind' in ('web','api') and c.task->>'kind'=r.task->>'kind' and
             c.task->>'check'=r.task->>'check' then 'practical'
        when public.assessment_similarity(n.ce,n.re) or public.assessment_similarity(n.ca,n.ra) then 'similar'
      end reason
    from candidates c join registry r on r.aid<>assessment
    left join public.learning_modules m on m.id=r.module_id
    cross join lateral (select public.assessment_normalize(c.task->'prompt'->>'en') ce,
      public.assessment_normalize(c.task->'prompt'->>'ar') ca, public.assessment_normalize(r.task->'prompt'->>'en') re,
      public.assessment_normalize(r.task->'prompt'->>'ar') ra) n
  ), matches as (
    select distinct on (task_id,assessment_id,other_id) task_id,assessment_id,module_id,prompt,module_title,reason
    from comparisons where reason is not null order by task_id,assessment_id,other_id,recency desc
  ), local_matches as (
    select a.tid task_id,assessment assessment_id,null::uuid module_id,b.task->'prompt' prompt,null::jsonb module_title,'same-draft' reason
    from candidates a join candidates b on a.ord>b.ord and (
      nullif(public.assessment_normalize(a.task->'prompt'->>'en'),'')=public.assessment_normalize(b.task->'prompt'->>'en') or
      nullif(public.assessment_normalize(a.task->'prompt'->>'ar'),'')=public.assessment_normalize(b.task->'prompt'->>'ar'))
  )
  select coalesce(jsonb_agg(to_jsonb(found) order by task_id,assessment_id,prompt::text),'[]'::jsonb)
  from (select * from matches where reason is not null union all select * from local_matches) found
$$;
revoke all on function public.assessment_normalize(text), public.assessment_similarity(text,text),
  public.assessment_duplicates(uuid,jsonb) from public,anon,authenticated;

-- Only the Next.js service client can call this function. Actor comes from verified Auth,
-- never from a browser request body. All task keys remain in the private tables.
create function public.assessment_studio(p_actor uuid,p_action text,p_id uuid default null,p_body jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor_role text; a public.module_assessments; v public.assessment_versions; attempt public.assessment_attempts;
  outcome public.assessment_outcomes; context jsonb; coverage text; warnings jsonb; output jsonb;
  q jsonb; result jsonb; history jsonb; next_version integer; offset_rows integer;
  review_task uuid; review_points integer; reason text; feedback_text text;
begin
  select role into actor_role from public.profiles where id=p_actor;
  if actor_role is distinct from 'tester' and actor_role is distinct from 'admin' then return '{"error":"forbidden"}'; end if;
  if p_action in ('manage','preview','save','queue','review','admin_result','coverage') and actor_role<>'admin' then return '{"error":"forbidden"}'; end if;
  if p_action in ('overview','load','grading','retry','submit','result') and actor_role<>'tester' then return '{"error":"forbidden"}'; end if;
  offset_rows:=least(20000,greatest(0,coalesce((p_body->>'offset')::integer,0)));
  if p_action='coverage' then
    return coalesce((select jsonb_agg(a1.module_id) from public.module_assessments a1
      join public.assessment_versions av on av.assessment_id=a1.id and av.version=a1.published_version
      where a1.module_id is not null and av.coverage<>public.assessment_coverage_hash(a1.module_id)),'[]');
  end if;
  if p_action='overview' then
    return coalesce((select jsonb_agg(to_jsonb(items) order by path_order,module_order,module_id) from (
      select m.id module_id,p.id path_id,p.sort_order path_order,m.sort_order module_order,
        jsonb_build_object('en',m.title_en,'ar',m.title_ar) module,
        jsonb_build_object('en',p.title_en,'ar',p.title_ar) path,
        published.version, published.sheet->'title' title,coalesce(jsonb_array_length(published.sheet->'tasks'),0) tasks,
        published.version is not null and public.assessment_module_access(p_actor,m.id) available,
        stats.attempts,stats.pending,stats.best,latest.result latest
      from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
      join public.module_assessments a1 on a1.module_id=m.id
      left join public.assessment_versions published on published.assessment_id=a1.id and published.version=a1.published_version
      cross join lateral (
        select count(*) attempts, coalesce(sum(t.pending),0) pending,
          max(round(100.0*t.earned/t.total)) filter(where t.pending=0) best
        from public.assessment_attempts t where t.assessment_id=a1.id and t.user_id=p_actor
      ) stats
      left join lateral (
        select to_jsonb(t)-'user_id'-'request_id' result from public.assessment_attempts t
        where t.assessment_id=a1.id and t.user_id=p_actor order by t.submitted_at desc,t.id desc limit 1
      ) latest on true
      where m.is_published and m.archived_at is null and p.is_active and p.archived_at is null
    ) items),'[]');
  end if;

  if p_action in ('result','admin_result') then
    select * into attempt from public.assessment_attempts t where t.id=p_id and (p_action='admin_result' or t.user_id=p_actor);
    if not found then return '{"error":"not-found"}'; end if;
    select * into v from public.assessment_versions av where av.assessment_id=attempt.assessment_id and av.version=attempt.version;
    select coalesce(jsonb_agg(to_jsonb(o)),'[]') into output from public.assessment_outcomes o where o.attempt_id=attempt.id;
    select a1.module_id into p_id from public.module_assessments a1 where a1.id=attempt.assessment_id;
    return jsonb_build_object('attempt',to_jsonb(attempt)-'user_id'-'request_id','sheet',v.sheet,'outcomes',output,
      'module',p_id,'context',v.context,'reviews',case when p_action='admin_result' then (
        select coalesce(jsonb_agg(to_jsonb(r) order by reviewed_at),'[]') from public.assessment_review_events r where r.attempt_id=attempt.id
      ) else '[]'::jsonb end);
  end if;

  if p_action='queue' then
    return coalesce((select jsonb_agg(to_jsonb(page) order by submitted_at desc,attempt_id desc,task_id) from (
      select * from (
        select o.*,t.submitted_at,t.version,t.assessment_id,p.username student,v1.context,v1.sheet->'title' title,
          (select q1 from jsonb_array_elements(v1.sheet->'tasks') q1 where (q1->>'id')::uuid=o.task_id) task,
          row_number() over(partition by t.user_id,t.assessment_id,o.task_id order by t.submitted_at desc,t.id desc) priority
        from public.assessment_outcomes o join public.assessment_attempts t on t.id=o.attempt_id
        join public.assessment_versions v1 on v1.assessment_id=t.assessment_id and v1.version=t.version
        join public.profiles p on p.id=t.user_id
        where o.manual and o.state<>'unanswered' and (coalesce((p_body->>'all')::boolean,false) or o.state='pending')
      ) ranked where coalesce((p_body->>'all')::boolean,false) or priority=1
      order by submitted_at desc,attempt_id desc,task_id offset offset_rows limit 21
    ) page),'[]');
  end if;

  if p_action='review' then
    select * into attempt from public.assessment_attempts t where t.id=p_id for update;
    if not found then return '{"error":"not-found"}'; end if;
    review_task:=(p_body->>'task')::uuid;
    select * into outcome from public.assessment_outcomes o where o.attempt_id=p_id and o.task_id=review_task;
    if not found or not outcome.manual or outcome.state='unanswered' then return '{"error":"not-found"}'; end if;
    if outcome.revision is distinct from (p_body->>'revision')::integer then return '{"error":"conflict"}'; end if;
    review_points:=(p_body->>'points')::integer;
    feedback_text:=trim(coalesce(p_body->>'feedback',''));
    if (review_points is null and outcome.state='pending') or (review_points is not null and (review_points<0 or review_points>outcome.max_points))
      or length(feedback_text) not between 1 and 4000 then return '{"error":"invalid-review"}'; end if;
    update public.assessment_outcomes o set points=review_points, feedback=case when review_points is null then null else feedback_text end,
      state=case when review_points is null then 'pending' else 'graded' end,revision=o.revision+1
      where o.attempt_id=p_id and o.task_id=review_task;
    insert into public.assessment_review_events(attempt_id,task_id,revision,reviewer,points,feedback)
      values(p_id,review_task,outcome.revision+1,p_actor,review_points,feedback_text);
    update public.assessment_attempts t set earned=t.earned-coalesce(outcome.points,0)+coalesce(review_points,0),
      pending=t.pending-(outcome.state='pending')::integer+(review_points is null)::integer where t.id=p_id;
    return '{"ok":true}';
  end if;

  select * into a from public.module_assessments a1 where a1.module_id=p_id;
  if not found then return '{"error":"not-found"}'; end if;
  if p_action in ('retry','submit') then
    if p_action='submit' then perform pg_advisory_xact_lock(hashtextextended('assessment-submit:'||p_actor::text,0)); end if;
    select * into attempt from public.assessment_attempts t where t.user_id=p_actor and t.request_id=(p_body->>'request')::uuid;
    if found then
      if attempt.assessment_id<>a.id or attempt.version<>(p_body->>'version')::integer then return '{"error":"conflict"}'; end if;
      return jsonb_build_object('id',attempt.id);
    end if;
    if p_action='retry' then return '{}'; end if;
    select * into a from public.module_assessments a1 where a1.id=a.id for share;
  end if;
  select jsonb_build_object('module',jsonb_build_object('en',m.title_en,'ar',m.title_ar),
      'path',jsonb_build_object('en',p.title_en,'ar',p.title_ar), 'path_id',p.id)
  into context from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id where m.id=p_id;
  select * into v from public.assessment_versions av where av.assessment_id=a.id and av.version=a.published_version;

  if p_action in ('manage','preview','save') then
    coverage:=public.assessment_coverage_hash(p_id);
    if p_action='manage' then
      select coalesce(jsonb_agg(to_jsonb(rows) order by submitted_at desc,id desc),'[]') into history from (
        select t.id,t.version,t.submitted_at,t.total,t.earned,t.pending,p.username student
        from public.assessment_attempts t join public.profiles p on p.id=t.user_id where t.assessment_id=a.id
        order by t.submitted_at desc,t.id desc offset offset_rows limit 21
      ) rows;
      select coalesce(jsonb_agg(to_jsonb(metrics)),'[]') into output from (
        select o.task_id,count(*) attempts, count(*) filter(where o.state='pending') pending,
          count(*) filter(where o.points<o.max_points) incorrect
        from public.assessment_attempts t join public.assessment_outcomes o on o.attempt_id=t.id
        where t.assessment_id=a.id and t.version=a.published_version group by o.task_id
      ) metrics;
      return jsonb_build_object('draft',a.draft,'revision',a.revision,'version',a.published_version,'context',context,
        'changed',v.coverage is not null and v.coverage<>coverage,'coverage',coverage,'history',history,'metrics',output,
        'attempts',(select count(*) from public.assessment_attempts t where t.assessment_id=a.id),
        'lessons',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'en',l.title_en,'ar',l.title_ar,
          'objectives_en',l.objectives_en,'objectives_ar',l.objectives_ar) order by l.sort_order,l.slug),'[]')
          from public.lessons l where l.module_id=p_id and l.archived_at is null));
    end if;
    if p_action='save' then
      perform pg_advisory_xact_lock(hashtextextended('assessment-question-registry',0));
      select * into a from public.module_assessments a1 where a1.id=a.id for update;
      if a.revision is distinct from (p_body->>'revision')::integer then return '{"error":"conflict"}'; end if;
    end if;
    warnings:=public.assessment_duplicates(a.id,p_body->'draft'->'tasks');
    if p_action='preview' then return jsonb_build_object('warnings',warnings,'token',md5(warnings::text||(p_body->'draft'->'tasks')::text)); end if;
    if coalesce((p_body->>'publish')::boolean,false) then
      if jsonb_array_length(p_body->'draft'->'tasks')=0 then return '{"error":"empty"}'; end if;
      if p_body->>'coverage' is distinct from coverage then return '{"error":"coverage-changed"}'; end if;
      reason:=nullif(trim(p_body->>'approval'),'');
      if jsonb_array_length(warnings)>0 and (reason is null or p_body->>'token' is distinct from md5(warnings::text||(p_body->'draft'->'tasks')::text)) then
        return jsonb_build_object('error','duplicates','warnings',warnings,'token',md5(warnings::text||(p_body->'draft'->'tasks')::text));
      end if;
      next_version:=coalesce(a.published_version,0)+1;
      insert into public.assessment_versions(assessment_id,version,sheet,context,coverage,approval)
        values(a.id,next_version,p_body->'draft',context,coverage,reason);
    end if;
    update public.module_assessments set revision=revision+1,draft=p_body->'draft',published_version=coalesce(next_version,published_version)
    where id=a.id returning revision,published_version into a.revision,a.published_version;
    return jsonb_build_object('revision',a.revision,'version',a.published_version,'warnings',warnings,'token',md5(warnings::text||(p_body->'draft'->'tasks')::text));
  end if;

  if p_action in ('load','grading','submit') then
    if v.version is null or not public.assessment_module_access(p_actor,p_id) then return '{"error":"not-found"}'; end if;
    if p_action='grading' then return jsonb_build_object('version',v.version,'sheet',v.sheet); end if;
    if p_action='load' then
      select coalesce(jsonb_agg(to_jsonb(h)-'user_id'-'request_id' order by submitted_at desc,id desc),'[]') into history
      from (select * from public.assessment_attempts t where t.assessment_id=a.id and t.user_id=p_actor
        order by t.submitted_at desc,t.id desc offset offset_rows limit 21) h;
      return jsonb_build_object('version',v.version,'sheet',v.sheet,'context',context,'history',history);
    end if;
    if v.version is distinct from (p_body->>'version')::integer then return '{"error":"conflict"}'; end if;
    if (select count(*) from public.assessment_attempts t where t.user_id=p_actor and t.submitted_at>now()-interval '1 minute')>=12 then
      return '{"error":"rate-limit"}';
    end if;
    if jsonb_array_length(p_body->'outcomes') is distinct from jsonb_array_length(v.sheet->'tasks') then return '{"error":"invalid-outcomes"}'; end if;
    insert into public.assessment_attempts(assessment_id,version,user_id,request_id,total,earned,pending)
      values(a.id,v.version,p_actor,(p_body->>'request')::uuid,
        (select sum((q1->>'points')::integer) from jsonb_array_elements(v.sheet->'tasks') q1),0,0) returning * into attempt;
    for q in select * from jsonb_array_elements(v.sheet->'tasks') loop
      select o into strict result from jsonb_array_elements(p_body->'outcomes') o where o->>'task'=q->>'id';
      insert into public.assessment_outcomes(attempt_id,task_id,answer,max_points,points,manual,state)
        values(attempt.id,(q->>'id')::uuid,result->'answer',(q->>'points')::integer,(result->>'points')::integer,
          (q->>'manual')::boolean,result->>'state');
    end loop;
    update public.assessment_attempts t set
      earned=(select coalesce(sum(o.points),0) from public.assessment_outcomes o where o.attempt_id=attempt.id),
      pending=(select count(*) from public.assessment_outcomes o where o.attempt_id=attempt.id and o.state='pending')
      where t.id=attempt.id;
    return jsonb_build_object('id',attempt.id);
  end if;
  return '{"error":"bad-operation"}';
end $$;
revoke all on function public.assessment_studio(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.assessment_studio(uuid,text,uuid,jsonb) to service_role;

-- Include availability in the existing lesson and Academy RPCs to avoid extra round trips.
create or replace function public.curriculum_path_status(p_path uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'allowed',public.curriculum_can_read_module(m.id),
 'assessment',exists(select 1 from public.module_assessments a where a.module_id=m.id and a.published_version is not null),
 'ready',exists(select 1 from public.lessons l where l.module_id=m.id and l.archived_at is null) and not exists(
 select 1 from public.lessons l where l.module_id=m.id and l.archived_at is null and (not l.is_published or not exists(
 select 1 from public.lesson_progress lp where lp.lesson_id=l.id and lp.user_id=auth.uid() and lp.completed_at is not null)))) order by m.sort_order,m.slug),'[]')
 from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
 where auth.uid() is not null and p.id=p_path and p.is_active and p.archived_at is null and m.is_published and m.archived_at is null
$$;

create or replace function public.curriculum_lesson_navigation(p_lesson uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare current_l public.lessons; result jsonb;
begin
 if not public.curriculum_can_read_lesson(p_lesson) then raise exception 'Lesson unavailable'; end if;
 select * into current_l from public.lessons where id=p_lesson and archived_at is null;
 if not found then raise exception 'Lesson unavailable'; end if;
 with ordered as (select l.id,l.title_en,l.title_ar,l.module_id,m.title_en module_title_en,m.title_ar module_title_ar,
 row_number() over(order by m.sort_order,m.slug,l.sort_order,l.slug) n
 from public.lessons l join public.learning_modules m on m.id=l.module_id
 where l.learning_path_id=current_l.learning_path_id and l.is_published and l.archived_at is null and m.is_published and m.archived_at is null),
 position as (select n from ordered where id=p_lesson)
 select jsonb_build_object('previous',(select to_jsonb(o)-'n' from ordered o,position x where o.n=x.n-1),
 'next',(select (to_jsonb(o)-'n')||jsonb_build_object('available',public.curriculum_can_read_lesson(o.id)) from ordered o,position x where o.n=x.n+1),
 'completed',(select count(*) from ordered o join public.lesson_progress lp on lp.lesson_id=o.id and lp.user_id=auth.uid() and lp.completed_at is not null),
 'total',(select count(*) from ordered),'position',(select n from position),
 'assessment',exists(select 1 from public.module_assessments a where a.module_id=current_l.module_id and a.published_version is not null)
 and not exists(select 1 from ordered o,position x where o.n=x.n+1 and o.module_id=current_l.module_id)) into result;
 return result;
end $$;

notify pgrst,'reload schema';
commit;

