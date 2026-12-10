// Edge Function: crea un intento de pago con tarjeta y devuelve los datos firmados para el Web Checkout de Wompi.
// Secretos (supabase secrets set ...): WOMPI_PUBLIC_KEY, WOMPI_INTEGRITY_SECRET, PLAN_PRICE_COP, SITE_URL.
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase automáticamente (nunca van al navegador).
import { createClient } from "npm:@supabase/supabase-js@2";
import { CHECKOUT_URL, integritySignature } from "../_shared/wompi.js";

const env = (k) => Deno.env.get(k) ?? "";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Solo se permite volver a la app propia (evita redirecciones abiertas).
function destinoSeguro(pedido) {
  const sitio = env("SITE_URL").replace(/\/$/, "");
  try {
    const u = new URL(pedido);
    if ((sitio && u.origin === new URL(sitio).origin) || ["localhost", "127.0.0.1"].includes(u.hostname)) return `${u.origin}/plan`;
  } catch {
    /* URL inválida */
  }
  return sitio ? `${sitio}/plan` : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const publicKey = env("WOMPI_PUBLIC_KEY");
  const integrity = env("WOMPI_INTEGRITY_SECRET");
  const price = Number(env("PLAN_PRICE_COP"));
  if (!publicKey || !integrity || !Number.isInteger(price) || price <= 0) return json(503, { error: "card_not_configured" });
  // Las llaves deben ser del mismo ambiente (test_ con test_, prod_ con prod_).
  const prueba = publicKey.startsWith("pub_test_");
  if (prueba !== integrity.startsWith("test_integrity_")) return json(503, { error: "wompi_keys_mismatch" });
  // Protección: con llaves de producción se cobra dinero real. Solo se permite si se activa a propósito.
  if (!prueba && env("WOMPI_ALLOW_PRODUCTION") !== "true") return json(503, { error: "wompi_production_blocked" });

  const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: auth } = await asUser.auth.getUser();
  const user = auth?.user;
  if (!user) return json(401, { error: "no_session" });

  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const { data: rol } = await admin.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (rol?.role !== "student") return json(403, { error: "forbidden" });
  const { data: perfil } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();

  // No se cobra dos veces: ni con el plan vigente ni con un comprobante Bre-B en revisión.
  const { data: vigente } = await admin.from("payments").select("id").eq("user_id", user.id).eq("status", "approved").gt("valid_until", new Date().toISOString()).limit(1);
  if (vigente?.length) return json(409, { error: "plan_active" });
  const { data: enRevision } = await admin.from("payments").select("id").eq("user_id", user.id).eq("status", "pending").eq("method", "breb").limit(1);
  if (enRevision?.length) return json(409, { error: "payment_pending" });

  let body = {};
  try {
    body = await req.json();
  } catch {
    /* sin cuerpo */
  }
  const redirect = destinoSeguro(body.redirect_url);
  const reference = `UM-${crypto.randomUUID()}`;
  const amountInCents = price * 100;

  const { error } = await admin.from("payments").insert({
    user_id: user.id,
    payer_name: perfil?.full_name ?? user.email,
    payer_email: user.email,
    amount_cop: price,
    reference,
    method: "card",
  });
  if (error) return json(500, { error: "db_error" });

  const params = {
    "public-key": publicKey,
    currency: "COP",
    "amount-in-cents": String(amountInCents),
    reference,
    "signature:integrity": await integritySignature(reference, amountInCents, "COP", integrity),
    "customer-data:email": user.email ?? "",
    "customer-data:full-name": perfil?.full_name ?? "",
  };
  if (redirect) params["redirect-url"] = redirect;
  return json(200, { checkout_url: CHECKOUT_URL, params });
});
