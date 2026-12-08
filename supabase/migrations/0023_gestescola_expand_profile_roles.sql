alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (
    role::text in (
      'super_admin',
      'admin',
      'secretary',
      'finance',
      'teacher',
      'student',
      'parent'
    )
  );

notify pgrst, 'reload schema';
