import { h, aviso, icon } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { setLang } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { campo, seleccion, enviar, areaError, botonEnviar } from "../components/form.js";
import { encabezado } from "../components/widgets.js";
import { cerrarSesion } from "../components/layout.js";

export default async function perfil({ user }) {
  const programas = await api.programs();
  const semestres = Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]);
  const form = enviar(
    h(
      "form",
      { class: "formulario", "aria-labelledby": "t-perfil" },
      campo(t("form.fullName"), { name: "full_name", required: true, maxlength: 120, value: user.profile.full_name }),
      seleccion(t("form.program"), "program_id", [["", t("form.chooseProgram")], ...programas.map((p) => [p.id, p.name])], user.profile.program_id ?? "", { required: true }),
      seleccion(t("form.semester"), "semester", semestres, user.profile.semester),
      seleccion(t("form.language"), "language", [["es", "Español"], ["en", "English"]], user.profile.language),
      areaError(),
      botonEnviar(t("ui.save")),
    ),
    async (f) => {
      await api.updateProfile({ full_name: String(f.get("full_name")).trim(), program_id: f.get("program_id") || null, semester: Number(f.get("semester")), language: f.get("language") });
      setLang(f.get("language"));
      aviso(t("profile.saved"));
    },
  );
  return h(
    "div",
    null,
    encabezado(t("nav.perfil"), t("profile.subtitle")),
    h(
      "div",
      { class: "rejilla-2", style: "grid-template-columns:1.2fr 1fr;align-items:start" },
      h("section", { class: "tarjeta" }, h("h2", { id: "t-perfil" }, t("profile.data")), h("p", { class: "texto-suave" }, user.email), form),
      h("section", { class: "tarjeta" }, h("h2", null, t("profile.session")), h("p", { class: "texto-suave" }, t("profile.sessionText")), h("button", { type: "button", class: "btn btn-secundario", onclick: cerrarSesion }, icon("logout", 18), t("nav.logout"))),
    ),
  );
}
