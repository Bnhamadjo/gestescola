-- gestEscola · Migration 012 · secretaria e finanças com acesso por função

do $$
begin
  if to_regtype('public.gestescola_role') is not null then
    execute 'alter type public.gestescola_role add value if not exists ''secretary''';
    execute 'alter type public.gestescola_role add value if not exists ''finance''';
  end if;
end
$$;

alter table public.announcements
  add column if not exists active boolean not null default true;

drop policy if exists profiles_read_scoped on public.profiles;
create policy profiles_read_scoped
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or public.auth_role() = 'super_admin'
  or (
    school_id = public.auth_school_id()
    and public.auth_role() in ('admin', 'teacher', 'student', 'parent')
  )
  or (
    school_id = public.auth_school_id()
    and public.auth_role() = 'secretary'
    and role::text in ('student', 'parent')
  )
);

drop policy if exists subjects_tenant on public.subjects;
create policy subjects_read_scoped
on public.subjects
for select
to authenticated
using (
  public.auth_role() in ('super_admin', 'admin', 'teacher', 'student', 'parent', 'secretary')
  and (public.auth_role() = 'super_admin' or school_id = public.auth_school_id())
);
create policy subjects_admin_manage
on public.subjects
for all
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
)
with check (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);

drop policy if exists classes_tenant on public.classes;
create policy classes_read_scoped
on public.classes
for select
to authenticated
using (
  public.auth_role() in ('super_admin', 'admin', 'teacher', 'student', 'parent', 'secretary')
  and (public.auth_role() = 'super_admin' or school_id = public.auth_school_id())
);
create policy classes_admin_manage
on public.classes
for all
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
)
with check (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);

drop policy if exists assignments_tenant on public.teaching_assignments;
create policy assignments_read_scoped
on public.teaching_assignments
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    school_id = public.auth_school_id()
    and (
      public.auth_role() = 'admin'
      or (public.auth_role() = 'teacher' and teacher_id = (select auth.uid()))
    )
  )
);
create policy assignments_admin_manage
on public.teaching_assignments
for all
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
)
with check (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);

drop policy if exists enrollments_tenant on public.enrollments;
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
      or (public.auth_role() = 'student' and student_id = (select auth.uid()))
      or (
        public.auth_role() = 'parent'
        and exists (
          select 1
          from public.guardians g
          where g.parent_id = (select auth.uid())
            and g.student_id = enrollments.student_id
        )
      )
      or (
        public.auth_role() = 'teacher'
        and exists (
          select 1
          from public.teaching_assignments ta
          where ta.teacher_id = (select auth.uid())
            and ta.class_id = enrollments.class_id
        )
      )
    )
  )
);
create policy enrollments_admin_secretary_manage
on public.enrollments
for all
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
    select 1 from public.profiles p
    where p.id = enrollments.student_id
      and p.school_id = enrollments.school_id
      and p.role::text = 'student'
  )
  and exists (
    select 1 from public.classes c
    where c.id = enrollments.class_id
      and c.school_id = enrollments.school_id
  )
);

drop policy if exists guardians_parent_read on public.guardians;
drop policy if exists guardians_admin_manage on public.guardians;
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
      from public.profiles parent_profile
      join public.profiles student_profile
        on student_profile.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role::text = 'parent'
        and student_profile.role::text = 'student'
        and parent_profile.school_id = public.auth_school_id()
        and student_profile.school_id = public.auth_school_id()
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
      select 1
      from public.profiles parent_profile
      join public.profiles student_profile
        on student_profile.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role::text = 'parent'
        and student_profile.role::text = 'student'
        and parent_profile.school_id = public.auth_school_id()
        and student_profile.school_id = public.auth_school_id()
    )
  )
)
with check (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() in ('admin', 'secretary')
    and exists (
      select 1
      from public.profiles parent_profile
      join public.profiles student_profile
        on student_profile.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role::text = 'parent'
        and student_profile.role::text = 'student'
        and parent_profile.school_id = public.auth_school_id()
        and student_profile.school_id = public.auth_school_id()
    )
  )
);

create or replace function public.gestescola_finance_students()
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name
  from public.profiles p
  where public.auth_role() = 'finance'
    and p.school_id = public.auth_school_id()
    and p.role::text = 'student'
    and p.active
  order by p.full_name, p.id;
$$;
revoke all on function public.gestescola_finance_students() from public, anon;
grant execute on function public.gestescola_finance_students() to authenticated;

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
      from public.profiles p
      where p.id = p_student_id
        and p.school_id = p_school_id
        and p.role::text = 'student'
        and p.active
    );
$$;
revoke all on function public.gestescola_finance_can_record_student(uuid, uuid) from public, anon;
grant execute on function public.gestescola_finance_can_record_student(uuid, uuid) to authenticated;

create policy school_payments_finance_read
on public.school_payments
for select
to authenticated
using (
  public.auth_role() = 'finance'
  and school_id = public.auth_school_id()
);
create policy school_payments_finance_insert
on public.school_payments
for insert
to authenticated
with check (
  public.gestescola_finance_can_record_student(student_id, school_id)
  and recorded_by = (select auth.uid())
);
create policy school_payments_finance_void
on public.school_payments
for update
to authenticated
using (
  public.auth_role() = 'finance'
  and school_id = public.auth_school_id()
)
with check (
  public.auth_role() = 'finance'
  and school_id = public.auth_school_id()
  and status = 'voided'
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
        where e.student_id = (select auth.uid())
          and e.class_id = announcements.class_id
          and e.status = 'active'
      )
    )
  )
);
