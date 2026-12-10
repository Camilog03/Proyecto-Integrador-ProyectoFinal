import { h, icon, aviso, dialogo, reemplazar } from "../lib/dom.js";
import { t, errorText, fmtDate } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { navigate } from "../router.js";
import { accessInfo } from "../lib/domain.js";
import { encabezado } from "../components/widgets.js";

export default async function apuntes() {
  const [libros, pagos] = await Promise.all([api.notebooks(), api.payments()]);
  const plan = accessInfo(pagos);
  const activo = plan.status === "active";

  // Sin plan y sin cuadernos: pantalla de bloqueo con el camino para pagar.
  if (!activo && libros.length === 0) {
    return h(
      "div",
      null,
      encabezado(t("notes.title"), t("notes.subtitle")),
      h(
        "section",
        { class: "tarjeta bloqueo", "aria-labelledby": "t-lock" },
        h("span", { class: "chip-icono" }, icon("lock", 24)),
        h("h2", { id: "t-lock" }, t("notes.lockedTitle")),
        h("p", { class: "texto-suave" }, plan.status === "pending" ? t("plan.pendingText") : t("notes.lockedText")),
        h("a", { class: "btn btn-unimetas", href: "/plan" }, plan.status === "pending" ? t("plan.viewStatus") : t("notes.unlock")),
      ),
    );
  }

  const raiz = h("div");
  async function nuevo() {
    const r = await dialogo({ titulo: t("notes.newTitle"), campos: [{ name: "name", label: t("notes.name"), value: "", max: 80 }], confirmar: t("notes.create"), cancelar: t("ui.cancel") });
    if (!r) return;
    try {
      const n = await api.createNotebook(r.name);
      navigate(`/apuntes/${n.id}`);
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }
  async function renombrar(n) {
    const r = await dialogo({ titulo: t("notes.renameTitle"), campos: [{ name: "name", label: t("notes.name"), value: n.name, max: 80 }], confirmar: t("ui.save"), cancelar: t("ui.cancel") });
    if (!r) return;
    try {
      await api.renameNotebook(n.id, r.name);
      n.name = r.name;
      pintar();
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }
  async function borrar(n) {
    if (!(await dialogo({ titulo: t("notes.deleteTitle"), mensaje: t("notes.deleteText", { name: n.name }), confirmar: t("ui.delete"), cancelar: t("ui.cancel"), peligro: true }))) return;
    try {
      await api.deleteNotebook(n.id);
      libros.splice(libros.indexOf(n), 1);
      pintar();
      aviso(t("notes.deleted"));
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }

  function pintar() {
    reemplazar(raiz, 
      encabezado(t("notes.title"), t("notes.subtitle"), h("button", { type: "button", class: "btn btn-unimetas", disabled: !activo, onclick: nuevo }, icon("plus", 20), t("notes.new"))),
      !activo ? h("div", { class: "form-ok", role: "note", style: "margin-bottom:1.25rem" }, t("notes.expired") + " ", h("a", { href: "/plan" }, t("notes.renew"))) : null,
      libros.length
        ? h(
            "div",
            { class: "rejilla" },
            libros.map((n) =>
              h(
                "article",
                { class: "tarjeta cuaderno-tarjeta" },
                h("a", { href: `/apuntes/${n.id}`, "aria-label": t("notes.open", { name: n.name }), style: "text-decoration:none" }, h("div", { class: "cuaderno-portada" }, icon("notebook", 36))),
                h("h3", { class: "cuaderno-nombre" }, h("a", { href: `/apuntes/${n.id}`, style: "text-decoration:none;color:inherit" }, n.name)),
                h("small", { class: "texto-suave" }, t("notes.updated", { date: fmtDate(n.updated_at) })),
                h("div", { class: "fila" }, h("button", { type: "button", class: "btn btn-fantasma btn-sm", disabled: !activo, onclick: () => renombrar(n), "aria-label": t("notes.renameTitle") + ": " + n.name }, icon("edit", 16), t("notes.rename")), h("button", { type: "button", class: "btn btn-fantasma btn-sm", onclick: () => borrar(n), "aria-label": t("ui.delete") + ": " + n.name }, icon("trash", 16), t("ui.delete"))),
              ),
            ),
          )
        : h("div", { class: "estado-vacio" }, icon("notebook", 36), h("p", null, t("notes.empty")), h("button", { type: "button", class: "btn btn-unimetas", onclick: nuevo }, t("notes.new"))),
    );
  }
  pintar();
  return raiz;
}
