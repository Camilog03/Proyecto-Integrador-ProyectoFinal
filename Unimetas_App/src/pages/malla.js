import { h, icon, aviso, reemplazar, agregar } from "../lib/dom.js";
import { t, errorText } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { creditsProgress, bySemester, indexById, missingPrereqs, dependentsOf, canSetStatus, planBatch, STATES } from "../lib/domain.js";
import { encabezado, vacio } from "../components/widgets.js";

const ICONO_ESTADO = { completed: "check", in_progress: "play", pending: null };

export default async function malla() {
  const materias = await api.curriculum();
  if (!materias.length) return h("div", null, encabezado(t("nav.malla"), t("malla.subtitle")), vacio("grid", t("home.noPlan"), h("a", { class: "btn btn-unimetas", href: "/perfil" }, t("home.noPlanCta"))));

  const byId = indexById(materias);
  let seleccion = null;
  let filtro = "all";
  let multiple = false; // modo "Seleccionar varias"
  const marcadas = new Set();
  let guardando = false;
  const raiz = h("div");

  function alternar(id) {
    if (marcadas.has(id)) marcadas.delete(id);
    else marcadas.add(id);
    pintar();
  }

  async function aplicarLote(estado) {
    if (guardando || !marcadas.size) return;
    const { apply, skipped } = planBatch([...marcadas], estado, materias);
    if (!apply.length) {
      if (skipped.length) aviso(t("malla.batchNone", { list: skipped.map((x) => x.subject.name).join(", ") }), "error");
      else aviso(t("malla.batchAlready", { status: t(`status.${estado}`) }));
      return;
    }
    guardando = true;
    pintar();
    try {
      await api.setStatuses(apply.map((m) => m.id), estado);
      for (const m of apply) byId[m.id].status = estado;
      marcadas.clear();
      aviso(t("malla.batchSaved", { n: apply.length, status: t(`status.${estado}`) }));
      if (skipped.length) aviso(t("malla.batchSkipped", { list: skipped.map((x) => `${x.subject.name} (${x.missing.map((p) => p.name).join(", ")})`).join("; ") }), "error");
    } catch (e) {
      aviso(errorText(e), "error");
    } finally {
      guardando = false;
      pintar();
    }
  }

  function barraLote() {
    const n = marcadas.size;
    return h(
      "div",
      { class: "barra-lote", role: "region", "aria-label": t("malla.batchBar") },
      h("strong", { "aria-live": "polite" }, n ? t("malla.batchCount", { n }) : t("malla.batchHint")),
      h(
        "div",
        { class: "barra-lote-acciones" },
        [["completed", "check"], ["in_progress", "play"], ["pending", null]].map(([e, ic]) =>
          h("button", { type: "button", class: e === "completed" ? "btn btn-unimetas btn-sm" : "btn btn-secundario btn-sm", disabled: !n || guardando, onclick: () => aplicarLote(e) }, ic ? icon(ic, 16) : null, t(`malla.markAs.${e}`)),
        ),
        h("button", { type: "button", class: "btn btn-fantasma btn-sm", disabled: !n || guardando, onclick: () => (marcadas.clear(), pintar()) }, t("malla.batchClear")),
      ),
    );
  }

  async function cambiar(m, estado) {
    const r = canSetStatus(m, estado, byId);
    if (!r.ok) {
      aviso(t("malla.blocked", { list: r.missing.map((x) => x.name).join(", ") }), "error");
      return;
    }
    try {
      await api.setStatus(m.id, estado);
      m.status = estado;
      aviso(t("malla.saved", { name: m.name, status: t(`status.${estado}`) }));
      pintar(m.id);
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }

  function tarjetaMateria(m) {
    const faltan = missingPrereqs(m, byId);
    const bloqueada = m.status === "pending" && faltan.length > 0;
    const esPre = seleccion && byId[seleccion].prereqs.includes(m.id);
    const esDep = seleccion && byId[seleccion].id !== m.id && m.prereqs.includes(seleccion);
    const ic = ICONO_ESTADO[m.status];
    if (multiple) {
      const on = marcadas.has(m.id);
      return h(
        "button",
        {
          type: "button",
          class: `materia en-lote${on ? " marcada" : ""}`,
          dataset: { id: m.id, estado: m.status },
          "data-bloqueada": bloqueada ? "true" : "false",
          "aria-pressed": on ? "true" : "false",
          "aria-label": `${m.name}. ${t(`status.${m.status}`)}.${on ? " " + t("malla.selected") : ""}`,
          onclick: () => alternar(m.id),
        },
        h("span", { class: "materia-check", "aria-hidden": "true" }, on ? icon("check", 14) : null),
        h("span", { class: "materia-nombre" }, m.name),
        h("span", { class: "materia-pie" }, h("span", null, `${m.code} · ${m.credits} ${t("malla.cr")}`), bloqueada ? icon("lock", 16) : ic ? icon(ic, 16) : null),
      );
    }
    return h(
      "button",
      {
        type: "button",
        class: `materia${seleccion === m.id ? " seleccionada" : ""}${esPre ? " es-prereq" : ""}${esDep ? " es-dependiente" : ""}`,
        dataset: { id: m.id, estado: m.status },
        "data-bloqueada": bloqueada ? "true" : "false",
        "aria-pressed": seleccion === m.id ? "true" : "false",
        "aria-label": `${m.name}. ${m.credits} ${t("malla.credits")}. ${t(`status.${m.status}`)}.${bloqueada ? " " + t("malla.lockedShort") : ""}`,
        onclick: () => pintar(seleccion === m.id ? null : m.id),
      },
      esPre ? h("span", { class: "materia-etiqueta" }, t("malla.tagPrereq")) : null,
      esDep ? h("span", { class: "materia-etiqueta" }, t("malla.tagDependent")) : null,
      h("span", { class: "materia-nombre" }, m.name),
      h("span", { class: "materia-pie" }, h("span", null, `${m.code} · ${m.credits} ${t("malla.cr")}`), bloqueada ? icon("lock", 16) : ic ? icon(ic, 16) : null),
    );
  }

  function panel() {
    const caja = h("aside", { class: `tarjeta panel-materia${seleccion ? "" : " vacio"}`, "aria-label": t("malla.detail") });
    if (!seleccion) return caja.appendChild(h("p", { class: "texto-suave", style: "margin:0" }, t("malla.hint"))) && caja;
    const m = byId[seleccion];
    const pre = m.prereqs.map((id) => byId[id]).filter(Boolean);
    const dep = dependentsOf(m.id, materias);
    const faltan = missingPrereqs(m, byId);
    const ir = (x) => h("li", null, h("button", { type: "button", onclick: () => pintar(x.id) }, x.name));
    agregar(caja, 
      h("div", { class: "fila-entre" }, h("p", { class: "texto-suave", style: "margin:0;font-weight:700" }, `${m.code} · ${t("malla.semesterN", { n: m.semester })}`), h("button", { type: "button", class: "btn btn-fantasma btn-sm hoja-inferior-cerrar", onclick: () => pintar(null) }, icon("close", 16), t("ui.close"))),
      h("h2", { style: "margin-top:.25rem" }, m.name),
      h("p", { class: "texto-suave" }, `${m.credits} ${t("malla.credits")}`),
      m.description ? h("p", null, m.description) : null,
      h("div", { class: "segmentos", role: "group", "aria-label": t("malla.statusFor", { name: m.name }) }, STATES.map((s) => h("button", { type: "button", "aria-pressed": m.status === s ? "true" : "false", onclick: () => cambiar(m, s) }, ICONO_ESTADO[s] ? icon(ICONO_ESTADO[s], 18) : null, t(`status.${s}`)))),
      faltan.length && m.status === "pending" ? h("p", { class: "form-ok", role: "note" }, t("malla.missing", { list: faltan.map((x) => x.name).join(", ") })) : null,
      h("h3", null, t("malla.prereqs")),
      pre.length ? h("ul", { class: "enlaces-materia" }, pre.map(ir)) : h("p", { class: "texto-suave" }, t("malla.noPrereqs")),
      h("h3", null, t("malla.unlocks")),
      dep.length ? h("ul", { class: "enlaces-materia" }, dep.map(ir)) : h("p", { class: "texto-suave", style: "margin:0" }, t("malla.noUnlocks")),
    );
    return caja;
  }

  function pintar(nuevaSel) {
    const scroll = raiz.querySelector(".malla-scroll")?.scrollLeft ?? 0;
    const foco = document.activeElement?.dataset?.id;
    if (nuevaSel !== undefined) seleccion = nuevaSel;
    const p = creditsProgress(materias);
    const cuenta = (e) => (e === "all" ? materias.length : materias.filter((m) => m.status === e).length);
    const visibles = materias.filter((m) => filtro === "all" || m.status === filtro);
    const columnas = bySemester(visibles).map((s) => {
      const todos = materias.filter((m) => m.semester === s.semester);
      const tp = creditsProgress(todos);
      const todas = s.items.every((m) => marcadas.has(m.id));
      const botonSemestre = multiple
        ? h("button", { type: "button", class: "semestre-todo", "aria-pressed": todas ? "true" : "false", onclick: () => { for (const m of s.items) todas ? marcadas.delete(m.id) : marcadas.add(m.id); pintar(); } }, todas ? t("malla.semesterNone") : t("malla.semesterAll"))
        : null;
      return h("section", { class: "semestre", "aria-label": t("malla.semesterN", { n: s.semester }) }, h("div", { class: "semestre-cab" }, h("h3", null, t("malla.semesterN", { n: s.semester })), h("span", null, `${tp.done}/${tp.total} ${t("malla.cr")}`)), botonSemestre, h("div", { class: "semestre-lista" }, s.items.map(tarjetaMateria)));
    });
    reemplazar(raiz, 
      encabezado(t("nav.malla"), t("malla.subtitle")),
      h("section", { class: "tarjeta", style: "margin-bottom:1.25rem", "aria-label": t("home.progress") }, h("div", { class: "fila-entre" }, h("strong", null, t("home.creditsLine", { done: p.done, total: p.total })), h("strong", null, `${p.percent}%`)), h("div", { class: "barra", style: "margin-top:.6rem", role: "presentation" }, h("div", { class: "barra-llena", style: `width:${p.percent}%` }))),
      h(
        "div",
        { class: "fila-entre malla-herramientas" },
        h("div", { class: "pestanas", role: "group", "aria-label": t("malla.filter") }, ["all", ...STATES].map((e) => h("button", { type: "button", class: "btn btn-fantasma", "aria-pressed": filtro === e ? "true" : "false", onclick: () => ((filtro = e), pintar()) }, `${e === "all" ? t("malla.all") : t(`status.${e}`)} (${cuenta(e)})`))),
        h("button", { type: "button", id: "modo-lote", class: multiple ? "btn btn-unimetas" : "btn btn-secundario", "aria-pressed": multiple ? "true" : "false", onclick: () => { multiple = !multiple; marcadas.clear(); pintar(null); } }, icon(multiple ? "close" : "check", 18), multiple ? t("malla.batchExit") : t("malla.batchStart")),
      ),
      h("div", { class: "leyenda", "aria-hidden": "true" }, h("span", null, h("i", { class: "punto" }), t("status.pending")), h("span", null, h("i", { class: "punto", "data-e": "in_progress" }), t("status.in_progress")), h("span", null, h("i", { class: "punto", "data-e": "completed" }), t("status.completed")), h("span", null, h("i", { class: "punto", "data-e": "locked" }), t("malla.legendLocked"))),
      h("div", { class: `malla-layout${multiple ? " en-lote" : ""}` }, h("div", { class: "malla-scroll" }, columnas.length ? h("div", { class: "malla" }, columnas) : vacio("grid", t("malla.noneInFilter"))), multiple ? null : panel()),
      multiple ? barraLote() : null,
    );
    raiz.querySelector(".malla-scroll").scrollLeft = scroll;
    if (foco) raiz.querySelector(`[data-id="${foco}"]`)?.focus({ preventScroll: true });
  }

  pintar(null);
  return raiz;
}
