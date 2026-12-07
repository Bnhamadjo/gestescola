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

notify pgrst, 'reload schema';
