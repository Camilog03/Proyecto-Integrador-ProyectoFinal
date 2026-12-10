import { h, icon, reemplazar } from "../lib/dom.js";
import { t, lang, setLang } from "../lib/i18n.js";
import { api, DEMO } from "../services/index.js";
import { navigate } from "../router.js";

const STUDENT_NAV = [
  ["/inicio", "home", "nav.home"],
  ["/malla", "grid", "nav.malla"],
  ["/horario", "calendar", "nav.horario"],
  ["/materiales", "book", "nav.materiales"],
  ["/resenas", "star", "nav.resenas"],
  ["/ubicacion", "pin", "nav.ubicacion"],
  ["/apuntes", "notebook", "nav.apuntes"],
  ["/plan", "card", "nav.plan"],
  ["/perfil", "user", "nav.perfil"],
];
const ADMIN_NAV = [
  ["/admin", "chart", "admin.nav.metricas"],
  ["/admin/contenido", "layers", "admin.nav.contenido"],
  ["/admin/moderacion", "shield", "admin.nav.moderacion"],
  ["/admin/pagos", "card", "admin.nav.pagos"],
];

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("unimetas-tema", next);
  } catch {
    /* sin almacenamiento */
  }
}

const brand = (href, extra) =>
  h("a", { class: "marca", href }, h("img", { src: "/img/logo-oscuro.png", alt: "", width: 44, height: 20 }), h("span", null, "UniMetas"), extra);

function controles() {
  const oscuro = currentTheme() === "dark";
  return [
    h(
      "select",
      { "aria-label": t("ui.language"), onchange: (e) => setLang(e.target.value) },
      h("option", { value: "es", selected: lang() === "es" }, "ES"),
      h("option", { value: "en", selected: lang() === "en" }, "EN"),
    ),
    h(
      "button",
      {
        type: "button",
        "aria-label": oscuro ? t("ui.themeLight") : t("ui.themeDark"),
        onclick: (e) => {
          toggleTheme();
          const claro = currentTheme() === "dark";
          e.currentTarget.setAttribute("aria-label", claro ? t("ui.themeLight") : t("ui.themeDark"));
          reemplazar(e.currentTarget, icon(claro ? "sun" : "moon", 20));
        },
      },
      icon(oscuro ? "sun" : "moon", 20),
    ),
  ];
}

const skip = () => h("a", { class: "skip-link", href: "#contenido" }, t("ui.skip"));
const demoBanner = () => (DEMO ? h("div", { class: "aviso-demo", role: "note" }, t("ui.demo")) : null);

export async function cerrarSesion() {
  await api.signOut();
  navigate("/");
}

/** Páginas sin sesión: portada, login, registro. */
export function publicLayout(main, path) {
  const user = api.session();
  const enlaces = user
    ? [h("a", { href: user.role === "admin" ? "/admin" : "/inicio", class: "btn-enlace" }, t("nav.enter"))]
    : [
        h("a", { href: "/login", "aria-current": path === "/login" ? "page" : null }, t("nav.login")),
        h("a", { href: "/registro", class: "solo-ancho", "aria-current": path === "/registro" ? "page" : null }, t("nav.register")),
      ];
  return [
    skip(),
    h("header", { class: "nav-unimetas" }, h("div", { class: "nav-interior" }, brand("/"), h("div", { class: "nav-acciones" }, ...enlaces, ...controles()))),
    demoBanner(),
    main,
    h(
      "footer",
      { class: "pie" },
      h(
        "div",
        { class: "contenedor" },
        h(
          "div",
          { class: "pie-grid" },
          h("div", null, h("p", { class: "pie-nombre" }, "UniMetas"), h("p", null, t("footer.slogan")), h("p", null, t("footer.project"))),
          h("nav", { "aria-label": t("footer.nav") }, h("p", { class: "pie-titulo" }, t("footer.nav")), h("ul", null, h("li", null, h("a", { href: "/login" }, t("nav.login"))), h("li", null, h("a", { href: "/registro" }, t("nav.register"))), h("li", null, h("a", { href: "/admin/login" }, t("nav.adminAccess"))))),
          h("div", null, h("p", { class: "pie-titulo" }, t("footer.about")), h("p", null, t("footer.univalle"))),
        ),
        h("p", { class: "pie-copy" }, t("footer.copy")),
      ),
    ),
  ];
}

function lateral(items, path, extra) {
  const nav = h(
    "nav",
    { class: "lateral", "aria-label": t("ui.menu"), id: "menu-lateral" },
    h("div", { class: "lateral-cierre" }, h("button", { type: "button", "aria-label": t("ui.close"), onclick: () => cerrar() }, icon("close", 22))),
    ...items.map(([href, ic, key]) => h("a", { href, "aria-current": path === href || (href !== "/admin" && path.startsWith(href + "/")) ? "page" : null }, icon(ic, 20), t(key))),
    h("hr"),
    extra,
    h("button", { type: "button", onclick: cerrarSesion }, icon("logout", 20), t("nav.logout")),
  );
  const fondo = h("div", { class: "lateral-fondo", onclick: () => cerrar() });
  function abrir() {
    nav.classList.add("abierto");
    fondo.classList.add("abierto");
    document.querySelector("#btn-menu")?.setAttribute("aria-expanded", "true");
    nav.querySelector("a")?.focus();
  }
  function cerrar() {
    nav.classList.remove("abierto");
    fondo.classList.remove("abierto");
    document.querySelector("#btn-menu")?.setAttribute("aria-expanded", "false");
  }
  nav.addEventListener("click", (e) => e.target.closest("a") && cerrar());
  nav.addEventListener("keydown", (e) => e.key === "Escape" && (cerrar(), document.querySelector("#btn-menu")?.focus()));
  return { nav, fondo, abrir };
}

function shell(kind, main, path) {
  const user = api.session();
  const items = kind === "admin" ? ADMIN_NAV : STUDENT_NAV;
  const { nav, fondo, abrir } = lateral(items, path);
  const home = kind === "admin" ? "/admin" : "/inicio";
  return [
    skip(),
    h(
      "header",
      { class: "nav-unimetas" },
      h(
        "div",
        { class: "nav-interior" },
        h("div", { class: "fila", style: "gap:.25rem" }, h("button", { id: "btn-menu", class: "btn-menu", type: "button", "aria-label": t("ui.menu"), "aria-expanded": "false", "aria-controls": "menu-lateral", onclick: abrir }, icon("menu", 22)), brand(home, kind === "admin" ? h("span", { class: "marca-etiqueta" }, t("admin.badge")) : null)),
        h("div", { class: "nav-acciones" }, h("span", { class: "solo-ancho", style: "font-size:.9rem;font-weight:600;padding:0 .5rem" }, user?.profile.full_name ?? ""), ...controles()),
      ),
    ),
    demoBanner(),
    h("div", { class: "app-shell" }, nav, main),
    fondo,
  ];
}

export const studentLayout = (main, path) => shell("student", main, path);
export const adminLayout = (main, path) => shell("admin", main, path);
