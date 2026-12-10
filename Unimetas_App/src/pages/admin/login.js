import { h, icon } from "../../lib/dom.js";
import { t } from "../../lib/i18n.js";
import { api, DEMO } from "../../services/index.js";
import { navigate } from "../../router.js";
import { campo, enviar, areaError, botonEnviar } from "../../components/form.js";

// Acceso EXCLUSIVO de administradores: una cuenta de alumno no entra por aquí.
export default async function adminLogin() {
  const entrar = async (email, password) => {
    await api.signIn(email, password, "admin");
    navigate("/admin", { replace: true });
  };
  const form = enviar(
    h(
      "form",
      { class: "formulario" },
      campo(t("form.email"), { name: "email", type: "email", required: true, autocomplete: "username" }),
      campo(t("form.password"), { name: "password", type: "password", required: true, autocomplete: "current-password" }),
      areaError(),
      botonEnviar(t("adminlogin.submit")),
    ),
    (f) => entrar(String(f.get("email")).trim(), f.get("password")),
  );
  return h(
    "div",
    { class: "contenedor pagina-centrada" },
    h(
      "div",
      { class: "tarjeta tarjeta-form", style: "width:100%" },
      h("span", { class: "chip-icono" }, icon("shield", 24)),
      h("h1", { style: "font-size:2.5rem;margin-bottom:.5rem" }, t("adminlogin.title")),
      h("p", { class: "texto-suave" }, t("adminlogin.subtitle")),
      form,
      DEMO ? h("div", { class: "apilado", style: "margin-top:1rem" }, h("p", { class: "campo-ayuda" }, t("login.demoHint")), h("button", { type: "button", class: "btn btn-secundario", onclick: () => entrar(api.credenciales.admin.email, api.credenciales.admin.password) }, t("adminlogin.demo"))) : null,
      h("p", { style: "margin:1.25rem 0 0" }, h("a", { href: "/login" }, t("adminlogin.studentLink"))),
    ),
  );
}
