import "@fontsource/bebas-neue/400.css";
import "@fontsource-variable/urbanist/index.css";
import "./style.css";
import { api, DEMO } from "./services/index.js";
import { h, reemplazar } from "./lib/dom.js";
import { t, lang, errorText } from "./lib/i18n.js";
import { route, match, navigate } from "./router.js";
import { publicLayout, studentLayout, adminLayout } from "./components/layout.js";

// access: public | guest (solo sin sesión) | student | admin | adminGuest
const R = (path, load, access, title) => route(path, load, { access, title });
R("/", () => import("./pages/landing.js"), "public", "title.landing");
R("/login", () => import("./pages/login.js"), "guest", "title.login");
R("/registro", () => import("./pages/registro.js"), "guest", "title.registro");
R("/recuperar", () => import("./pages/recuperar.js"), "guest", "title.recuperar");
R("/nueva-clave", () => import("./pages/nueva-clave.js"), "public", "title.nuevaClave");
R("/inicio", () => import("./pages/inicio.js"), "student", "nav.home");
R("/malla", () => import("./pages/malla.js"), "student", "nav.malla");
R("/horario", () => import("./pages/horario.js"), "student", "nav.horario");
R("/materiales", () => import("./pages/materiales.js"), "student", "nav.materiales");
R("/resenas", () => import("./pages/resenas.js"), "student", "nav.resenas");
R("/ubicacion", () => import("./pages/ubicacion.js"), "student", "nav.ubicacion");
R("/apuntes", () => import("./pages/apuntes.js"), "student", "nav.apuntes");
R("/apuntes/:id", () => import("./pages/cuaderno.js"), "student", "nav.apuntes");
R("/plan", () => import("./pages/plan.js"), "student", "nav.plan");
R("/perfil", () => import("./pages/perfil.js"), "student", "nav.perfil");
R("/admin/login", () => import("./pages/admin/login.js"), "adminGuest", "title.adminLogin");
R("/admin", () => import("./pages/admin/metricas.js"), "admin", "admin.nav.metricas");
R("/admin/contenido", () => import("./pages/admin/contenido.js"), "admin", "admin.nav.contenido");
R("/admin/moderacion", () => import("./pages/admin/moderacion.js"), "admin", "admin.nav.moderacion");
R("/admin/pagos", () => import("./pages/admin/pagos.js"), "admin", "admin.nav.pagos");

const app = document.querySelector("#app");
const PUBLIC_INDEXABLE = new Set(["/", "/login", "/registro"]);
let token = 0;
let cleanups = [];
let lastPath = null;

function setRobots(path) {
  let m = document.querySelector("meta[name=robots]");
  if (!m) {
    m = document.createElement("meta");
    m.name = "robots";
    document.head.append(m);
  }
  m.content = PUBLIC_INDEXABLE.has(path) && !DEMO ? "index,follow" : "noindex,nofollow";
}

/** Decide si la ruta puede mostrarse con la sesión actual o a dónde redirigir. */
function guard(access, user, path) {
  if (access === "student" && !user) return `/login?siguiente=${encodeURIComponent(path + location.search)}`;
  if (access === "student" && user.role === "admin") return "/admin";
  if (access === "admin" && (!user || user.role !== "admin")) return "/admin/login";
  if (access === "guest" && user) return user.role === "admin" ? "/admin" : "/inicio";
  if (access === "adminGuest" && user?.role === "admin") return "/admin";
  return null;
}

async function render() {
  const mine = ++token;
  cleanups.forEach((fn) => fn());
  cleanups = [];
  const path = location.pathname.replace(/(.)\/$/, "$1");
  const found = match(path);
  const user = api.session();
  const access = found?.route.opts.access ?? "public";
  const redirect = guard(access, user, path);
  if (redirect) return navigate(redirect, { replace: true });

  const layoutKind = access === "student" ? "student" : access === "admin" ? "admin" : "public";
  const main = h("main", { id: "contenido", class: layoutKind === "public" ? "" : "app-main", tabindex: "-1" }, h("p", { role: "status", class: "contenedor texto-suave", style: "padding:2rem 0" }, t("ui.loading")));
  const wrap = layoutKind === "student" ? studentLayout : layoutKind === "admin" ? adminLayout : publicLayout;
  reemplazar(app, ...wrap(main, path).filter(Boolean));
  document.documentElement.lang = lang();
  setRobots(path);

  try {
    let content;
    if (!found) {
      content = h("div", { class: "contenedor pagina-centrada" }, h("div", { class: "tarjeta tarjeta-form" }, h("h1", { style: "font-size:3rem" }, "404"), h("p", null, t("ui.notFound")), h("a", { class: "btn btn-unimetas", href: user ? (user.role === "admin" ? "/admin" : "/inicio") : "/" }, t("ui.backHome"))));
    } else {
      const mod = await found.route.load();
      if (mine !== token) return;
      content = await mod.default({
        params: found.params,
        query: new URLSearchParams(location.search),
        user,
        onLeave: (fn) => cleanups.push(fn),
      });
    }
    if (mine !== token) return;
    reemplazar(main, content);
    const titleKey = found?.route.opts.title;
    document.title = (titleKey ? t(titleKey) + " · " : "") + "UniMetas";
    if (path !== lastPath) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
    lastPath = path;
  } catch (err) {
    if (mine !== token) return;
    if (err.code === "no_session") return navigate("/login", { replace: true });
    reemplazar(main, 
      h("div", { class: "contenedor", style: "padding:2rem 0" }, h("div", { class: "tarjeta", role: "alert" }, h("h2", null, t("ui.errorTitle")), h("p", null, errorText(err)), h("button", { class: "btn btn-secundario", type: "button", onclick: render }, t("ui.retry")))),
    );
  }
}

// Enlaces internos sin recargar la página
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
  if (a.getAttribute("href").startsWith("#")) return;
  e.preventDefault();
  if (a.pathname + a.search !== location.pathname + location.search) history.pushState(null, "", a.pathname + a.search);
  render();
});
window.addEventListener("popstate", render);
window.addEventListener("navegar", render);
window.addEventListener("idioma", render);

try {
  await api.init();
  api.onAuthChange((ev) => {
    if (ev === "recovery") navigate("/nueva-clave", { replace: true });
    if (ev === "signed_out") navigate("/", { replace: true });
  });
  await render();
} catch (err) {
  reemplazar(app, h("div", { class: "contenedor", style: "padding:3rem 0" }, h("div", { class: "tarjeta", role: "alert" }, h("h2", null, t("ui.errorTitle")), h("p", null, errorText(err)))));
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
