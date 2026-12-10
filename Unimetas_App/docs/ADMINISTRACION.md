# Administración

## Crear un administrador

Por seguridad, la app no tiene un botón para volverse administrador. El rol se asigna desde Supabase.

1. Registra la cuenta normalmente en la app (*Crear cuenta*) y confirma el correo.
2. En Supabase, en **SQL Editor → New query**, ejecuta (cambia el correo):
   ```sql
   update public.user_roles set role = 'admin'
   where user_id = (select id from auth.users where email = 'CORREO_DE_LA_CUENTA');
   ```
   Debe responder **1 row affected**. Si responde 0, el correo no coincide con ninguna cuenta; revísalo en **Authentication → Users**.
3. Entra por **`/admin/login`**. Si la cuenta tenía la sesión abierta, ciérrala y vuelve a entrar.

Notas:
- Una cuenta administradora no entra por `/login`. Para usar la app como estudiante se necesita **otra** cuenta.
- Para devolverla a estudiante, ejecuta el mismo `update` con `role = 'student'`.
- Si una cuenta quedó sin confirmar el correo, se activa así:
  ```sql
  update auth.users set email_confirmed_at = now()
  where email = 'CORREO_DE_LA_CUENTA' and email_confirmed_at is null;
  ```

## Panel de administración

| Sección | Qué permite |
|---|---|
| **Métricas** | Totales agregados: estudiantes, nuevos en 7 días, activos en 30 días, ingresos por día, planes activos y pendientes de moderar. No muestra datos personales. |
| **Contenido** | Editar el catálogo: Programas, Materias, Malla (materia por semestre), Prerrequisitos, Docentes, Docente ↔ materia, Sedes y Salones. |
| **Moderación** | Aprobar o rechazar materiales y reseñas nuevas. Solo lo aprobado lo ven los demás estudiantes. |
| **Pagos** | Ver todos los pagos, abrir comprobantes Bre-B y aprobarlos o rechazarlos, con una nota opcional. Los pagos con tarjeta se confirman solos. |

Lo que el administrador **no** puede ver, a propósito: perfiles, horarios, avance en la malla y apuntes de los estudiantes.

## Tareas frecuentes

**Cambio de semestre.** La malla no cambia, porque es la misma para todo el programa 3743. Los estudiantes suben su nuevo horario en *Mi horario*. Si llegan docentes o salones nuevos, agrégalos en **Contenido → Docentes / Docente ↔ materia / Salones**.

**Corregir una sede o un salón.** En **Contenido → Sedes** se editan la dirección y las coordenadas (latitud y longitud, por ejemplo de OpenStreetMap). *Ubicación* usa estos datos.

**Revisar un pago Bre-B.** En **Pagos**, abre el comprobante. Confirma que la referencia y el valor coinciden con la transferencia recibida y apruébalo. Si no coincide, recházalo con una nota que lo explique: el estudiante la verá en su historial.

**Un pago con tarjeta no se activó.** Revisa en Supabase **Edge Functions → wompi-webhook → Logs** y la URL de eventos en Wompi. En [DESPLIEGUE.md](DESPLIEGUE.md#9-problemas-comunes) están los errores más comunes.
