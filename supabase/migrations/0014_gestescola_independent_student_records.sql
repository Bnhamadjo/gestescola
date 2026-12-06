-- gestEscola · Migration 014 · cadastro e histórico de alunos sem conta obrigatória

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  profile_id uuid unique references public.profiles(id) on delete set null,
  student_number text not null unique
    default ('ALU-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  full_name text not null check (length(trim(full_name)) between 2 and 200),
  preferred_name text check (preferred_name is null or length(preferred_name) <= 80),
  email text check (email is null or length(email) <= 254),
  gender text check (gender is null or length(gender) <= 40),
  birth_date date,
  birth_place text check (birth_place is null or length(birth_place) <= 120),
  nationality text check (nationality is null or length(nationality) <= 80),
  identity_document text check (identity_document is null or length(identity_document) <= 80),
  address text check (address is null or length(address) <= 240),
  city text check (city is null or length(city) <= 100),
  guardian_name text check (guardian_name is null or length(guardian_name) <= 160),
  guardian_relationship text check (guardian_relationship is null or length(guardian_relationship) <= 60),
  guardian_phone text check (guardian_phone is null or length(guardian_phone) <= 40),
  guardian_email text check (guardian_email is null or length(guardian_email) <= 254),
  emergency_contact_name text check (emergency_contact_name is null or length(emergency_contact_name) <= 160),
  emergency_contact_phone text check (emergency_contact_phone is null or length(emergency_contact_phone) <= 40),
  previous_school text check (previous_school is null or length(previous_school) <= 160),
  admission_date date not null default current_date,
  notes text check (notes is null or length(notes) <= 2000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.student_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid not null references public.students(id),
  class_id uuid references public.classes(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  event_type text not null check (
    event_type in ('enrollment', 'transfer', 'promotion', 'status_change', 'note')
  ),
  event_date date not null default current_date,
  title text not null,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists students_school_name_idx
  on public.students(school_id, full_name);
create index if not exists students_profile_id_idx
  on public.students(profile_id) where profile_id is not null;
create index if not exists student_history_student_date_idx
  on public.student_history(student_id, event_date desc);

alter table public.students enable row level security;
alter table public.student_history enable row level security;

revoke all on public.students, public.student_history from public, anon;
grant select, insert, update on public.students to authenticated;
grant select, insert on public.student_history to authenticated;

insert into public.students (id, school_id, profile_id, full_name, email, active)
select p.id, p.school_id, p.id, p.full_name, p.email, p.active
from public.profiles p
where p.role::text = 'student'
  and p.school_id is not null
on conflict (id) do update
set profile_id = excluded.profile_id;

do $$
declare
  target_table text;
  student_attnum smallint;
  old_constraint record;
  new_constraint_name text;
begin
  foreach target_table in array array[
    'enrollments', 'grades', 'attendance', 'guardians', 'school_payments'
  ] loop
    if to_regclass(format('public.%I', target_table)) is null then
      continue;
    end if;

    select a.attnum into student_attnum
    from pg_attribute a
    where a.attrelid = to_regclass(format('public.%I', target_table))
      and a.attname = 'student_id'
      and not a.attisdropped;

    if student_attnum is null then
      continue;
    end if;

    for old_constraint in
      select c.conname
      from pg_constraint c
      where c.conrelid = to_regclass(format('public.%I', target_table))
        and c.contype = 'f'
        and c.confrelid = 'public.profiles'::regclass
        and student_attnum = any(c.conkey)
    loop
      execute format(
        'alter table public.%I drop constraint %I',
        target_table,
        old_constraint.conname
      );
    end loop;

    new_constraint_name := target_table || '_student_id_students_fkey';
    if not exists (
      select 1
      from pg_constraint c
      where c.conrelid = to_regclass(format('public.%I', target_table))
        and c.conname = new_constraint_name
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (student_id) references public.students(id) not valid',
        target_table,
        new_constraint_name
      );
    end if;
  end loop;
end
$$;

do $$
begin
  if to_regclass('public.enrollments') is not null then
    insert into public.student_history (
      school_id, student_id, class_id, event_type, event_date, title, description
    )
    select
      e.school_id,
      e.student_id,
      e.class_id,
      case
        when e.status::text = 'transferred' then 'transfer'
        when e.status::text = 'inactive' then 'status_change'
        else 'enrollment'
      end,
      e.enrollment_date,
      'Histórico de matrícula importado',
      'Registo migrado do histórico de matrículas existente.'
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where not exists (
      select 1
      from public.student_history h
      where h.student_id = e.student_id
        and h.class_id is not distinct from e.class_id
        and h.event_date = e.enrollment_date
        and h.title = 'Histórico de matrícula importado'
    );
  end if;
end
$$;

drop policy if exists students_read_scoped on public.students;
create policy students_read_scoped
on public.students
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    school_id = public.auth_school_id()
    and (
      public.auth_role() in ('admin', 'secretary')
      or profile_id = (select auth.uid())
      or (
        public.auth_role() = 'parent'
        and exists (
          select 1
          from public.guardians g
          where g.student_id = students.id
            and g.parent_id = (select auth.uid())
        )
      )
    )
  )
);

drop policy if exists students_school_manage on public.students;
drop policy if exists students_school_insert on public.students;
drop policy if exists students_school_update on public.students;
create policy students_school_insert
on public.students
for insert
to authenticated
with check (
  (
    public.auth_role() = 'super_admin'
    or (
      public.auth_role() in ('admin', 'secretary')
      and school_id = public.auth_school_id()
    )
  )
  and (
    profile_id is null
    or exists (
      select 1 from public.profiles p
      where p.id = students.profile_id
        and p.school_id = students.school_id
        and p.role::text = 'student'
    )
  )
);

create policy students_school_update
on public.students
for update
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and school_id = public.auth_school_id()
  )
)
with check (
  (
    public.auth_role() = 'super_admin'
    or (
      public.auth_role() in ('admin', 'secretary')
      and school_id = public.auth_school_id()
    )
  )
  and (
    profile_id is null
    or exists (
      select 1 from public.profiles p
      where p.id = students.profile_id
        and p.school_id = students.school_id
        and p.role::text = 'student'
    )
  )
);

