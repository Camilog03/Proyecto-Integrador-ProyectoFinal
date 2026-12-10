import { h, icon, aviso, dialogo, reemplazar } from "../lib/dom.js";
import { t, fmtDate, errorText } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { PLAN, CARD } from "../config.js";
import {
  accessInfo,
  validFile,
  RECEIPT_TYPES,
  MAX_RECEIPT,
  formatCOP,
} from "../lib/domain.js";
import { campo, enviar, areaError, botonEnviar } from "../components/form.js";
import { encabezado, insignia } from "../components/widgets.js";

export default async function plan({ onLeave, query }) {
  let pagos = await api.payments();
  const raiz = h("div");
  // Wompi devuelve al alumno a /plan?id=<transacción>. Eso NO confirma el pago: lo confirma el webhook.
  let confirmando = !!query?.get("id");
  let temporizador;

  async function copiar(btn) {
    try {
      await navigator.clipboard.writeText(PLAN.key);
      aviso(t("plan.copied"));
    } catch {
      aviso(PLAN.key);
    }
    btn.focus();
  }

  // ---------- Tarjeta ----------
  async function pagarConTarjeta(btn) {
    btn.disabled = true;
    try {
      const r = await api.startCardPayment(PLAN.price);
      if (r.demo) return await pasarelaSimulada(r);
      // Formulario GET al Web Checkout de Wompi con los datos firmados por el servidor
      const form = h(
        "form",
        { method: "GET", action: r.checkout_url, hidden: true },
        Object.entries(r.params).map(([name, value]) =>
          h("input", { type: "hidden", name, value }),
        ),
      );
      document.body.append(form);
      form.submit();
    } catch (e) {
      aviso(errorText(e), "error");
      btn.disabled = false;
    }
  }

  async function pasarelaSimulada(r) {
    const aprobar = await dialogo({
      titulo: t("plan.demoGatewayTitle"),
      mensaje: t("plan.demoGatewayText", {
        amount: formatCOP(r.amount),
        ref: r.reference,
      }),
      confirmar: t("plan.demoApprove"),
      cancelar: t("plan.demoDecline"),
    });
    await api.demoCardResult(r.reference, !!aprobar);
    pagos = await api.payments();
    pintar();
    aviso(
      aprobar ? t("plan.cardApproved") : t("plan.cardDeclined"),
      aprobar ? undefined : "error",
    );
  }

  // Tras volver de Wompi: consulta el estado unas veces mientras llega el webhook.
  function esperarConfirmacion(intento = 0) {
    temporizador = setTimeout(async () => {
      pagos = await api.payments();
      const ultima = pagos.find((p) => p.method === "card");
      if (ultima && ultima.status !== "pending") {
        confirmando = false;
        history.replaceState(null, "", "/plan");
        aviso(
          ultima.status === "approved"
            ? t("plan.cardApproved")
            : t("plan.cardDeclined"),
          ultima.status === "approved" ? undefined : "error",
        );
        pintar();
      } else if (intento < 10) esperarConfirmacion(intento + 1);
      else {
        confirmando = false;
        pintar();
        aviso(t("plan.cardSlow"));
      }
    }, 3000);
  }

  function pintar() {
    const info = accessInfo(pagos);
    const pendiente = info.status === "pending";
    // Con plan activo, comprobante en revisión o un pago con tarjeta confirmándose no se puede pagar otra vez.
    const puedePagar = info.status === "none" && !confirmando;
    const sinLlave = !PLAN.key;
    const formulario = h(
      "form",
      { class: "formulario", "aria-labelledby": "t-enviar" },
      campo(
        t("plan.reference"),
        {
          name: "reference",
          required: true,
          maxlength: 100,
          disabled: pendiente || sinLlave,
        },
        t("plan.referenceHelp"),
      ),
      campo(t("plan.amount"), {
        name: "amount",
        type: "number",
        min: 0,
        step: 1,
        value: PLAN.price ?? "",
        disabled: pendiente || sinLlave,
      }),
      campo(
        t("plan.receipt"),
        {
          name: "file",
          type: "file",
          required: true,
          accept: ".pdf,.png,.jpg,.jpeg",
          disabled: pendiente || sinLlave,
        },
        t("plan.receiptHelp"),
      ),
      areaError(),
      botonEnviar(t("plan.submit")),
    );
    if (pendiente || sinLlave)
      formulario.querySelector("[type=submit]").disabled = true;
    enviar(formulario, async (f) => {
      const file = f.get("file");
      const problema = validFile(file, RECEIPT_TYPES, MAX_RECEIPT);
      if (problema) throw new Error(t(`plan.err.${problema}`));
      await api.submitPayment({
        file,
        reference: String(f.get("reference")).trim(),
        amount: Number(f.get("amount")) || null,
      });
      pagos = await api.payments();
      pintar();
      aviso(t("plan.sentToast"));
      raiz.querySelector("#estado-plan")?.focus();
    });

    const estado = confirmando
      ? h(
          "div",
          { role: "status" },
          insignia("pending", t("plan.cardChecking")),
          h("p", { style: "margin:.6rem 0 0" }, t("plan.cardCheckingText")),
        )
      : info.status === "active"
        ? h(
            "div",
            { role: "status" },
            insignia("completed", t("plan.active")),
            h(
              "p",
              { style: "margin:.6rem 0 0" },
              t("plan.validUntil", { date: fmtDate(info.validUntil) }),
            ),
            h(
              "p",
              { class: "texto-suave", style: "margin:.4rem 0 0" },
              t("plan.renewNote"),
            ),
          )
        : info.status === "pending"
          ? h(
              "div",
              { role: "status" },
              insignia("pending", t("plan.pending")),
              h(
                "p",
                { style: "margin:.6rem 0 0;font-weight:700" },
                t("plan.pendingText"),
              ),
            )
          : h("p", { style: "margin:0" }, t("plan.none"));

    const tarjeta = CARD.enabled
      ? h(
          "section",
          { class: "tarjeta metodo-pago", "aria-labelledby": "t-tarjeta" },
          h(
            "h2",
            { id: "t-tarjeta" },
            icon("card", 22),
            " ",
            t("plan.cardTitle"),
          ),
          h("p", { class: "texto-suave" }, t("plan.cardText")),
          PLAN.price
            ? h(
                "p",
                { class: "dato" },
                `${formatCOP(PLAN.price)} / ${t("plan.perMonth")}`,
              )
            : null,
          h(
            "button",
            {
              type: "button",
              class: "btn btn-unimetas",
              disabled: confirmando,
              onclick: (e) => pagarConTarjeta(e.currentTarget),
            },
            icon("card", 18),
            t("plan.cardPay"),
          ),
          CARD.demo
            ? h(
                "p",
                { class: "form-ok", role: "note", style: "margin-top:.9rem" },
                t("plan.cardDemoNote"),
              )
            : CARD.sandbox
              ? h(
                  "p",
                  { class: "form-ok", role: "note", style: "margin-top:.9rem" },
                  t("plan.cardSandboxNote"),
                )
              : null,
          h(
            "p",
            { class: "campo-ayuda", style: "margin-top:.75rem" },
            t("plan.cardSecure"),
          ),
        )
      : null;

    const metodos = puedePagar
      ? [
          tarjeta
            ? h("div", { style: "margin-bottom:1.25rem" }, tarjeta)
            : null,
          CARD.enabled
            ? h("h2", { style: "margin:0 0 1rem" }, t("plan.brebTitle"))
            : null,
          h(
            "div",
            {
              class: "rejilla-2",
              style: "grid-template-columns:1fr 1fr;align-items:start",
            },
            h(
              "section",
              { class: "tarjeta", "aria-labelledby": "t-como" },
              h(
                "h3",
                { id: "t-como", style: "margin-top:0" },
                t("plan.howTitle", { name: PLAN.name }),
              ),
              h("p", { class: "texto-suave" }, t("plan.unlocks")),
              PLAN.price && !CARD.enabled
                ? h(
                    "p",
                    { class: "dato" },
                    `${formatCOP(PLAN.price)} / ${t("plan.perMonth")}`,
                  )
                : null,
              h(
                "ol",
                { class: "pasos", style: "margin-top:1rem" },
                h("li", null, h("span", null, t("plan.step1"))),
                h("li", null, h("span", null, t("plan.step2"))),
                h("li", null, h("span", null, t("plan.step3"))),
              ),
              sinLlave
                ? h(
                    "p",
                    { class: "form-error", role: "alert" },
                    t("plan.noKey"),
                  )
                : h(
                    "div",
                    { class: "llave" },
                    h(
                      "div",
                      null,
                      h(
                        "small",
                        { class: "texto-suave", style: "display:block" },
                        t("plan.keyLabel"),
                      ),
                      h("code", null, PLAN.key),
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        class: "btn btn-secundario btn-sm",
                        onclick: (e) => copiar(e.currentTarget),
                      },
                      icon("copy", 18),
                      t("plan.copy"),
                    ),
                  ),
              h(
                "p",
                { class: "campo-ayuda", style: "margin-top:.75rem" },
                t("plan.manualNote"),
              ),
            ),
            h(
              "section",
              { class: "tarjeta", "aria-labelledby": "t-enviar" },
              h(
                "h3",
                { id: "t-enviar", style: "margin-top:0" },
                t("plan.sendTitle"),
              ),
              formulario,
            ),
          ),
        ]
      : [];

    reemplazar(
      raiz,
      encabezado(
        t("nav.plan"),
        puedePagar
          ? CARD.enabled
            ? t("plan.subtitleBoth")
            : t("plan.subtitle")
          : t("plan.subtitleLocked"),
      ),
      h(
        "section",
        {
          class: "tarjeta",
          id: "estado-plan",
          tabindex: "-1",
          "aria-labelledby": "t-estado",
          style: "margin-bottom:1.25rem",
        },
        h("h2", { id: "t-estado" }, t("plan.statusTitle")),
        estado,
      ),
      ...metodos,
      pagos.length
        ? h(
            "section",
            { style: "margin-top:1.5rem", "aria-labelledby": "t-hist" },
            h("h2", { id: "t-hist" }, t("plan.history")),
            h(
              "div",
              { class: "tabla-wrap" },
              h(
                "table",
                { class: "tabla" },
                h(
                  "thead",
                  null,
                  h(
                    "tr",
                    null,
                    [
                      t("plan.colDate"),
                      t("plan.colMethod"),
                      t("plan.colRef"),
                      t("plan.colAmount"),
                      t("plan.colStatus"),
                      t("plan.colNote"),
                    ].map((c) => h("th", { scope: "col" }, c)),
                  ),
                ),
                h(
                  "tbody",
                  null,
                  pagos.map((p) =>
                    h(
                      "tr",
                      null,
                      h("td", null, fmtDate(p.created_at)),
                      h("td", null, t(`plan.method.${p.method ?? "breb"}`)),
                      h("td", null, p.reference),
                      h("td", null, formatCOP(p.amount_cop) || "—"),
                      h(
                        "td",
                        null,
                        p.method === "card" && p.status === "pending"
                          ? insignia("pending", t("plan.cardUnfinished"))
                          : insignia(p.status),
                      ),
                      h("td", null, p.note || "—"),
                    ),
                  ),
                ),
              ),
            ),
          )
        : null,
    );
  }
  pintar();
  if (confirmando) esperarConfirmacion();
  onLeave(() => clearTimeout(temporizador));
  return raiz;
}
