-- UniMetas · esquema completo
-- Ejecutar UNA vez en un proyecto de Supabase nuevo (SQL Editor) o con `supabase db reset` en local.
-- Idea central: el navegador habla directo con Supabase, así que la seguridad vive AQUÍ:
--   * RLS (row level security) = reglas por fila: "¿esta fila te pertenece?"
--   * grants por columna = qué columnas puedes escribir
--   * funciones security definer = acciones de administrador controladas

begin;

-- ---------------------------------------------------------------------------
-- 1. Catálogo académico (lo administra el administrador, lo leen los alumnos)
-- ---------------------------------------------------------------------------
create table public.academic_programs (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null check (length(trim(name)) between 1 and 160),
  campus text
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null check (length(trim(name)) between 1 and 160),
  credits int not null default 3 check (credits between 1 and 12),
  description text
);

create table public.curriculum_subjects (
  program_id uuid not null references public.academic_programs on delete cascade,
  subject_id uuid not null references public.subjects on delete cascade,
  semester int not null check (semester between 1 and 12),
  primary key (program_id, subject_id)
);

create table public.subject_prerequisites (
  subject_id uuid not null references public.subjects on delete cascade,
  prerequisite_id uuid not null references public.subjects on delete cascade,
  primary key (subject_id, prerequisite_id),
  check (subject_id <> prerequisite_id)
);

create table public.professors (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 1 and 160),
  department text
);

create table public.professor_subjects (
  professor_id uuid not null references public.professors on delete cascade,
  subject_id uuid not null references public.subjects on delete cascade,
  primary key (professor_id, subject_id)
);

create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  latitude numeric check (latitude between -90 and 90),
  longitude numeric check (longitude between -180 and 180)
);

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses on delete cascade,
  building text,
  room_code text not null,
  latitude numeric check (latitude between -90 and 90),
  longitude numeric check (longitude between -180 and 180),
  unique (campus_id, room_code)
);

-- ---------------------------------------------------------------------------
-- 2. Personas y roles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  program_id uuid references public.academic_programs on delete set null,
  semester int not null default 1 check (semester between 1 and 16),
  language text not null default 'es' check (language in ('es', 'en')),
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references public.profiles on delete cascade,
  role text not null default 'student' check (role in ('student', 'admin'))
);

-- ---------------------------------------------------------------------------
-- 3. Datos del alumno
-- ---------------------------------------------------------------------------
create table public.student_subjects (
  user_id uuid not null references public.profiles on delete cascade,
  subject_id uuid not null references public.subjects on delete cascade,
  status text not null check (status in ('pending', 'in_progress', 'completed')),
  updated_at timestamptz not null default now(),
  primary key (user_id, subject_id)
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects on delete cascade,
  uploaded_by uuid not null references public.profiles on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  description text,
  category text not null default 'other' check (category in ('exam', 'workshop', 'quiz', 'project', 'guide', 'other')),
  storage_path text unique not null check (split_part(storage_path, '/', 1) = uploaded_by::text),
  file_type text not null check (file_type in ('application/pdf', 'image/png', 'image/jpeg', 'text/plain')),
  file_size bigint not null check (file_size between 1 and 10485760),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  professor_id uuid not null,
  subject_id uuid not null,
  user_id uuid not null references public.profiles on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text not null check (length(trim(comment)) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (professor_id, subject_id, user_id),
  foreign key (professor_id, subject_id) references public.professor_subjects on delete cascade
);

-- "Tus Apuntes": cada cuaderno guarda sus trazos como JSON (puntos de lapicero y resaltador)
create table public.notebooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  content jsonb not null default '{"v":1,"w":600,"h":1600,"strokes":[]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pg_column_size(content) < 6000000)
);

-- Horario semanal del alumno, cargado por él mismo desde el Excel de la universidad.
-- Es privado: cada semestre cambia (profesores, grupos, salones), por eso lo sube cada estudiante.
-- entries = [{ code, name, professor, group, day (1-7), building, room, start "HH:MM", end "HH:MM" }]
create table public.student_schedules (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  source_name text check (source_name is null or length(source_name) <= 200),
  entries jsonb not null default '[]'::jsonb
    check (jsonb_typeof(entries) = 'array' and jsonb_array_length(entries) <= 150),
  updated_at timestamptz not null default now()
);

