import { h, icon } from "../lib/dom.js";
import { t } from "../lib/i18n.js";

const FEATURES = [
  ["grid", "landing.f1"],
  ["book", "landing.f2"],
  ["star", "landing.f3"],
  ["pin", "landing.f4"],
  ["notebook", "landing.f5"],
  ["globe", "landing.f6"],
];

export default async function landing({ user }) {
  const destino = user ? (user.role === "admin" ? "/admin" : "/inicio") : "/registro";
  return h(
    "div",
    null,
    h(
      "section",
      { class: "hero", "aria-labelledby": "titulo-hero" },
      h(
        "div",
        { class: "contenedor hero-grid" },
        h(
          "div",
          null,
          h("h1", { id: "titulo-hero" }, "UNIMETAS"),
          h("p", { class: "slogan" }, `"${t("landing.slogan")}"`),
          h("p", { class: "hero-intro" }, t("landing.intro")),
          h(
            "div",
            { class: "hero-acciones" },
            h("a", { class: "btn btn-unimetas", href: destino }, user ? t("nav.enter") : t("landing.ctaRegister"), icon("arrow", 20)),
            user ? null : h("a", { class: "btn btn-secundario", href: "/login" }, t("nav.login")),
          ),
        ),
        h(
          "div",
          { class: "hero-logo" },
          h("img", { class: "logo-claro", src: "/img/logo-claro.png", alt: t("landing.logoAlt"), width: 900, height: 401 }),
          h("img", { class: "logo-oscuro", src: "/img/logo-oscuro.png", alt: t("landing.logoAlt"), width: 900, height: 401 }),
        ),
      ),
    ),
    h(
      "section",
      { class: "seccion", "aria-labelledby": "t-features" },
      h(
        "div",
        { class: "contenedor" },
        h("h2", { id: "t-features" }, t("landing.featuresTitle")),
        h(
          "div",
          { class: "rejilla" },
          FEATURES.map(([ic, k]) =>
            h("article", { class: "tarjeta" }, h("span", { class: "chip-icono" }, icon(ic, 24)), h("h3", null, t(`${k}.title`)), h("p", { class: "texto-suave", style: "margin:0" }, t(`${k}.text`))),
          ),
        ),
      ),
    ),
    h(
      "section",
      { class: "seccion", style: "padding-top:0" },
      h(
        "div",
        { class: "contenedor" },
        h(
          "div",
          { class: "cta-banda" },
          h("div", null, h("h2", null, t("landing.ctaTitle")), h("p", { style: "margin:0" }, t("landing.ctaText"))),
          h("a", { class: "btn btn-unimetas", href: destino }, user ? t("nav.enter") : t("landing.ctaRegister")),
        ),
      ),
    ),
  );
}
