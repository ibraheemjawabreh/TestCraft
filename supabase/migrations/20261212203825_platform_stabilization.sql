begin;

-- Phase 5.1: published learning milestones; preserve all historical rewards, attempts and versions.
create schema if not exists testcraft_learning_private;
revoke all on schema testcraft_learning_private from public,anon,authenticated,service_role;

alter table public.badges
 add column if not exists name text, add column if not exists name_ar text,
 add column if not exists description text, add column if not exists description_ar text,
 add column if not exists icon_url text, add column if not exists archived boolean not null default false,
 add column if not exists rule text, add column if not exists target integer, add column if not exists path_slug text;
alter table public.badges enable row level security;
revoke insert,update,delete on public.badges,public.user_badges from anon,authenticated;
grant select on public.badges to authenticated;
create policy learning_badge_definitions on public.badges for select to authenticated using(true);
update public.badges set archived=true where rule is null and badge_key is distinct from 'first_lesson_completed';
insert into public.badges(badge_key,name,name_ar,description,description_ar,rule,target,path_slug,archived) values
 ('first_lesson_completed','First Step','الخطوة الأولى','Complete your first published lesson.','أكمل أول درس منشور.','lessons',1,null,false),
 ('ten_lessons','Dedicated Learner','متعلّم مثابر','Complete 10 distinct published lessons.','أكمل 10 دروس منشورة مختلفة.','lessons',10,null,false),
 ('module_master','Module Master','إتقان الوحدة','Complete every required published lesson in one module.','أكمل جميع الدروس المنشورة المطلوبة في وحدة واحدة.','module',1,null,false),
 ('assessment_ready','Assessment Ready','أول تقييم','Submit your first valid module assessment. A passing score is not required.','أرسل أول تقييم وحدة صالح. لا تشترط درجة نجاح.','assessment',1,null,false),
 ('high_achiever','High Achiever','أداء متميّز','Earn at least 90% on a finalized assessment, with no pending review.','احصل على 90٪ على الأقل في تقييم نهائي دون مراجعات معلّقة.','score',90,null,false),
 ('perfect_score','Perfect Score','الدرجة الكاملة','Earn 100% on a finalized assessment, with no pending review.','احصل على 100٪ في تقييم نهائي دون مراجعات معلّقة.','score',100,null,false),
 ('qa_foundations_graduate','QA Foundations Graduate','إكمال أساسيات ضمان الجودة','Complete all published lessons in QA Foundations. This is a learning milestone, not certification.','أكمل جميع دروس أساسيات ضمان الجودة المنشورة. هذا إنجاز تعلّم وليس شهادة مهنية.','path',1,'qa-foundations',false),
 ('web_testing_graduate','Web Testing Graduate','إكمال اختبار الويب','Complete all published lessons in Web Application Testing.','أكمل جميع دروس اختبار تطبيقات الويب المنشورة.','path',1,'web-application-testing',false),
 ('api_testing_graduate','API Testing Graduate','إكمال اختبار API','Complete all published lessons in API Testing.','أكمل جميع دروس اختبار API المنشورة.','path',1,'api-testing',false),
 ('testcraft_explorer','TestCraft Explorer','مستكشف TestCraft','Complete all published lessons across the three MVP paths.','أكمل جميع الدروس المنشورة في مسارات المنصة الثلاثة.','explorer',3,null,false)
on conflict(badge_key) do update set name=excluded.name,name_ar=excluded.name_ar,
 description=excluded.description,description_ar=excluded.description_ar,rule=excluded.rule,
 target=excluded.target,path_slug=excluded.path_slug,archived=false;

-- Module progression only depends on lessons in preceding modules, never assessment grades.
create or replace function public.assessment_module_access(actor uuid,module uuid) returns boolean
language sql stable set search_path='' as $$
 select actor is not null and exists(
  select 1 from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
  where m.id=module and m.is_published and m.archived_at is null and p.is_active and p.archived_at is null
  and not exists(
   select 1 from public.learning_modules prior join public.lessons l on l.module_id=prior.id
   where prior.learning_path_id=m.learning_path_id and prior.is_published and prior.archived_at is null
    and (prior.sort_order,prior.slug)<(m.sort_order,m.slug) and l.is_published and l.archived_at is null
    and not exists(select 1 from public.lesson_progress lp where lp.lesson_id=l.id and lp.user_id=actor and lp.completed_at is not null)
  ))
$$;