-- Pagos. Dos métodos:
--   breb: llave Bre-B + comprobante; el administrador lo revisa.
--   card: tarjeta por Wompi; lo crea y lo confirma el servidor (Edge Functions), nunca el navegador.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  payer_name text not null check (length(trim(payer_name)) between 1 and 120),
  payer_email text default (auth.jwt() ->> 'email'),
  amount_cop int check (amount_cop is null or amount_cop >= 0),
  reference text not null check (length(trim(reference)) between 1 and 100),
  method text not null default 'breb' check (method in ('breb', 'card')),
  receipt_path text,
  provider_tx_id text unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  valid_until timestamptz,
  check (method = 'card' or receipt_path is not null)
);
-- Solo un comprobante Bre-B en revisión a la vez (los intentos con tarjeta abandonados no bloquean).
create unique index payments_one_pending on public.payments (user_id) where status = 'pending' and method = 'breb';
create unique index payments_card_reference on public.payments (reference) where method = 'card';

-- Registro mínimo de ingresos (solo para las métricas del administrador)
create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  type text not null default 'login' check (type = 'login'),
  created_at timestamptz not null default now()
);

create index materials_subject on public.materials (subject_id, status);
create index reviews_professor on public.reviews (professor_id, status);
create index events_recent on public.activity_events (created_at, user_id);
create index notebooks_owner on public.notebooks (user_id);

-- ---------------------------------------------------------------------------
-- 4. Funciones
-- ---------------------------------------------------------------------------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin')
$$;

-- ¿Tiene el alumno un pago aprobado y vigente? (habilita "Tus Apuntes")
create function public.has_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.payments
    where user_id = auth.uid() and status = 'approved' and valid_until > now()
  )
$$;

-- Al registrarse en Auth se crea el perfil y el rol 'student'.
-- El rol NUNCA se lee de los datos del formulario: solo un operador puede crear administradores.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nm text;
  pid uuid;
  sem int;
begin
  nm := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'usuario'), '@', 1));
  begin pid := (new.raw_user_meta_data ->> 'program_id')::uuid; exception when others then pid := null; end;
  if pid is not null and not exists (select 1 from public.academic_programs where id = pid) then pid := null; end if;
  begin sem := (new.raw_user_meta_data ->> 'semester')::int; exception when others then sem := 1; end;
  sem := least(greatest(coalesce(sem, 1), 1), 16);
  insert into public.profiles (id, full_name, program_id, semester) values (new.id, left(nm, 120), pid, sem);
  insert into public.user_roles (user_id) values (new.id);
  return new;
end $$;

create trigger unimetas_new_user after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger touch_notebooks before update on public.notebooks
  for each row execute function public.touch_updated();
create trigger touch_student_subjects before update on public.student_subjects
  for each row execute function public.touch_updated();
create trigger touch_student_schedules before update on public.student_schedules
  for each row execute function public.touch_updated();

