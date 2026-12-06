-- gestEscola · Migration 006 · remover leitura recursiva de profiles nas policies

create or replace function public.auth_school_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select nullif(auth.jwt()->'app_metadata'->>'school_id', '')::uuid;
$$;

create or replace function public.auth_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select auth.jwt()->'app_metadata'->>'role';
$$;

revoke all on function public.auth_school_id() from public, anon;
revoke all on function public.auth_role() from public, anon;
grant execute on function public.auth_school_id() to authenticated, service_role;
grant execute on function public.auth_role() to authenticated, service_role;

update auth.users u
set raw_app_meta_data =
  (coalesce(u.raw_app_meta_data, '{}'::jsonb) - 'role' - 'school_id')
  || jsonb_strip_nulls(jsonb_build_object(
    'role', p.role::text,
    'school_id', p.school_id
  ))
from public.profiles p
where p.id = u.id;