drop policy if exists student_history_read_scoped on public.student_history;
create policy student_history_read_scoped
on public.student_history
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    school_id = public.auth_school_id()
    and (
      public.auth_role() in ('admin', 'secretary')
      or exists (
        select 1 from public.students s
        where s.id = student_history.student_id
          and s.profile_id = (select auth.uid())
      )
      or (
        public.auth_role() = 'parent'
        and exists (
          select 1 from public.guardians g
          where g.student_id = student_history.student_id
            and g.parent_id = (select auth.uid())
        )
      )
    )
  )
);

drop policy if exists student_history_school_insert on public.student_history;
create policy student_history_school_insert
on public.student_history
for insert
to authenticated
with check (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and school_id = public.auth_school_id()
    and exists (
      select 1 from public.students s
      where s.id = student_history.student_id
        and s.school_id = student_history.school_id
    )
  )
);

drop policy if exists enrollments_tenant on public.enrollments;
drop policy if exists enrollments_read_scoped on public.enrollments;
create policy enrollments_read_scoped
on public.enrollments
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    school_id = public.auth_school_id()
    and (
      public.auth_role() in ('admin', 'secretary')
      or (
        public.auth_role() = 'student'
        and exists (
          select 1 from public.students s
          where s.id = enrollments.student_id
            and s.profile_id = (select auth.uid())
        )
      )
      or (
        public.auth_role() = 'parent'
        and exists (
          select 1 from public.guardians g
          where g.student_id = enrollments.student_id
            and g.parent_id = (select auth.uid())
        )
      )
      or (
        public.auth_role() = 'teacher'
        and exists (
          select 1 from public.teaching_assignments ta
          where ta.teacher_id = (select auth.uid())
            and ta.class_id = enrollments.class_id
        )
      )
    )
  )
);

