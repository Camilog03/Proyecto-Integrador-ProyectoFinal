import { h, icon } from "../../lib/dom.js";
import { t, lang } from "../../lib/i18n.js";
import { api, DEMO } from "../../services/index.js";
import { encabezado } from "../../components/widgets.js";

export default async function metricas() {
  const m = await api.adminMetrics();
  const dias = m.logins_by_day;
  const max = Math.max(1, ...dias.map((d) => d.count));
  const etiqueta = (d) => new Date(d + "T12:00:00").toLocaleDateString(lang() === "en" ? "en-US" : "es-CO", { day: "numeric", month: "short" });

  const card = (ic, titulo, valor, extra, href) => {
    const cuerpo = [h("span", { class: "chip-icono" }, icon(ic, 24)), h("p", { class: "texto-suave", style: "font-weight:700" }, titulo), h("p", { class: "dato" }, String(valor)), extra ? h("small", { class: "texto-suave" }, extra) : null];
    return href ? h("a", { class: "tarjeta metrica", href, style: "text-decoration:none" }, ...cuerpo) : h("div", { class: "tarjeta metrica" }, ...cuerpo);
  };

  return h(
    "div",
    null,
    encabezado(t("admin.metrics.title"), t("admin.metrics.subtitle")),
    DEMO ? h("p", { class: "form-ok", role: "note", style: "margin-bottom:1.25rem" }, t("admin.metrics.demoNote")) : null,
    h(
      "div",
      { class: "metricas" },
      card("users", t("admin.metrics.users"), m.users, t("admin.metrics.new7", { n: m.new_7d })),
      card("clock", t("admin.metrics.active"), m.active_30d),
      card("card", t("admin.metrics.premium"), m.premium_active),
      card("card", t("admin.metrics.paymentsPending"), m.payments_pending, null, "/admin/pagos"),
      card("book", t("admin.metrics.materials"), m.materials, t("admin.metrics.pendingN", { n: m.materials_pending }), "/admin/moderacion"),
      card("star", t("admin.metrics.reviews"), m.reviews, t("admin.metrics.pendingN", { n: m.reviews_pending }), "/admin/moderacion"),
      card("notebook", t("admin.metrics.notebooks"), m.notebooks, t("admin.metrics.privacy")),
    ),
    h(
      "section",
      { class: "tarjeta", style: "margin-top:1.5rem", "aria-labelledby": "t-graf" },
      h("h2", { id: "t-graf" }, t("admin.metrics.chartTitle")),
      h("div", { class: "grafico", "aria-hidden": "true" }, dias.map((d) => h("div", { class: "grafico-col" }, h("span", { class: "grafico-valor" }, String(d.count)), h("div", { class: "grafico-barra", style: `height:${Math.round((d.count / max) * 100)}%` }), h("span", { class: "grafico-dia" }, etiqueta(d.day))))),
      h("table", { class: "solo-lectores" }, h("caption", null, t("admin.metrics.chartTitle")), h("thead", null, h("tr", null, h("th", { scope: "col" }, t("admin.metrics.day")), h("th", { scope: "col" }, t("admin.metrics.logins")))), h("tbody", null, dias.map((d) => h("tr", null, h("td", null, etiqueta(d.day)), h("td", null, String(d.count)))))),
    ),
  );
}
