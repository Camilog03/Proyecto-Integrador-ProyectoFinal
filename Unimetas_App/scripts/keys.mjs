// Lista las claves de traducción que usa el código (para comprobar es.json y en.json).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const PREFIJOS = "ui nav title landing login register recover newpass adminlogin home malla materials reviews loc notes plan profile form footer admin status day err".split(" ");
export function recolectar(dir = "src") {
  const claves = new Set();
  const dinamicas = new Set();
  const recorrer = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) recorrer(p);
      else if (p.endsWith(".js")) {
        const src = readFileSync(p, "utf8");
        for (const m of src.matchAll(/["'`]([a-z][A-Za-z]*(?:\.[A-Za-z0-9_$\{\}]+)+)["'`]/g)) {
          const k = m[1];
          if (!PREFIJOS.includes(k.split(".")[0])) continue;
          if (/(^|\.)(js|css|json|png|svg)$/.test(k) || k.includes("/")) continue;
          (k.includes("${") ? dinamicas : claves).add(k);
        }
      }
    }
  };
  recorrer(dir);
  return { claves: [...claves].sort(), dinamicas: [...dinamicas].sort() };
}
if (process.argv[1]?.endsWith("keys.mjs")) {
  const { claves, dinamicas } = recolectar();
  console.log(claves.join("\n"));
  console.log("--- dinámicas ---");
  console.log(dinamicas.join("\n"));
}
