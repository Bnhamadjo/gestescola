-- gestEscola · Migration 022 · identidade escolar, campos personalizados e registo diário

alter table public.schools
  add column if not exists card_primary_color text not null default '#1d4ed8',
  add column if not exists card_secondary_color text not null default '#eff6ff',
  add column if not exists card_layout text not null default 'classic',
  add column if not exists card_fields text[] not null
    default array['full_name', 'student_number', 'class', 'academic_year'];

alter table public.schools
  drop constraint if exists schools_card_primary_color_check,
  add constraint schools_card_primary_color_check
    check (card_primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  drop constraint if exists schools_card_secondary_color_check,
  add constraint schools_card_secondary_color_check
    check (card_secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  drop constraint if exists schools_card_layout_check,
  add constraint schools_card_layout_check
    check (card_layout in ('classic', 'compact', 'centered'));

grant update (logo_url, card_primary_color, card_secondary_color, card_layout, card_fields)
  on public.schools to authenticated;

drop policy if exists schools_admin_branding_update on public.schools;
create policy schools_admin_branding_update
on public.schools
for update
to authenticated
using (public.auth_role() = 'admin' and id = public.auth_school_id())
with check (public.auth_role() = 'admin' and id = public.auth_school_id());

create table if not exists public.school_student_fields (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  label text not null check (length(trim(label)) between 2 and 80),
  field_key text not null check (field_key ~ '^[a-z][a-z0-9_]{1,39}$'),
  field_type text not null check (field_type in ('text', 'number', 'date', 'select', 'boolean', 'photo')),
  is_required boolean not null default false,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (school_id, field_key),
  check (
    case
      when field_type = 'select' then
        case
          when jsonb_typeof(options) = 'array' then jsonb_array_length(options) between 1 and 30
          else false
        end
      else true
    end
  )
);

create index if not exists school_student_fields_active_idx
  on public.school_student_fields(school_id, active, sort_order);

alter table public.school_student_fields enable row level security;
revoke all on public.school_student_fields from public, anon;
grant select, insert, update on public.school_student_fields to authenticated;

drop policy if exists school_student_fields_read on public.school_student_fields;
create policy school_student_fields_read
on public.school_student_fields
for select
to authenticated
using (
  school_id = public.auth_school_id()
  and public.auth_role() in ('admin', 'secretary')
);

drop policy if exists school_student_fields_admin_insert on public.school_student_fields;
create policy school_student_fields_admin_insert
on public.school_student_fields
for insert
to authenticated
with check (
  school_id = public.auth_school_id()
  and public.auth_role() = 'admin'
);

drop policy if exists school_student_fields_admin_update on public.school_student_fields;
create policy school_student_fields_admin_update
on public.school_student_fields
for update
to authenticated
using (
  school_id = public.auth_school_id()
  and public.auth_role() = 'admin'
)
with check (
  school_id = public.auth_school_id()
  and public.auth_role() = 'admin'
);

alter table public.students
  add column if not exists custom_fields jsonb not null default '{}'::jsonb;

alter table public.students
  drop constraint if exists students_custom_fields_object_check,
  add constraint students_custom_fields_object_check
    check (jsonb_typeof(custom_fields) = 'object');

alter table public.student_history
  add column if not exists category text;

alter table public.student_history
  drop constraint if exists student_history_event_type_check,
  add constraint student_history_event_type_check
    check (event_type in ('enrollment', 'transfer', 'promotion', 'status_change', 'note', 'daily_record')),
  drop constraint if exists student_history_category_check,
  add constraint student_history_category_check
    check (category is null or category in (
      'attendance', 'behavior', 'punctuality', 'positive', 'academic', 'health', 'other'
    )),
  drop constraint if exists student_history_daily_category_check,
  add constraint student_history_daily_category_check
    check (event_type <> 'daily_record' or category is not null);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('gestescola-school-logos', 'gestescola-school-logos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('gestescola-student-photos', 'gestescola-student-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists school_logo_upload on storage.objects;
create policy school_logo_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'gestescola-school-logos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() = 'admin'
);

drop policy if exists school_logo_update on storage.objects;
create policy school_logo_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'gestescola-school-logos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() = 'admin'
)
with check (
  bucket_id = 'gestescola-school-logos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() = 'admin'
);

drop policy if exists school_logo_delete on storage.objects;
create policy school_logo_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'gestescola-school-logos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() = 'admin'
);

