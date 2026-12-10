import { h, icon } from "../lib/dom.js";
import { t } from "../lib/i18n.js";

const NS = "http://www.w3.org/2000/svg";

/** Aro de progreso (SVG) con el porcentaje al centro. */
export function anillo(percent) {
  const r = 56;
  const c = 2 * Math.PI * r;
  const mk = (cls, extra) => {
    const el = document.createElementNS(NS, "circle");
    for (const [k, v] of Object.entries({ cx: 66, cy: 66, r, fill: "none", "stroke-width": 12, ...extra })) el.setAttribute(k, v);
    el.setAttribute("class", cls);
    return el;
  };
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 132 132");
  svg.setAttribute("width", 132);
  svg.setAttribute("height", 132);
  svg.setAttribute("aria-hidden", "true");
  const fondo = mk("aro-fondo", { stroke: "var(--fondo-alterno)" });
  const lleno = mk("aro-lleno", { stroke: "var(--univalle-red)", "stroke-linecap": "round", "stroke-dasharray": `${(c * percent) / 100} ${c}` });
  svg.append(fondo, lleno);
  return h("div", { class: "aro", role: "img", "aria-label": `${percent}%` }, svg, h("span", { class: "aro-pct" }, `${percent}%`));
}

export function estrellas(valor, max = 5) {
  const caja = h("span", { class: "estrellas", role: "img", "aria-label": t("reviews.ratingOf", { n: valor, max }) });
  for (let i = 1; i <= max; i++) {
    const s = icon("star", 16);
    if (i <= Math.round(valor)) s.setAttribute("fill", "currentColor");
    caja.append(s);
  }
  return caja;
}

const ESTADO = {
  pending: ["insignia-pend", "status.pending"],
  in_progress: ["insignia-curso", "status.in_progress"],
  completed: ["insignia-ok", "status.completed"],
  approved: ["insignia-ok", "status.approved"],
  rejected: ["insignia-no", "status.rejected"],
};
export function insignia(estado, textoPropio) {
  const [cls, key] = ESTADO[estado] ?? ["", estado];
  return h("span", { class: `insignia ${cls}` }, textoPropio ?? t(key));
}

export function vacio(icono, texto, accion) {
  return h("div", { class: "estado-vacio" }, icon(icono, 36), h("p", null, texto), accion);
}

export function encabezado(titulo, subtitulo, derecha) {
  return h(
    "header",
    { class: "encabezado-pagina" },
    h("div", { class: "fila-entre" }, h("div", null, h("h1", null, titulo), subtitulo ? h("p", { class: "subtitulo" }, subtitulo) : null), derecha ?? null),
  );
}
