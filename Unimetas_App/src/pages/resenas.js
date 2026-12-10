import { h, aviso, reemplazar, agregar } from "../lib/dom.js";
import { t, fmtDate } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { average } from "../lib/domain.js";
import { seleccion, enviar, areaError, botonEnviar } from "../components/form.js";
import { encabezado, vacio, estrellas, insignia } from "../components/widgets.js";

export default async function resenas() {
  const profes = await api.professors();
  let activo = null;
  const raiz = h("div");

  async function pintar() {
    const detalle = h("section", { class: "tarjeta", "aria-live": "polite" });
    const lista = h(
      "div",
      { class: "apilado" },
      profes.length
        ? profes.map((p) => {
            const media = average(p.ratings);
            return h(
              "button",
              { type: "button", class: "tarjeta interactiva", "aria-pressed": activo?.id === p.id ? "true" : "false", style: activo?.id === p.id ? "border-color:var(--foco);border-width:2px" : "", onclick: () => ((activo = p), pintar()) },
              h("div", { class: "fila-entre" }, h("strong", null, p.full_name), p.ratings.length ? h("span", { class: "fila", style: "gap:.4rem" }, estrellas(media), h("small", null, `${media} (${p.ratings.length})`)) : h("small", { class: "texto-suave" }, t("reviews.noRatings"))),
              h("small", { class: "texto-suave" }, p.subjects.map((s) => s.name).join(" · ")),
            );
          })
        : vacio("star", t("reviews.noProfessors")),
    );

    if (!activo) agregar(detalle, h("p", { class: "texto-suave", style: "margin:0" }, t("reviews.pick")));
    else {
      const resenasLista = await api.reviews(activo.id);
      const form = h(
        "form",
        { class: "formulario", "aria-label": t("reviews.write") },
        seleccion(t("reviews.subject"), "subject_id", activo.subjects.map((s) => [s.id, s.name]), activo.subjects[0]?.id),
        seleccion(t("reviews.rating"), "rating", [5, 4, 3, 2, 1].map((n) => [n, `${n} — ${t(`reviews.stars.${n}`)}`]), 5),
        h("div", { class: "campo" }, h("label", { for: "r-comment" }, t("reviews.comment")), h("textarea", { id: "r-comment", name: "comment", required: true, maxlength: 1000, rows: 4 })),
        h("p", { class: "campo-ayuda", style: "margin:0" }, t("reviews.moderationNote")),
        areaError(),
        botonEnviar(t("reviews.send")),
      );
      enviar(form, async (f) => {
        await api.saveReview({ professor_id: activo.id, subject_id: f.get("subject_id"), rating: Number(f.get("rating")), comment: String(f.get("comment")).trim() });
        aviso(t("reviews.sent"));
        const nuevos = await api.professors();
        profes.splice(0, profes.length, ...nuevos);
        activo = profes.find((p) => p.id === activo.id);
        pintar();
      });
      agregar(detalle, 
        h("h2", null, activo.full_name),
        activo.department ? h("p", { class: "texto-suave" }, activo.department) : null,
        h("h3", null, t("reviews.list")),
        resenasLista.length
          ? h("div", { class: "apilado" }, resenasLista.map((r) => h("article", { class: "resena" }, h("div", { class: "fila-entre" }, estrellas(r.rating), r.status !== "approved" ? insignia(r.status) : null), h("p", { style: "margin:.5rem 0 .25rem" }, r.comment), h("small", { class: "texto-suave" }, `${r.subject_name} · ${fmtDate(r.created_at)}${r.mine ? " · " + t("reviews.yours") : ""}`))))
          : h("p", { class: "texto-suave" }, t("reviews.noneYet")),
        h("h3", { style: "margin-top:1.5rem" }, t("reviews.write")),
        form,
      );
    }
    reemplazar(raiz, encabezado(t("nav.resenas"), t("reviews.subtitle")), h("div", { class: "rejilla-2", style: "grid-template-columns:1fr 1.3fr;align-items:start" }, lista, detalle));
  }
  await pintar();
  return raiz;
}
