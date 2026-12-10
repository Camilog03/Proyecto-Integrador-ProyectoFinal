import { h, icon, reemplazar, agregar } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { navigate } from "../router.js";
import { campo, seleccion, enviar, areaError, botonEnviar, validarClaves } from "../components/form.js";

export default async function registro() {
  const programas = await api.programs();
  const semestres = Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]);
  const raiz = h("div", { class: "contenedor pagina-centrada" });
  const form = h(
    "form",
    { class: "formulario", "aria-labelledby": "t-reg" },
    campo(t("form.fullName"), { name: "full_name", required: true, maxlength: 120, autocomplete: "name" }),
    campo(t("form.email"), { name: "email", type: "email", required: true, autocomplete: "email", inputmode: "email" }),
    seleccion(t("form.program"), "program_id", [["", t("form.chooseProgram")], ...programas.map((p) => [p.id, p.name])], "", { required: true }),
    seleccion(t("form.semester"), "semester", semestres, 1),
    campo(t("form.password"), { name: "password", type: "password", required: true, minlength: 8, autocomplete: "new-password" }, t("form.passwordHelp")),
    campo(t("form.confirm"), { name: "confirm", type: "password", required: true, autocomplete: "new-password" }),
    h("label", { class: "campo-check" }, h("input", { type: "checkbox", name: "accept", required: true }), h("span", null, t("register.accept"))),
    areaError(),
    botonEnviar(t("nav.register")),
  );
  validarClaves(form);
  enviar(form, async (f) => {
    const res = await api.signUp({ email: String(f.get("email")).trim(), password: f.get("password"), full_name: String(f.get("full_name")).trim(), program_id: f.get("program_id"), semester: f.get("semester") });
    if (!res.needsConfirmation) return navigate("/inicio", { replace: true });
    reemplazar(raiz, h("div", { class: "tarjeta tarjeta-form bloqueo", role: "status", style: "width:100%" }, h("span", { class: "chip-icono" }, icon("check", 24)), h("h2", null, t("register.checkEmailTitle")), h("p", null, t("register.checkEmailText")), h("a", { class: "btn btn-secundario", href: "/login" }, t("nav.login"))));
  });
  agregar(raiz, 
    h(
      "div",
      { class: "tarjeta tarjeta-form", style: "width:100%" },
      h("h1", { id: "t-reg", style: "font-size:2.75rem;margin-bottom:.5rem" }, t("register.title")),
      h("p", { class: "texto-suave" }, t("register.subtitle")),
      form,
      h("p", { style: "margin:1.25rem 0 0" }, t("register.haveAccount") + " ", h("a", { href: "/login" }, t("nav.login"))),
    ),
  );
  return raiz;
}
