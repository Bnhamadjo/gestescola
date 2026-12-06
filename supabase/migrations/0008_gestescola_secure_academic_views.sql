-- gestEscola · Migration 008 · segurança e cálculo das views acadêmicas

create or replace view public.gestescola_student_term_averages
with (security_invoker = true)
as
select
  g.school_id,
  g.student_id,
  g.subject_id,
  g.term,
  sum(g.score * g.weight) / nullif(sum(g.weight), 0) as weighted_average
from public.grades g
where g.active = true
group by g.school_id, g.student_id, g.subject_id, g.term;

create or replace view public.gestescola_student_attendance_pct
with (security_invoker = true)
as
select
  a.school_id,
  a.student_id,
  a.class_id,
  sum(
    case
      when a.status = 'present' then 1
      when a.status = 'late' then 0.5
      else 0
    end
  ) * 100.0 / nullif(count(*) filter (where a.status <> 'justified'), 0) as attendance_pct
from public.attendance a
where a.active = true
group by a.school_id, a.student_id, a.class_id;

create or replace view public.gestescola_class_roster
with (security_invoker = true)
as
select
  e.school_id,
  e.class_id,
  p.id as student_id,
  p.full_name,
  p.email,
  e.status
from public.enrollments e
join public.profiles p on p.id = e.student_id
where e.status = 'active'
  and p.active = true
  and (
    public.auth_role() in ('admin', 'super_admin')
    or e.student_id = (select auth.uid())
    or exists (
      select 1
      from public.teaching_assignments ta
      where ta.teacher_id = (select auth.uid())
        and ta.class_id = e.class_id
    )
    or exists (
      select 1
      from public.guardians g
      where g.parent_id = (select auth.uid())
        and g.student_id = e.student_id
    )
  );

revoke all on public.gestescola_student_term_averages,
  public.gestescola_student_attendance_pct,
  public.gestescola_class_roster
from public, anon;

grant select on public.gestescola_student_term_averages,
  public.gestescola_student_attendance_pct,
  public.gestescola_class_roster
to authenticated, service_role;
