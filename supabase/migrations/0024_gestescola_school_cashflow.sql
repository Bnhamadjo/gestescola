create table public.school_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_number text not null unique
    default ('EXP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  school_id uuid not null references public.schools(id),
  category text not null check (
    category in ('salaries', 'utilities', 'supplies', 'maintenance', 'transport', 'food', 'other')
  ),
  payee text check (payee is null or length(trim(payee)) <= 160),
  description text not null check (length(trim(description)) between 2 and 200),
  amount bigint not null check (amount > 0),
  currency text not null default 'XOF' check (currency = 'XOF'),
  payment_method text not null check (
    payment_method in ('cash', 'bank_transfer', 'mobile_money', 'check', 'other')
  ),
  payment_date date not null default current_date,
  reference text check (reference is null or length(reference) <= 120),
  status text not null default 'confirmed' check (status in ('confirmed', 'voided')),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index school_expenses_school_date_idx
  on public.school_expenses(school_id, payment_date desc);

alter table public.school_expenses enable row level security;
revoke all on public.school_expenses from public, anon;
grant select, insert on public.school_expenses to authenticated;
grant update (status) on public.school_expenses to authenticated;

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id),
  actor_id uuid references public.profiles(id),
  table_name text not null,
  record_id uuid,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from public, anon, authenticated;
grant select on public.audit_log to authenticated;

drop policy if exists audit_admin_read on public.audit_log;
create policy audit_admin_read
on public.audit_log
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and school_id = public.auth_school_id()
  )
);

create policy school_expenses_read_scoped
on public.school_expenses
for select
to authenticated
using (
  public.auth_role() in ('admin', 'finance')
  and school_id = public.auth_school_id()
);

create policy school_expenses_insert_scoped
on public.school_expenses
for insert
to authenticated
with check (
  public.auth_role() in ('admin', 'finance')
  and school_id = public.auth_school_id()
  and recorded_by = (select auth.uid())
);

create policy school_expenses_void_scoped
on public.school_expenses
for update
to authenticated
using (
  public.auth_role() in ('admin', 'finance')
  and school_id = public.auth_school_id()
)
with check (
  public.auth_role() in ('admin', 'finance')
  and school_id = public.auth_school_id()
  and status = 'voided'
);

create or replace function public.gestescola_cashflow_summary(
  p_start_date date,
  p_end_date date
)
returns table (income numeric, expenses numeric, balance numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with totals as (
    select
      coalesce((
        select sum(p.amount)
        from public.school_payments p
        where p.school_id = public.auth_school_id()
          and p.status = 'confirmed'
          and p.payment_date >= p_start_date
          and p.payment_date < p_end_date
      ), 0)::numeric as income,
      coalesce((
        select sum(e.amount)
        from public.school_expenses e
        where e.school_id = public.auth_school_id()
          and e.status = 'confirmed'
          and e.payment_date >= p_start_date
          and e.payment_date < p_end_date
      ), 0)::numeric as expenses
  )
  select totals.income, totals.expenses, totals.income - totals.expenses
  from totals
  where p_start_date is not null
    and p_end_date is not null
    and p_start_date < p_end_date
    and public.auth_role() in ('admin', 'finance')
    and public.auth_school_id() is not null;
$$;

revoke all on function public.gestescola_cashflow_summary(date, date) from public, anon;
grant execute on function public.gestescola_cashflow_summary(date, date) to authenticated;

create or replace function public.audit_school_operations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_record_id uuid;
  v_payload jsonb;
begin
  v_record_id := coalesce(new.id, old.id);

  if tg_table_name = 'guardians' then
    select s.school_id into v_school_id
    from public.students s
    where s.id = coalesce(new.student_id, old.student_id);
  else
    v_school_id := coalesce(new.school_id, old.school_id);
  end if;

  v_payload := jsonb_build_object('table_name', tg_table_name);
  if tg_table_name = 'school_expenses' then
    v_payload := v_payload || jsonb_build_object(
      'category', coalesce(new.category, old.category),
      'amount', coalesce(new.amount, old.amount),
      'status', coalesce(new.status, old.status)
    );
  elsif tg_table_name = 'enrollments' then
    v_payload := v_payload || jsonb_build_object(
      'student_id', coalesce(new.student_id, old.student_id),
      'class_id', coalesce(new.class_id, old.class_id),
      'status', coalesce(new.status, old.status)
    );
  elsif tg_table_name = 'guardians' then
    v_payload := v_payload || jsonb_build_object(
      'student_id', coalesce(new.student_id, old.student_id),
      'parent_id', coalesce(new.parent_id, old.parent_id)
    );
  elsif tg_table_name = 'student_history' then
    v_payload := v_payload || jsonb_build_object(
      'event_type', coalesce(new.event_type, old.event_type),
      'category', coalesce(new.category, old.category)
    );
  else
    v_payload := v_payload || jsonb_build_object('record_id', v_record_id);
  end if;

  insert into public.audit_log(school_id, actor_id, table_name, record_id, action, payload)
  values (
    v_school_id,
    auth.uid(),
    tg_table_name,
    v_record_id,
    tg_op,
    v_payload
  );

  return coalesce(new, old);
end;
$$;

create trigger trg_school_expenses_audit
after insert or update or delete on public.school_expenses
for each row execute function public.audit_school_operations();

create trigger trg_students_operations_audit
after insert or update or delete on public.students
for each row execute function public.audit_school_operations();

create trigger trg_enrollments_operations_audit
after insert or update or delete on public.enrollments
for each row execute function public.audit_school_operations();

create trigger trg_guardians_operations_audit
after insert or update or delete on public.guardians
for each row execute function public.audit_school_operations();

create trigger trg_student_history_operations_audit
after insert or update or delete on public.student_history
for each row execute function public.audit_school_operations();

notify pgrst, 'reload schema';
