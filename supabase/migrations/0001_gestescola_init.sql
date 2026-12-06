-- gestEscola · Migration 001 · inicialização do banco

create extension if not exists pgcrypto;

create type gestescola_role as enum ('super_admin', 'admin', 'teacher', 'student', 'parent');
create type gestescola_attendance_status as enum ('present', 'absent', 'late', 'justified');
create type gestescola_enrollment_status as enum ('active', 'inactive', 'transferred');

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cnpj text unique,
  address text,
  phone text,
  logo_url text,
  plan text not null default 'basic',
  min_grade numeric(4,2) not null default 10,
  min_attendance numeric(5,2) not null default 75,
  grade_edit_days integer not null default 30,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid references public.schools(id),
  role gestescola_role not null,
  full_name text not null,
  email text,
  phone text,
  birth_date date,
  avatar_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint super_admin_has_no_school check (role <> 'super_admin' or school_id is null),
  constraint tenant_profiles_need_school check (role = 'super_admin' or school_id is not null)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  name text not null,
  code text,
  workload_hours integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(school_id, name)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  name text not null,
  grade_level text not null,
  academic_year integer not null,
  shift text not null,
  homeroom_teacher_id uuid references public.profiles(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(school_id, name, academic_year)
);

create table public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  teacher_id uuid not null references public.profiles(id),
  subject_id uuid not null references public.subjects(id),
  class_id uuid not null references public.classes(id),
  created_at timestamptz not null default now(),
  unique(teacher_id, subject_id, class_id)
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null references public.profiles(id),
  class_id uuid not null references public.classes(id),
  enrollment_date date not null default current_date,
  status gestescola_enrollment_status not null default 'active',
  created_at timestamptz not null default now(),
  unique(student_id, class_id)
);

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles(id),
  student_id uuid not null references public.profiles(id),
  relationship text not null,
  created_at timestamptz not null default now(),
  unique(parent_id, student_id)
);

create table public.grades (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null references public.profiles(id),
  subject_id uuid not null references public.subjects(id),
  class_id uuid not null references public.classes(id),
  term text not null,
  assessment_type text not null,
  score numeric(4,2) not null check (score >= 0 and score <= 20),
  weight numeric(6,2) not null default 1 check (weight > 0),
  created_by uuid not null references public.profiles(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null references public.profiles(id),
  class_id uuid not null references public.classes(id),
  subject_id uuid references public.subjects(id),
  date date not null default current_date,
  status gestescola_attendance_status not null,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(student_id, class_id, subject_id, date)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  author_id uuid not null references public.profiles(id),
  title text not null,
  body text not null,
  audience text not null default 'all',
  class_id uuid references public.classes(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id),
  actor_id uuid references public.profiles(id),
  table_name text not null,
  record_id uuid,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index profiles_school_id_idx on public.profiles(school_id);
create index classes_school_id_idx on public.classes(school_id);
create index grades_student_id_idx on public.grades(student_id);
create index grades_class_subject_idx on public.grades(class_id, subject_id);
create index attendance_student_date_idx on public.attendance(student_id, date);
create index enrollments_class_id_idx on public.enrollments(class_id);
create index announcements_school_created_idx on public.announcements(school_id, created_at);

create or replace function public.auth_school_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select nullif(auth.jwt()->'app_metadata'->>'school_id', '')::uuid;
$$;

create or replace function public.auth_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select auth.jwt()->'app_metadata'->>'role';
$$;

revoke all on function public.auth_school_id() from public, anon;
revoke all on function public.auth_role() from public, anon;
grant execute on function public.auth_school_id() to authenticated, service_role;
grant execute on function public.auth_role() to authenticated, service_role;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create trigger trg_profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.audit_grades()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(school_id, actor_id, table_name, record_id, action, payload)
  values (coalesce(new.school_id, old.school_id), auth.uid(), 'grades',
          coalesce(new.id, old.id), tg_op,
          jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)));
  return coalesce(new, old);
end $$;
create trigger trg_grades_audit after insert or update or delete on public.grades
for each row execute function public.audit_grades();

create or replace function public.audit_attendance()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(school_id, actor_id, table_name, record_id, action, payload)
  values (coalesce(new.school_id, old.school_id), auth.uid(), 'attendance',
          coalesce(new.id, old.id), tg_op,
          jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)));
  return coalesce(new, old);
end $$;
create trigger trg_attendance_audit after update on public.attendance
for each row execute function public.audit_attendance();

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.classes enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.enrollments enable row level security;
alter table public.guardians enable row level security;
alter table public.grades enable row level security;
alter table public.attendance enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_log enable row level security;
