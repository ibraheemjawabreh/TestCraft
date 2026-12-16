-- Loopback-only fixtures. The benchmark challenge belongs to a completed module for student 2.
-- The benchmark adds its public challenge columns after the migrations run.
grant select(title,title_en,title_ar,description,description_en,description_ar,difficulty,challenge_type,
  lab_template,lab_template_id,scenario,scenario_en,scenario_ar,instructions,instructions_en,instructions_ar,
  workflow_type,sort_order) on public.challenges to authenticated;
alter table public.challenge_attempts add column started_at timestamptz default now(),
  add column review_started_at timestamptz, add column time_spent_seconds integer;
create table public.challenge_progress (
  user_id uuid references public.profiles(id), challenge_id uuid references public.challenges(id),
  status text not null default 'not_started', started_at timestamptz default now(),
  submitted_at timestamptz, completed_at timestamptz, primary key(user_id,challenge_id)
);
alter table public.challenge_progress enable row level security;
create policy fixture_challenge_progress_own on public.challenge_progress to authenticated
  using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
grant select,insert,update on public.challenge_progress to authenticated;

delete from public.challenge_attempts where challenge_id=md5('challenge3-4')::uuid;
delete from public.bug_reports where challenge_id=md5('challenge3-4')::uuid;
update public.challenges set workflow_type='practical',practical_app_key='login_form',
  title_en='Report hub challenge',title_ar='تحدّي التقارير',
  description_en='Test the sign-in workflow and write a reproducible report.',
  description_ar='اختبر تسجيل الدخول واكتب تقريرًا قابلًا لإعادة الإنتاج.',
  instructions_en='Test validation with valid and invalid email addresses.',
  instructions_ar='اختبر التحقّق بعناوين بريد صحيحة وغير صحيحة.',
  practical_app_config='{"validEmail":"demo@fixture.test","validPassword":"Test@12345","privateMarker":"never-return-this"}'
where id=md5('challenge3-4')::uuid;
insert into public.hidden_bugs(id,challenge_id,bug_key,bug_title,actual_severity,bonus_xp,is_active)
values(md5('hub-hidden-bug')::uuid,md5('challenge3-4')::uuid,'invalid_email_validation_missing','Private solution marker','Medium',20,true);

insert into public.bug_reports(id,user_id,challenge_id,title,steps_to_reproduce,expected_result,actual_result,reported_severity,status,admin_feedback)
values
 (md5('own-hub-history')::uuid,'00000000-0000-4000-8000-000000000002',md5('challenge3-4')::uuid,
  'Historical sign-in report','Reproduce the old sign-in behavior','The old expected behavior','The old observed behavior','Low','Reviewed','Archived feedback in the same challenge'),
 (md5('other-hub-report')::uuid,'00000000-0000-4000-8000-000000000003',md5('challenge3-4')::uuid,
  'Other learner private report','Private reproduction from the other learner','A private expected result','A private observed result','Low','Reviewed','Other learner private feedback'),
 (md5('orphan-hub-report')::uuid,'00000000-0000-4000-8000-000000000002',null,
  'Historical standalone report','Reproduce the historical standalone issue','The original expected result','The original observed result','Low','Rejected','Historical review reason');
