import { h } from "../lib/dom.js";
import { errorText, t } from "../lib/i18n.js";

/** <label class="campo">Texto <input …></label> con ayuda opcional. */
export function campo(label, attrs = {}, ayuda) {
  const id = attrs.id ?? `c-${attrs.name}-${Math.random().toString(36).slice(2, 7)}`;
  return h("div", { class: "campo" }, h("label", { for: id }, label), h("input", { id, ...attrs }), ayuda ? h("span", { class: "campo-ayuda" }, ayuda) : null);
}

export function seleccion(label, name, opciones, valor, attrs = {}) {
  const id = `s-${name}-${Math.random().toString(36).slice(2, 7)}`;
  return h("div", { class: "campo" }, h("label", { for: id }, label), h("select", { id, name, ...attrs }, opciones.map(([v, texto]) => h("option", { value: v, selected: String(v) === String(valor ?? "") }, texto))));
}

export const areaError = () => h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });

/** Conecta un formulario: valida, bloquea el botón mientras envía y muestra el error dentro del formulario. */
export function enviar(form, fn) {
  const err = form.querySelector(".form-error") ?? form.appendChild(areaError());
  form.setAttribute("novalidate", "");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const btn = form.querySelector("[type=submit]");
    btn?.classList.add("cargando");
    if (btn) btn.disabled = true;
    try {
      await fn(new FormData(form), form);
    } catch (ex) {
      err.textContent = errorText(ex);
      err.hidden = false;
      err.focus();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.classList.remove("cargando");
      }
    }
  });
  return form;
}

export const botonEnviar = (texto, clase = "btn-unimetas") => h("button", { type: "submit", class: `btn ${clase}` }, texto);

/** Un solo mensaje de contraseña: exige 8 o más caracteres y que coincida la confirmación. */
export function validarClaves(form) {
  const a = form.elements.password;
  const b = form.elements.confirm;
  if (!a) return;
  const check = () => {
    a.setCustomValidity(a.value.length >= 8 ? "" : t("form.passwordShort"));
    if (b) b.setCustomValidity(b.value === a.value ? "" : t("form.passwordMismatch"));
  };
  a.addEventListener("input", check);
  b?.addEventListener("input", check);
  check();
}
