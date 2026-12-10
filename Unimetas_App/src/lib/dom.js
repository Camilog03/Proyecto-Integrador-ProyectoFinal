// Utilidades para construir pantallas sin frameworks.
// h("div", { class: "x" }, "hola", otroNodo) crea <div class="x">hola…</div>
// Nunca usa innerHTML: el texto de los usuarios siempre se inserta como texto (sin riesgo XSS).

const PROPS = new Set(["value", "checked", "selected", "disabled", "hidden", "indeterminate"]);

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, kids);
  return el;
}

/** Como el.replaceChildren(), pero ignora null/false (replaceChildren los pintaría como texto "null"). */
export function reemplazar(el, ...kids) {
  el.replaceChildren();
  return append(el, kids);
}

/** Como el.append(), pero ignora null/false (el.append los pintaría como texto "null"). */
export function agregar(el, ...kids) {
  return append(el, kids);
}

export function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  home: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM20 17v4H6.5A2.5 2.5 0 0 1 4 18.5",
  notebook: "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6zM6 2v20M10 7h6M10 11h6",
  pin: "M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z",
  user: "M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M6 6l12 12M18 6L6 18",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  check: "M20 6L9 17l-5-5",
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  pen: "M12 19l7-7 3 3-7 7-3-3zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5zM2 2l7.6 7.6M11 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  highlighter: "M9 11l-6 6v3h9l3-3M22 12l-4.5 4.5a1.4 1.4 0 0 1-2 0l-5-5a1.4 1.4 0 0 1 0-2L15 5",
  eraser: "M7 21l-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21M22 21H7M5 11l9 9",
  hand: "M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.4L3.4 16a2 2 0 0 1 3.2-2.4L8 15",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  chart: "M3 3v18h18M7 15v3M12 9v9M17 5v13",
  arrow: "M5 12h14M13 6l6 6-6 6",
  copy: "M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z",
  card: "M2 5h20v14H2zM2 10h20",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  layers: "M12 2L2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  play: "M8 5v14l11-7z",
};

export function icon(name, size = 20) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", ICONS[name] ?? ICONS.alert);
  svg.append(path);
  svg.classList.add("icono");
  return svg;
}

/** Aviso temporal (se anuncia a lectores de pantalla). */
export function aviso(texto, tipo = "ok") {
  const cont = document.querySelector("#avisos");
  if (!cont) return;
  const el = h("p", { class: `aviso aviso-${tipo}` }, texto);
  cont.append(el);
  setTimeout(() => el.remove(), 4500);
}

/**
 * Ventana de diálogo nativa (<dialog>): maneja foco y Escape sola.
 * campos: [{ name, label, value, type }]. Devuelve los valores, true o null (si cancelan).
 */
export function dialogo({ titulo, mensaje, campos = [], confirmar = "Aceptar", cancelar = "Cancelar", peligro = false }) {
  return new Promise((resolve) => {
    const dlg = h("dialog", { class: "dialogo", "aria-labelledby": "dlg-titulo" });
    const inputs = campos.map((c, i) =>
      h("div", { class: "campo" }, h("label", { for: `dlg-c${i}` }, c.label), h("input", { id: `dlg-c${i}`, name: c.name, type: c.type ?? "text", value: c.value ?? "", required: true, maxlength: c.max ?? 80, autocomplete: "off" })),
    );
    const form = h(
      "form",
      {
        method: "dialog",
        onsubmit: (e) => {
          e.preventDefault();
          dlg.dataset.res = "ok";
          dlg.close();
        },
      },
      h("h2", { id: "dlg-titulo" }, titulo),
      mensaje ? h("p", { class: "texto-suave" }, mensaje) : null,
      ...inputs,
      h(
        "div",
        { class: "dialogo-acciones" },
        h("button", { type: "button", class: "btn btn-fantasma", onclick: () => dlg.close() }, cancelar),
        h("button", { type: "submit", class: `btn ${peligro ? "btn-peligro" : "btn-unimetas"}` }, confirmar),
      ),
    );
    dlg.append(form);
    dlg.addEventListener("close", () => {
      const ok = dlg.dataset.res === "ok";
      const valores = Object.fromEntries(campos.map((c) => [c.name, form.elements[c.name].value.trim()]));
      dlg.remove();
      resolve(ok ? (campos.length ? valores : true) : null);
    });
    document.body.append(dlg);
    dlg.showModal();
    inputs[0]?.querySelector("input").select();
  });
}

export const debounce = (fn, ms) => {
  let t;
  const d = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  d.flush = (...a) => {
    clearTimeout(t);
    fn(...a);
  };
  d.cancel = () => clearTimeout(t);
  return d;
};
