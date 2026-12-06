-- Breaks the students <-> guardians RLS dependency without exposing guardian
-- lookups as a callable function in the public PostgREST schema.
create schema if not exists private;
grant usage on schema private to authenticated, service_role;

create or replace function private.gestescola_is_guardian_of(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.guardians g
    where g.student_id = p_student_id
      and g.parent_id = (select auth.uid())
  );
$$;

revoke all on function private.gestescola_is_guardian_of(uuid) from public, anon;
grant execute on function private.gestescola_is_guardian_of(uuid) to authenticated, service_role;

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
        and private.gestescola_is_guardian_of(students.id)
      )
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
        and private.gestescola_is_guardian_of(student_history.student_id)
      )
    )
  )
);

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
        and private.gestescola_is_guardian_of(enrollments.student_id)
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
        or private.gestescola_is_guardian_of(grades.student_id)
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
        or private.gestescola_is_guardian_of(attendance.student_id)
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
  or private.gestescola_is_guardian_of(school_payments.student_id)
);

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
            or private.gestescola_is_guardian_of(s.id)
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
    or (
      private.gestescola_is_guardian_of(e.student_id)
      and e.school_id = public.auth_school_id()
    )
  );

revoke all on public.gestescola_class_roster from public, anon;
grant select on public.gestescola_class_roster to authenticated, service_role;