-- Hasta cuándo queda activo el plan si se aprueba un pago ahora: si aún tiene días, se suman.
create function public.next_valid_until(p_user uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest(now(), coalesce(max(valid_until), now())) + interval '30 days'
  from public.payments where user_id = p_user and status = 'approved'
$$;

-- Si un alumno edita una reseña, vuelve a moderación.
create function public.review_back_to_pending() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.rating is distinct from old.rating or new.comment is distinct from old.comment then
    new.status = 'pending';
  end if;
  return new;
end $$;
create trigger review_edit before update on public.reviews
  for each row execute function public.review_back_to_pending();

-- Acciones del administrador (los alumnos no pueden cambiar estados directamente).
create function public.review_payment(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  update public.payments
     set status = case when p_approve then 'approved' else 'rejected' end,
         note = p_note,
         reviewed_at = now(),
         valid_until = case when p_approve then public.next_valid_until(user_id) else null end
   where id = p_id and status = 'pending';
  if not found then raise exception 'Pago no encontrado o ya revisado'; end if;
end $$;

-- Confirmación de un pago con tarjeta. SOLO la llama la Edge Function del webhook de Wompi
-- (con la clave service_role, en el servidor). Comprueba referencia y valor antes de aprobar.
create function public.confirm_card_payment(p_reference text, p_tx_id text, p_status text, p_amount_in_cents bigint)
returns text
language plpgsql security definer set search_path = '' as $$
declare pay public.payments;
begin
  select * into pay from public.payments where reference = p_reference and method = 'card' for update;
  if not found then return 'unknown_reference'; end if;
  if pay.status <> 'pending' then return 'already_' || pay.status; end if;
  if p_status = 'APPROVED' then
    if pay.amount_cop is null or p_amount_in_cents <> pay.amount_cop::bigint * 100 then
      update public.payments set status = 'rejected', provider_tx_id = p_tx_id, reviewed_at = now(),
             note = 'El valor cobrado no coincide con el del plan' where id = pay.id;
      return 'amount_mismatch';
    end if;
    update public.payments set status = 'approved', provider_tx_id = p_tx_id, reviewed_at = now(),
           note = 'Pago con tarjeta aprobado por Wompi', valid_until = public.next_valid_until(pay.user_id)
     where id = pay.id;
    return 'approved';
  elsif p_status in ('DECLINED', 'VOIDED', 'ERROR') then
    update public.payments set status = 'rejected', provider_tx_id = p_tx_id, reviewed_at = now(),
           note = 'Wompi: ' || p_status where id = pay.id;
    return 'rejected';
  end if;
  return 'ignored';
end $$;

create function public.moderate_item(p_kind text, p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  if p_status not in ('approved', 'rejected', 'pending') then raise exception 'Estado inválido'; end if;
  if p_kind = 'materials' then update public.materials set status = p_status where id = p_id;
  elsif p_kind = 'reviews' then update public.reviews set status = p_status where id = p_id;
  else raise exception 'Tipo inválido'; end if;
end $$;

-- Métricas agregadas: el administrador ve números, nunca datos personales.
create function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator required' using errcode = '42501'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.user_roles where role = 'student'),
    'new_7d', (select count(*) from public.profiles p join public.user_roles r on r.user_id = p.id
                where r.role = 'student' and p.created_at >= now() - interval '7 days'),
    'active_30d', (select count(distinct user_id) from public.activity_events where created_at >= now() - interval '30 days'),
    'logins_by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'count', (
        select count(*) from public.activity_events e where e.created_at::date = d::date)) order by d)
      from generate_series(current_date - 13, current_date, interval '1 day') d), '[]'::jsonb),
    'premium_active', (select count(distinct user_id) from public.payments where status = 'approved' and valid_until > now()),
    'payments_pending', (select count(*) from public.payments where status = 'pending' and method = 'breb'),
    'materials', (select count(*) from public.materials where status = 'approved'),
    'materials_pending', (select count(*) from public.materials where status = 'pending'),
    'reviews', (select count(*) from public.reviews where status = 'approved'),
    'reviews_pending', (select count(*) from public.reviews where status = 'pending'),
    'notebooks', (select count(*) from public.notebooks)
  );
end $$;

