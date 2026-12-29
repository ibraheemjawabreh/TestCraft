-- Applied to TestCraft after checking both previous function bodies for drift.
-- Existing signatures and grants are preserved.
begin;
create or replace function public.curriculum_path_study(p_slug text default null)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare candidate record; result jsonb; started_any boolean:=false;
begin
 if p_slug is null then
  -- Global resume needs just the first accessible candidate, not a full availability list.
  for candidate in
  with outline as materialized (
    select l.id, p.id as path_id, p.sort_order as path_order, p.slug as path_slug,
           m.sort_order as module_order, m.slug as module_slug,
           l.sort_order as lesson_order, l.slug as lesson_slug,
           lp.lesson_id is not null as started, lp.completed_at, lp.last_opened_at
    from public.learning_paths p
    join public.learning_modules m on m.learning_path_id = p.id
    join public.lessons l on l.module_id = m.id and l.learning_path_id = p.id
    left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = (select auth.uid())
    where (select auth.uid()) is not null
      and p.is_active and p.archived_at is null and (p_slug is null or p.slug = p_slug)
      and m.is_published and m.archived_at is null
      and l.is_published and l.archived_at is null
  ), recent as (
    select path_id from outline where started order by last_opened_at desc nulls last, id limit 1
  )
  select id,completed_at,exists(select 1 from recent) as has_progress
  from outline
  order by started desc,last_opened_at desc nulls last,
    case when path_id=(select path_id from recent) then 0 else 1 end,
    path_order,path_slug,module_order,module_slug,lesson_order,lesson_slug,id
  loop
    started_any:=candidate.has_progress;
    if candidate.completed_at is null and public.curriculum_can_read_lesson(candidate.id) then
      return jsonb_build_object('lesson_id',candidate.id,'started',started_any,'completed','[]'::jsonb,'available','[]'::jsonb);
    end if;
  end loop;
  return jsonb_build_object('lesson_id',null,'started',started_any,'completed','[]'::jsonb,'available','[]'::jsonb);
 end if;
  with outline as materialized (
    select l.id, p.id as path_id, p.sort_order as path_order, p.slug as path_slug,
           m.sort_order as module_order, m.slug as module_slug,
           l.sort_order as lesson_order, l.slug as lesson_slug,
           lp.lesson_id is not null as started, lp.completed_at, lp.last_opened_at
    from public.learning_paths p
    join public.learning_modules m on m.learning_path_id = p.id
    join public.lessons l on l.module_id = m.id and l.learning_path_id = p.id
    left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = (select auth.uid())
    where (select auth.uid()) is not null
      and p.is_active and p.archived_at is null and (p_slug is null or p.slug = p_slug)
      and m.is_published and m.archived_at is null
      and l.is_published and l.archived_at is null
  ), recent as (
    select path_id from outline where started order by last_opened_at desc nulls last, id limit 1
  ), eligible as materialized (
    select * from outline
    where (p_slug is not null or completed_at is null) and public.curriculum_can_read_lesson(id)
  ), resume as (
    select id from eligible where completed_at is null
    order by started desc, last_opened_at desc nulls last,
      case when path_id = (select path_id from recent) then 0 else 1 end,
      path_order, path_slug, module_order, module_slug, lesson_order, lesson_slug, id
    limit 1
  )
  select jsonb_build_object(
    'lesson_id', (select id from resume),
    'started', exists(select 1 from outline where started),
    'completed', case when p_slug is not null then coalesce(
      (select jsonb_agg(id) from outline where completed_at is not null), '[]'::jsonb) else '[]'::jsonb end,
    'available', case when p_slug is not null then coalesce(
      (select jsonb_agg(id) from eligible), '[]'::jsonb) else '[]'::jsonb end
  ) into result;
  return result;
end $$;
create or replace function public.curriculum_complete_lesson(p_lesson uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); l public.lessons; totals jsonb; path_metrics jsonb; next_l uuid; next_m uuid; candidate record; nav jsonb;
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
 -- Only this path is written. Keep the same published and completed predicates as metrics().
 select jsonb_build_object('total',sum(total),'completed',sum(completed),
   'completed_modules',count(*) filter(where total>0 and completed=total))
 into path_metrics from (
   select m.id,count(x.id) total,count(lp.completed_at) completed
   from public.learning_modules m
   left join public.lessons x on x.module_id=m.id and x.is_published and x.archived_at is null
   left join public.lesson_progress lp on lp.lesson_id=x.id and lp.user_id=actor
   where m.learning_path_id=l.learning_path_id and m.is_published and m.archived_at is null
   group by m.id
 ) counts;
 for candidate in select lesson.id,lesson.module_id from public.lessons lesson join public.learning_modules m on m.id=lesson.module_id
 where m.learning_path_id=l.learning_path_id and lesson.is_published and lesson.archived_at is null and m.is_published and m.archived_at is null
 and not exists(select 1 from public.lesson_progress lp where lp.user_id=actor and lp.lesson_id=lesson.id and lp.completed_at is not null)
 order by m.sort_order,m.slug,lesson.sort_order,lesson.slug loop
   if public.curriculum_can_read_lesson(candidate.id) then
     next_l:=candidate.id;
     next_m:=candidate.module_id;
     exit;
   end if;
 end loop;
 insert into public.learning_path_progress(user_id,learning_path_id,completion_percentage,completed_modules,completed_lessons,current_module_id,current_lesson_id,last_activity_at)
 values(actor,l.learning_path_id,case when (path_metrics->>'total')::integer>0 then round(100.0*(path_metrics->>'completed')::integer/(path_metrics->>'total')::integer) else 0 end,
 (path_metrics->>'completed_modules')::integer,(path_metrics->>'completed')::integer,next_m,next_l,clock_timestamp())
 on conflict(user_id,learning_path_id) do update set completion_percentage=excluded.completion_percentage,completed_modules=excluded.completed_modules,
 completed_lessons=excluded.completed_lessons,current_module_id=excluded.current_module_id,current_lesson_id=excluded.current_lesson_id,last_activity_at=excluded.last_activity_at;
 nav:=public.curriculum_lesson_navigation(p_lesson);
 return jsonb_build_object('navigation',jsonb_build_object('completed',nav->'completed','total',nav->'total',
   'next',case when nav->'next'->>'id' is not null then jsonb_build_object('id',nav->'next'->'id','available',nav->'next'->'available') end),
   'moduleCompleted',(totals->>'ready')::boolean,'nextLessonId',next_l);
end $$;

commit;
