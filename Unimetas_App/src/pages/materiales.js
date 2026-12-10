import { h, icon, aviso, dialogo, reemplazar, agregar } from "../lib/dom.js";
import { t, errorText, fmtDate } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { validFile, MATERIAL_TYPES, MAX_MATERIAL, formatBytes } from "../lib/domain.js";
import { campo, seleccion, enviar, areaError, botonEnviar } from "../components/form.js";
import { encabezado, vacio, insignia } from "../components/widgets.js";

const CATEGORIAS = ["exam", "workshop", "quiz", "project", "guide", "other"];

export default async function materiales() {
  const [lista, materias] = await Promise.all([api.materials(), api.subjectsList()]);
  let filtroMateria = "";
  let texto = "";
  const raiz = h("div");
  const contenedor = h("div", { class: "apilado" });

  async function descargar(m) {
    try {
      const url = await api.materialUrl(m);
      const a = h("a", { href: url, download: m.title, target: "_blank", rel: "noopener" });
      document.body.append(a);
      a.click();
      a.remove();
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }
  async function borrar(m) {
    if (!(await dialogo({ titulo: t("materials.deleteTitle"), mensaje: m.title, confirmar: t("ui.delete"), cancelar: t("ui.cancel"), peligro: true }))) return;
    try {
      await api.deleteMaterial(m.id);
      const i = lista.findIndex((x) => x.id === m.id);
      if (i >= 0) lista.splice(i, 1);
      pintarLista();
      aviso(t("materials.deleted"));
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }

  function pintarLista() {
    const q = texto.trim().toLowerCase();
    const items = lista.filter((m) => (!filtroMateria || m.subject_id === filtroMateria) && (!q || m.title.toLowerCase().includes(q) || (m.description ?? "").toLowerCase().includes(q)));
    reemplazar(contenedor, 
      ...(items.length
        ? items.map((m) =>
            h(
              "article",
              { class: "tarjeta" },
              h("div", { class: "fila-entre" }, h("h3", { style: "margin:0" }, m.title), m.mine && m.status !== "approved" ? insignia(m.status) : null),
              h("p", { class: "texto-suave", style: "margin:.25rem 0 .5rem" }, `${m.subject_name} · ${t(`materials.cat.${m.category}`)} · ${formatBytes(m.file_size)} · ${fmtDate(m.created_at)}`),
              m.description ? h("p", null, m.description) : null,
              h("div", { class: "fila" }, h("button", { type: "button", class: "btn btn-secundario btn-sm", onclick: () => descargar(m) }, icon("download", 18), t("materials.download")), m.mine ? h("button", { type: "button", class: "btn btn-fantasma btn-sm", onclick: () => borrar(m) }, icon("trash", 18), t("ui.delete")) : null),
            ),
          )
        : [vacio("book", t("materials.empty"))]),
    );
  }

  const form = h(
    "form",
    { class: "formulario", "aria-labelledby": "t-subir" },
    campo(t("materials.title"), { name: "title", required: true, maxlength: 160 }),
    seleccion(t("materials.subject"), "subject_id", [["", t("materials.chooseSubject")], ...materias.map((s) => [s.id, `${s.code} · ${s.name}`])], "", { required: true }),
    seleccion(t("materials.category"), "category", CATEGORIAS.map((c) => [c, t(`materials.cat.${c}`)]), "guide"),
    campo(t("materials.description"), { name: "description", maxlength: 300 }),
    campo(t("materials.file"), { name: "file", type: "file", required: true, accept: ".pdf,.txt,.png,.jpg,.jpeg" }, t("materials.fileHelp")),
    areaError(),
    botonEnviar(t("materials.upload")),
  );
  enviar(form, async (f) => {
    const file = f.get("file");
    const problema = validFile(file, MATERIAL_TYPES, MAX_MATERIAL);
    if (problema) throw Object.assign(new Error(t(`materials.err.${problema}`)), {});
    await api.uploadMaterial({ file, title: String(f.get("title")).trim(), subject_id: f.get("subject_id"), category: f.get("category"), description: String(f.get("description")).trim() });
    aviso(t("materials.uploaded"));
    form.reset();
    lista.splice(0, lista.length, ...(await api.materials()));
    pintarLista();
  });

  const filtros = h(
    "div",
    { class: "fila", style: "margin-bottom:1rem" },
    seleccion(t("materials.filterSubject"), "f", [["", t("materials.allSubjects")], ...materias.map((s) => [s.id, s.name])], "", { onchange: (e) => ((filtroMateria = e.target.value), pintarLista()) }),
    campo(t("materials.search"), { name: "q", type: "search", oninput: (e) => ((texto = e.target.value), pintarLista()) }),
  );
  filtros.style.alignItems = "end";
  filtros.querySelectorAll("label").forEach((l) => (l.style.minWidth = "min(100%,230px)"));

  pintarLista();
  agregar(raiz, 
    encabezado(t("nav.materiales"), t("materials.subtitle")),
    h("div", { class: "rejilla-2", style: "grid-template-columns:1.4fr 1fr;align-items:start" }, h("div", null, filtros, contenedor), h("section", { class: "tarjeta", "aria-labelledby": "t-subir" }, h("h2", { id: "t-subir" }, t("materials.uploadTitle")), h("p", { class: "texto-suave" }, t("materials.uploadHelp")), form)),
  );
  return raiz;
}
