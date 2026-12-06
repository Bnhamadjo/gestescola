-- gestEscola · Migration 013 · compatibilidade e acesso global às escolas

alter table public.schools
  add column if not exists grade_edit_days integer not null default 30;

alter table public.schools enable row level security;

grant select, insert on public.schools to authenticated;

drop policy if exists schools_super_admin_all on public.schools;
create policy schools_super_admin_all
on public.schools
for all
to authenticated
using (public.auth_role() = 'super_admin')
with check (public.auth_role() = 'super_admin');

drop policy if exists schools_own_read on public.schools;
create policy schools_own_read
on public.schools
for select
to authenticated
using (id = public.auth_school_id());
