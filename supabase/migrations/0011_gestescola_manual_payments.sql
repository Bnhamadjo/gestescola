-- gestEscola · Migration 011 · pagamentos escolares manuais e recibos

create table public.school_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text generated always as ('REC-' || upper(substr(id::text, 1, 8))) stored unique,
  school_id uuid not null references public.schools(id),
  student_id uuid not null references public.profiles(id),
  amount bigint not null check (amount > 0),
  currency text not null default 'XOF' check (currency = 'XOF'),
  payment_method text not null check (
    payment_method in ('cash', 'bank_transfer', 'mobile_money', 'check', 'other')
  ),
  purpose text not null check (length(trim(purpose)) between 2 and 120),
  payment_date date not null default current_date,
  reference text check (reference is null or length(reference) <= 120),
  status text not null default 'confirmed' check (status in ('confirmed', 'voided')),
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index school_payments_school_date_idx
  on public.school_payments(school_id, payment_date desc);
create index school_payments_student_date_idx
  on public.school_payments(student_id, payment_date desc);

alter table public.school_payments enable row level security;

revoke all on public.school_payments from public, anon;
grant select, insert on public.school_payments to authenticated;
grant update (status) on public.school_payments to authenticated;

create policy school_payments_read_scoped
on public.school_payments
for select
to authenticated
using (
  public.auth_role() = 'super_admin'
  or (
    public.auth_role() = 'admin'
    and school_id = public.auth_school_id()
  )
  or student_id = (select auth.uid())
  or exists (
    select 1
    from public.guardians g
    where g.parent_id = (select auth.uid())
      and g.student_id = school_payments.student_id
  )
);

create policy school_payments_admin_insert
on public.school_payments
for insert
to authenticated
with check (
  public.auth_role() = 'admin'
  and school_id = public.auth_school_id()
  and recorded_by = (select auth.uid())
  and exists (
    select 1
    from public.profiles student
    where student.id = school_payments.student_id
      and student.school_id = school_payments.school_id
      and student.role = 'student'
  )
);

create policy school_payments_admin_void
on public.school_payments
for update
to authenticated
using (
  public.auth_role() = 'admin'
  and school_id = public.auth_school_id()
)
with check (
  public.auth_role() = 'admin'
  and school_id = public.auth_school_id()
  and status = 'voided'
);

create or replace function public.audit_school_payments()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_log(school_id, actor_id, table_name, record_id, action, payload)
  values (
    coalesce(new.school_id, old.school_id),
    auth.uid(),
    'school_payments',
    coalesce(new.id, old.id),
    tg_op,
    jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
  );
  return coalesce(new, old);
end;
$$;

create trigger trg_school_payments_audit
after insert or update on public.school_payments
for each row execute function public.audit_school_payments();
