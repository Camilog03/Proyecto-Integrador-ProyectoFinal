# Despliegue de UniMetas, paso a paso

Al final tendrás:
- **Supabase**: base de datos, cuentas de usuario, archivos y las funciones de pago.
- **Cloudflare**: la página pública (`https://unimetas.<tu-subdominio>.workers.dev`).
- **Wompi** (modo de pruebas): pago con tarjeta sin cobrar dinero real.

Tiempo aproximado: 1 a 2 horas la primera vez. Hazlo **una sola persona del equipo**, que será la dueña de las cuentas. Comparte el acceso con los demás desde cada panel (no compartan contraseñas).

> Todo lo que empieza con `VITE_` queda visible en el navegador: ahí solo van valores públicos.
> La clave `service_role` y los secretos de Wompi **nunca** van en `.env.local`, en el código ni en git.

---

## 0. Requisitos
- Node.js 20 o superior (`node -v`).
- En la carpeta del proyecto: `npm ci`.
- Cuentas gratuitas en: https://supabase.com, https://dash.cloudflare.com y https://comercios.wompi.co.

---

## 1. Crear el proyecto en Supabase
1. En https://supabase.com/dashboard pulsa **New project**.
   - Nombre: `unimetas`. Región: **South America (São Paulo)**, la más cercana a Colombia.
   - Guarda la contraseña de la base de datos en un gestor de contraseñas.
2. Cuando termine, ve a **Project Settings → API Keys** y copia:
   - **Project URL** (`https://xxxx.supabase.co`) → irá en `VITE_SUPABASE_URL`.
   - **Publishable key** (`sb_publishable_…`) → irá en `VITE_SUPABASE_PUBLISHABLE_KEY`.
   - Si solo ves claves "legacy", usa la **anon** (es pública). **No** copies la `service_role`.
3. Anota el **Project ref** (la parte `xxxx` de la URL). Lo necesitarás en el paso 5.

## 2. Crear las tablas y cargar la malla
1. En el panel ve a **SQL Editor → New query**.
2. Abre `supabase/migrations/20261210000001_unimetas.sql`, copia **todo**, pégalo y pulsa **Run**. Debe terminar con "Success".
   Haz lo mismo, en orden, con las demás migraciones de esa carpeta (por ejemplo `20261210000002_un_solo_pago.sql`).
3. Nueva consulta: copia y ejecuta **todo** `supabase/seed.sql`. Esto carga:
   - el programa 3743 y la malla real (50 asignaturas, 154 créditos);
   - los docentes;
   - las sedes Príncipe, Villa Campestre y Victoria con sus salones.
4. Comprueba en **Table Editor** que `subjects` tiene 50 filas y `campuses` tiene 3.

## 3. Configurar el inicio de sesión
En **Authentication**:
1. **Sign In / Providers → Email**: activado, con **Confirm email** encendido.
2. **URL Configuration**:
   - **Site URL**: por ahora `http://localhost:5173`. En el paso 7 la cambias por la de Cloudflare.
   - **Redirect URLs**: agrega `http://localhost:5173/**`. Después agregarás también la de Cloudflare.
3. Supabase envía pocos correos por hora con su servidor de prueba, lo cual alcanza para la clase. Si van a registrar a muchos estudiantes a la vez, configura un SMTP propio en **Authentication → Emails → SMTP Settings**.

