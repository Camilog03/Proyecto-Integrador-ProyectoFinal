# Pruebas

## Cómo correrlas

Desde `Unimetas_App`:

| Comando | Qué ejecuta |
|---|---|
| `npm run lint` | ESLint sobre `src`, `tests`, `scripts` y `supabase/functions`. |
| `npm test` | Pruebas unitarias y de base de datos (Vitest + PGlite). |
| `npm run test:e2e` | Pruebas de punta a punta (Playwright + Chromium) en **modo demo**. La primera vez: `npx playwright install chromium`. |
| `npm run build` | También es una prueba: falla si faltan las variables de Supabase o si la clave no es pública. |

Las pruebas de punta a punta levantan su propio servidor (`vite --mode demo` en el puerto 4310), así que no chocan con un `npm run dev` abierto.

## En GitHub (GitHub Actions)

El workflow `.github/workflows/pruebas.yml`, en la raíz del repositorio, se ejecuta en cada push y pull request a `main` y `develop`. También se puede lanzar a mano desde **Actions → Pruebas → Run workflow**. Pasos:

1. `npm ci`
2. `npm run lint`
3. `npm test`
4. `npm run build:demo`
5. `npm run test:e2e`

No usa secretos ni toca Supabase, Cloudflare o Wompi: todo corre en modo demo y con PGlite. El build de producción (`npm run build`) no se ejecuta ahí porque necesita las llaves de Supabase.

- El resultado aparece como ✅ o ❌ en cada commit y pull request.
- Si fallan las pruebas de punta a punta, el informe de Playwright queda como artefacto **informe-playwright** durante 7 días, en la página de esa ejecución.
- Para exigir que pase antes de hacer merge a `main`, ve a **Settings → Branches → Add branch ruleset**, activa **Require status checks to pass** y elige **Lint, pruebas y build**.

## Qué cubren

**Unitarias** (`tests/unit/`)
- Malla: avance por créditos, prerrequisitos y **cambio de estado en lote**. Incluye aprobar juntas una materia y su prerrequisito, y omitir las que no cumplen.
- Plan: estado del plan según los pagos y validación de archivos y correos.
- Horario: el Excel real de la sede (`tests/fixtures/horario-ejemplo.xlsx`) produce 73 clases sin errores; cruces, nombres y salones.
- Wompi: la firma de integridad coincide con el ejemplo oficial de Wompi; se rechazan eventos con firma falsa o valores alterados.
- Traducciones: toda clave usada en el código existe en `es.json` y `en.json`.
- Trazos del editor de apuntes.

**Base de datos** (`tests/sql/schema.test.js`): ejecuta todas las migraciones y el seed en Postgres (PGlite), con los roles `anon`, `authenticated` y `service_role`.
- Registro y roles: el formulario no permite volverse administrador; nadie lee perfiles ajenos.
- Privacidad: avance, horario y cuadernos solo los ve su dueño, ni siquiera el administrador.
- Moderación: materiales y reseñas quedan pendientes; solo el administrador los aprueba; editar una reseña la devuelve a revisión.
- Pagos:
  - un estudiante no se aprueba a sí mismo ni crea o confirma pagos con tarjeta;
  - un valor incorrecto se rechaza;
  - **con el plan vigente no se registra otro pago Bre-B;**
  - un segundo cobro aprobado suma 30 días.
- Métricas: solo el administrador las ve y son números agregados.

**De punta a punta** (`tests/e2e/`)
- Accesos separados de estudiante y administrador; rutas protegidas.
- Registro de un estudiante nuevo.
- Malla real: bloqueo por prerrequisitos, avance y selección múltiple.
- Horario: subir el Excel, elegir grupos, ver la semana y abrir la clase en *Ubicación*.
- Pago con tarjeta simulado: activa el plan y después ya no se ofrece pagar otra vez.
- Pago Bre-B → aprobación del administrador → *Tus Apuntes*: dibujar, guardar y borrar.
- Panel de administración: métricas, contenido y moderación.
- Cambio de idioma.
- Celular:
  - menú lateral;
  - sin desbordes horizontales;
  - encabezado en una sola línea entre 320 y 440 px (iPhone 16 Pro Max = 440 px).
- `sin-null.spec.js` recorre todas las pantallas, paneles y diálogos (estudiante y administrador, ES/EN, computador y celular). Falla si aparece "null", "undefined", "NaN" o "[object Object]".

## Qué falta verificar a mano

Las pruebas automáticas usan el modo demo y una base de datos en memoria. En la app publicada, el equipo ha confirmado hasta ahora:
- el pago con tarjeta en el sandbox de Wompi activa el plan;
- *Mi horario* se guarda en Supabase.

Pendiente de comprobar en la app publicada (lista completa en [DESPLIEGUE.md, sección 8](DESPLIEGUE.md#8-prueba-final-hazla-en-el-celular-y-en-el-computador)):
- [ ] Registro, confirmación de correo y recuperación de contraseña.
- [ ] Reseñas: escribir, moderar y ver publicadas.
- [ ] Materiales: subir, moderar y descargar.
- [ ] Selección múltiple en la malla.
- [ ] Con el plan activo, *Plan Premium* ya no ofrece pagar (requiere ejecutar la migración `20261210000002_un_solo_pago.sql` y volver a desplegar `wompi-checkout`).
- [ ] Encabezado en un iPhone real (las pruebas usan Chromium, no Safari).
- [ ] *Tus Apuntes* con lápiz o dedo en una tableta (probado con ratón).
- [ ] Instalar la app en el celular (PWA).

Fuera de lo automatizado:
- **Accesibilidad:** se siguieron buenas prácticas (contraste, foco visible, etiquetas, navegación con teclado), pero **no** hay una auditoría WCAG documentada (axe o lector de pantalla). No se debe afirmar cumplimiento WCAG AA sin hacerla.
- **Prerrequisitos de la malla:** se transcribieron de las flechas del diagrama oficial. Conviene compararlos con el documento de la universidad.
