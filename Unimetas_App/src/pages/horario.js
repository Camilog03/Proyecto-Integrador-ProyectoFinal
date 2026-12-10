import { h, icon, aviso, dialogo, reemplazar } from "../lib/dom.js";
import { t, errorText, fmtDate } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { leerXlsx, parseSchedule, cursos, cruces, minutos } from "../lib/horario.js";
import { encabezado, vacio } from "../components/widgets.js";

const MAX_XLSX = 3 * 1024 * 1024;
const corto = (s) => String(s ?? "").replace(/^Sede /i, "");
// Color estable por materia (6 tonos de la paleta)
const tono = (k) => [...String(k)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 6;

export const etiquetaClase = (e) => `${e.name}. ${t(`day.${e.day}`)} ${e.start}–${e.end}. ${[e.room, e.building].filter(Boolean).join(", ")}${e.professor ? ". " + e.professor : ""}`;

/** Vista semanal (rejilla) + agenda por día (celular). Cada clase enlaza a Ubicación. */
export function vistaSemanal(entries) {
  const dias = [1, 2, 3, 4, 5];
  if (entries.some((e) => e.day === 6)) dias.push(6);
  if (entries.some((e) => e.day === 7)) dias.push(7);
  const desde = Math.floor(Math.min(...entries.map((e) => minutos(e.start))) / 60) * 60;
  const hasta = Math.ceil(Math.max(...entries.map((e) => minutos(e.end))) / 60) * 60;
  const franjas = (hasta - desde) / 30;
  const hoy = ((new Date().getDay() + 6) % 7) + 1;
  const enlace = (e) => `/ubicacion?clase=${entries.indexOf(e)}`;

  const rejilla = h(
    "div",
    { class: "horario-rejilla", style: `--dias:${dias.length};--franjas:${franjas}`, role: "table", "aria-label": t("sched.weekLabel") },
    h("div", { class: "hr-esquina", role: "presentation" }),
    dias.map((d, i) => h("div", { class: `hr-dia${d === hoy ? " hoy" : ""}`, style: `grid-column:${i + 2}`, role: "columnheader" }, t(`day.${d}`))),
    Array.from({ length: franjas / 2 }, (_, i) => h("div", { class: "hr-hora", style: `grid-row:${i * 2 + 2} / span 2`, "aria-hidden": "true" }, `${String(desde / 60 + i).padStart(2, "0")}:00`)),
    h("div", { class: "hr-fondo", style: `grid-column:2 / span ${dias.length};grid-row:2 / span ${franjas}`, "aria-hidden": "true" }),
    entries
      .filter((e) => dias.includes(e.day))
      .map((e) =>
        h(
          "a",
          {
            class: `hr-clase tono-${tono(e.code || e.name)}`,
            href: enlace(e),
            role: "cell",
            "aria-label": etiquetaClase(e),
            style: `grid-column:${dias.indexOf(e.day) + 2};grid-row:${(minutos(e.start) - desde) / 30 + 2} / ${(minutos(e.end) - desde) / 30 + 2}`,
          },
          h("strong", null, e.name),
          h("span", null, `${e.start}–${e.end}`),
          h("span", null, [e.room, corto(e.building)].filter(Boolean).join(" · ")),
        ),
      ),
  );

  const agenda = h(
    "div",
    { class: "horario-agenda" },
    dias
      .map((d) => ({ d, items: entries.filter((e) => e.day === d) }))
      .filter((g) => g.items.length)
      .map((g) =>
        h(
          "section",
          { "aria-label": t(`day.${g.d}`) },
          h("h3", { class: g.d === hoy ? "hoy" : null }, t(`day.${g.d}`), g.d === hoy ? h("span", { class: "insignia insignia-curso" }, t("sched.today")) : null),
          h("ul", { class: "lista-clases" }, g.items.map((e) => h("li", null, h("a", { class: `clase-item tono-${tono(e.code || e.name)}`, href: enlace(e) }, h("span", { class: "clase-hora" }, e.start, h("br"), e.end), h("span", null, h("strong", null, e.name), h("small", null, [e.room, e.building].filter(Boolean).join(" · ")), e.professor ? h("small", { class: "texto-suave" }, e.professor) : null), icon("pin", 18))))),
        ),
      ),
  );
  return h("div", { class: "horario" }, rejilla, agenda);
}

export default async function horario({ user }) {
  let guardado = await api.schedule();
  const raiz = h("div");

  // ---------- Selección de materias y grupos tras leer el archivo ----------
  function elegir(nombreArchivo, entries) {
    const lista = cursos(entries);
    const porMateria = new Map();
    for (const c of lista) porMateria.set(c.code || c.name, [...(porMateria.get(c.code || c.name) ?? []), c]);
    const semestres = [...new Set(lista.map((c) => c.semester).filter(Boolean))].sort((a, b) => a - b);
    // ¿Es el horario personal (cada materia con un solo grupo y pocas materias) o la oferta completa?
    const personal = lista.length <= 12 && [...porMateria.values()].every((g) => g.length === 1);
    const elegidos = new Set(personal ? lista.map((c) => c.key) : []);
    let semestre = personal || !semestres.includes(user.profile.semester) ? "all" : String(user.profile.semester);
    let busca = "";

    const resumen = h("div", { class: "seleccion-resumen", role: "status", "aria-live": "polite" });
    const cont = h("div", { class: "apilado" });
    const sesiones = () => lista.filter((c) => elegidos.has(c.key)).flatMap((c) => c.sessions);

    function pintarResumen() {
      const n = elegidos.size;
      const choques = cruces(sesiones());
      reemplazar(
        resumen,
        h("strong", null, t("sched.selectedN", { n })),
        choques.length ? h("p", { class: "form-error", style: "margin:.4rem 0 0" }, icon("alert", 16), " ", t("sched.conflicts", { list: choques.map(([a, b]) => `${a.name} / ${b.name} (${t(`day.${a.day}`)})`).join("; ") })) : null,
      );
      raiz.querySelector("#guardar-horario")?.toggleAttribute("disabled", n === 0);
    }

    function pintarLista() {
      const visibles = lista.filter((c) => (semestre === "all" || String(c.semester) === semestre) && (!busca || `${c.name} ${c.code} ${c.professor}`.toLowerCase().includes(busca)));
      reemplazar(
        cont,
        visibles.length
          ? visibles.map((c) => {
              const id = `c-${c.key.replace(/[^\w]/g, "_")}`;
              return h(
                "label",
                { class: "curso-opcion", for: id },
                h("input", {
                  id,
                  type: "checkbox",
                  checked: elegidos.has(c.key),
                  onchange: (e) => {
                    if (e.target.checked) {
                      // Un solo grupo por materia
                      for (const otro of porMateria.get(c.code || c.name)) if (otro.key !== c.key) elegidos.delete(otro.key);
                      elegidos.add(c.key);
                    } else elegidos.delete(c.key);
                    pintarLista();
                    pintarResumen();
                  },
                }),
                h(
                  "span",
                  null,
                  h("strong", null, c.name),
                  h("small", { class: "texto-suave" }, [c.code, c.group && `${t("sched.group")} ${c.group}`, c.semester && t("malla.semesterN", { n: c.semester })].filter(Boolean).join(" · ")),
                  h("small", null, c.sessions.map((s) => `${t(`day.${s.day}`)} ${s.start}–${s.end} (${[s.room, corto(s.building)].filter(Boolean).join(", ")})`).join(" · ")),
                  c.professor ? h("small", { class: "texto-suave" }, c.professor) : null,
                ),
              );
            })
          : [h("p", { class: "texto-suave" }, t("sched.noMatches"))],
      );
    }

    const guardar = async () => {
      try {
        const lista2 = sesiones().sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
        await api.saveSchedule({ source_name: nombreArchivo, entries: lista2 });
        guardado = await api.schedule();
        aviso(t("sched.saved"));
        pintar();
      } catch (e) {
        aviso(errorText(e), "error");
      }
    };

    reemplazar(
      raiz,
      encabezado(t("nav.horario"), t("sched.pickSubtitle")),
      h(
        "section",
        { class: "tarjeta", "aria-labelledby": "t-elegir" },
        h("h2", { id: "t-elegir" }, t("sched.pickTitle")),
        h("p", { class: "texto-suave" }, personal ? t("sched.pickPersonal", { file: nombreArchivo }) : t("sched.pickOffer", { file: nombreArchivo, n: lista.length })),
        h(
          "div",
          { class: "filtros" },
          h("div", { class: "campo" }, h("label", { for: "f-sem" }, t("form.semester")), h("select", { id: "f-sem", onchange: (e) => ((semestre = e.target.value), pintarLista()) }, h("option", { value: "all", selected: semestre === "all" }, t("malla.all")), semestres.map((s) => h("option", { value: String(s), selected: String(s) === semestre }, t("malla.semesterN", { n: s }))))),
          h("div", { class: "campo" }, h("label", { for: "f-busca" }, t("materials.search")), h("input", { id: "f-busca", type: "search", autocomplete: "off", oninput: (e) => ((busca = e.target.value.trim().toLowerCase()), pintarLista()) })),
        ),
        cont,
        h("div", { class: "barra-guardar" }, resumen, h("div", { class: "fila" }, h("button", { type: "button", class: "btn btn-fantasma", onclick: pintar }, t("ui.cancel")), h("button", { id: "guardar-horario", type: "button", class: "btn btn-unimetas", onclick: guardar }, icon("check", 18), t("sched.save")))),
      ),
    );
    pintarLista();
    pintarResumen();
  }

  // ---------- Leer el archivo ----------
  async function leer(file, err) {
    err.hidden = true;
    try {
      if (!file) throw new Error(t("sched.errEmpty"));
      if (!/\.xlsx$/i.test(file.name)) throw new Error(t("sched.errType"));
      if (file.size > MAX_XLSX) throw new Error(t("sched.errSize"));
      const { entries } = parseSchedule(await leerXlsx(await file.arrayBuffer()));
      if (!entries.length) throw new Error(t("sched.errNoRows"));
      elegir(file.name, entries);
    } catch (e) {
      err.textContent = /^(no_header|not_zip|no_sheet|zip_method)$/.test(e.message) ? t("sched.errFormat") : e.message || t("err.generic");
      err.hidden = false;
      err.focus();
    }
  }

  function cargador(primero) {
    const err = h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });
    const input = h("input", { id: "archivo-horario", type: "file", accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", hidden: true, onchange: (e) => leer(e.target.files[0], err) });
    return h(
      "section",
      { class: "tarjeta", "aria-labelledby": "t-cargar" },
      h("h2", { id: "t-cargar" }, primero ? t("sched.uploadTitle") : t("sched.replaceTitle")),
      h("ol", { class: "pasos" }, h("li", null, h("span", null, t("sched.step1"))), h("li", null, h("span", null, t("sched.step2"))), h("li", null, h("span", null, t("sched.step3")))),
      input,
      h("button", { type: "button", class: "btn btn-unimetas", style: "margin-top:1rem", onclick: () => ((input.value = ""), input.click()) }, icon("upload", 18), t("sched.choose")),
      h("p", { class: "campo-ayuda", style: "margin-top:.6rem" }, t("sched.privacy")),
      err,
    );
  }

  function pintar() {
    const entries = guardado?.entries ?? [];
    reemplazar(
      raiz,
      encabezado(
        t("nav.horario"),
        t("sched.subtitle"),
        entries.length ? h("a", { class: "btn btn-secundario btn-sm", href: "/ubicacion" }, icon("pin", 18), t("sched.seeMap")) : null,
      ),
      entries.length
        ? h(
            "div",
            { class: "apilado" },
            h("p", { class: "texto-suave", style: "margin:0" }, t("sched.source", { file: guardado.source_name ?? "—", date: fmtDate(guardado.updated_at) })),
            vistaSemanal(entries),
            h(
              "div",
              { class: "rejilla-2", style: "align-items:start" },
              cargador(false),
              h(
                "section",
                { class: "tarjeta", "aria-labelledby": "t-borrar" },
                h("h2", { id: "t-borrar" }, t("sched.deleteTitle")),
                h("p", { class: "texto-suave" }, t("sched.deleteHelp")),
                h(
                  "button",
                  {
                    type: "button",
                    class: "btn btn-secundario",
                    onclick: async () => {
                      if (!(await dialogo({ titulo: t("sched.deleteTitle"), mensaje: t("sched.deleteText"), confirmar: t("ui.delete"), cancelar: t("ui.cancel"), peligro: true }))) return;
                      await api.deleteSchedule();
                      guardado = null;
                      aviso(t("sched.deleted"));
                      pintar();
                    },
                  },
                  icon("trash", 18),
                  t("ui.delete"),
                ),
              ),
            ),
          )
        : h("div", { class: "apilado" }, vacio("calendar", t("sched.empty")), cargador(true)),
    );
  }
  pintar();
  return raiz;
}
