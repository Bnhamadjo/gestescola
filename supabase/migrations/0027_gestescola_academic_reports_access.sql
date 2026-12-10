create policy grades_school_reports_read
on public.grades
for select
to authenticated
using (
  public.auth_role() in ('admin', 'secretary')
  and school_id = public.auth_school_id()
);

create policy attendance_school_reports_read
on public.attendance
for select
to authenticated
using (
  public.auth_role() in ('admin', 'secretary')
  and school_id = public.auth_school_id()
);

create policy attendance_teacher_reports_read
on public.attendance
for select
to authenticated
using (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and exists (
    select 1
    from public.teaching_assignments ta
    where ta.teacher_id = (select auth.uid())
      and ta.class_id = attendance.class_id
      and ta.subject_id = attendance.subject_id
  )
);
