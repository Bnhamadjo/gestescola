-- gestEscola · Migration 007 · recriar policies de profiles sem recursão

do $$
declare
  policy_name text;
begin
  for policy_name in
    select p.policyname
    from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = 'profiles'
  loop
    execute format('drop policy %I on public.profiles', policy_name);
  end loop;
end
$$;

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

create policy profiles_read_scoped
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or public.auth_role() = 'super_admin'
  or (
    school_id = public.auth_school_id()
    and public.auth_role() in ('admin', 'teacher', 'student', 'parent')
  )
);

create policy profiles_admin_insert
on public.profiles
for insert
to authenticated
with check (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and school_id = public.auth_school_id()
    and role <> 'super_admin'
  )
);

create policy profiles_admin_update
on public.profiles
for update
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and school_id = public.auth_school_id()
  )
)
with check (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and school_id = public.auth_school_id()
    and role <> 'super_admin'
  )
);

create policy profiles_self_update
on public.profiles
for update
to authenticated
using (id = (select auth.uid()))
with check (
  id = (select auth.uid())
  and role::text = public.auth_role()
  and school_id is not distinct from public.auth_school_id()
);
