# Pagos en UniMetas

El plan Premium dura **30 días** y desbloquea **Tus Apuntes**. Hay dos formas de pagarlo:

| Método | Cómo funciona | Quién confirma |
|---|---|---|
| **Tarjeta** (Wompi) | El estudiante pulsa *Pagar con tarjeta* y paga en la página segura de Wompi. | El servidor, automáticamente (webhook). |
| **Bre-B** (transferencia) | El estudiante transfiere a la llave, adjunta el comprobante y lo envía. | El administrador, en **Admin → Pagos**. |

## Un solo pago a la vez

No se puede pagar de nuevo:
- **con el plan vigente.** La pantalla muestra la fecha de vencimiento y avisa que las formas de pago volverán cuando venza;
- **con un comprobante Bre-B en revisión;**
- **mientras se confirma un pago con tarjeta** (al volver de Wompi).

La regla está en tres capas, para que no dependa solo de la pantalla:

| Capa | Dónde |
|---|---|
| Pantalla | `src/pages/plan.js` oculta las formas de pago. |
| Función de tarjeta | `wompi-checkout` responde 409 (`plan_active` o `payment_pending`) y no crea el cobro. |
| Base de datos | La política `payments_insert` rechaza un Bre-B si `has_access()` (migración `20261210000002_un_solo_pago.sql`). Además, el índice `payments_one_pending` permite un solo Bre-B pendiente. |

Si aun así llegaran dos cobros aprobados (por ejemplo, pagos en dos pestañas al mismo tiempo), el segundo **suma** 30 días a la vigencia: el dinero no se pierde.

## Por qué Wompi
- Es colombiano (Bancolombia), cobra en COP y acepta tarjetas débito y crédito, PSE y Nequi.
- Su **Web Checkout** es una redirección: UniMetas nunca ve los datos de la tarjeta.
- Tiene **modo de pruebas (sandbox)**: sirve para la entrega académica **sin cobrar dinero real**.
- **Producción** exige verificar la cuenta de comercio en Wompi (titular, documentos y cuenta bancaria). Es un trámite del dueño del negocio, no del código.

## Cómo funciona el pago con tarjeta

```mermaid
sequenceDiagram
  participant E as Estudiante (navegador)
  participant C as wompi-checkout
  participant DB as Supabase (Postgres)
  participant W as Wompi
  participant H as wompi-webhook
  E->>C: Pagar con tarjeta (con su sesión)
  C->>DB: ¿plan vigente o Bre-B pendiente? → si es así, 409
  C->>DB: crea pago card "pending" con referencia UM-…
  C-->>E: datos firmados (firma de integridad)
  E->>W: formulario GET a checkout.wompi.co
  W-->>E: vuelve a /plan?id=… ("Confirmando tu pago…")
  W->>H: evento transaction.updated (firmado)
  H->>H: verifica la firma con WOMPI_EVENTS_SECRET
  H->>DB: confirm_card_payment(ref, tx, estado, valor)
  DB-->>E: la pantalla consulta y muestra "Plan activo"
```

- El precio sale de `PLAN_PRICE_COP`, en el servidor; el navegador no lo puede alterar.
- **Firma de integridad:** `SHA256(referencia + centavos + "COP" + WOMPI_INTEGRITY_SECRET)`.
- `confirm_card_payment` solo la puede ejecutar `service_role`. Activa el plan únicamente si el estado es `APPROVED` **y** el valor coincide. Si el evento llega repetido, no hace nada.
- El regreso a `/plan?id=…` **no** activa nada por sí solo: solo espera al webhook.
- Protecciones de `wompi-checkout`:
  - rechaza llaves de distintos ambientes (`wompi_keys_mismatch`);
  - rechaza llaves de producción salvo que se ponga `WOMPI_ALLOW_PRODUCTION=true`;
  - solo redirige al dominio de `SITE_URL` o a localhost.

## Configurarlo (modo de pruebas)

Los pasos completos, con los comandos, están en [DESPLIEGUE.md, sección 5](DESPLIEGUE.md#5-pago-con-tarjeta-wompi-modo-de-pruebas). En resumen:

1. En https://comercios.wompi.co, en **modo de pruebas → Desarrolladores**, copia la llave pública `pub_test_…`, el secreto de integridad `test_integrity_…` y el secreto de eventos `test_events_…`.
2. Llena `supabase/functions/.env` (a partir de `.env.example`; git lo ignora):

   | Secreto | Valor |
   |---|---|
   | `WOMPI_PUBLIC_KEY` | `pub_test_…` |
   | `WOMPI_INTEGRITY_SECRET` | `test_integrity_…` |
   | `WOMPI_EVENTS_SECRET` | `test_events_…` |
   | `PLAN_PRICE_COP` | Igual a `VITE_PLAN_PRICE_COP` (por ejemplo `9900`). |
   | `SITE_URL` | URL publicada de la app. |
   | `WOMPI_ALLOW_PRODUCTION` | `false` |

3. Sube los secretos y despliega `wompi-checkout` y `wompi-webhook` (esta última con `--no-verify-jwt`).
4. En Wompi, en **URL de eventos** (sandbox), pon `https://TU_REF.supabase.co/functions/v1/wompi-webhook`.
5. En `.env.local`: `VITE_CARD_PAYMENTS=on` y `VITE_CARD_SANDBOX=on`. Luego publica con `npm run deploy`.
6. Prueba con la tarjeta **4242 4242 4242 4242** (aprobada) o **4111 1111 1111 1111** (rechazada), con cualquier fecha futura y cualquier CVC.

**Desde Colombia y sin VPN:** Wompi puede responder *403 ERROR (CloudFront)* a conexiones con VPN o bloqueadores de anuncios.

## Pago Bre-B
1. El estudiante ve la llave (`VITE_BREB_KEY`), transfiere y sube el comprobante (PDF o imagen, máximo 5 MB) con la referencia de la transacción.
2. El pago queda `pending` y el estudiante ve "Tu pago será revisado…".
3. El administrador abre el comprobante en **Admin → Pagos** y lo aprueba o rechaza, con una nota opcional. Al aprobarlo se activan 30 días.

## Pasar a cobro real (después de la entrega)
Ver [DESPLIEGUE.md, sección 10](DESPLIEGUE.md#10-pasar-a-cobro-real-opcional-después-de-la-entrega). Requiere:
- el comercio verificado en Wompi;
- las llaves `pub_prod_`, `prod_integrity_` y `prod_events_`;
- `WOMPI_ALLOW_PRODUCTION=true`;
- la URL de eventos de producción registrada en Wompi;
- `VITE_CARD_SANDBOX=off`.

Antes de cobrar, revisen con el profesor los términos, la política de datos y la de reembolsos.
