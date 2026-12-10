-- Con el plan vigente no se puede registrar otro pago Bre-B.
-- (La Edge Function wompi-checkout hace la misma comprobación para la tarjeta.)
-- Se puede ejecutar en el SQL Editor de Supabase; es seguro ejecutarla más de una vez.
drop policy if exists payments_insert on public.payments;
create policy payments_insert on public.payments for insert to authenticated
  with check (user_id = auth.uid() and method = 'breb' and status = 'pending'
              and split_part(receipt_path, '/', 1) = auth.uid()::text
              and not public.has_access());
