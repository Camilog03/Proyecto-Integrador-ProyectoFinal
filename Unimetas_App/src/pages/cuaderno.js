import { h, icon, aviso, debounce, reemplazar } from "../lib/dom.js";
import { t, errorText } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { accessInfo } from "../lib/domain.js";
import { NOTE_W, BAND_H, GRID, simplify, bounds, hits, round1 } from "../lib/strokes.js";

const PLUMAS = ["#192A51", "#C8102E", "#967AA1", "#111111", "#2B6CB0"];
const RESALTADORES = ["#FFE066", "#F5A3B5", "#9BE3C4", "#AAA1C8"];
const MAX_BANDAS = 150;
const RADIO_BORRADOR = 9;

// Pinta un trazo en un contexto ya transformado a coordenadas del cuaderno.
function dibujarTrazo(ctx, s) {
  const p = s.p;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = s.c;
  ctx.fillStyle = s.c;
  ctx.lineWidth = s.w;
  ctx.globalAlpha = s.t === "h" ? 0.38 : 1;
  if (p.length === 2) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], s.w / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    ctx.lineTo(p[p.length - 2], p[p.length - 1]);
    ctx.stroke();
  }
  ctx.restore();
}

export default async function cuaderno({ params, onLeave }) {
  const [libro, pagos] = await Promise.all([api.loadNotebook(params.id), api.payments()]);
  const editable = accessInfo(pagos).status === "active";
  const doc = libro.content; // { w, h, strokes }
  const estado = { herr: "p", modo: "dibujo", colores: { p: PLUMAS[0], h: RESALTADORES[0] }, anchos: { p: 2, h: 14 } };
  let sucio = false;
  let escala = 1;
  const bandas = new Map(); // índice → canvas

  const hoja = h("div", { class: "hoja modo-dibujo", role: "img", "aria-label": t("notes.sheetLabel") });
  const estadoGuardado = h("span", { class: "estado-guardado", role: "status" }, editable ? t("notes.saved") : t("notes.readOnly"));
  const barra = h("div", { class: "barra-herramientas", role: "toolbar", "aria-label": t("notes.tools") });
  const grupoColores = h("div", { class: "grupo-herr", role: "group", "aria-label": t("notes.colors") });
  const grosor = h("input", { class: "grosor", type: "range", min: 1, max: 8, step: 1, value: estado.anchos.p, "aria-label": t("notes.width"), oninput: (e) => (estado.anchos[estado.herr] = Number(e.target.value)) });

  // ---------- geometría y bandas (solo se mantienen canvas cerca de la pantalla) ----------
  const totalBandas = () => Math.ceil(doc.h / BAND_H);
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

  function medir() {
    escala = hoja.clientWidth / NOTE_W || 1;
    hoja.style.height = `${doc.h * escala}px`;
    hoja.style.setProperty("--celda", `${GRID * escala}px`);
  }

  function redibujar(i) {
    const cv = bandas.get(i);
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const k = dpr() * escala;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, k, 0, -i * BAND_H * k);
    const y0 = i * BAND_H;
    const y1 = y0 + BAND_H;
    const dentro = doc.strokes.filter((s) => {
      const b = bounds(s);
      return b.maxY >= y0 && b.minY <= y1;
    });
    for (const s of dentro) if (s.t === "h") dibujarTrazo(ctx, s);
    for (const s of dentro) if (s.t === "p") dibujarTrazo(ctx, s);
  }

  function crearBanda(i) {
    const cv = h("canvas", { "aria-hidden": "true" });
    cv.style.top = `${i * BAND_H * escala}px`;
    cv.style.height = `${BAND_H * escala}px`;
    cv.width = Math.round(hoja.clientWidth * dpr());
    cv.height = Math.round(BAND_H * escala * dpr());
    hoja.append(cv);
    bandas.set(i, cv);
    redibujar(i);
  }

  function actualizarBandas() {
    const r = hoja.getBoundingClientRect();
    const margen = window.innerHeight;
    const alto = BAND_H * escala;
    // Cuaderno "infinito": si se llega cerca del final, se agrega espacio.
    if (-r.top + window.innerHeight + margen > doc.h * escala - alto && totalBandas() < MAX_BANDAS) {
      doc.h += BAND_H;
      medir();
    }
    const primera = Math.max(0, Math.floor((-r.top - margen) / alto));
    const ultima = Math.min(totalBandas() - 1, Math.floor((-r.top + window.innerHeight + margen) / alto));
    for (const [i, cv] of bandas) if (i < primera || i > ultima) (cv.remove(), bandas.delete(i));
    for (let i = primera; i <= ultima; i++) if (!bandas.has(i)) crearBanda(i);
  }
  const programar = (() => {
    let pendiente = false;
    return () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => {
        pendiente = false;
        actualizarBandas();
      });
    };
  })();

  function reconstruir() {
    for (const cv of bandas.values()) cv.remove();
    bandas.clear();
    medir();
    actualizarBandas();
  }

  const bandasDe = (minY, maxY) => {
    const a = Math.max(0, Math.floor(minY / BAND_H));
    const b = Math.floor(maxY / BAND_H);
    return Array.from({ length: Math.max(0, b - a + 1) }, (_, k) => a + k);
  };

  // ---------- guardado ----------
  function serializar() {
    const maxY = doc.strokes.reduce((m, s) => Math.max(m, bounds(s).maxY), 0);
    return { v: 1, w: NOTE_W, h: Math.max(BAND_H * 2, Math.ceil((maxY + BAND_H) / BAND_H) * BAND_H), strokes: doc.strokes };
  }
  async function guardarAhora() {
    if (!sucio || !editable) return;
    estadoGuardado.textContent = t("notes.saving");
    try {
      const copia = serializar();
      sucio = false;
      await api.saveNotebook(libro.id, copia);
      estadoGuardado.textContent = t("notes.saved");
    } catch (e) {
      sucio = true;
      estadoGuardado.textContent = t("notes.saveError");
      aviso(errorText(e), "error");
    }
  }
  const guardarLuego = debounce(guardarAhora, 1200);
  function marcarSucio() {
    sucio = true;
    estadoGuardado.textContent = t("notes.unsaved");
    guardarLuego();
  }

  // ---------- dibujo con el puntero ----------
  let trazo = null;
  let ultimo = null;
  let borrando = false;
  let tocadas = new Set();

  const punto = (e) => {
    const r = hoja.getBoundingClientRect();
    return [round1((e.clientX - r.left) / escala), round1((e.clientY - r.top) / escala)];
  };

  function segmentoVivo(a, b) {
    const w = trazo.w;
    for (const i of bandasDe(Math.min(a[1], b[1]) - w, Math.max(a[1], b[1]) + w)) {
      const cv = bandas.get(i);
      if (!cv) continue;
      if (trazo.t === "h") continue; // el resaltador se redibuja completo para no oscurecer las uniones
      const ctx = cv.getContext("2d");
      const k = dpr() * escala;
      ctx.setTransform(k, 0, 0, k, 0, -i * BAND_H * k);
      ctx.lineCap = "round";
      ctx.strokeStyle = trazo.c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
  }

  function vistaPreviaResaltador() {
    const bs = bandasDe(Math.min(...trazo.p.filter((_, i) => i % 2)) - trazo.w, Math.max(...trazo.p.filter((_, i) => i % 2)) + trazo.w);
    for (const i of bs) {
      redibujar(i);
      const cv = bandas.get(i);
      if (!cv) continue;
      const ctx = cv.getContext("2d");
      const k = dpr() * escala;
      ctx.setTransform(k, 0, 0, k, 0, -i * BAND_H * k);
      dibujarTrazo(ctx, trazo);
    }
  }

  function borrarEn(x, y) {
    let cambio = false;
    doc.strokes = doc.strokes.filter((s) => {
      if (!hits(s, x, y, RADIO_BORRADOR)) return true;
      const b = bounds(s);
      bandasDe(b.minY, b.maxY).forEach((i) => tocadas.add(i));
      cambio = true;
      return false;
    });
    if (cambio) {
      tocadas.forEach(redibujar);
      tocadas.clear();
      marcarSucio();
    }
  }

  function inicio(e) {
    if (!editable || estado.modo === "mover" || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    hoja.setPointerCapture(e.pointerId);
    const [x, y] = punto(e);
    if (estado.herr === "e") {
      borrando = true;
      borrarEn(x, y);
      return;
    }
    trazo = { t: estado.herr, c: estado.colores[estado.herr], w: estado.anchos[estado.herr], p: [x, y] };
    ultimo = [x, y];
    if (trazo.t === "p") segmentoVivo([x, y], [x + 0.01, y]);
  }

  function mover(e) {
    if (!trazo && !borrando) return;
    const eventos = e.getCoalescedEvents?.() ?? [e];
    for (const ev of eventos.length ? eventos : [e]) {
      const [x, y] = punto(ev);
      if (borrando) {
        borrarEn(x, y);
        continue;
      }
      if (Math.hypot(x - ultimo[0], y - ultimo[1]) < 0.6) continue;
      trazo.p.push(x, y);
      segmentoVivo(ultimo, [x, y]);
      ultimo = [x, y];
    }
    if (trazo?.t === "h") vistaPreviaResaltador();
    if (trazo) {
      const maxY = trazo.p[trazo.p.length - 1];
      if (maxY * escala > hoja.clientHeight - window.innerHeight) programar();
    }
  }

  function fin() {
    if (borrando) {
      borrando = false;
      return;
    }
    if (!trazo) return;
    const s = { ...trazo, p: simplify(trazo.p).map(round1) };
    trazo = null;
    doc.strokes.push(s);
    const b = bounds(s);
    if (b.maxY + BAND_H > doc.h) {
      doc.h = Math.ceil((b.maxY + BAND_H) / BAND_H) * BAND_H;
      medir();
    }
    bandasDe(b.minY, b.maxY).forEach(redibujar);
    marcarSucio();
    programar();
  }

  if (editable) {
    hoja.addEventListener("pointerdown", inicio);
    hoja.addEventListener("pointermove", mover);
    hoja.addEventListener("pointerup", fin);
    hoja.addEventListener("pointercancel", fin);
    hoja.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ---------- barra de herramientas ----------
  function pintarBarra() {
    const tool = (id, ic, key) => h("button", { type: "button", class: "herr", "aria-pressed": estado.herr === id ? "true" : "false", "aria-label": t(key), title: t(key), disabled: !editable, onclick: () => ((estado.herr = id), sincronizar()) }, icon(ic, 24));
    reemplazar(barra, 
      h("div", { class: "grupo-herr", role: "group", "aria-label": t("notes.tools") }, tool("p", "pen", "notes.pen"), tool("h", "highlighter", "notes.highlighter"), tool("e", "eraser", "notes.eraser")),
      grupoColores,
      h("div", { class: "grupo-herr" }, grosor),
      h("div", { class: "grupo-herr" }, h("button", { type: "button", class: "herr", "aria-pressed": estado.modo === "mover" ? "true" : "false", "aria-label": t("notes.scrollMode"), title: t("notes.scrollModeHelp"), onclick: () => ((estado.modo = estado.modo === "mover" ? "dibujo" : "mover"), sincronizar()) }, icon("hand", 24))),
      estadoGuardado,
    );
  }
  function sincronizar() {
    const foco = barra.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
    pintarBarra();
    const paleta = estado.herr === "p" ? PLUMAS : estado.herr === "h" ? RESALTADORES : [];
    reemplazar(grupoColores, ...paleta.map((c) => h("button", { type: "button", class: "color-opcion", style: `--c:${c}`, "aria-label": c, "aria-pressed": estado.colores[estado.herr] === c ? "true" : "false", onclick: () => ((estado.colores[estado.herr] = c), sincronizar()) })));
    grupoColores.hidden = estado.herr === "e";
    grosor.hidden = estado.herr === "e";
    grosor.min = estado.herr === "h" ? 8 : 1;
    grosor.max = estado.herr === "h" ? 28 : 8;
    grosor.value = estado.anchos[estado.herr] ?? 2;
    if (foco) [...barra.querySelectorAll("[aria-label]")].find((el) => el.getAttribute("aria-label") === foco)?.focus();
    hoja.className = `hoja ${estado.modo === "mover" ? "modo-mover" : estado.herr === "e" ? "modo-dibujo modo-borrar" : "modo-dibujo"}`;
  }

  // ---------- ciclo de vida ----------
  const alScroll = () => programar();
  const alRedimensionar = debounce(reconstruir, 150);
  window.addEventListener("scroll", alScroll, { passive: true });
  window.addEventListener("resize", alRedimensionar);
  const alOcultar = () => document.visibilityState === "hidden" && guardarAhora();
  document.addEventListener("visibilitychange", alOcultar);
  window.addEventListener("pagehide", guardarAhora);
  onLeave(async () => {
    window.removeEventListener("scroll", alScroll);
    window.removeEventListener("resize", alRedimensionar);
    document.removeEventListener("visibilitychange", alOcultar);
    window.removeEventListener("pagehide", guardarAhora);
    guardarLuego.cancel();
    await guardarAhora();
  });

  const raiz = h(
    "div",
    { class: "editor" },
    h("div", { class: "fila-entre" }, h("div", null, h("a", { href: "/apuntes", class: "pequeno" }, "← " + t("notes.back")), h("h1", { style: "font-size:2.25rem;margin-top:.25rem" }, libro.name))),
    !editable ? h("div", { class: "form-ok", role: "note" }, t("notes.expired") + " ", h("a", { href: "/plan" }, t("notes.renew"))) : null,
    barra,
    h("div", { class: "hoja-wrap" }, hoja),
  );
  sincronizar();
  requestAnimationFrame(() => {
    medir();
    actualizarBandas();
  });
  return raiz;
}