## 4. Probar en tu computador contra Supabase real
1. Copia `.env.example` como `.env.local` y llena:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   VITE_PLAN_NAME=Premium
   VITE_PLAN_PRICE_COP=9900
   VITE_BREB_KEY=@la-llave-breb-del-equipo
   VITE_CARD_PAYMENTS=off
   VITE_CARD_SANDBOX=on
   ```
2. Arranca la app conectada a Supabase:
   ```bash
   npm run dev:live
   ```
3. Abre http://localhost:5173 y **regístrate** con tu correo. Confirma desde el enlace que te llega e ingresa.
4. **Vuelve tu cuenta administradora.** No se puede desde la app, a propósito. En el SQL Editor:
   ```sql
   update public.user_roles set role = 'admin'
   where user_id = (select id from auth.users where email = 'TU_CORREO');
   ```
   Desde ese momento esa cuenta entra solo por `/admin/login`. Para usar la app como estudiante, registra **otra** cuenta.

## 5. Pago con tarjeta (Wompi, modo de pruebas)
1. Crea tu cuenta en https://comercios.wompi.co y entra al **modo de pruebas (Sandbox)**.
2. En **Desarrolladores** copia:
   - llave pública `pub_test_…`;
   - secreto de integridad `test_integrity_…`;
   - secreto de eventos `test_events_…`.
3. Copia `supabase/functions/.env.example` como `supabase/functions/.env` (git lo ignora) y llénalo:
   ```
   WOMPI_PUBLIC_KEY=pub_test_...
   WOMPI_INTEGRITY_SECRET=test_integrity_...
   WOMPI_EVENTS_SECRET=test_events_...
   PLAN_PRICE_COP=9900
   SITE_URL=http://localhost:5173
   ```
   `PLAN_PRICE_COP` debe ser **igual** a `VITE_PLAN_PRICE_COP`.
4. Sube los secretos y despliega las dos funciones:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref xxxx
   ```
   ```bash
   npx supabase secrets set --env-file supabase/functions/.env
   ```
   ```bash
   npx supabase functions deploy wompi-checkout
   ```
   ```bash
   npx supabase functions deploy wompi-webhook --no-verify-jwt
   ```
   El webhook va sin JWT porque Wompi no tiene sesión de Supabase. La seguridad la da la firma del evento.

   **Si `supabase link` falla**, no lo necesitas: agrega `--project-ref TU_REF` a cada comando.
   ```bash
   npx supabase secrets set --env-file supabase/functions/.env --project-ref TU_REF
   ```
   ```bash
   npx supabase functions deploy wompi-checkout --project-ref TU_REF
   ```
   ```bash
   npx supabase functions deploy wompi-webhook --no-verify-jwt --project-ref TU_REF
   ```
   `TU_REF` son solo las letras de la URL del proyecto (`https://TU_REF.supabase.co`), sin `https://` ni `.supabase.co`.
5. En Wompi, **Desarrolladores → URL de eventos** (sandbox):
   `https://xxxx.supabase.co/functions/v1/wompi-webhook`
6. En `.env.local` cambia a `VITE_CARD_PAYMENTS=on`. Reinicia `npm run dev:live`.
7. Como estudiante, entra a **Plan Premium → Pagar con tarjeta** y paga con:
   - tarjeta **4242 4242 4242 4242**;
   - cualquier fecha futura;
   - cualquier CVC.

   Al volver, la pantalla dice "Confirmando tu pago" y en segundos debe mostrar **Plan activo**.
8. Si no se activa, revisa **Edge Functions → wompi-webhook → Logs** en Supabase. El paso 9 lista los errores comunes.

Detalles de seguridad: [PAGOS.md](PAGOS.md).

## 6. Publicar en Cloudflare
1. Inicia sesión en Cloudflare desde la terminal (abre el navegador):
   ```bash
   npx wrangler login
   ```
2. Compila con las variables de producción y publica. El build falla a propósito si falta Supabase o si pusiste una clave secreta:
   ```bash
   npm run deploy
   ```
3. Al final Wrangler muestra la URL, por ejemplo `https://unimetas.tu-subdominio.workers.dev`. Ábrela.

> **Primera vez en Cloudflare:** la cuenta necesita un subdominio `workers.dev`. Si Wrangler lo pide y responde
> *"An unexpected error occurred"* con cualquier nombre, regístralo en el panel. Antes, confirma el correo de la cuenta de Cloudflare.
> 1. Abre **Workers & Pages** en https://dash.cloudflare.com.
> 2. En el recuadro **Subdomain** (o en el asistente de bienvenida), escribe un nombre de solo letras, números y guiones; **sin puntos**.
> 3. Vuelve a ejecutar `npm run deploy`.
>
> Plan B, sin subdominio de Workers: después de `npm run build`, ejecuta
> `npx wrangler pages deploy dist --project-name unimetas`. Queda en `https://unimetas.pages.dev`.

## 7. Conectar todo con la URL final
1. En `.env.local` pon `VITE_SITE_URL=https://unimetas.tu-subdominio.workers.dev`. Con esto se generan `sitemap.xml` y `robots.txt`. Luego vuelve a publicar:
   ```bash
   npm run deploy
   ```
