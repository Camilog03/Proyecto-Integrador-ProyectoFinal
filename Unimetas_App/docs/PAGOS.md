# Pagos en UniMetas

Hay dos formas de pagar el plan Premium (30 días, desbloquea **Tus Apuntes**). Se pueden usar las dos a la vez.

| Método | Cómo funciona | Quién confirma |
|---|---|---|
| **Bre-B** (transferencia) | El alumno transfiere a la llave, adjunta el comprobante y lo envía. Ve: "Tu pago será revisado y pronto tendrás acceso a nuestro servicio". | El administrador, en **Pagos**. |
| **Tarjeta** (Wompi) | El alumno pulsa *Pagar con tarjeta* y paga en la página segura de Wompi. | El servidor, de forma automática (webhook). |

Si el alumno paga otra vez antes de que se venza, los 30 días se suman.

## Por qué Wompi
- Es colombiano (Bancolombia), cobra en COP y acepta tarjetas débito/crédito, PSE y Nequi.
- Su **Web Checkout** es una redirección: UniMetas nunca toca los datos de la tarjeta (sin PCI).
- Tiene **sandbox** con llaves de prueba: sirve para la entrega académica **sin cobrar dinero real**.
- **Producción** requiere crear y verificar la cuenta de comercio en Wompi (datos del titular, cuenta bancaria). Eso es un trámite del dueño del negocio, no del código.

## Cómo está construido (seguro)
1. El navegador llama a la Edge Function `wompi-checkout` con la sesión del alumno.
2. La función (en el servidor) toma el precio de `PLAN_PRICE_COP`, crea el pago `card` en estado `pending` con una referencia única `UM-…` y calcula la **firma de integridad** `SHA256(referencia + centavos + "COP" + secreto)`.
3. El navegador envía el formulario a `https://checkout.wompi.co/p/`. El alumno paga en Wompi y vuelve a `/plan?id=…`.
4. Wompi avisa a la función `wompi-webhook`. Ésta **verifica la firma del evento** con `WOMPI_EVENTS_SECRET` y llama a `confirm_card_payment` (función SQL que solo puede ejecutar `service_role`). Si el estado es `APPROVED` **y el valor coincide**, activa el plan.

El regreso a `/plan?id=…` **no** activa nada: solo muestra "Confirmando tu pago…" mientras llega el webhook.

## Configurarlo (modo de pruebas)
1. Crea una cuenta en https://comercios.wompi.co y entra al **modo de pruebas (sandbox)**.
2. En *Desarrolladores* copia: llave pública `pub_test_…`, secreto de integridad `test_integrity_…` y secreto de eventos `test_events_…`.
3. Instala la CLI de Supabase y enlaza el proyecto:
   ```bash
   npx supabase login
   npx supabase link --project-ref TU_PROYECTO
   ```
4. Copia `supabase/functions/.env.example` a `supabase/functions/.env`, complétalo y súbelo:
   ```bash
   npx supabase secrets set --env-file supabase/functions/.env
   ```
5. Despliega las funciones (el webhook sin JWT, porque Wompi no envía sesión):
   ```bash
   npx supabase functions deploy wompi-checkout
   npx supabase functions deploy wompi-webhook --no-verify-jwt
   ```
6. En Wompi, *Desarrolladores → URL de eventos* (sandbox): `https://TU_PROYECTO.supabase.co/functions/v1/wompi-webhook`
7. En `.env.local` de la app: `VITE_CARD_PAYMENTS=on`, `VITE_CARD_SANDBOX=on` y el mismo `VITE_PLAN_PRICE_COP` que `PLAN_PRICE_COP`.
8. Prueba con la tarjeta **4242 4242 4242 4242** (aprobada) o **4111 1111 1111 1111** (rechazada), cualquier fecha futura y cualquier CVC.

Para pasar a producción: cambia las llaves por las `pub_prod_ / prod_integrity_ / prod_events_`, registra la URL de eventos de producción y pon `VITE_CARD_SANDBOX=off`.

## Qué está verificado y qué no
- ✅ La firma de integridad coincide con el ejemplo publicado en la documentación de Wompi (prueba `tests/unit/wompi.test.js`).
- ✅ La verificación del evento rechaza firmas falsas o valores alterados (misma prueba).
- ✅ En la base de datos (PGlite): un alumno no puede crear ni confirmar pagos con tarjeta; un valor distinto al del plan se rechaza; el pago aprobado da acceso; los intentos abandonados no bloquean Bre-B.
- ❌ **No** se ha probado contra el sandbox real de Wompi ni con Supabase real (no hay cuentas configuradas). Hazlo con los pasos de arriba antes de la entrega.
- En el modo demo la pasarela es **simulada** y la pantalla lo dice.
