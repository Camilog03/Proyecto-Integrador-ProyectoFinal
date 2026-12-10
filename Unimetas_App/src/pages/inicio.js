import { h, icon } from "../lib/dom.js";
import { t, fmtDate } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { creditsProgress, accessInfo } from "../lib/domain.js";
import { anillo, encabezado, vacio, insignia } from "../components/widgets.js";

export default async function inicio({ user }) {
  const [materias, pagos, horario] = await Promise.all([api.curriculum(), api.payments(), api.schedule()]);
  const hoy = ((new Date().getDay() + 6) % 7) + 1;
  const clasesHoy = (horario?.entries ?? []).map((e, i) => ({ ...e, i })).filter((e) => e.day === hoy);
  const p = creditsProgress(materias);
  const enCurso = materias.filter((m) => m.status === "in_progress");
  const plan = accessInfo(pagos);
  const primerNombre = user.profile.full_name.split(" ")[0];

  const planTarjeta =
    plan.status === "active"
      ? h("div", null, insignia("completed", t("plan.active")), h("p", { style: "margin:.6rem 0 0" }, t("plan.validUntil", { date: fmtDate(plan.validUntil) })))
      : plan.status === "pending"
        ? h("div", null, insignia("pending", t("plan.pending")), h("p", { style: "margin:.6rem 0 0" }, t("plan.pendingText")))
        : h("div", null, h("p", { style: "margin:0 0 .75rem" }, t("home.planNone")), h("a", { class: "btn btn-secundario btn-sm", href: "/plan" }, t("home.planCta")));

  return h(
    "div",
    null,
    encabezado(t("home.hello", { name: primerNombre }), t("home.subtitle")),
    materias.length === 0
      ? vacio("grid", t("home.noPlan"), h("a", { class: "btn btn-unimetas", href: "/perfil" }, t("home.noPlanCta")))
      : h(
          "div",
          { class: "apilado" },
          h(
            "section",
            { class: "tarjeta", "aria-labelledby": "t-prog" },
            h("h2", { id: "t-prog" }, t("home.progress")),
            h(
              "div",
              { class: "progreso-resumen" },
              anillo(p.percent),
              h(
                "div",
                { class: "apilado" },
                h("p", { style: "margin:0" }, t("home.creditsLine", { done: p.done, total: p.total })),
                h("div", { class: "barra", role: "presentation" }, h("div", { class: "barra-llena", style: `width:${p.percent}%` })),
                h("p", { class: "texto-suave", style: "margin:0" }, t("home.inProgressLine", { n: p.inProgress })),
                h("a", { class: "btn btn-unimetas btn-sm", href: "/malla" }, t("home.openMalla"), icon("arrow", 18)),
              ),
            ),
          ),
          h(
            "div",
            { class: "rejilla-2", style: "grid-template-columns:repeat(auto-fit,minmax(240px,1fr))" },
            h(
              "section",
              { class: "tarjeta", "aria-labelledby": "t-curso" },
              h("h2", { id: "t-curso" }, t("home.current")),
              enCurso.length
                ? h("ul", { class: "lista-simple" }, enCurso.map((m) => h("li", null, h("span", null, m.name), h("span", { class: "insignia insignia-curso" }, `${m.credits} ${t("malla.cr")}`))))
                : h("p", { class: "texto-suave", style: "margin:0" }, t("home.noCurrent")),
            ),
            h(
              "section",
              { class: "tarjeta", "aria-labelledby": "t-hoy" },
              h("h2", { id: "t-hoy" }, t("home.today")),
              !horario?.entries?.length
                ? h("div", null, h("p", { style: "margin:0 0 .75rem" }, t("home.noSchedule")), h("a", { class: "btn btn-secundario btn-sm", href: "/horario" }, t("loc.loadSchedule")))
                : clasesHoy.length
                  ? h("ul", { class: "lista-simple" }, clasesHoy.map((c) => h("li", null, h("a", { href: `/ubicacion?clase=${c.i}` }, `${c.start} · ${c.name}`), h("small", { class: "texto-suave" }, c.room))))
                  : h("p", { class: "texto-suave", style: "margin:0" }, t("home.noClassesToday")),
            ),
            h("section", { class: "tarjeta", "aria-labelledby": "t-plan" }, h("h2", { id: "t-plan" }, t("home.plan")), planTarjeta),
          ),
        ),
  );
}
