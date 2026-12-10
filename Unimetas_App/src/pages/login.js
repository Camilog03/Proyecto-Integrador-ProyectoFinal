import { h } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { api, DEMO } from "../services/index.js";
import { navigate } from "../router.js";
import { campo, enviar, areaError, botonEnviar } from "../components/form.js";

const destinoSeguro = (s) => (s && s.startsWith("/") && !s.startsWith("//") ? s : "/inicio");

export default async function login({ query }) {
  const siguiente = destinoSeguro(query.get("siguiente"));
  const entrar = async (email, password) => {
    await api.signIn(email, password, "student");
    navigate(siguiente, { replace: true });
  };
  const form = enviar(
    h(
      "form",
      { class: "formulario", "aria-labelledby": "t-login" },
      campo(t("form.email"), { name: "email", type: "email", required: true, autocomplete: "email", inputmode: "email" }),
      campo(t("form.password"), { name: "password", type: "password", required: true, autocomplete: "current-password" }),
      areaError(),
      botonEnviar(t("nav.login")),
    ),
    (f) => entrar(String(f.get("email")).trim(), f.get("password")),
  );
  return h(
    "div",
    { class: "contenedor pagina-centrada" },
    h(
      "div",
      { class: "tarjeta tarjeta-form", style: "width:100%" },
      h("h1", { id: "t-login", style: "font-size:2.75rem;margin-bottom:.5rem" }, t("login.title")),
      h("p", { class: "texto-suave" }, t("login.subtitle")),
      form,
      DEMO
        ? h("div", { class: "apilado", style: "margin-top:1rem" }, h("p", { class: "campo-ayuda" }, t("login.demoHint")), h("button", { type: "button", class: "btn btn-secundario", onclick: () => entrar(api.credenciales.student.email, api.credenciales.student.password) }, t("login.demoStudent")))
        : null,
      h("p", { style: "margin:1.25rem 0 .25rem" }, h("a", { href: "/recuperar" }, t("login.forgot"))),
      h("p", { style: "margin:0" }, t("login.noAccount") + " ", h("a", { href: "/registro" }, t("nav.register"))),
    ),
  );
}
