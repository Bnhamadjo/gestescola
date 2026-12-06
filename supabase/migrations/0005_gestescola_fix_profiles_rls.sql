-- gestEscola · Migration 005 · corrigir recursão das policies de perfis

create or replace function public.auth_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select coalesce(
    nullif(auth.jwt()->'app_metadata'->>'school_id', '')::uuid,
    (select p.school_id from public.profiles p where p.id = auth.uid())
  );
$$;

create or replace function public.auth_role()
returns text
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select coalesce(
    auth.jwt()->'app_metadata'->>'role',
    (select p.role::text from public.profiles p where p.id = auth.uid())
  );
$$;

alter function public.auth_school_id() owner to postgres;
alter function public.auth_role() owner to postgres;

revoke all on function public.auth_school_id() from public, anon;
revoke all on function public.auth_role() from public, anon;
grant execute on function public.auth_school_id() to authenticated, service_role;
grant execute on function public.auth_role() to authenticated, service_role;
