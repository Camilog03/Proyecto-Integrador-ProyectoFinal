# Arquitectura

UniMetas es una aplicación de una sola página (SPA). Cloudflare sirve los archivos estáticos y el navegador habla directamente con Supabase, que es el backend. No hay servidor propio: las reglas de negocio importantes (quién ve qué, quién puede pagar, quién modera) viven en la base de datos.

## Componentes

```mermaid
flowchart TB
  subgraph Navegador
    UI[Pantallas<br/>src/pages] --> API[api<br/>src/services/index.js]
    API -->|modo demo| DEMO[demo.js<br/>localStorage]
    API -->|modo real| SUPA[supabase.js<br/>supabase-js]
  end
  CF[Cloudflare Workers<br/>archivos de dist/] -.sirve la app.-> UI
  SUPA --> AUTH[Supabase Auth]
  SUPA --> DB[(Postgres<br/>RLS + funciones)]
  SUPA --> ST[Storage<br/>materials · receipts]
  SUPA --> EF1[Edge Function<br/>wompi-checkout]
  EF1 --> DB
  UI -->|formulario GET| WC[Wompi Web Checkout]
  WC -->|evento firmado| EF2[Edge Function<br/>wompi-webhook]
  EF2 -->|confirm_card_payment| DB
  UI -->|teselas del mapa| OSM[OpenStreetMap]
```

| Pieza | Tecnología | Responsabilidad |
|---|---|---|
| Frontend | Vite 8, JavaScript sin framework, Leaflet | Pantallas, validaciones de formulario, lectura del Excel del horario, editor de apuntes. |
| Hosting | Cloudflare Workers (static assets) | Servir `dist/`; cualquier ruta desconocida devuelve `index.html` (fallback SPA). |
| Autenticación | Supabase Auth (correo y contraseña) | Registro, confirmación de correo, recuperación de contraseña y sesión. |
| Datos | Supabase Postgres | Tablas, permisos por fila (RLS) y por columna, funciones `security definer`. |
| Archivos | Supabase Storage | Buckets privados `materials` (10 MB) y `receipts` (5 MB). |
| Pagos con tarjeta | Wompi + 2 Edge Functions (Deno) | Firmar el cobro en el servidor y confirmarlo cuando Wompi avisa. |
| Mapas | OpenStreetMap (teselas) | Mapa de *Ubicación*. |

## Frontend

- **Enrutador propio** (`src/router.js`) con History API. Cada pantalla se carga de forma diferida (`import()`) y recibe `{ params, query, user, onLeave }`.
- **DOM sin framework:** el helper `h()` de `src/lib/dom.js` crea elementos. `reemplazar()` y `agregar()` ignoran `null`, así nunca se pinta "null" en pantalla.
- **Patrón adaptador:** `src/services/demo.js` y `src/services/supabase.js` exponen la misma API. `index.js` elige uno según el modo de Vite. Así la demo funciona sin backend y las pruebas de punta a punta no dependen de Supabase.
- **Lógica pura y probada aparte** (`src/lib/`):
  - `domain.js`: avance de créditos, prerrequisitos, cambio de estado en lote y estado del plan.
  - `horario.js`: lector de `.xlsx` sin librerías (ZIP con `DecompressionStream`), interpretación del horario, cruces y ubicación de cada clase.
  - `strokes.js`: trazos del editor de apuntes.
  - `i18n.js`: traducciones ES/EN y formato de fechas.
- **PWA:** `manifest.webmanifest` e íconos. `public/sw.js` guarda solo el "esqueleto" de la app; no guarda datos de usuarios ni peticiones a Supabase.
- **Protección del build** (`vite.config.js`): falla si faltan las variables de Supabase o si la clave es `service_role` o secreta.

## Flujos principales

**Registro.** `auth.signUp` envía nombre, programa y semestre como metadatos. El trigger `handle_new_user` crea el perfil y el rol `student`. El rol de administrador solo se asigna por SQL (ver [ADMINISTRACION.md](ADMINISTRACION.md)).

**Malla.** El catálogo (programa, materias, prerrequisitos) es igual para todos y lo edita el administrador. Cada estudiante guarda solo su avance en `student_subjects`. El cambio en lote recorre las materias en orden de semestre: se pueden aprobar juntas una materia y su prerrequisito.

**Horario.** El Excel se lee **en el navegador** y nunca se sube el archivo. Se guarda solo la lista de clases elegidas (`student_schedules.entries`, máximo 150), visible únicamente para su dueño. *Ubicación* cruza cada clase con las sedes y salones del catálogo.

**Moderación.** Los materiales y las reseñas nuevas quedan `pending`. Solo `moderate_item()` (administrador) los aprueba o rechaza. Si un estudiante edita su reseña, vuelve a `pending`.

**Plan Premium.** `has_access()` indica si hay un pago aprobado vigente; *Tus Apuntes* lo exige en la base de datos. Con el plan vigente o un comprobante Bre-B en revisión no se puede volver a pagar: lo impiden la pantalla, la función `wompi-checkout` y la regla de la tabla `payments`. Detalle en [PAGOS.md](PAGOS.md).

## Decisiones de seguridad y privacidad

- El navegador solo tiene la clave **pública** de Supabase. Todo permiso se decide en Postgres con RLS y permisos por columna. Por ejemplo, un estudiante no puede cambiar el `status` de su pago ni de su reseña.
- El administrador ve métricas agregadas (`admin_metrics()`), el catálogo, lo que debe moderar y los pagos. **No** ve perfiles, horarios, avance en la malla ni apuntes.
- La función que confirma pagos con tarjeta solo la puede ejecutar `service_role`, es decir, la Edge Function. La clave `service_role` vive únicamente en Supabase.
- Los secretos de Wompi están en los *secrets* de Supabase y nunca en el frontend ni en git.
- Los archivos están en buckets privados. Cada usuario sube solo a su carpeta (`<uid>/…`) y los comprobantes solo los ven su dueño y el administrador.
