import { h, icon, aviso, reemplazar } from "../../lib/dom.js";
import { t, errorText, fmtDate } from "../../lib/i18n.js";
import { api } from "../../services/index.js";
import { formatBytes } from "../../lib/domain.js";
import { encabezado, vacio, estrellas } from "../../components/widgets.js";

export default async function moderacion() {
  let cola = await api.moderationQueue();
  const raiz = h("div");

  async function decidir(kind, item, status) {
    try {
      await api.moderate(kind, item.id, status);
      aviso(status === "approved" ? t("admin.mod.approved") : t("admin.mod.rejected"));
      cola = await api.moderationQueue();
      pintar();
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }
  async function ver(m) {
    try {
      window.open(await api.materialUrl(m), "_blank", "noopener");
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }
  const botones = (kind, item) => h("div", { class: "fila" }, h("button", { type: "button", class: "btn btn-unimetas btn-sm", onclick: () => decidir(kind, item, "approved") }, icon("check", 16), t("admin.mod.approve")), h("button", { type: "button", class: "btn btn-secundario btn-sm", onclick: () => decidir(kind, item, "rejected") }, icon("close", 16), t("admin.mod.reject")));

  function pintar() {
    reemplazar(raiz, 
      encabezado(t("admin.nav.moderacion"), t("admin.mod.subtitle")),
      h(
        "section",
        { "aria-labelledby": "t-mat" },
        h("h2", { id: "t-mat" }, `${t("nav.materiales")} (${cola.materials.length})`),
        cola.materials.length
          ? h("div", { class: "apilado" }, cola.materials.map((m) => h("article", { class: "tarjeta" }, h("h3", { style: "margin:0" }, m.title), h("p", { class: "texto-suave" }, `${m.subject_name} · ${t(`materials.cat.${m.category}`)} · ${formatBytes(m.file_size)} · ${fmtDate(m.created_at)}`), m.description ? h("p", null, m.description) : null, h("div", { class: "fila" }, h("button", { type: "button", class: "btn btn-fantasma btn-sm", onclick: () => ver(m) }, icon("download", 16), t("admin.mod.open")), botones("materials", m)))))
          : vacio("book", t("admin.mod.noneMaterials")),
      ),
      h(
        "section",
        { style: "margin-top:2rem", "aria-labelledby": "t-rev" },
        h("h2", { id: "t-rev" }, `${t("nav.resenas")} (${cola.reviews.length})`),
        cola.reviews.length
          ? h("div", { class: "apilado" }, cola.reviews.map((r) => h("article", { class: "tarjeta" }, h("div", { class: "fila-entre" }, h("strong", null, `${r.professor_name} · ${r.subject_name}`), estrellas(r.rating)), h("p", { style: "margin:.6rem 0" }, r.comment), botones("reviews", r))))
          : vacio("star", t("admin.mod.noneReviews")),
      ),
    );
  }
  pintar();
  return raiz;
}
