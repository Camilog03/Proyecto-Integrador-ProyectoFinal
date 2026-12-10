import { defineConfig, loadEnv } from "vite";

// Comprueba que la clave que va al navegador sea la PÚBLICA (nunca la service_role).
function validarClavePublica(clave) {
  if (clave.startsWith("sb_secret_")) return false;
  const partes = clave.split(".");
  if (partes.length === 3) {
    try {
      const datos = JSON.parse(Buffer.from(partes[1], "base64url").toString());
      if (datos.role === "service_role") return false;
    } catch {
      /* no es un JWT: se acepta (formato sb_publishable_...) */
    }
  }
  return true;
}

// Genera sitemap.xml y robots.txt cuando se conoce la URL pública (VITE_SITE_URL).
function seo(siteUrl) {
  return {
    name: "unimetas-seo",
    generateBundle() {
      if (!siteUrl) return;
      const base = siteUrl.replace(/\/$/, "");
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${base}/</loc></url>\n  <url><loc>${base}/login</loc></url>\n  <url><loc>${base}/registro</loc></url>\n</urlset>\n`,
      });
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: `User-agent: *\nAllow: /$\nAllow: /login\nAllow: /registro\nDisallow: /\nSitemap: ${base}/sitemap.xml\n`,
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  if (command === "build" && mode !== "demo") {
    if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
      throw new Error(
        "Faltan VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY. Para una versión con datos ficticios usa: npm run build:demo",
      );
    }
    if (!validarClavePublica(env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
      throw new Error("La clave de Supabase NO es pública (service_role / secret). Usa la clave publishable o anon.");
    }
  }
  return {
    plugins: [seo(env.VITE_SITE_URL)],
    build: { target: "es2022", chunkSizeWarningLimit: 600 },
  };
});
