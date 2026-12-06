-- gestEscola · Migration 003 · views acadêmicas

alter table public.grades
  add column if not exists active boolean not null default true;

alter table public.attendance
  add column if not exists active boolean not null default true;

create or replace view public.gestescola_student_term_averages as
select
  g.school_id,
  g.student_id,
  g.subject_id,
  g.term,
  sum(g.score * g.weight) / nullif(sum(g.weight), 0) as weighted_average
from public.grades g
where g.active = true
group by g.school_id, g.student_id, g.subject_id, g.term;

create or replace view public.gestescola_student_attendance_pct as
select
  a.school_id,
  a.student_id,
  a.class_id,
  count(*) filter (where a.status = 'present') * 100.0
    / nullif(count(*) filter (where a.status <> 'justified'), 0) as attendance_pct
from public.attendance a
where a.active = true
group by a.school_id, a.student_id, a.class_id;

create or replace view public.gestescola_class_roster as
select
  e.school_id,
  e.class_id,
  p.id as student_id,
  p.full_name,
  p.email,
  e.status
from public.enrollments e
join public.profiles p on p.id = e.student_id
where e.status = 'active' and p.active = true;
