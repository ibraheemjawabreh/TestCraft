alter table auth.users add email_confirmed_at timestamptz default now(),add invited_at timestamptz;
select tc_admin.bootstrap('00000000-0000-4000-8000-000000000001');