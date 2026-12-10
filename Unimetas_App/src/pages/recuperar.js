import { h, icon, reemplazar, agregar } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { api } from "../services/index.js";
import { campo, enviar, areaError, botonEnviar } from "../components/form.js";

export default async function recuperar() {
  const caja = h("div", { class: "tarjeta tarjeta-form", style: "width:100%" });
  const form = enviar(
    h("form", { class: "formulario" }, campo(t("form.email"), { name: "email", type: "email", required: true, autocomplete: "email" }), areaError(), botonEnviar(t("recover.send"))),
    async (f) => {
      await api.sendReset(String(f.get("email")).trim());
      reemplazar(caja, h("div", { class: "bloqueo", role: "status" }, h("span", { class: "chip-icono" }, icon("check", 24)), h("h2", null, t("recover.sentTitle")), h("p", null, t("recover.sentText")), h("a", { class: "btn btn-secundario", href: "/login" }, t("recover.back"))));
    },
  );
  agregar(caja, h("h1", { style: "font-size:2.75rem;margin-bottom:.5rem" }, t("recover.title")), h("p", { class: "texto-suave" }, t("recover.subtitle")), form, h("p", { style: "margin:1.25rem 0 0" }, h("a", { href: "/login" }, t("recover.back"))));
  return h("div", { class: "contenedor pagina-centrada" }, caja);
}
