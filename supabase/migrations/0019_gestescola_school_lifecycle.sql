create schema if not exists private;
grant usage on schema private to authenticated, service_role;

alter table public.schools
  add column if not exists lifecycle_status text not null default 'active';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.schools'::regclass
      and conname = 'schools_lifecycle_status_check'
  ) then
    alter table public.schools
      add constraint schools_lifecycle_status_check
      check (lifecycle_status in ('active', 'hibernated', 'cancelled', 'suppressed'));
  end if;
end
$$;

update public.schools
set lifecycle_status = 'hibernated'
where active = false
  and lifecycle_status = 'active';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.schools'::regclass
      and conname = 'schools_lifecycle_active_consistency_check'
  ) then
    alter table public.schools
      add constraint schools_lifecycle_active_consistency_check
      check (active = (lifecycle_status = 'active'));
  end if;
end
$$;

create table if not exists public.school_lifecycle_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  changed_by uuid references public.profiles(id) on delete set null,
  previous_status text not null,
  new_status text not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint school_lifecycle_event_status_check
    check (
      previous_status in ('active', 'hibernated', 'cancelled', 'suppressed')
      and new_status in ('active', 'hibernated', 'cancelled', 'suppressed')
    )
);

alter table public.school_lifecycle_events enable row level security;
revoke all on public.school_lifecycle_events from public, anon, authenticated;
grant select on public.school_lifecycle_events to authenticated;

drop policy if exists school_lifecycle_events_super_admin_read on public.school_lifecycle_events;
create policy school_lifecycle_events_super_admin_read
on public.school_lifecycle_events
for select
to authenticated
using (public.auth_role() = 'super_admin');

create or replace function private.gestescola_operational_school_id(p_school_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.schools s
  where s.id = p_school_id
    and s.active
    and s.lifecycle_status = 'active';
$$;

alter function private.gestescola_operational_school_id(uuid) owner to postgres;
revoke all on function private.gestescola_operational_school_id(uuid) from public, anon;
grant execute on function private.gestescola_operational_school_id(uuid) to authenticated, service_role;

create or replace function public.auth_school_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select private.gestescola_operational_school_id(
    nullif(auth.jwt()->'app_metadata'->>'school_id', '')::uuid
  );
$$;

revoke all on function public.auth_school_id() from public, anon;
grant execute on function public.auth_school_id() to authenticated, service_role;

drop policy if exists schools_own_read on public.schools;
create policy schools_own_read
on public.schools
for select
to authenticated
using (
  public.auth_role() in ('admin', 'secretary', 'finance', 'teacher', 'student', 'parent')
  and id = nullif(auth.jwt()->'app_metadata'->>'school_id', '')::uuid
);

drop policy if exists guardians_read_scoped on public.guardians;
create policy guardians_read_scoped
on public.guardians
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    parent_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = guardians.parent_id
        and p.school_id = public.auth_school_id()
    )
  )
  or (
    public.auth_role() in ('admin', 'secretary')
    and exists (
      select 1
      from public.profiles parent_profile
      join public.students student_record
        on student_record.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role::text = 'parent'
        and parent_profile.school_id = public.auth_school_id()
        and student_record.school_id = public.auth_school_id()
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
        public.auth_role() = 'super_admin'
        or (
          school_id = public.auth_school_id()
          and (
            exists (
              select 1 from public.students s
              where s.id = grades.student_id
                and s.profile_id = (select auth.uid())
            )
            or private.gestescola_is_guardian_of(grades.student_id)
          )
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
        public.auth_role() = 'super_admin'
        or (
          school_id = public.auth_school_id()
          and (
            exists (
              select 1 from public.students s
              where s.id = attendance.student_id
                and s.profile_id = (select auth.uid())
            )
            or private.gestescola_is_guardian_of(attendance.student_id)
          )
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
    school_id = public.auth_school_id()
    and (
      public.auth_role() in ('admin', 'finance')
      or exists (
        select 1 from public.students s
        where s.id = school_payments.student_id
          and s.profile_id = (select auth.uid())
      )
      or (
        public.auth_role() = 'parent'
        and private.gestescola_is_guardian_of(school_payments.student_id)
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
      e.school_id = public.auth_school_id()
      and (
        public.auth_role() in ('admin', 'secretary')
        or s.profile_id = (select auth.uid())
        or (
          public.auth_role() = 'teacher'
          and exists (
            select 1
            from public.teaching_assignments ta
            where ta.teacher_id = (select auth.uid())
              and ta.class_id = e.class_id
              and ta.school_id = e.school_id
          )
        )
        or (
          public.auth_role() = 'parent'
          and private.gestescola_is_guardian_of(e.student_id)
        )
      )
    )
  );

create or replace function public.gestescola_set_school_lifecycle(
  p_school_id uuid,
  p_status text,
  p_reason text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_status text;
  v_status text := trim(coalesce(p_status, ''));
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if public.auth_role() <> 'super_admin' or (select auth.uid()) is null then
    raise exception 'Somente o superadmin pode alterar o estado de uma instituição';
  end if;

  if v_status not in ('active', 'hibernated', 'cancelled', 'suppressed') then
    raise exception 'Estado de instituição inválido';
  end if;

  if length(coalesce(v_reason, '')) > 500 then
    raise exception 'O motivo deve ter no máximo 500 caracteres';
  end if;

  select s.lifecycle_status into v_previous_status
  from public.schools s
  where s.id = p_school_id
  for update;

  if not found then
    raise exception 'Instituição não encontrada';
  end if;

  if v_previous_status = v_status then
    return v_status;
  end if;

  update public.schools
  set lifecycle_status = v_status,
      active = (v_status = 'active')
  where id = p_school_id;

  insert into public.school_lifecycle_events (
    school_id, changed_by, previous_status, new_status, reason
  )
  values (
    p_school_id,
    (select auth.uid()),
    v_previous_status,
    v_status,
    v_reason
  );

  return v_status;
end;
$$;

alter function public.gestescola_set_school_lifecycle(uuid, text, text) owner to postgres;
revoke all on function public.gestescola_set_school_lifecycle(uuid, text, text) from public, anon;
grant execute on function public.gestescola_set_school_lifecycle(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
