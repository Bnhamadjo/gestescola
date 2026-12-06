-- gestEscola · Migration 009 · limitar vínculos familiares à escola do admin

drop policy if exists guardians_parent_read on public.guardians;
drop policy if exists guardians_admin_manage on public.guardians;

create policy guardians_parent_read
on public.guardians
for select
to authenticated
using (
  parent_id = (select auth.uid())
  or public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and exists (
      select 1
      from public.profiles parent_profile
      join public.profiles student_profile
        on student_profile.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role = 'parent'
        and student_profile.role = 'student'
        and parent_profile.school_id = public.auth_school_id()
        and student_profile.school_id = public.auth_school_id()
    )
  )
);

create policy guardians_admin_manage
on public.guardians
for all
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and exists (
      select 1
      from public.profiles parent_profile
      join public.profiles student_profile
        on student_profile.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role = 'parent'
        and student_profile.role = 'student'
        and parent_profile.school_id = public.auth_school_id()
        and student_profile.school_id = public.auth_school_id()
    )
  )
)
with check (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and exists (
      select 1
      from public.profiles parent_profile
      join public.profiles student_profile
        on student_profile.id = guardians.student_id
      where parent_profile.id = guardians.parent_id
        and parent_profile.role = 'parent'
        and student_profile.role = 'student'
        and parent_profile.school_id = public.auth_school_id()
        and student_profile.school_id = public.auth_school_id()
    )
  )
);
