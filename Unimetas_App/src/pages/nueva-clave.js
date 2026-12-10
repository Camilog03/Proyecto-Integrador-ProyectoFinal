import { h } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { navigate } from "../router.js";
import { campo, enviar, areaError, botonEnviar, validarClaves } from "../components/form.js";

export default async function nuevaClave({ user }) {
  if (!user) {
    return h("div", { class: "contenedor pagina-centrada" }, h("div", { class: "tarjeta tarjeta-form", style: "width:100%" }, h("h1", { style: "font-size:2.5rem" }, t("newpass.title")), h("p", null, t("newpass.invalid")), h("a", { class: "btn btn-unimetas", href: "/recuperar" }, t("recover.send"))));
  }
  const form = h("form", { class: "formulario" }, campo(t("newpass.new"), { name: "password", type: "password", required: true, minlength: 8, autocomplete: "new-password" }), campo(t("form.confirm"), { name: "confirm", type: "password", required: true, autocomplete: "new-password" }), areaError(), botonEnviar(t("newpass.save")));
  validarClaves(form);
  enviar(form, async (f) => {
    await api.setPassword(f.get("password"));
    navigate(user.role === "admin" ? "/admin" : "/inicio", { replace: true });
  });
  return h("div", { class: "contenedor pagina-centrada" }, h("div", { class: "tarjeta tarjeta-form", style: "width:100%" }, h("h1", { style: "font-size:2.75rem;margin-bottom:.5rem" }, t("newpass.title")), form));
}
