// Router mínimo con la History API: cada ruta carga su página bajo demanda.
const table = [];

export function route(pattern, load, opts = {}) {
  const keys = [];
  const re = new RegExp("^" + pattern.replace(/:([a-z]+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$");
  table.push({ re, keys, load, opts, pattern });
}

export function match(pathname) {
  for (const r of table) {
    const m = r.re.exec(pathname);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

export function navigate(path, { replace = false } = {}) {
  history[replace ? "replaceState" : "pushState"](null, "", path);
  window.dispatchEvent(new Event("navegar"));
}
