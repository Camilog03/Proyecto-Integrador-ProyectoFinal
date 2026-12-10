import { h, icon, aviso, dialogo, reemplazar } from "../../lib/dom.js";
import { t, errorText } from "../../lib/i18n.js";
import { api } from "../../services/index.js";
import { encabezado, vacio } from "../../components/widgets.js";

// Cada recurso describe una tabla del catálogo: qué campos tiene y cómo se muestra.
// Un solo editor genérico sirve para todos (menos código y menos errores).
const refMateria = { type: "ref", ref: "subjects", label: (r) => `${r.code} · ${r.name}` };
const RECURSOS = [
  { key: "academic_programs", title: "admin.res.programs", pk: ["id"], cols: ["code", "name", "campus"], fields: [{ name: "code", req: true }, { name: "name", req: true }, { name: "campus" }] },
  { key: "subjects", title: "admin.res.subjects", pk: ["id"], cols: ["code", "name", "credits"], fields: [{ name: "code", req: true }, { name: "name", req: true }, { name: "credits", type: "number", min: 1, max: 12, req: true, def: 3 }, { name: "description", type: "textarea", nullable: true }] },
  { key: "curriculum_subjects", title: "admin.res.curriculum", pk: ["program_id", "subject_id"], solo: true, cols: ["program_id", "subject_id", "semester"], fields: [{ name: "program_id", type: "ref", ref: "academic_programs", label: (r) => r.name, req: true }, { name: "subject_id", ...refMateria, req: true }, { name: "semester", type: "number", min: 1, max: 12, req: true, def: 1 }] },
  { key: "subject_prerequisites", title: "admin.res.prereqs", pk: ["subject_id", "prerequisite_id"], solo: true, cols: ["subject_id", "prerequisite_id"], fields: [{ name: "subject_id", ...refMateria, req: true }, { name: "prerequisite_id", ...refMateria, req: true }] },
  { key: "professors", title: "admin.res.professors", pk: ["id"], cols: ["full_name", "department"], fields: [{ name: "full_name", req: true }, { name: "department", nullable: true }] },
  { key: "professor_subjects", title: "admin.res.profSubjects", pk: ["professor_id", "subject_id"], solo: true, cols: ["professor_id", "subject_id"], fields: [{ name: "professor_id", type: "ref", ref: "professors", label: (r) => r.full_name, req: true }, { name: "subject_id", ...refMateria, req: true }] },
  { key: "campuses", title: "admin.res.campuses", pk: ["id"], cols: ["name", "address", "latitude", "longitude"], fields: [{ name: "name", req: true }, { name: "address", nullable: true }, { name: "latitude", type: "number", step: "any", nullable: true }, { name: "longitude", type: "number", step: "any", nullable: true }] },
  { key: "classrooms", title: "admin.res.classrooms", pk: ["id"], cols: ["campus_id", "building", "room_code"], fields: [{ name: "campus_id", type: "ref", ref: "campuses", label: (r) => r.name, req: true }, { name: "building", nullable: true }, { name: "room_code", req: true }, { name: "latitude", type: "number", step: "any", nullable: true }, { name: "longitude", type: "number", step: "any", nullable: true }] },
];