drop policy if exists student_photo_read_school on storage.objects;
create policy student_photo_read_school
on storage.objects
for select
to authenticated
using (
  bucket_id = 'gestescola-student-photos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() in ('admin', 'secretary')
);

drop policy if exists student_photo_insert_school on storage.objects;
create policy student_photo_insert_school
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'gestescola-student-photos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() in ('admin', 'secretary')
);

drop policy if exists student_photo_delete_school on storage.objects;
create policy student_photo_delete_school
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'gestescola-student-photos'
  and (storage.foldername(name))[1] = public.auth_school_id()::text
  and public.auth_role() in ('admin', 'secretary')
);

create or replace function public.gestescola_register_student(
  p_class_id uuid,
  p_enrollment_date date,
  p_student jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_student_id uuid;
  v_full_name text;
  v_class_name text;
  v_custom_fields jsonb := coalesce(p_student -> 'custom_fields', '{}'::jsonb);
  v_custom_entry record;
  v_field public.school_student_fields%rowtype;
  v_value jsonb;
  v_text text;
begin
  if coalesce(public.auth_role(), '') not in ('admin', 'secretary') then
    raise exception 'Permissão negada para cadastrar alunos';
  end if;

  select p.school_id into v_school_id
  from public.profiles p
  where p.id = (select auth.uid());

  if v_school_id is null or v_school_id <> public.auth_school_id() then
    raise exception 'Conta sem escola válida';
  end if;

  if jsonb_typeof(p_student) <> 'object' or jsonb_typeof(v_custom_fields) <> 'object' then
    raise exception 'Dados do aluno inválidos';
  end if;

  v_full_name := trim(coalesce(p_student ->> 'full_name', ''));
  if length(v_full_name) < 2 or length(v_full_name) > 200 then
    raise exception 'Informe o nome completo do aluno';
  end if;

  if octet_length(p_student::text) > 20000 then
    raise exception 'Os dados do aluno excedem o limite permitido';
  end if;

  for v_custom_entry in
    select key, value from jsonb_each(v_custom_fields)
  loop
    select * into v_field
    from public.school_student_fields f
    where f.school_id = v_school_id
      and f.field_key = v_custom_entry.key
      and f.active;
    if not found then
      raise exception 'Campo personalizado inválido ou desativado';
    end if;

    v_value := v_custom_entry.value;
    v_text := v_value #>> '{}';
    if v_value = 'null'::jsonb then
      continue;
    end if;

    if v_field.is_required and v_field.field_type <> 'boolean'
       and coalesce(trim(v_text), '') = '' then
      raise exception 'Preencha o campo obrigatório: %', v_field.label;
    end if;

    case v_field.field_type
      when 'text' then
        if jsonb_typeof(v_value) <> 'string' or length(v_text) > 500 then
          raise exception 'Valor inválido para o campo: %', v_field.label;
        end if;
      when 'number' then
        if jsonb_typeof(v_value) <> 'number' then
          raise exception 'Informe um número válido para o campo: %', v_field.label;
        end if;
      when 'date' then
        if jsonb_typeof(v_value) <> 'string' or v_text !~ '^\d{4}-\d{2}-\d{2}$' then
          raise exception 'Informe uma data válida para o campo: %', v_field.label;
        end if;
        perform v_text::date;
      when 'select' then
        if jsonb_typeof(v_value) <> 'string' or not (v_field.options ? v_text) then
          raise exception 'Selecione uma opção válida para o campo: %', v_field.label;
        end if;
      when 'boolean' then
        if jsonb_typeof(v_value) <> 'boolean' then
          raise exception 'Escolha sim ou não para o campo: %', v_field.label;
        end if;
      when 'photo' then
        if jsonb_typeof(v_value) <> 'string'
           or length(v_text) > 300
           or split_part(v_text, '/', 1) <> v_school_id::text
           or split_part(v_text, '/', 2) <> 'photos'
           or position('..' in v_text) > 0 then
          raise exception 'Fotografia inválida para o campo: %', v_field.label;
        end if;
    end case;
  end loop;

  for v_field in
    select * from public.school_student_fields f
    where f.school_id = v_school_id
      and f.active
      and f.is_required
  loop
    v_value := v_custom_fields -> v_field.field_key;
    if v_value is null or v_value = 'null'::jsonb
       or (v_field.field_type <> 'boolean' and coalesce(trim(v_value #>> '{}'), '') = '') then
      raise exception 'Preencha o campo obrigatório: %', v_field.label;
    end if;
  end loop;

  select c.name into v_class_name
  from public.classes c
  where c.id = p_class_id
    and c.school_id = v_school_id
    and c.active;
  if v_class_name is null then
    raise exception 'Turma não encontrada nesta escola';
  end if;

  insert into public.students (
    school_id, full_name, preferred_name, email, gender, birth_date,
    birth_place, nationality, identity_document, address, city,
    guardian_name, guardian_relationship, guardian_phone, guardian_email,
    emergency_contact_name, emergency_contact_phone, previous_school,
    admission_date, notes, custom_fields
  )
  values (
    v_school_id,
    v_full_name,
    nullif(trim(p_student ->> 'preferred_name'), ''),
    nullif(trim(p_student ->> 'email'), ''),
    nullif(trim(p_student ->> 'gender'), ''),
    nullif(p_student ->> 'birth_date', '')::date,
    nullif(trim(p_student ->> 'birth_place'), ''),
    nullif(trim(p_student ->> 'nationality'), ''),
    nullif(trim(p_student ->> 'identity_document'), ''),
    nullif(trim(p_student ->> 'address'), ''),
    nullif(trim(p_student ->> 'city'), ''),
    nullif(trim(p_student ->> 'guardian_name'), ''),
    nullif(trim(p_student ->> 'guardian_relationship'), ''),
    nullif(trim(p_student ->> 'guardian_phone'), ''),
    nullif(trim(p_student ->> 'guardian_email'), ''),
    nullif(trim(p_student ->> 'emergency_contact_name'), ''),
    nullif(trim(p_student ->> 'emergency_contact_phone'), ''),
    nullif(trim(p_student ->> 'previous_school'), ''),
    p_enrollment_date,
    nullif(trim(p_student ->> 'notes'), ''),
    v_custom_fields
  )
  returning id into v_student_id;

  insert into public.enrollments (
    school_id, student_id, class_id, enrollment_date, status
  )
  values (v_school_id, v_student_id, p_class_id, p_enrollment_date, 'active');

  insert into public.student_history (
    school_id, student_id, class_id, created_by, event_type, event_date, title, description
  )
  values (
    v_school_id,
    v_student_id,
    p_class_id,
    (select auth.uid()),
    'enrollment',
    p_enrollment_date,
    'Admissão e matrícula inicial',
    'Matrícula criada na turma ' || v_class_name || '.'
  );

  return v_student_id;
end;
$$;

create or replace function public.gestescola_add_student_daily_record(
  p_student_id uuid,
  p_event_date date,
  p_category text,
  p_title text,
  p_description text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_history_id uuid;
  v_title text := trim(coalesce(p_title, ''));
begin
  if coalesce(public.auth_role(), '') not in ('admin', 'secretary') then
    raise exception 'Permissão negada para registar o acompanhamento do aluno';
  end if;

  select p.school_id into v_school_id
  from public.profiles p
  where p.id = (select auth.uid());

  if v_school_id is null or v_school_id <> public.auth_school_id()
     or not exists (
       select 1 from public.students s
       where s.id = p_student_id
         and s.school_id = v_school_id
     ) then
    raise exception 'Aluno não encontrado nesta escola';
  end if;

  if p_event_date is null or p_event_date > current_date then
    raise exception 'A data do registo não pode estar no futuro';
  end if;

  if p_category is null or p_category not in ('attendance', 'behavior', 'punctuality', 'positive', 'academic', 'health', 'other') then
    raise exception 'Categoria de acompanhamento inválida';
  end if;

  if length(v_title) < 2 or length(v_title) > 160
     or length(coalesce(p_description, '')) > 2000 then
    raise exception 'Informe um título válido e uma descrição com até 2000 caracteres';
  end if;

  insert into public.student_history (
    school_id, student_id, created_by, event_type, category, event_date, title, description
  )
  values (
    v_school_id,
    p_student_id,
    (select auth.uid()),
    'daily_record',
    p_category,
    p_event_date,
    v_title,
    nullif(trim(p_description), '')
  )
  returning id into v_history_id;

  return v_history_id;
end;
$$;

revoke all on function public.gestescola_add_student_daily_record(uuid, date, text, text, text)
  from public, anon;
grant execute on function public.gestescola_add_student_daily_record(uuid, date, text, text, text)
  to authenticated;

notify pgrst, 'reload schema';
