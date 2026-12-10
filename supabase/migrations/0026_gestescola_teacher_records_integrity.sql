do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.grades'::regclass
      and conname = 'grades_assessment_type_check'
  ) then
    alter table public.grades
      add constraint grades_assessment_type_check
      check (assessment_type in ('exam', 'quiz', 'assignment', 'project')) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.grades'::regclass
      and conname = 'grades_term_check'
  ) then
    alter table public.grades
      add constraint grades_term_check
      check (term in ('1', '2', '3', '4')) not valid;
  end if;
end
$$;

drop policy if exists teacher_attendance_today on public.attendance;
drop policy if exists attendance_teacher_today on public.attendance;
drop policy if exists attendance_teacher_read_today on public.attendance;
drop policy if exists attendance_teacher_insert_today on public.attendance;
drop policy if exists attendance_teacher_update_today on public.attendance;

create policy attendance_teacher_read_today
on public.attendance
for select
to authenticated
using (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and date = current_date
  and exists (
    select 1
    from public.teaching_assignments ta
    where ta.teacher_id = (select auth.uid())
      and ta.class_id = attendance.class_id
      and ta.subject_id = attendance.subject_id
  )
);

create policy attendance_teacher_insert_today
on public.attendance
for insert
to authenticated
with check (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and date = current_date
  and exists (
    select 1
    from public.teaching_assignments ta
    where ta.teacher_id = (select auth.uid())
      and ta.class_id = attendance.class_id
      and ta.subject_id = attendance.subject_id
  )
);

create policy attendance_teacher_update_today
on public.attendance
for update
to authenticated
using (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and date = current_date
  and exists (
    select 1
    from public.teaching_assignments ta
    where ta.teacher_id = (select auth.uid())
      and ta.class_id = attendance.class_id
      and ta.subject_id = attendance.subject_id
  )
)
with check (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and date = current_date
  and exists (
    select 1
    from public.teaching_assignments ta
    where ta.teacher_id = (select auth.uid())
      and ta.class_id = attendance.class_id
      and ta.subject_id = attendance.subject_id
  )
);
