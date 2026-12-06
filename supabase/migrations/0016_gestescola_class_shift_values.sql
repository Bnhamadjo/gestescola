do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.classes'::regclass
      and conname = 'classes_shift_check'
  ) then
    alter table public.classes
      add constraint classes_shift_check
      check (shift in ('morning', 'afternoon', 'evening'))
      not valid;
  end if;
end
$$;
