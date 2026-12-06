alter table public.subjects
  add column if not exists active boolean not null default true;

alter table public.subjects
  add column if not exists created_at timestamptz not null default now();

alter table public.classes
  add column if not exists created_at timestamptz not null default now();

alter table public.teaching_assignments
  add column if not exists created_at timestamptz not null default now();

alter table public.enrollments
  add column if not exists created_at timestamptz not null default now();

alter table public.guardians
  add column if not exists created_at timestamptz not null default now();

alter table public.attendance
  add column if not exists created_at timestamptz not null default now();

alter table public.attendance
  add column if not exists active boolean not null default true;

alter table public.grades
  add column if not exists active boolean not null default true;

alter table public.announcements
  add column if not exists active boolean not null default true;

create or replace function public.gestescola_current_date()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select current_date;
$$;

revoke all on function public.gestescola_current_date() from public, anon;
grant execute on function public.gestescola_current_date() to authenticated, service_role;

notify pgrst, 'reload schema';