drop policy if exists enrollments_admin_secretary_manage on public.enrollments;
drop policy if exists enrollments_admin_secretary_insert on public.enrollments;
drop policy if exists enrollments_admin_secretary_update on public.enrollments;
create policy enrollments_admin_secretary_insert
on public.enrollments
for insert
to authenticated
with check (
  (
    public.auth_role() = 'super_admin'
    or (
      public.auth_role() in ('admin', 'secretary')
      and school_id = public.auth_school_id()
    )
  )
  and exists (
    select 1 from public.students s
    where s.id = enrollments.student_id
      and s.school_id = enrollments.school_id
  )
  and exists (
    select 1 from public.classes c
    where c.id = enrollments.class_id
      and c.school_id = enrollments.school_id
      and c.active
  )
);

create policy enrollments_admin_secretary_update
on public.enrollments
for update
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and school_id = public.auth_school_id()
  )
)
with check (
  (
    public.auth_role() = 'super_admin'
    or (
      public.auth_role() in ('admin', 'secretary')
      and school_id = public.auth_school_id()
    )
  )
  and exists (
    select 1 from public.students s
    where s.id = enrollments.student_id
      and s.school_id = enrollments.school_id
  )
  and exists (
    select 1 from public.classes c
    where c.id = enrollments.class_id
      and c.school_id = enrollments.school_id
      and (enrollments.status::text <> 'active' or c.active)
  )
);

drop policy if exists guardians_parent_read on public.guardians;
drop policy if exists guardians_admin_manage on public.guardians;
drop policy if exists guardians_read_scoped on public.guardians;
drop policy if exists guardians_admin_secretary_manage on public.guardians;
create policy guardians_read_scoped
on public.guardians
for select
to authenticated
using (
  parent_id = (select auth.uid())
  or public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and exists (
      select 1
      from public.profiles p
      join public.students s on s.id = guardians.student_id
      where p.id = guardians.parent_id
        and p.role::text = 'parent'
        and p.school_id = public.auth_school_id()
        and s.school_id = public.auth_school_id()
    )
  )
);

create policy guardians_admin_secretary_manage
on public.guardians
for all
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and exists (
      select 1 from public.students s
      where s.id = guardians.student_id
        and s.school_id = public.auth_school_id()
    )
    and exists (
      select 1 from public.profiles p
      where p.id = guardians.parent_id
        and p.role::text = 'parent'
        and p.school_id = public.auth_school_id()
    )
  )
)
with check (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and exists (
      select 1 from public.students s
      where s.id = guardians.student_id
        and s.school_id = public.auth_school_id()
    )
    and exists (
      select 1 from public.profiles p
      where p.id = guardians.parent_id
        and p.role::text = 'parent'
        and p.school_id = public.auth_school_id()
    )
  )
);

do $$
begin
  if to_regclass('public.grades') is not null then
    execute 'drop policy if exists grades_student_read on public.grades';
    execute $policy$
      create policy grades_student_read
      on public.grades
      for select
      to authenticated
      using (
        exists (
          select 1 from public.students s
          where s.id = grades.student_id
            and s.profile_id = (select auth.uid())
        )
        or exists (
          select 1 from public.guardians g
          where g.parent_id = (select auth.uid())
            and g.student_id = grades.student_id
        )
      )
    $policy$;
  end if;

  if to_regclass('public.attendance') is not null then
    execute 'drop policy if exists attendance_student_parent_read on public.attendance';
    execute $policy$
      create policy attendance_student_parent_read
      on public.attendance
      for select
      to authenticated
      using (
        exists (
          select 1 from public.students s
          where s.id = attendance.student_id
            and s.profile_id = (select auth.uid())
        )
        or exists (
          select 1 from public.guardians g
          where g.parent_id = (select auth.uid())
            and g.student_id = attendance.student_id
        )
      )
    $policy$;
  end if;
end
$$;