create function testcraft_learning_private.can_start(actor uuid,module uuid) returns boolean
language sql stable set search_path='' as $$
 select public.assessment_module_access(actor,module)
 and exists(select 1 from public.lessons l where l.module_id=module and l.is_published and l.archived_at is null)
 and not exists(select 1 from public.lessons l where l.module_id=module and l.is_published and l.archived_at is null
   and not exists(select 1 from public.lesson_progress lp where lp.lesson_id=l.id and lp.user_id=actor and lp.completed_at is not null))
$$;

create function testcraft_learning_private.assessment_card(actor uuid,module uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
  'module_id',module,'version',v.version,'title',v.sheet->'title',
  'tasks',coalesce(jsonb_array_length(v.sheet->'tasks'),0),
  'max_points',coalesce((select sum((q->>'points')::integer) from jsonb_array_elements(v.sheet->'tasks') q),0),
  'completed_lessons',ls.completed,'total_lessons',ls.total,'remaining_lessons',ls.total-ls.completed,
  'available',v.version is not null and testcraft_learning_private.can_start(actor,module),
  'attempts',stats.attempts,'pending',stats.pending,'best',stats.best,'latest',latest.result)
 from public.module_assessments a
 left join public.assessment_versions v on v.assessment_id=a.id and v.version=a.published_version
 cross join lateral (
  select count(*) total,count(*) filter(where lp.completed_at is not null) completed
  from public.lessons l left join public.lesson_progress lp on lp.lesson_id=l.id and lp.user_id=actor
  where l.module_id=module and l.is_published and l.archived_at is null
 ) ls
 cross join lateral (
  select count(*) attempts,coalesce(sum(t.pending),0) pending,
   max(round(100.0*t.earned/nullif(t.total,0),1)) filter(where t.pending=0) best
  from public.assessment_attempts t where t.assessment_id=a.id and t.user_id=actor
 ) stats
 left join lateral (
  select to_jsonb(t)-'user_id'-'request_id' result from public.assessment_attempts t
  where t.assessment_id=a.id and t.user_id=actor order by t.submitted_at desc,t.id desc limit 1
 ) latest on true
 where a.module_id=module
$$;

create function testcraft_learning_private.assessment_overview(actor uuid) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(
  testcraft_learning_private.assessment_card(actor,m.id) || jsonb_build_object(
   'path_id',p.id,'path',jsonb_build_object('en',p.title_en,'ar',p.title_ar),
   'module',jsonb_build_object('en',m.title_en,'ar',m.title_ar))
  order by p.sort_order,p.slug,m.sort_order,m.slug),'[]')
 from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
 join public.module_assessments a on a.module_id=m.id
 where m.is_published and m.archived_at is null and p.is_active and p.archived_at is null
$$;

create or replace function public.curriculum_path_status(p_path uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'allowed',public.curriculum_can_read_module(m.id),
  'ready',ls.total>0 and ls.completed=ls.total,
  'assessment',a.published_version is not null,
  'assessment_info',testcraft_learning_private.assessment_card(auth.uid(),m.id))
  order by m.sort_order,m.slug),'[]')
 from public.learning_modules m join public.learning_paths p on p.id=m.learning_path_id
 left join public.module_assessments a on a.module_id=m.id
 cross join lateral (
  select count(*) total,count(*) filter(where lp.completed_at is not null) completed
  from public.lessons l left join public.lesson_progress lp on lp.lesson_id=l.id and lp.user_id=auth.uid()
  where l.module_id=m.id and l.is_published and l.archived_at is null
 ) ls
 where auth.uid() is not null and p.id=p_path and p.is_active and p.archived_at is null and m.is_published and m.archived_at is null
$$;

