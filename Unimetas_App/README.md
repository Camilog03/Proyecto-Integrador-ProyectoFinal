# UniMetas — guía de desarrollo

Descripción general del proyecto: [README del repositorio](../README.md).

## Requisitos
- Node.js 20 o superior.
- En esta carpeta (`Unimetas_App`):
  ```bash
  npm ci
  ```

## Dos modos de ejecución

| Modo | Comando | Datos |
|---|---|---|
| **Demo** | `npm run dev` | Ficticios, guardados en el navegador (`localStorage`). No necesita Supabase. |
| **Real** | `npm run dev:live` | Tu proyecto de Supabase, configurado en `.env.local`. |

Las pantallas no saben en qué modo están: usan `api` de `src/services/index.js`, que carga `demo.js` o `supabase.js` según el modo. Los dos adaptadores exponen las mismas funciones.

**Modo demo**
- Estudiante: en `/login`, botón *Entrar como estudiante de demostración* (Alex, 4.º semestre).
- Administrador: `/admin/login`, botón de demostración.
- El pago con tarjeta es **simulado** y la pantalla lo indica.
- Para probar *Mi horario* sube `tests/fixtures/horario-ejemplo.xlsx`.

**Modo real**
1. Copia `.env.example` como `.env.local` y completa los valores (ver tabla de abajo).
2. Ejecuta `npm run dev:live` y abre http://localhost:5173.

La configuración completa de Supabase, Cloudflare y Wompi está en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Variables de entorno

**Frontend** (`.env.local`; quedan visibles en el navegador, así que solo van valores públicos):

| Variable | Uso |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto (`https://TU_REF.supabase.co`). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave **pública** (`sb_publishable_…` o `anon`). El build falla si recibe una clave secreta. |
| `VITE_SITE_URL` | URL pública final; genera `sitemap.xml` y `robots.txt`. |
| `VITE_PLAN_NAME`, `VITE_PLAN_PRICE_COP` | Nombre y precio del plan. El precio debe ser igual a `PLAN_PRICE_COP` de las funciones. |
| `VITE_BREB_KEY` | Llave Bre-B que se muestra para el pago manual. |
| `VITE_CARD_PAYMENTS` | `on` muestra el pago con tarjeta (requiere las Edge Functions desplegadas). |
| `VITE_CARD_SANDBOX` | `on` muestra el aviso de "modo de pruebas". |

**Edge Functions** (`supabase/functions/.env`; se suben con `supabase secrets set` y **nunca** van al frontend ni a git): `WOMPI_PUBLIC_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET`, `PLAN_PRICE_COP`, `SITE_URL`, `WOMPI_ALLOW_PRODUCTION`. Ver [docs/PAGOS.md](docs/PAGOS.md).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` / `npm run dev:live` | Servidor de desarrollo en modo demo / real. |
| `npm run build` | Compila para producción (exige las variables de Supabase). |
| `npm run build:demo` | Compila la versión demo. |
| `npm run deploy` | Compila y publica en Cloudflare (`wrangler.jsonc`). |
| `npm run lint` | ESLint sobre el código, las pruebas, los scripts y las funciones. |
| `npm test` | Pruebas unitarias y de la base de datos (PGlite). |
| `npm run test:e2e` | Pruebas de punta a punta con Playwright (modo demo). |
| `node scripts/make-seed.mjs` | Regenera `supabase/seed.sql` a partir de `src/services/seedData.js`. |

## Estructura

```
Unimetas_App/
├── index.html, vite.config.js      # Entrada; el build rechaza claves secretas y genera sitemap/robots
├── wrangler.jsonc                   # Publicación en Cloudflare (archivos de dist/ con fallback SPA)
├── public/                          # Íconos, logos, manifest y service worker (PWA)
├── src/
│   ├── main.js, router.js           # Rutas (History API) y carga diferida de pantallas
│   ├── config.js                    # Lectura de variables VITE_
│   ├── components/                  # Layout (encabezado, menú), formularios y widgets
│   ├── lib/                         # Lógica pura: dominio (malla, pagos), horario (.xlsx), i18n, trazos, DOM
│   ├── pages/                       # Una pantalla por archivo; pages/admin/ para el administrador
│   ├── services/                    # Adaptadores demo.js y supabase.js; seedData.js (malla, docentes, sedes)
│   ├── locales/                     # es.json y en.json
│   └── style.css
├── supabase/
│   ├── migrations/                  # Esquema, RLS y funciones SQL (ejecutar en orden)
│   ├── seed.sql                     # Programa 3743, malla real, docentes y sedes
│   └── functions/                   # Edge Functions wompi-checkout y wompi-webhook (Deno)
├── tests/                           # unit/, sql/, e2e/ y fixtures/
├── scripts/                         # make-seed.mjs, keys.mjs (revisión de traducciones)
└── docs/                            # Documentación técnica
```

## Documentación
[Arquitectura](docs/ARQUITECTURA.md) · [Base de datos](docs/BASE_DE_DATOS.md) · [Despliegue](docs/DESPLIEGUE.md) · [Pagos](docs/PAGOS.md) · [Administración](docs/ADMINISTRACION.md) · [Pruebas](docs/PRUEBAS.md)