-- Solo usuarios con sesión pueden ejecutar las funciones.
revoke all on function public.is_admin() from public;
revoke all on function public.has_access() from public;
revoke all on function public.review_payment(uuid, boolean, text) from public;
revoke all on function public.moderate_item(text, uuid, text) from public;
revoke all on function public.admin_metrics() from public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.has_access() to authenticated;
grant execute on function public.review_payment(uuid, boolean, text) to authenticated;
revoke all on function public.confirm_card_payment(text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.confirm_card_payment(text, text, text, bigint) to service_role;
revoke all on function public.next_valid_until(uuid) from public, anon, authenticated;
grant execute on function public.moderate_item(text, uuid, text) to authenticated;
grant execute on function public.admin_metrics() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Permisos y reglas por fila
-- ---------------------------------------------------------------------------
alter table public.academic_programs enable row level security;
alter table public.subjects enable row level security;
alter table public.curriculum_subjects enable row level security;
alter table public.subject_prerequisites enable row level security;
alter table public.professors enable row level security;
alter table public.professor_subjects enable row level security;
alter table public.campuses enable row level security;
alter table public.classrooms enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.student_subjects enable row level security;
alter table public.materials enable row level security;
alter table public.reviews enable row level security;
alter table public.notebooks enable row level security;
alter table public.payments enable row level security;
alter table public.student_schedules enable row level security;
alter table public.activity_events enable row level security;

revoke all on public.academic_programs, public.subjects, public.curriculum_subjects, public.subject_prerequisites,
  public.professors, public.professor_subjects, public.campuses, public.classrooms, public.student_schedules,
  public.profiles, public.user_roles, public.student_subjects, public.materials, public.reviews,
  public.notebooks, public.payments, public.activity_events from anon, authenticated;

-- Catálogo: lectura para cualquier sesión, escritura solo administrador.
do $$
declare t text;
begin
  foreach t in array array['academic_programs', 'subjects', 'curriculum_subjects', 'subject_prerequisites',
                           'professors', 'professor_subjects', 'campuses', 'classrooms']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy catalog_read on public.%I for select to authenticated using (true)', t);
    execute format('create policy catalog_admin on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Los programas se leen antes de iniciar sesión (formulario de registro).
grant select on public.academic_programs to anon;
create policy programs_public on public.academic_programs for select to anon using (true);

-- Perfil: solo el dueño. El administrador NO ve perfiles.
grant select on public.profiles to authenticated;
grant update (full_name, program_id, semester, language) on public.profiles to authenticated;
create policy profile_read on public.profiles for select to authenticated using (id = auth.uid());
create policy profile_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Rol: se lee el propio; nadie puede escribirlo desde el navegador.
grant select on public.user_roles to authenticated;
create policy role_read on public.user_roles for select to authenticated using (user_id = auth.uid());

-- Avance en la malla: solo el dueño.
grant select, insert, update, delete on public.student_subjects to authenticated;
create policy own_progress on public.student_subjects for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Horario: solo el dueño. El administrador NO lo ve.
grant select, delete on public.student_schedules to authenticated;
grant insert (user_id, source_name, entries) on public.student_schedules to authenticated;
grant update (source_name, entries) on public.student_schedules to authenticated;
create policy own_schedule on public.student_schedules for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Materiales: ven los aprobados, los propios y el administrador (para moderar).
grant select, delete on public.materials to authenticated;
grant insert (subject_id, uploaded_by, title, description, category, storage_path, file_type, file_size)
  on public.materials to authenticated;
create policy materials_read on public.materials for select to authenticated
  using (status = 'approved' or uploaded_by = auth.uid() or public.is_admin());
create policy materials_insert on public.materials for insert to authenticated
  with check (uploaded_by = auth.uid());
create policy materials_delete on public.materials for delete to authenticated
  using (uploaded_by = auth.uid() or public.is_admin());

-- Reseñas: mismas reglas; el estado solo lo cambia el administrador (moderate_item).
grant select, delete on public.reviews to authenticated;
grant insert (professor_id, subject_id, user_id, rating, comment) on public.reviews to authenticated;
grant update (rating, comment) on public.reviews to authenticated;
create policy reviews_read on public.reviews for select to authenticated
  using (status = 'approved' or user_id = auth.uid() or public.is_admin());
create policy reviews_insert on public.reviews for insert to authenticated with check (user_id = auth.uid());
create policy reviews_update on public.reviews for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reviews_delete on public.reviews for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Cuadernos: solo el dueño. El administrador NO los ve. Crear y editar requiere plan activo.
grant select, delete on public.notebooks to authenticated;
grant insert (user_id, name, content) on public.notebooks to authenticated;
grant update (name, content) on public.notebooks to authenticated;
create policy notebooks_read on public.notebooks for select to authenticated using (user_id = auth.uid());
create policy notebooks_insert on public.notebooks for insert to authenticated
  with check (user_id = auth.uid() and public.has_access());
create policy notebooks_update on public.notebooks for update to authenticated
  using (user_id = auth.uid() and public.has_access()) with check (user_id = auth.uid() and public.has_access());
create policy notebooks_delete on public.notebooks for delete to authenticated using (user_id = auth.uid());

-- Pagos: el alumno ve y crea los suyos; el administrador los ve y los revisa con review_payment().
grant select on public.payments to authenticated;
grant insert (payer_name, amount_cop, reference, receipt_path) on public.payments to authenticated;
create policy payments_read on public.payments for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy payments_insert on public.payments for insert to authenticated
  with check (user_id = auth.uid() and method = 'breb' and status = 'pending'
              and split_part(receipt_path, '/', 1) = auth.uid()::text);

-- Ingresos: el alumno solo puede registrar el suyo; nadie los lee directamente.
grant insert (user_id, type) on public.activity_events to authenticated;
create policy events_insert on public.activity_events for insert to authenticated with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 6. Archivos (Storage): buckets privados
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('materials', 'materials', false, 10485760, array['application/pdf', 'text/plain', 'image/png', 'image/jpeg']),
  ('receipts', 'receipts', false, 5242880, array['application/pdf', 'image/png', 'image/jpeg']);

create policy materials_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);
create policy materials_download on storage.objects for select to authenticated
  using (bucket_id = 'materials' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or exists (select 1 from public.materials m where m.storage_path = name and m.status = 'approved')));
create policy materials_cleanup on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = auth.uid()::text);

create policy receipts_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy receipts_download on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

commit;
