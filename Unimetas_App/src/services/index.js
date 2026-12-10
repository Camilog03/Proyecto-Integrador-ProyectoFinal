// Elige el adaptador según el modo de Vite:
//   npm run dev / build:demo  → demo.js      (datos ficticios en el navegador)
//   npm run dev:live / build  → supabase.js  (Supabase real)
// Las pantallas solo importan `api` y no saben cuál de los dos están usando.
export const DEMO = import.meta.env.MODE === "demo";
const mod = DEMO ? await import("./demo.js") : await import("./supabase.js");
export const api = mod.default;
