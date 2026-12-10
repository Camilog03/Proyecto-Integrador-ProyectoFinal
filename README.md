# UniMetas

Aplicación web (instalable como PWA, responsive) para estudiantes de Ingeniería de Sistemas, Univalle Tuluá: malla curricular interactiva (malla real 3743, Resolución 047/2020), **Mi horario** (se carga desde el Excel de la universidad), ubicación de clases en el mapa, materiales, reseñas, **Tus Apuntes** (cuadernos con lapicero/resaltador/borrador), plan Premium (tarjeta por Wompi o llave Bre-B) y panel de administración.

Stack: Vite + JavaScript vanilla + Supabase (Auth, Postgres con RLS, Storage). Despliegue previsto: Cloudflare (estático).

## Probar ya (sin Supabase)
```bash
npm ci
npm run dev        # modo demo: datos ficticios en localStorage
```
- Alumno: botón "Entrar como estudiante de demostración" en `/login`.
- Admin: `/admin/login` (botón de demostración). El admin solo ve métricas, catálogo, moderación y pagos; nunca apuntes ni datos de alumnos.
- Tus Apuntes exige plan: en la demo paga con la tarjeta **simulada** en `/plan`, o envía un comprobante Bre-B y apruébalo como admin → Pagos.
- Mi horario: sube `tests/fixtures/horario-ejemplo.xlsx` (el horario de la sede) y marca tus grupos.

## Malla y horario
- **Malla**: es por programa, no por estudiante (todos los de Sistemas 3743 tienen la misma). La carga el administrador (Contenido → Materias / Malla / Prerrequisitos). Ya viene cargada la real (50 asignaturas, 154 créditos). Cada alumno solo marca su avance.
- **Horario**: es por estudiante y cambia cada semestre. El alumno descarga su "Horario de Clases" en Excel (.xlsx) del portal y lo sube en *Mi horario*. El archivo se lee en el navegador (sin librerías), se eligen los grupos (uno por materia), se avisan cruces y se guarda solo la lista de clases, privada (ni el admin la ve). Cada clase enlaza a *Ubicación*, que la ubica en la sede correspondiente del mapa.
- Sedes: Villa Campestre (principal, Calle 43 No. 43-33), Príncipe (Carrera 22 con Calle 42) y Victoria (Carrera 35 No. 33-60), ubicadas con los puntos de OpenStreetMap. El admin puede ajustarlas en Contenido → Sedes.

## Desplegar
Guía completa paso a paso: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Conectar Supabase real (resumen)
1. Crea un proyecto en Supabase. Auth → habilita correo; agrega en URL Configuration tu URL local y la de producción.
2. En el SQL Editor ejecuta `supabase/migrations/20261210000001_unimetas.sql` y luego `supabase/seed.sql` (datos de ejemplo).
3. Regístrate en la app y vuelve admin con SQL: `update user_roles set role='admin' where user_id = '<tu uuid>';`
4. Copia `.env.example` a `.env.local` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (solo clave pública; **nunca** `service_role`; el build lo rechaza), `VITE_BREB_KEY`, `VITE_PLAN_PRICE_COP`.
5. `npm run dev:live` / `npm run build`.

## Pago con tarjeta (Wompi)
Ver [docs/PAGOS.md](docs/PAGOS.md): Edge Functions `wompi-checkout` y `wompi-webhook`, secretos, URL de eventos y tarjetas de prueba.

## Despliegue (no ejecutado)
`npm run deploy` usa `wrangler.jsonc` (Cloudflare Workers assets, fallback SPA). Requiere cuenta y autorización del equipo.

## Pruebas
`npm run lint`, `npm test` (unitarias + esquema SQL real con PGlite), `npm run test:e2e` (Playwright, modo demo; requiere `npx playwright install chromium`).

## Qué NO está verificado
- Nada se ha probado contra un Supabase real ni en Cloudflare (la migración sí corre en PGlite con auth/storage simulados).
- Accesibilidad WCAG AA: se usó la paleta y buenas prácticas, pero no hay auditoría axe/lector de pantalla documentada.
- Docentes del seed tomados del horario de la sede.
- Pago con tarjeta: código y firmas probados localmente; **no** probado contra el sandbox real de Wompi (no hay cuenta configurada). En demo la pasarela es simulada.
- Prerrequisitos de la malla: transcritos de las flechas del diagrama oficial; conviene que alguien los revise contra el documento de la universidad.
- Sin notificaciones (fuera de alcance).
- El teclado/lápiz táctil del cuaderno se probó con ratón, no en tableta real.