create or replace function public.curriculum_module_completion(p_module uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare total integer; completed integer;
begin
 if not public.curriculum_can_read_module(p_module) then raise exception 'Module unavailable'; end if;
 select count(*),count(*) filter(where lp.completed_at is not null) into total,completed
 from public.lessons l left join public.lesson_progress lp on lp.lesson_id=l.id and lp.user_id=auth.uid()
 where l.module_id=p_module and l.is_published and l.archived_at is null;
 return jsonb_build_object('total',total,'published',total,'completed',completed,'ready',total>0 and completed=total);
end $$;

create function testcraft_learning_private.metrics(actor uuid) returns jsonb
language sql stable set search_path='' as $$
 with modules as materialized (
  select p.id path_id,p.slug,p.title_en,p.title_ar,p.sort_order path_order,m.id module_id,m.sort_order,public.assessment_module_access(actor,m.id) allowed,
   count(l.id)::integer total,count(l.id) filter(where lp.completed_at is not null)::integer completed
  from public.learning_paths p join public.learning_modules m on m.learning_path_id=p.id and m.is_published and m.archived_at is null
  left join public.lessons l on l.module_id=m.id and l.is_published and l.archived_at is null
  left join public.lesson_progress lp on lp.lesson_id=l.id and lp.user_id=actor
  where p.is_active and p.archived_at is null
  group by p.id,p.slug,p.title_en,p.title_ar,p.sort_order,m.id,m.sort_order
 ), paths as materialized (
  select path_id id,slug,title_en,title_ar,path_order,sum(total)::integer total,sum(completed)::integer completed,
   count(*)::integer modules,count(*) filter(where total>0 and completed=total)::integer completed_modules
  from modules group by path_id,slug,title_en,title_ar,path_order
 ), attempts as (
  select count(*) submissions,count(distinct assessment_id) assessments,coalesce(sum(pending),0) pending,
   coalesce(max(100.0*earned/nullif(total,0)) filter(where pending=0),0) best_score from public.assessment_attempts where user_id=actor
 )
 select jsonb_build_object(
  'total',coalesce((select sum(total) from paths),0),'completed',coalesce((select sum(completed) from paths),0),
  'accessible',(select count(*) from public.lessons l join modules m on m.module_id=l.module_id and m.allowed
    where l.is_published and l.archived_at is null and not exists(
     select 1 from public.lesson_prerequisites r join public.lessons required on required.id=r.prerequisite_id
     where r.lesson_id=l.id and (not required.is_published or required.archived_at is not null or not exists(
      select 1 from public.lesson_progress lp where lp.lesson_id=required.id and lp.user_id=actor and lp.completed_at is not null)))), 
  'modules',(select count(*) from modules),'completed_modules',(select count(*) from modules where total>0 and completed=total),
  'paths',coalesce((select jsonb_agg(to_jsonb(p) order by path_order,slug) from paths p),'[]'),
  'completed_paths',(select count(*) from paths where total>0 and completed=total),
  'nearest_module',coalesce((select jsonb_build_object('completed',completed,'total',total) from modules where total>0
    order by 1.0*completed/total desc,path_order,sort_order,module_id limit 1),'{"completed":0,"total":0}'),
  'explored',(select count(*) from paths where slug in ('qa-foundations','web-application-testing','api-testing') and total>0 and completed=total),
  'submissions',attempts.submissions,'submitted_assessments',attempts.assessments,'pending_reviews',attempts.pending,'best_score',attempts.best_score
 ) from attempts
$$;

create function testcraft_learning_private.achievement_status(actor uuid) returns jsonb
language sql stable set search_path='' as $$
 with metrics as materialized (select testcraft_learning_private.metrics(actor) m),
 progress as materialized (
  select b.*,ub.earned_at,ub.badge_id award_id,
   case b.rule
    when 'lessons' then (m->>'completed')::numeric
    when 'module' then (m->'nearest_module'->>'completed')::numeric
    when 'assessment' then (m->>'submitted_assessments')::numeric
    when 'score' then (m->>'best_score')::numeric
    when 'explorer' then (m->>'explored')::numeric
    when 'path' then coalesce((select (p->>'completed')::numeric from jsonb_array_elements(m->'paths') p where p->>'slug'=b.path_slug),0)
   end value,
   case b.rule
    when 'module' then (m->'nearest_module'->>'total')::integer
    when 'path' then coalesce((select (p->>'total')::integer from jsonb_array_elements(m->'paths') p where p->>'slug'=b.path_slug),0)
    else b.target end goal
  from public.badges b cross join metrics left join public.user_badges ub on ub.badge_id=b.id and ub.user_id=actor
  where not b.archived or ub.badge_id is not null
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'key',badge_key,'name',jsonb_build_object('en',name,'ar',name_ar),
  'description',jsonb_build_object('en',description,'ar',description_ar),'rule',rule,'legacy',archived,
  'value',value,'target',goal,'earned',award_id is not null,'earned_at',earned_at,'eligible',not archived and goal>0 and value>=goal)
  order by archived,badge_key),'[]') from progress
$$;