2. En Supabase, **Authentication → URL Configuration**:
   - **Site URL**: la URL de Cloudflare;
   - **Redirect URLs**: agrega `https://unimetas.tu-subdominio.workers.dev/**`.
3. Actualiza el secreto `SITE_URL` de las funciones con la URL de Cloudflare:
   ```bash
   npx supabase secrets set SITE_URL=https://unimetas.tu-subdominio.workers.dev
   ```

## 8. Prueba final (hazla en el celular y en el computador)
Marca cada punto en el informe solo si lo verificaron ustedes:

- [ ] Registro, correo de confirmación, ingreso y "¿Olvidaste tu contraseña?".
- [ ] **Mi malla**: cambiar estados. Si faltan prerrequisitos, la materia queda bloqueada; el avance se mantiene al recargar.
- [ ] **Mi horario**:
  - subir el Excel del portal;
  - elegir los grupos;
  - ver la semana;
  - tocar una clase: abre **Ubicación** en la sede correcta.
- [ ] **Materiales**: un estudiante sube un archivo. El admin lo aprueba en **Moderación** y luego otros estudiantes lo ven.
- [ ] **Reseñas**: escribir una, aprobarla como admin y verla publicada.
- [ ] **Pago con tarjeta** 4242: plan activo. **Pago Bre-B** con comprobante: el admin lo aprueba en **Pagos**.
- [ ] **Tus Apuntes**:
  - crear, renombrar y borrar cuadernos;
  - escribir con lapicero y resaltador;
  - borrar con el borrador;
  - recargar y comprobar que se guardó.
- [ ] **Admin**: ve métricas, pero no ve horarios, apuntes ni perfiles de estudiantes.
- [ ] **Instalar como app**: Chrome → "Instalar app"; iPhone (Safari) → Compartir → "Agregar a inicio".
- [ ] Cambiar idioma (ES/EN) y tema claro/oscuro.

## 9. Problemas comunes
| Síntoma | Causa probable |
|---|---|
| El build dice "Faltan VITE_SUPABASE_URL…" | No existe `.env.local` o le faltan valores. |
| No llega el correo de confirmación | Límite de correos de Supabase. Espera o configura SMTP (paso 3). |
| El enlace del correo lleva a localhost | La **Site URL** de Supabase no se actualizó (paso 7). |
| "Esta cuenta es de administrador" al entrar | Es correcto: el admin entra por `/admin/login`. |
| El pago con tarjeta queda "Sin terminar" | El estudiante cerró Wompi o el webhook no llegó. Revisa la URL de eventos y los logs de `wompi-webhook`. |
| `wompi-webhook` responde 401 | `WOMPI_EVENTS_SECRET` no corresponde al ambiente (`test_` o `prod_`). |
| El pago aparece rechazado con "El valor cobrado no coincide" | `PLAN_PRICE_COP` y `VITE_PLAN_PRICE_COP` son distintos. |
| "Pagar con tarjeta" muestra error | Las funciones no están desplegadas o faltan secretos (paso 5). |
| Wompi muestra **403 ERROR (CloudFront)** | Wompi bloqueó la conexión: apaga la VPN o el bloqueador y reintenta desde una conexión en Colombia. Verifica además que la llave sea `pub_test_`. |
| La URL de Wompi tiene `pub_prod_` | Estás usando llaves de **producción** (cobro real). Para la entrega usa las de pruebas (`pub_test_`, `test_integrity_`, `test_events_`). La función rechaza llaves de producción salvo `WOMPI_ALLOW_PRODUCTION=true`. |

## 10. Pasar a cobro real (opcional, después de la entrega)
1. Completa la verificación del comercio en Wompi (titular, documentos y cuenta bancaria).
2. Cambia los secretos por los de producción (`pub_prod_`, `prod_integrity_`, `prod_events_`) y agrega `WOMPI_ALLOW_PRODUCTION=true`.
3. Registra la URL de eventos de producción.
4. Pon `VITE_CARD_SANDBOX=off` y vuelve a publicar.
5. Revisen con el profesor los términos, la política de datos y la de reembolsos antes de cobrar.
