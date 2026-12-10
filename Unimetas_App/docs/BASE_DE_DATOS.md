# Base de datos (Supabase)

## Migraciones y datos iniciales

Se ejecutan **en orden** en el SQL Editor de Supabase (o con `npx supabase db push`):

| Archivo | Contenido |
|---|---|
| `supabase/migrations/20261210000001_unimetas.sql` | Tablas, índices, funciones, triggers, RLS, permisos y buckets de Storage. |
| `supabase/migrations/20261210000002_un_solo_pago.sql` | Impide registrar un pago Bre-B con el plan vigente. Se puede ejecutar más de una vez. |
| `supabase/seed.sql` | Programa 3743, malla real (50 asignaturas, 154 créditos), prerrequisitos, docentes y sedes con salones. Se genera con `node scripts/make-seed.mjs`. |

Las pruebas (`npm test`) ejecutan estas mismas migraciones en un Postgres en memoria (PGlite), con roles `anon`, `authenticated` y `service_role`.

## Tablas

**Catálogo** (cualquier usuario con sesión lo lee; solo el administrador lo edita)

| Tabla | Qué guarda |
|---|---|
| `academic_programs` | Programas académicos. También la puede leer `anon`, porque el formulario de registro la necesita. |
| `subjects` | Asignaturas: código, nombre, créditos, descripción. |
| `curriculum_subjects` | Qué asignatura va en qué semestre de cada programa. |
| `subject_prerequisites` | Prerrequisitos entre asignaturas. |
| `professors`, `professor_subjects` | Docentes y las asignaturas que dictan. |
| `campuses`, `classrooms` | Sedes (dirección y coordenadas) y salones. |

**Datos de cada estudiante** (solo los ve su dueño)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `profiles` | Nombre, programa, semestre, idioma. | Se crea con el trigger `handle_new_user`. El dueño edita solo esas columnas. |
| `user_roles` | `student` o `admin`. | Solo lectura del propio rol; se cambia únicamente por SQL. |
| `student_subjects` | Estado de cada materia (`in_progress` o `completed`; si no hay fila, está pendiente). | Solo el dueño. |
| `student_schedules` | Horario elegido (`entries` en JSON, máximo 150 clases). | Solo el dueño; el administrador no lo ve. Al actualizar, `user_id` no se puede cambiar. |
| `notebooks` | Cuadernos de *Tus Apuntes* (trazos en JSON). | Solo el dueño; crear y editar exige `has_access()`. |

**Contenido compartido y pagos**

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `materials` | Materiales subidos (archivo en Storage). | Se ven los aprobados, los propios y, para moderar, el administrador. El estado solo lo cambia `moderate_item()`. |
| `reviews` | Reseñas: 1–5 estrellas y comentario, una por estudiante, docente y asignatura. | Igual que `materials`. Al editarla vuelve a `pending`. |
| `payments` | Pagos `breb` (con comprobante) y `card` (Wompi). | El estudiante ve los suyos y solo puede crear un `breb` pendiente propio, sin plan vigente. Los `card` los crea la Edge Function. |
| `activity_events` | Registro mínimo de ingresos, para las métricas. | El estudiante solo inserta el suyo; nadie lo lee directamente. |

Índices destacados:
- `payments_one_pending`: un solo Bre-B pendiente por estudiante.
- `payments_card_reference`: referencias de tarjeta únicas.
- `reviews` es única por (docente, asignatura, estudiante).

## Funciones

| Función | Quién la usa | Qué hace |
|---|---|---|
| `is_admin()` | Políticas RLS | Indica si el usuario actual es administrador. |
| `has_access()` | Políticas y app | Indica si hay un pago aprobado con `valid_until` en el futuro. |
| `next_valid_until(uid)` | Interna | Nueva fecha de vencimiento: +30 días desde hoy o desde el vencimiento vigente. |
| `review_payment(id, aprobar, nota)` | Administrador | Aprueba o rechaza un pago Bre-B y fija la vigencia. |
| `confirm_card_payment(ref, tx, estado, centavos)` | Solo `service_role` (webhook) | Confirma un pago con tarjeta si el valor coincide con el del plan. Es idempotente. |
| `moderate_item(tipo, id, estado)` | Administrador | Aprueba o rechaza materiales y reseñas. |
| `admin_metrics()` | Administrador | Totales agregados, sin datos personales. |
| `handle_new_user()`, `touch_updated()`, `review_back_to_pending()` | Triggers | Crear perfil y rol, mantener `updated_at` y devolver reseñas editadas a moderación. |

## Archivos (Storage)

| Bucket | Límite | Tipos | Acceso |
|---|---|---|---|
| `materials` | 10 MB | PDF, TXT, PNG, JPG | Cada quien sube a su carpeta `<uid>/`. Se descarga si el material es visible para el usuario. |
| `receipts` | 5 MB | PDF, PNG, JPG | Cada quien sube a su carpeta `<uid>/`. Solo lo ven su dueño y el administrador. |

Ambos buckets son privados: la app usa URLs firmadas de corta duración.

## Cambiar la base de datos

1. Crea una migración nueva en `supabase/migrations/` con un nombre que vaya después de las existentes (por ejemplo `20261215000001_descripcion.sql`). No edites las que ya se aplicaron en producción.
2. Agrega o ajusta pruebas en `tests/sql/schema.test.js`, que carga todas las migraciones en orden, y ejecuta `npm test`.
3. Aplícala en Supabase desde el SQL Editor.
4. Si cambian los datos del catálogo inicial, edita `src/services/seedData.js` y ejecuta `node scripts/make-seed.mjs`.