create function testcraft_learning_private.reconcile(actor uuid) returns jsonb
language sql set search_path='' as $$
 with inserted as (
  insert into public.user_badges(user_id,badge_id,earned_at)
  select actor,(b->>'id')::uuid,clock_timestamp()
  from jsonb_array_elements(testcraft_learning_private.achievement_status(actor)) b
  where (b->>'eligible')::boolean and not (b->>'earned')::boolean
  on conflict(user_id,badge_id) do nothing returning badge_id
 )
 select coalesce(jsonb_agg(b.badge_key),'[]') from inserted i join public.badges b on b.id=i.badge_id
$$;

create or replace function public.curriculum_badges(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.uid() is distinct from p_user and not public.curriculum_is_admin()) then raise exception 'Forbidden'; end if;
 return testcraft_learning_private.reconcile(p_user);
end $$;

create function public.curriculum_reconcile_achievements() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 return testcraft_learning_private.reconcile(auth.uid());
end $$;

create function testcraft_learning_private.achievement_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform testcraft_learning_private.reconcile(new.user_id);
 return new;
end $$;
create trigger learning_lesson_achievement after insert or update of completed_at on public.lesson_progress
 for each row when(new.completed_at is not null) execute function testcraft_learning_private.achievement_event();
create trigger learning_assessment_achievement after insert or update of earned,pending on public.assessment_attempts
 for each row execute function testcraft_learning_private.achievement_event();

