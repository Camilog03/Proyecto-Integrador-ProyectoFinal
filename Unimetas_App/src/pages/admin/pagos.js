import { h, icon, aviso, dialogo, reemplazar } from "../../lib/dom.js";
import { t, errorText, fmtDate } from "../../lib/i18n.js";
import { api } from "../../services/index.js";
import { formatCOP } from "../../lib/domain.js";
import { encabezado, insignia, vacio } from "../../components/widgets.js";

export default async function pagos() {
  let lista = await api.adminPayments();
  let filtro = "pending";
  const raiz = h("div");

  async function verComprobante(p) {
    try {
      const url = await api.receiptUrl(p.receipt_path);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }
  async function revisar(p, aprobar) {
    let nota = "";
    if (!aprobar) {
      const r = await dialogo({ titulo: t("admin.payments.rejectTitle"), campos: [{ name: "note", label: t("admin.payments.reason"), max: 200 }], confirmar: t("admin.payments.reject"), cancelar: t("ui.cancel"), peligro: true });
      if (!r) return;
      nota = r.note;
    } else if (!(await dialogo({ titulo: t("admin.payments.approveTitle"), mensaje: t("admin.payments.approveText", { name: p.payer_name }), confirmar: t("admin.payments.approve"), cancelar: t("ui.cancel") }))) return;
    try {
      await api.reviewPayment(p.id, aprobar, nota);
      aviso(aprobar ? t("admin.payments.approved") : t("admin.payments.rejected"));
      lista = await api.adminPayments();
      pintar();
    } catch (e) {
      aviso(errorText(e), "error");
    }
  }

  function pintar() {
    const porRevisar = (p) => p.status === "pending" && (p.method ?? "breb") === "breb";
    const visibles = lista.filter((p) => filtro === "all" || porRevisar(p));
    reemplazar(raiz, 
      encabezado(t("admin.nav.pagos"), t("admin.payments.subtitle")),
      h("div", { class: "pestanas", role: "group", "aria-label": t("malla.filter") }, ["pending", "all"].map((f) => h("button", { type: "button", class: "btn btn-fantasma", "aria-pressed": filtro === f ? "true" : "false", onclick: () => ((filtro = f), pintar()) }, f === "pending" ? `${t("status.pending")} (${lista.filter(porRevisar).length})` : `${t("malla.all")} (${lista.length})`))),
      visibles.length
        ? h(
            "div",
            { class: "tabla-wrap" },
            h(
              "table",
              { class: "tabla" },
              h("thead", null, h("tr", null, [t("admin.payments.payer"), t("plan.colDate"), t("plan.colMethod"), t("plan.colRef"), t("plan.colAmount"), t("plan.colStatus"), ""].map((c) => h("th", { scope: "col" }, c)))),
              h(
                "tbody",
                null,
                visibles.map((p) =>
                  h(
                    "tr",
                    null,
                    h("td", null, h("strong", null, p.payer_name), h("br"), h("small", { class: "texto-suave" }, p.payer_email ?? "")),
                    h("td", null, fmtDate(p.created_at)),
                    h("td", null, t(`plan.method.${p.method ?? "breb"}`)),
                    h("td", null, p.reference),
                    h("td", null, formatCOP(p.amount_cop) || "—"),
                    h("td", null, p.method === "card" && p.status === "pending" ? insignia("pending", t("plan.cardUnfinished")) : insignia(p.status), p.valid_until ? h("div", null, h("small", { class: "texto-suave" }, t("plan.validUntil", { date: fmtDate(p.valid_until) }))) : null),
                    h("td", null, h("div", { class: "acciones" }, p.receipt_path ? h("button", { type: "button", class: "btn btn-fantasma btn-sm", onclick: () => verComprobante(p) }, icon("file", 16), t("admin.payments.receipt")) : null, porRevisar(p) ? [h("button", { type: "button", class: "btn btn-unimetas btn-sm", onclick: () => revisar(p, true) }, t("admin.payments.approve")), h("button", { type: "button", class: "btn btn-secundario btn-sm", onclick: () => revisar(p, false) }, t("admin.payments.reject"))] : null)),
                  ),
                ),
              ),
            ),
          )
        : vacio("card", t("admin.payments.empty")),
    );
  }
  pintar();
  return raiz;
}