export default async function contenido() {
  let activo = RECURSOS[0];
  const cache = {}; // tablas ya leídas (para mostrar nombres en lugar de ids)
  const raiz = h("div");

  async function tabla(nombre) {
    return (cache[nombre] ??= await api.adminList(nombre));
  }
  const etiquetaCampo = (r, f) => t(`admin.f.${f.name}`);

  function valorCelda(fila, f, refs) {
    const v = fila[f];
    const def = activo.fields.find((x) => x.name === f);
    if (def?.type === "ref") {
      const r = refs[def.ref]?.find((x) => x.id === v);
      return r ? def.label(r) : "—";
    }
    if (def?.type === "dia") return t(`day.${v}`);
    if (def?.type === "time") return String(v).slice(0, 5);
    return v ?? "—";
  }

  async function editar(fila, refs) {
    const r = activo;
    const dlg = h("dialog", { class: "dialogo", "aria-labelledby": "dlg-t" });
    const campos = r.fields.map((f) => {
      const id = `f-${f.name}`;
      const val = fila?.[f.name] ?? f.def ?? "";
      let control;
      if (f.type === "ref") {
        const opciones = [["", "—"], ...(refs[f.ref] ?? []).map((x) => [x.id, f.label(x)])];
        control = h("select", { id, name: f.name, required: f.req, disabled: !!fila && r.solo }, opciones.map(([v, l]) => h("option", { value: v, selected: v === val }, l)));
      } else if (f.type === "dia") control = h("select", { id, name: f.name, required: true }, [1, 2, 3, 4, 5, 6, 7].map((d) => h("option", { value: d, selected: Number(val) === d }, t(`day.${d}`))));
      else if (f.type === "textarea") control = h("textarea", { id, name: f.name, rows: 3 }, val);
      else control = h("input", { id, name: f.name, type: f.type ?? "text", required: f.req, min: f.min, max: f.max, step: f.step, value: val, autocomplete: "off" });
      return h("div", { class: "campo" }, h("label", { for: id }, etiquetaCampo(r, f) + (f.req ? " *" : "")), control);
    });
    const err = h("p", { class: "form-error", role: "alert", hidden: true });
    const form = h(
      "form",
      { class: "formulario", novalidate: true },
      h("h2", { id: "dlg-t" }, `${fila ? t("ui.edit") : t("ui.add")} · ${t(r.title)}`),
      ...campos,
      err,
      h("div", { class: "dialogo-acciones" }, h("button", { type: "button", class: "btn btn-fantasma", onclick: () => dlg.close() }, t("ui.cancel")), h("button", { type: "submit", class: "btn btn-unimetas" }, t("ui.save"))),
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) return form.reportValidity();
      const fila2 = {};
      for (const f of r.fields) {
        const raw = form.elements[f.name].value;
        if (raw === "") {
          if (f.nullable) fila2[f.name] = null;
          continue;
        }
        fila2[f.name] = f.type === "number" || f.type === "dia" ? Number(raw) : raw.trim?.() ?? raw;
      }
      if (fila && !r.solo) for (const k of r.pk) fila2[k] = fila[k];
      try {
        await api.adminSave(r.key, fila2, r.pk);
        delete cache[r.key];
        dlg.close();
        aviso(t("admin.saved"));
        await pintar();
      } catch (ex) {
        err.textContent = errorText(ex);
        err.hidden = false;
      }
    });
    dlg.append(form);
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  async function borrar(fila) {
    if (!(await dialogo({ titulo: t("admin.deleteTitle"), mensaje: t("admin.deleteText"), confirmar: t("ui.delete"), cancelar: t("ui.cancel"), peligro: true }))) return;
    try {
      await api.adminDelete(activo.key, Object.fromEntries(activo.pk.map((k) => [k, fila[k]])));
      Object.keys(cache).forEach((k) => delete cache[k]);
      aviso(t("admin.deleted"));
      await pintar();
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }

  async function pintar() {
    const refs = {};
    for (const f of activo.fields) if (f.type === "ref") refs[f.ref] = await tabla(f.ref);
    const filas = await tabla(activo.key);
    reemplazar(raiz, 
      encabezado(t("admin.nav.contenido"), t("admin.content.subtitle")),
      h("div", { class: "pestanas", role: "group", "aria-label": t("admin.content.resources") }, RECURSOS.map((r) => h("button", { type: "button", class: "btn btn-fantasma", "aria-pressed": r === activo ? "true" : "false", onclick: async () => ((activo = r), await pintar()) }, t(r.title)))),
      h("div", { class: "cabecera-recurso" }, h("h2", { style: "margin:0" }, `${t(activo.title)} (${filas.length})`), h("button", { type: "button", class: "btn btn-unimetas", onclick: () => editar(null, refs) }, icon("plus", 18), t("ui.add"))),
      filas.length
        ? h(
            "div",
            { class: "tabla-wrap" },
            h(
              "table",
              { class: "tabla" },
              h("thead", null, h("tr", null, [...activo.cols.map((c) => h("th", { scope: "col" }, t(`admin.f.${c}`))), h("th", { scope: "col" }, h("span", { class: "solo-lectores" }, t("ui.actions")))])),
              h("tbody", null, filas.slice(0, 300).map((fila) => h("tr", null, ...activo.cols.map((c) => h("td", null, String(valorCelda(fila, c, refs)))), h("td", null, h("div", { class: "acciones" }, activo.solo ? null : h("button", { type: "button", class: "btn btn-fantasma btn-sm", onclick: () => editar(fila, refs), "aria-label": t("ui.edit") }, icon("edit", 16)), h("button", { type: "button", class: "btn btn-fantasma btn-sm", onclick: () => borrar(fila), "aria-label": t("ui.delete") }, icon("trash", 16))))))),
            ),
          )
        : vacio("layers", t("admin.content.empty")),
    );
  }
  await pintar();
  return raiz;
}
