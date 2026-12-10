import { DEMO } from "./services/index.js";

// Datos del plan de pago. En modo real salen de .env.local (VITE_BREB_KEY, VITE_PLAN_PRICE_COP, VITE_PLAN_NAME).
// En modo demo se usan valores ficticios claramente marcados.
const env = import.meta.env;

export const PLAN = {
  name: env.VITE_PLAN_NAME || "Premium",
  price: Number(env.VITE_PLAN_PRICE_COP) || (DEMO ? 9900 : null),
  key: env.VITE_BREB_KEY || (DEMO ? "@unimetas-demo" : ""),
  days: 30,
};

// Funciones que exigen plan activo. Hoy solo "Tus Apuntes". Para cambiarlo, edita esta lista.
export const PREMIUM_FEATURES = ["notes"];

// Pago con tarjeta por Wompi (Bancolombia). En modo real se activa con VITE_CARD_PAYMENTS=on
// cuando las Edge Functions y los secretos de Wompi estén configurados (ver docs/PAGOS.md).
// En modo demo la pasarela es SIMULADA y lo dice en pantalla: no se cobra nada.
export const CARD = {
  enabled: DEMO || env.VITE_CARD_PAYMENTS === "on",
  sandbox: DEMO || env.VITE_CARD_SANDBOX !== "off",
  demo: DEMO,
};
