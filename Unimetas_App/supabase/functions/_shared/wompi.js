// Funciones puras para Wompi (sin dependencias). Corren en Deno (Edge Functions) y en Node (pruebas).
// Documentación: https://docs.wompi.co/en/docs/colombia/widget-checkout-web/ y .../colombia/eventos/

export const CHECKOUT_URL = "https://checkout.wompi.co/p/";

export async function sha256Hex(texto) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Firma de integridad: SHA256(<referencia><monto en centavos><moneda><secreto de integridad>). */
export function integritySignature(reference, amountInCents, currency, integritySecret) {
  return sha256Hex(`${reference}${amountInCents}${currency}${integritySecret}`);
}

const valorEn = (obj, ruta) => ruta.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

/**
 * Verifica un evento de Wompi: SHA256(valores de signature.properties (dentro de data) + timestamp + secreto de eventos)
 * y lo compara con signature.checksum (o el encabezado X-Event-Checksum).
 */
export async function verifyEventChecksum(evento, eventsSecret, checksumHeader) {
  const props = evento?.signature?.properties;
  const esperado = String(evento?.signature?.checksum ?? checksumHeader ?? "").toLowerCase();
  if (!Array.isArray(props) || !props.length || !esperado || evento.timestamp == null || !eventsSecret) return false;
  const valores = props.map((p) => valorEn(evento.data, p));
  if (valores.some((v) => v === undefined)) return false;
  const calculado = await sha256Hex(valores.join("") + evento.timestamp + eventsSecret);
  if (calculado.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < calculado.length; i++) diff |= calculado.charCodeAt(i) ^ esperado.charCodeAt(i);
  return diff === 0;
}
