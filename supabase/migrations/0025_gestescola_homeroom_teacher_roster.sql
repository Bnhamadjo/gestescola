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
join public.classes c on c.id = e.class_id and c.school_id = e.school_id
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
      public.auth_role() = 'teacher'
      and c.homeroom_teacher_id = (select auth.uid())
      and e.school_id = public.auth_school_id()
    )
    or (
      private.gestescola_is_guardian_of(e.student_id)
      and e.school_id = public.auth_school_id()
    )
  );