-- Backward-compatible reward entry points intentionally award no XP and never update levels.
create or replace function public.curriculum_award_lesson(p_lesson uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.curriculum_can_read_lesson(p_lesson) or not exists(
  select 1 from public.lesson_progress where user_id=auth.uid() and lesson_id=p_lesson and completed_at is not null)
 then raise exception 'Complete an accessible published lesson first'; end if;
 result:=testcraft_learning_private.reconcile(auth.uid());
 return (select jsonb_build_object('awarded',false,'totalXpAwarded',0,'newBadges',result,
  'newTotalXp',coalesce(p.total_xp,0),'newLevel',coalesce(p.current_level,1),
  'previousLevel',coalesce(p.current_level,1),'leveledUp',false) from public.profiles p where p.id=auth.uid());
end $$;
create or replace function public.curriculum_award_challenge(p_attempt uuid,p_found uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not public.curriculum_is_admin() then raise exception 'Administrator required'; end if;
 if not exists(select 1 from public.challenge_attempts where id=p_attempt and status::text='approved') then raise exception 'Approved attempt required'; end if;
 return (select jsonb_build_object('awarded',false,'totalXpAwarded',0,'newBadges','[]'::jsonb,
  'newTotalXp',coalesce(p.total_xp,0),'newLevel',coalesce(p.current_level,1),
  'previousLevel',coalesce(p.current_level,1),'leveledUp',false)
  from public.profiles p join public.challenge_attempts a on a.user_id=p.id where a.id=p_attempt);
end $$;

create function public.curriculum_complete_lesson(p_lesson uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); l public.lessons; totals jsonb; path_metrics jsonb; next_l uuid; next_m uuid;
begin
 if actor is null or not exists(select 1 from public.profiles where id=actor and role='tester') then raise exception 'Authentication required'; end if;
 perform pg_advisory_xact_lock(hashtextextended('learning-completion:'||actor::text,0));
 select * into l from public.lessons where id=p_lesson;
 if not found or not public.curriculum_can_read_lesson(p_lesson) then raise exception 'Lesson unavailable'; end if;
 insert into public.lesson_progress(user_id,lesson_id,status,completed_at,last_opened_at)
 values(actor,p_lesson,'completed',clock_timestamp(),clock_timestamp())
 on conflict(user_id,lesson_id) do update set status='completed',completed_at=coalesce(public.lesson_progress.completed_at,excluded.completed_at),
 last_opened_at=excluded.last_opened_at;
 totals:=public.curriculum_module_completion(l.module_id);
 insert into public.module_progress(user_id,module_id,status,completion_percentage,completed_lessons,total_lessons,completed_at)
 values(actor,l.module_id,(case when (totals->>'ready')::boolean then 'completed' else 'in_progress' end)::public.module_status,
  case when (totals->>'total')::integer>0 then round(100.0*(totals->>'completed')::integer/(totals->>'total')::integer) else 0 end,
  (totals->>'completed')::integer,(totals->>'total')::integer,case when (totals->>'ready')::boolean then clock_timestamp() else null end)
 on conflict(user_id,module_id) do update set status=excluded.status,completion_percentage=excluded.completion_percentage,
 completed_lessons=excluded.completed_lessons,total_lessons=excluded.total_lessons,completed_at=coalesce(public.module_progress.completed_at,excluded.completed_at);
 select p into path_metrics from jsonb_array_elements(testcraft_learning_private.metrics(actor)->'paths') p where p->>'id'=l.learning_path_id::text;
 select lesson.id,lesson.module_id into next_l,next_m from public.lessons lesson join public.learning_modules m on m.id=lesson.module_id
 where m.learning_path_id=l.learning_path_id and lesson.is_published and lesson.archived_at is null and m.is_published and m.archived_at is null
 and public.curriculum_can_read_lesson(lesson.id) and not exists(select 1 from public.lesson_progress lp where lp.user_id=actor and lp.lesson_id=lesson.id and lp.completed_at is not null)
 order by m.sort_order,m.slug,lesson.sort_order,lesson.slug limit 1;
 insert into public.learning_path_progress(user_id,learning_path_id,completion_percentage,completed_modules,completed_lessons,current_module_id,current_lesson_id,last_activity_at)
 values(actor,l.learning_path_id,case when (path_metrics->>'total')::integer>0 then round(100.0*(path_metrics->>'completed')::integer/(path_metrics->>'total')::integer) else 0 end,
 (path_metrics->>'completed_modules')::integer,(path_metrics->>'completed')::integer,next_m,next_l,clock_timestamp())
 on conflict(user_id,learning_path_id) do update set completion_percentage=excluded.completion_percentage,completed_modules=excluded.completed_modules,
 completed_lessons=excluded.completed_lessons,current_module_id=excluded.current_module_id,current_lesson_id=excluded.current_lesson_id,last_activity_at=excluded.last_activity_at;
 return jsonb_build_object('moduleCompleted',(totals->>'ready')::boolean,'nextLessonId',next_l);
end $$;

create function public.curriculum_learner_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from public.profiles where id=actor and role='tester') then raise exception 'Authentication required'; end if;
 result:=testcraft_learning_private.metrics(actor);
 return result || jsonb_build_object(
  'achievements',testcraft_learning_private.achievement_status(actor),
  'assessments',testcraft_learning_private.assessment_overview(actor),
  'next',public.curriculum_path_study(null),
  'recent',(select jsonb_build_object('id',l.id,'title',jsonb_build_object('en',l.title_en,'ar',l.title_ar),'opened_at',lp.last_opened_at)
   from public.lesson_progress lp join public.lessons l on l.id=lp.lesson_id
   join public.learning_modules m on m.id=l.module_id join public.learning_paths p on p.id=m.learning_path_id
   where lp.user_id=actor and l.is_published and l.archived_at is null and m.is_published and m.archived_at is null
    and p.is_active and p.archived_at is null and public.curriculum_can_read_lesson(l.id)
   order by lp.last_opened_at desc nulls last,l.id limit 1));
end $$;

create function public.curriculum_public_summary() returns jsonb
language sql stable security definer set search_path='' as $$
 with paths as materialized (
  select p.id,p.slug,p.title_en,p.title_ar,p.description_en,p.description_ar,p.sort_order from public.learning_paths p
  where p.is_active and p.archived_at is null
 ), modules as materialized (
  select m.id,m.learning_path_id from public.learning_modules m join paths p on p.id=m.learning_path_id
  where m.is_published and m.archived_at is null
 ), lessons as (
  select l.id from public.lessons l join modules m on m.id=l.module_id where l.is_published and l.archived_at is null
 ), assessments as materialized (
  select a.module_id,v.sheet from public.module_assessments a join modules m on m.id=a.module_id
  join public.assessment_versions v on v.assessment_id=a.id and v.version=a.published_version
 )
 select jsonb_build_object('paths',(select count(*) from paths),'modules',(select count(*) from modules),'lessons',(select count(*) from lessons),
  'assessments',(select count(*) from assessments),'tasks',coalesce((select sum(jsonb_array_length(sheet->'tasks')) from assessments),0),
  'catalog',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,
    'title_en',p.title_en,'title_ar',p.title_ar,'description_en',p.description_en,'description_ar',p.description_ar,
    'module_count',(select count(*) from modules m where m.learning_path_id=p.id),
    'lesson_count',(select count(*) from public.lessons l join modules m on m.id=l.module_id where m.learning_path_id=p.id and l.is_published and l.archived_at is null),
    'assessment_count',(select count(*) from assessments a join modules m on m.id=a.module_id where m.learning_path_id=p.id)) order by p.sort_order,p.slug) from paths p),'[]'))