drop policy if exists school_payments_read_scoped on public.school_payments;
create policy school_payments_read_scoped
on public.school_payments
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'finance')
    and school_id = public.auth_school_id()
  )
  or exists (
    select 1 from public.students s
    where s.id = school_payments.student_id
      and s.profile_id = (select auth.uid())
  )
  or exists (
    select 1 from public.guardians g
    where g.parent_id = (select auth.uid())
      and g.student_id = school_payments.student_id
  )
);

drop policy if exists school_payments_admin_insert on public.school_payments;
create policy school_payments_admin_insert
on public.school_payments
for insert
to authenticated
with check (
  public.auth_role() = 'admin'
  and school_id = public.auth_school_id()
  and recorded_by = (select auth.uid())
  and exists (
    select 1 from public.students s
    where s.id = school_payments.student_id
      and s.school_id = school_payments.school_id
  )
);

drop policy if exists school_payments_finance_insert on public.school_payments;
create policy school_payments_finance_insert
on public.school_payments
for insert
to authenticated
with check (
  public.gestescola_finance_can_record_student(student_id, school_id)
  and recorded_by = (select auth.uid())
);

create or replace function public.gestescola_finance_students()
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.full_name
  from public.students s
  where public.auth_role() = 'finance'
    and s.school_id = public.auth_school_id()
    and s.active
  order by s.full_name, s.id;
$$;

