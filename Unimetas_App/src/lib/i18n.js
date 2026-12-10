import es from "../locales/es.json";
import en from "../locales/en.json";

const dict = { es, en };
const KEY = "unimetas-idioma";

export const lang = () => {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "es";
  } catch {
    return "es";
  }
};

/** Traduce una clave. Si falta en el idioma actual usa español; si falta en todos, devuelve la clave. */
export function t(key, vars) {
  let s = dict[lang()][key] ?? dict.es[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v ?? "—");
  return s;
}

export function setLang(l) {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* sin almacenamiento */
  }
  document.documentElement.lang = l;
  window.dispatchEvent(new Event("idioma"));
}

export const locale = () => (lang() === "en" ? "en-US" : "es-CO");
export const fmtDate = (d) => (d && !Number.isNaN(Date.parse(d)) ? new Date(d).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtTime = (hhmm) => String(hhmm).slice(0, 5);

/** Texto de un error: usa la traducción por código y, si no hay, el mensaje original. */
export function errorText(e) {
  const k = e?.code ? `err.${e.code}` : null;
  const txt = k ? t(k) : null;
  if (e?.code === "unknown" && e.message) return `${t("err.generic")} (${e.message})`;
  return txt && txt !== k ? txt : e?.message || t("err.generic");
}

export function fail(code, message) {
  const e = new Error(message ?? code);
  e.code = code;
  return e;
}
