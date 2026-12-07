drop policy if exists announcements_write on public.announcements;

grant insert on public.announcements to authenticated;

create policy announcements_write
on public.announcements
for insert
to authenticated
with check (
  public.auth_role() in ('admin', 'teacher')
  and school_id = public.auth_school_id()
  and author_id = (select auth.uid())
  and audience in ('all', 'admin', 'teacher', 'student', 'parent', 'class')
  and (
    (
      audience = 'class'
      and class_id is not null
      and exists (
        select 1
        from public.classes c
        where c.id = announcements.class_id
          and c.school_id = announcements.school_id
          and c.active
      )
    )
    or (audience <> 'class' and class_id is null)
  )
);

notify pgrst, 'reload schema';