$$;

-- DISPATCHER: generated from the existing registry-lifecycle definition, changing only student eligibility/overview.
create or replace function public.assessment_studio(p_actor uuid,p_action text,p_id uuid default null,p_body jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor_role text; a public.module_assessments; v public.assessment_versions; attempt public.assessment_attempts;
  outcome public.assessment_outcomes; context jsonb; coverage text; warnings jsonb; output jsonb;
  q jsonb; result jsonb; history jsonb; next_version integer; offset_rows integer;
  review_task uuid; review_points integer; reason text; feedback_text text;
begin
  select role into actor_role from public.profiles where id=p_actor;
  if actor_role is distinct from 'tester' and actor_role is distinct from 'admin' then return '{"error":"forbidden"}'; end if;
  if p_action in ('manage','preview','save','queue','review','admin_result','coverage','withdraw') and actor_role<>'admin' then return '{"error":"forbidden"}'; end if;
  if p_action in ('overview','load','grading','retry','submit','result') and actor_role<>'tester' then return '{"error":"forbidden"}'; end if;
  offset_rows:=least(20000,greatest(0,coalesce((p_body->>'offset')::integer,0)));
  if p_action='coverage' then
    return coalesce((select jsonb_agg(a1.module_id) from public.module_assessments a1
      join public.assessment_versions av on av.assessment_id=a1.id and av.version=a1.published_version
      where a1.module_id is not null and av.coverage<>public.assessment_coverage_hash(a1.module_id)),'[]');
  end if;
  if p_action='overview' then
    return testcraft_learning_private.assessment_overview(p_actor);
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

  if p_action='withdraw' then
    perform pg_advisory_xact_lock(hashtextextended('assessment-question-registry',0));
    select * into a from public.module_assessments a1 where a1.module_id=p_id for update;
    if not found then return '{"error":"not-found"}'; end if;
    if a.revision is distinct from (p_body->>'revision')::integer
      or a.published_version is distinct from (p_body->>'version')::integer then return '{"error":"conflict"}'; end if;
    if a.published_version is null then return '{"error":"not-published"}'; end if;
    reason:=trim(coalesce(p_body->>'reason',''));
    if length(reason) not between 1 and 1000 then return '{"error":"invalid-withdrawal"}'; end if;
    insert into public.assessment_withdrawals(assessment_id,version,withdrawn_by,reason)
      values(a.id,a.published_version,p_actor,reason);
    update public.module_assessments set published_version=null,revision=revision+1
      where id=a.id returning revision into a.revision;
    return jsonb_build_object('revision',a.revision,'version',null);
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
        'withdrawal',(select jsonb_build_object('version',w.version,'reason',w.reason,'withdrawn_at',w.withdrawn_at)
          from public.assessment_withdrawals w where w.assessment_id=a.id order by w.id desc limit 1),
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
      select coalesce(max(av.version),0)+1 into next_version
        from public.assessment_versions av where av.assessment_id=a.id;
      insert into public.assessment_versions(assessment_id,version,sheet,context,coverage,approval)
        values(a.id,next_version,p_body->'draft',context,coverage,reason);
    end if;
    update public.module_assessments set revision=revision+1,draft=p_body->'draft',published_version=coalesce(next_version,published_version)
    where id=a.id returning revision,published_version into a.revision,a.published_version;
    return jsonb_build_object('revision',a.revision,'version',a.published_version,'warnings',warnings,'token',md5(warnings::text||(p_body->'draft'->'tasks')::text));
  end if;

  if p_action in ('load','grading','submit') then
    if v.version is null or not testcraft_learning_private.can_start(p_actor,p_id) then return '{"error":"not-found"}'; end if;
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


revoke all on all functions in schema testcraft_learning_private from public,anon,authenticated,service_role;
revoke all on function public.curriculum_learner_snapshot(),public.curriculum_complete_lesson(uuid),
 public.curriculum_reconcile_achievements(),public.curriculum_public_summary() from public,anon,authenticated,service_role;
grant execute on function public.curriculum_learner_snapshot(),public.curriculum_complete_lesson(uuid),public.curriculum_reconcile_achievements() to authenticated;
grant execute on function public.curriculum_public_summary() to anon,authenticated;
revoke all on function public.assessment_module_access(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.assessment_studio(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.assessment_studio(uuid,text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;

