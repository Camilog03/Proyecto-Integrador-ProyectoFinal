// Edge Function: recibe los eventos de Wompi (URL de eventos configurada en el panel de Wompi).
// Verifica la firma con WOMPI_EVENTS_SECRET y, si el pago fue aprobado por el valor correcto, activa el plan.
// Desplegar SIN verificación de JWT (Wompi no envía sesión):  supabase functions deploy wompi-webhook --no-verify-jwt
import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyEventChecksum } from "../_shared/wompi.js";

const env = (k) => Deno.env.get(k) ?? "";
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  let evento;
  try {
    evento = await req.json();
  } catch {
    return json(400, { error: "bad_json" });
  }
  const valido = await verifyEventChecksum(evento, env("WOMPI_EVENTS_SECRET"), req.headers.get("X-Event-Checksum"));
  if (!valido) return json(401, { error: "bad_signature" });
  if (evento.event !== "transaction.updated") return json(200, { result: "ignored" });

  const tx = evento.data?.transaction ?? {};
  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const { data, error } = await admin.rpc("confirm_card_payment", {
    p_reference: String(tx.reference ?? ""),
    p_tx_id: String(tx.id ?? ""),
    p_status: String(tx.status ?? ""),
    p_amount_in_cents: Number(tx.amount_in_cents ?? 0),
  });
  // Un error 5xx hace que Wompi reintente más tarde.
  if (error) return json(500, { error: "db_error" });
  return json(200, { result: data });
});
