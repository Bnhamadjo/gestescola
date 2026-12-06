-- gestEscola · Migration 010 · data oficial do servidor para frequência

create or replace function public.gestescola_current_date()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select current_date;
$$;

revoke all on function public.gestescola_current_date() from public, anon;
grant execute on function public.gestescola_current_date() to authenticated, service_role;