create or replace function public.gestescola_finance_can_record_student(
  p_student_id uuid,
  p_school_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.auth_role() = 'finance'
    and p_school_id = public.auth_school_id()
    and exists (
      select 1
      from public.students s
      where s.id = p_student_id
        and s.school_id = p_school_id
        and s.active
    );
$$;

drop policy if exists announcements_read on public.announcements;
create policy announcements_read
on public.announcements
for select
to authenticated
using (
  public.auth_role() in ('admin', 'teacher', 'student', 'parent')
  and active
  and school_id = public.auth_school_id()
  and (
    audience = 'all'
    or audience = public.auth_role()
    or (
      audience = 'class'
      and exists (
        select 1
        from public.enrollments e
        join public.students s on s.id = e.student_id
        where e.class_id = announcements.class_id
          and e.status = 'active'
          and (
            s.profile_id = (select auth.uid())
            or exists (
              select 1
              from public.guardians g
              where g.parent_id = (select auth.uid())
                and g.student_id = s.id
            )
          )
      )
    )
  )
);

create or replace view public.gestescola_class_roster
with (security_invoker = false)
as
select
  e.school_id,
  e.class_id,
  s.id as student_id,
  s.full_name,
  null::text as email,
  e.status,
  s.student_number
from public.enrollments e
join public.students s on s.id = e.student_id
where e.status = 'active'
  and s.active
  and (
    public.auth_role() = 'super_admin'
    or (
      public.auth_role() in ('admin', 'secretary')
      and e.school_id = public.auth_school_id()
    )
    or (
      s.profile_id = (select auth.uid())
      and e.school_id = public.auth_school_id()
    )
    or exists (
      select 1
      from public.teaching_assignments ta
      where ta.teacher_id = (select auth.uid())
        and ta.class_id = e.class_id
        and ta.school_id = e.school_id
    )
    or exists (
      select 1
      from public.guardians g
      where g.parent_id = (select auth.uid())
        and g.student_id = e.student_id
        and e.school_id = public.auth_school_id()
    )
  );

create or replace function public.gestescola_register_student(
  p_class_id uuid,
  p_enrollment_date date,
  p_student jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_student_id uuid;
  v_full_name text;
  v_class_name text;
begin
  if coalesce(public.auth_role(), '') not in ('admin', 'secretary') then
    raise exception 'Permissão negada para cadastrar alunos';
  end if;

  select p.school_id into v_school_id
  from public.profiles p
  where p.id = (select auth.uid());

  if v_school_id is null or v_school_id <> public.auth_school_id() then
    raise exception 'Conta sem escola válida';
  end if;

  if jsonb_typeof(p_student) <> 'object' then
    raise exception 'Dados do aluno inválidos';
  end if;

  v_full_name := trim(coalesce(p_student ->> 'full_name', ''));
  if length(v_full_name) < 2 or length(v_full_name) > 200 then
    raise exception 'Informe o nome completo do aluno';
  end if;

  if octet_length(p_student::text) > 20000 then
    raise exception 'Os dados do aluno excedem o limite permitido';
  end if;

  select c.name into v_class_name
  from public.classes c
  where c.id = p_class_id
    and c.school_id = v_school_id
    and c.active;
  if v_class_name is null then
    raise exception 'Turma não encontrada nesta escola';
  end if;

  insert into public.students (
    school_id, full_name, preferred_name, email, gender, birth_date,
    birth_place, nationality, identity_document, address, city,
    guardian_name, guardian_relationship, guardian_phone, guardian_email,
    emergency_contact_name, emergency_contact_phone, previous_school,
    admission_date, notes
  )
  values (
    v_school_id,
    v_full_name,
    nullif(trim(p_student ->> 'preferred_name'), ''),
    nullif(trim(p_student ->> 'email'), ''),
    nullif(trim(p_student ->> 'gender'), ''),
    nullif(p_student ->> 'birth_date', '')::date,
    nullif(trim(p_student ->> 'birth_place'), ''),
    nullif(trim(p_student ->> 'nationality'), ''),
    nullif(trim(p_student ->> 'identity_document'), ''),
    nullif(trim(p_student ->> 'address'), ''),
    nullif(trim(p_student ->> 'city'), ''),
    nullif(trim(p_student ->> 'guardian_name'), ''),
    nullif(trim(p_student ->> 'guardian_relationship'), ''),
    nullif(trim(p_student ->> 'guardian_phone'), ''),
    nullif(trim(p_student ->> 'guardian_email'), ''),
    nullif(trim(p_student ->> 'emergency_contact_name'), ''),
    nullif(trim(p_student ->> 'emergency_contact_phone'), ''),
    nullif(trim(p_student ->> 'previous_school'), ''),
    p_enrollment_date,
    nullif(trim(p_student ->> 'notes'), '')
  )
  returning id into v_student_id;

  insert into public.enrollments (
    school_id, student_id, class_id, enrollment_date, status
  )
  values (v_school_id, v_student_id, p_class_id, p_enrollment_date, 'active');

  insert into public.student_history (
    school_id, student_id, class_id, created_by, event_type, event_date, title, description
  )
  values (
    v_school_id,
    v_student_id,
    p_class_id,
    (select auth.uid()),
    'enrollment',
    p_enrollment_date,
    'Admissão e matrícula inicial',
    'Matrícula criada na turma ' || v_class_name || '.'
  );

  return v_student_id;
end;
$$;

create or replace function public.gestescola_enroll_existing_student(
  p_student_id uuid,
  p_class_id uuid,
  p_enrollment_date date
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_class_name text;
begin
  if coalesce(public.auth_role(), '') not in ('admin', 'secretary') then
    raise exception 'Permissão negada para matricular alunos';
  end if;

  select p.school_id into v_school_id
  from public.profiles p
  where p.id = (select auth.uid());

  if v_school_id is null or v_school_id <> public.auth_school_id() then
    raise exception 'Conta sem escola válida';
  end if;

  if not exists (
    select 1 from public.students s
    where s.id = p_student_id
      and s.school_id = v_school_id
      and s.active
  ) then
    raise exception 'Aluno não encontrado nesta escola';
  end if;

  select c.name into v_class_name
  from public.classes c
  where c.id = p_class_id
    and c.school_id = v_school_id
    and c.active;
  if v_class_name is null then
    raise exception 'Turma não encontrada nesta escola';
  end if;

  insert into public.enrollments (
    school_id, student_id, class_id, enrollment_date, status
  )
  values (v_school_id, p_student_id, p_class_id, p_enrollment_date, 'active')
  on conflict (student_id, class_id)
  do update set enrollment_date = excluded.enrollment_date, status = 'active';

  insert into public.student_history (
    school_id, student_id, class_id, created_by, event_type, event_date, title, description
  )
  values (
    v_school_id,
    p_student_id,
    p_class_id,
    (select auth.uid()),
    'enrollment',
    p_enrollment_date,
    'Matrícula ativada',
    'Matrícula ativada na turma ' || v_class_name || '.'
  );

  return p_student_id;
end;
$$;

create or replace function public.gestescola_deactivate_enrollment(
  p_enrollment_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_student_id uuid;
  v_class_id uuid;
  v_class_name text;
begin
  if coalesce(public.auth_role(), '') not in ('admin', 'secretary') then
    raise exception 'Permissão negada para alterar matrículas';
  end if;

  select p.school_id into v_school_id
  from public.profiles p
  where p.id = (select auth.uid());

  update public.enrollments e
  set status = 'inactive'
  where e.id = p_enrollment_id
    and e.school_id = v_school_id
    and e.status = 'active'
  returning e.student_id, e.class_id into v_student_id, v_class_id;

  if v_student_id is null then
    raise exception 'Matrícula ativa não encontrada nesta escola';
  end if;

  select c.name into v_class_name
  from public.classes c
  where c.id = v_class_id;

  insert into public.student_history (
    school_id, student_id, class_id, created_by, event_type, title, description
  )
  values (
    v_school_id,
    v_student_id,
    v_class_id,
    (select auth.uid()),
    'status_change',
    'Matrícula desativada',
    'Matrícula desativada na turma ' || coalesce(v_class_name, 'não informada') || '.'
  );
end;
$$;

create or replace function public.gestescola_add_student_history(
  p_student_id uuid,
  p_event_date date,
  p_title text,
  p_description text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_history_id uuid;
  v_title text := trim(coalesce(p_title, ''));
begin
  if coalesce(public.auth_role(), '') not in ('admin', 'secretary') then
    raise exception 'Permissão negada para alterar o histórico do aluno';
  end if;

  select p.school_id into v_school_id
  from public.profiles p
  where p.id = (select auth.uid());

  if v_school_id is null or not exists (
    select 1 from public.students s
    where s.id = p_student_id
      and s.school_id = v_school_id
  ) then
    raise exception 'Aluno não encontrado nesta escola';
  end if;

  if length(v_title) < 2 or length(v_title) > 160
     or length(coalesce(p_description, '')) > 2000 then
    raise exception 'Informe um título válido e uma descrição com até 2000 caracteres';
  end if;

  insert into public.student_history (
    school_id, student_id, created_by, event_type, event_date, title, description
  )
  values (
    v_school_id,
    p_student_id,
    (select auth.uid()),
    'note',
    p_event_date,
    v_title,
    nullif(trim(p_description), '')
  )
  returning id into v_history_id;

  return v_history_id;
end;
$$;

revoke all on function public.gestescola_register_student(uuid, date, jsonb) from public, anon;
revoke all on function public.gestescola_enroll_existing_student(uuid, uuid, date) from public, anon;
revoke all on function public.gestescola_deactivate_enrollment(uuid) from public, anon;
revoke all on function public.gestescola_add_student_history(uuid, date, text, text) from public, anon;
grant execute on function public.gestescola_register_student(uuid, date, jsonb) to authenticated;
grant execute on function public.gestescola_enroll_existing_student(uuid, uuid, date) to authenticated;
grant execute on function public.gestescola_deactivate_enrollment(uuid) to authenticated;
grant execute on function public.gestescola_add_student_history(uuid, date, text, text) to authenticated;
grant execute on function public.gestescola_finance_students() to authenticated;
grant execute on function public.gestescola_finance_can_record_student(uuid, uuid) to authenticated;

revoke all on public.gestescola_class_roster from public, anon;
grant select on public.gestescola_class_roster to authenticated, service_role;
