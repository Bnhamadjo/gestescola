-- gestEscola · Migration 002 · políticas RLS

-- profiles
create policy profiles_own_read on public.profiles for select using (
  id = auth.uid()
  or public.auth_role() = 'super_admin'
  or (public.auth_role() in ('admin','teacher','student','parent') and school_id = public.auth_school_id())
);
create policy profiles_admin_manage on public.profiles for all using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
) with check (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);
create policy profiles_self_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- schools
create policy schools_super_admin_all on public.schools for all using (public.auth_role() = 'super_admin');
create policy schools_own_read on public.schools for select using (id = public.auth_school_id());

-- tenant tables
create policy subjects_tenant on public.subjects for all
  using (school_id = public.auth_school_id() or public.auth_role() = 'super_admin')
  with check (school_id = public.auth_school_id() or public.auth_role() = 'super_admin');
create policy classes_tenant on public.classes for all
  using (school_id = public.auth_school_id() or public.auth_role() = 'super_admin')
  with check (school_id = public.auth_school_id() or public.auth_role() = 'super_admin');
create policy assignments_tenant on public.teaching_assignments for all
  using (school_id = public.auth_school_id() or public.auth_role() = 'super_admin')
  with check (school_id = public.auth_school_id() or public.auth_role() = 'super_admin');
create policy enrollments_tenant on public.enrollments for all
  using (school_id = public.auth_school_id() or public.auth_role() = 'super_admin')
  with check (school_id = public.auth_school_id() or public.auth_role() = 'super_admin');

-- guardians: admin gerencia; responsável lê próprios vínculos
create policy guardians_parent_read on public.guardians for select using (
  parent_id = auth.uid()
  or public.auth_role() in ('admin','super_admin')
);
create policy guardians_admin_manage on public.guardians for all using (
  public.auth_role() in ('admin','super_admin')
) with check (public.auth_role() in ('admin','super_admin'));

-- grades
create policy grades_student_read on public.grades for select using (
  student_id = auth.uid()
  or exists (select 1 from public.guardians g where g.parent_id = auth.uid() and g.student_id = grades.student_id)
);
create policy grades_teacher_read_write on public.grades for all using (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and exists (select 1 from public.teaching_assignments ta
              where ta.teacher_id = auth.uid() and ta.subject_id = grades.subject_id
              and ta.class_id = grades.class_id)
) with check (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and exists (select 1 from public.teaching_assignments ta
              where ta.teacher_id = auth.uid() and ta.subject_id = grades.subject_id
              and ta.class_id = grades.class_id)
);
create policy grades_admin_all on public.grades for all using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
) with check (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);

-- attendance
create policy attendance_student_parent_read on public.attendance for select using (
  student_id = auth.uid()
  or exists (select 1 from public.guardians g where g.parent_id = auth.uid() and g.student_id = attendance.student_id)
);
create policy attendance_teacher_today on public.attendance for all using (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and date = current_date
  and exists (select 1 from public.teaching_assignments ta
              where ta.teacher_id = auth.uid() and ta.class_id = attendance.class_id
              and ta.subject_id = attendance.subject_id)
) with check (
  public.auth_role() = 'teacher'
  and school_id = public.auth_school_id()
  and date = current_date
  and exists (select 1 from public.teaching_assignments ta
              where ta.teacher_id = auth.uid() and ta.class_id = attendance.class_id
              and ta.subject_id = attendance.subject_id)
);
create policy attendance_admin_all on public.attendance for all using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
) with check (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);

-- announcements
create policy announcements_read on public.announcements for select using (
  active
  and school_id = public.auth_school_id()
  and (audience = 'all' or audience = public.auth_role()
       or (audience = 'class' and exists (
         select 1 from public.enrollments e
         where e.student_id = auth.uid() and e.class_id = announcements.class_id and e.status = 'active'
       )))
);
create policy announcements_write on public.announcements for all using (
  school_id = public.auth_school_id()
  and public.auth_role() in ('admin','teacher','super_admin')
) with check (
  school_id = public.auth_school_id()
  and public.auth_role() in ('admin','teacher','super_admin')
);

-- audit_log
create policy audit_admin_read on public.audit_log for select using (
  public.auth_role() = 'super_admin'
  or (public.auth_role() = 'admin' and school_id = public.auth_school_id())
);

insert into storage.buckets(id, name, public) values
  ('gestescola-avatars', 'gestescola-avatars', true),
  ('gestescola-documents', 'gestescola-documents', false)
on conflict (id) do nothing;
