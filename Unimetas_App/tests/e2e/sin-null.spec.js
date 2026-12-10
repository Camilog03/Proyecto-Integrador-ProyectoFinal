// Recorre pantallas, paneles y diálogos (alumno y admin, ES/EN, computador y celular)
// y falla si aparece "null", "undefined", "NaN" o "[object Object]" en texto, atributos o campos.
import { test, expect } from "@playwright/test";

const MALO = /\b(null|undefined|NaN)\b|\[object Object\]/;

async function basura(page) {
  return page.evaluate((fuente) => {
    const re = new RegExp(fuente);
    const out = [];
    const w = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */);
    while (w.nextNode()) if (re.test(w.currentNode.textContent)) out.push(`texto "${w.currentNode.textContent.trim().slice(0, 60)}" en <${w.currentNode.parentElement.tagName.toLowerCase()} class="${w.currentNode.parentElement.className}">`);
    for (const el of document.querySelectorAll("body *")) {
      for (const a of el.attributes) if (!["d", "viewBox"].includes(a.name) && re.test(a.value)) out.push(`atributo ${a.name}="${a.value.slice(0, 60)}" en <${el.tagName.toLowerCase()}>`);
      if (typeof el.value === "string" && re.test(el.value)) out.push(`valor "${el.value}" en <${el.tagName.toLowerCase()} name=${el.name}>`);
    }
    if (re.test(document.title)) out.push(`título "${document.title}"`);
    return out;
  }, MALO.source);
}

for (const [ancho, alto, disp] of [[1440, 900, "computador"], [390, 844, "celular"]]) {
  for (const idioma of ["es", "en"]) {
    test(`sin null: ${disp}, ${idioma}`, async ({ page }) => {
      test.setTimeout(120000);
      await page.setViewportSize({ width: ancho, height: alto });
      const problemas = [];
      const revisar = async (donde) => problemas.push(...(await basura(page)).map((x) => `${donde}: ${x}`));
      const ir = async (ruta) => {
        await page.goto(ruta);
        await page.waitForLoadState("networkidle");
        await page.locator("main").waitFor();
      };

      await ir("/");
      await page.evaluate((l) => localStorage.setItem("unimetas-idioma", l), idioma);
      for (const r of ["/", "/login", "/registro", "/recuperar", "/nueva-clave", "/admin/login", "/no-existe"]) {
        await ir(r);
        await revisar(r);
      }

      // ---- alumno ----
      await ir("/login");
      await page.locator("main button", { hasText: /demostración|demo student/i }).click();
      await page.waitForURL(/\/inicio/);
      for (const r of ["/inicio", "/malla", "/horario", "/materiales", "/resenas", "/ubicacion", "/apuntes", "/plan", "/perfil"]) {
        await ir(r);
        await revisar(r);
      }
      // malla: panel de materias aprobada, en curso, bloqueada y electiva
      await ir("/malla");
      for (const n of ["111023C", "750006C", "750016C", "EP-1", "750039C"]) {
        await page.locator(`button.materia:has-text("${n}")`).click();
        await revisar(`/malla panel ${n}`);
        if (await page.locator(".hoja-inferior-cerrar").isVisible()) await page.locator(".hoja-inferior-cerrar").click();
      }
      await page.locator("button.materia:has-text('750016C')").click();
      await page.locator(".panel-materia .segmentos button").nth(1).click();
      await revisar("/malla aviso bloqueo");
      // horario: oferta completa, selección y guardado
      await ir("/horario");
      await page.locator("#archivo-horario").setInputFiles("tests/fixtures/horario-ejemplo.xlsx");
      await page.selectOption("#f-sem", "all");
      await revisar("/horario elegir");
      for (const i of [0, 5, 9, 20]) await page.locator(".curso-opcion input").nth(i).check();
      await page.locator("#guardar-horario").click();
      await expect(page.locator(".horario")).toBeVisible();
      await revisar("/horario guardado");
      for (const r of ["/inicio", "/ubicacion", "/ubicacion?clase=1"]) {
        await ir(r);
        await page.waitForTimeout(800);
        await revisar(r);
      }
      await page.locator(".leaflet-marker-icon").first().click();
      await revisar("/ubicacion popup");
      // reseñas: detalle de profesor
      await ir("/resenas");
      await page.locator("main button.tarjeta.interactiva").first().click();
      await revisar("/resenas detalle");
      // materiales: subir y ver la tarjeta pendiente
      await ir("/materiales");
      await page.locator("form input[name=title]").fill("Guía de prueba");
      await page.locator("form select[name=subject_id]").selectOption({ index: 1 });
      await page.locator("form input[type=file]").setInputFiles({ name: "guia.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
      await page.locator("form [type=submit]").click();
      await expect(page.getByText("Guía de prueba")).toBeVisible();
      await revisar("/materiales subido");
      // plan: tarjeta simulada rechazada y luego aprobada (con el plan activo ya no se ofrece pagar)
      await ir("/plan");
      await page.locator(".metodo-pago button").click();
      await revisar("/plan pasarela simulada");
      await page.getByRole("dialog").locator(".btn-fantasma").last().click();
      await expect(page.locator(".tabla")).toBeVisible();
      await revisar("/plan tarjeta rechazada");
      await page.locator(".metodo-pago button").click();
      await page.getByRole("dialog").locator(".btn-unimetas, .btn-peligro").last().click();
      await expect(page.locator("#estado-plan")).toContainText(/Plan activo|Active plan/);
      await expect(page.locator(".metodo-pago")).toHaveCount(0);
      await revisar("/plan pagado");
      // apuntes: crear cuaderno y abrir el editor
      await ir("/apuntes");
      await page.locator("main button", { hasText: /Nuevo cuaderno|New notebook/ }).first().click();
      await revisar("/apuntes diálogo");
      await page.getByRole("dialog").locator("input").fill("Prueba");
      await page.getByRole("dialog").locator("[type=submit], .btn-unimetas").last().click();
      await expect(page.locator(".hoja")).toBeVisible();
      await revisar("/apuntes/:id");
      await ir("/apuntes");
      await revisar("/apuntes lista");
      await ir("/perfil");
      await page.locator("main button", { hasText: /Cerrar sesión|Sign out/ }).click();
      await page.waitForURL((u) => u.pathname === "/");

      // ---- administrador ----
      await ir("/admin/login");
      await page.locator("main button", { hasText: /demostración|demo administrator/i }).click();
      await page.waitForURL(/\/admin$/);
      for (const r of ["/admin", "/admin/moderacion", "/admin/pagos"]) {
        await ir(r);
        await revisar(r);
      }
      await page.locator("main .pestanas button").last().click();
      await revisar("/admin/pagos todos");
      await ir("/admin/contenido");
      const n = await page.locator("main .pestanas button").count();
      for (let i = 0; i < n; i++) {
        await page.locator("main .pestanas button").nth(i).click();
        await page.locator("main table, main .estado-vacio").first().waitFor();
        await revisar(`/admin/contenido pestaña ${i}`);
        await page.locator("main .cabecera-recurso button").click();
        await revisar(`/admin/contenido pestaña ${i} nuevo`);
        await page.keyboard.press("Escape");
        const editar = page.locator("main table td .acciones button").first();
        if ((await page.locator("main table td .acciones button").count()) > 1) {
          await editar.click();
          await revisar(`/admin/contenido pestaña ${i} editar`);
          await page.keyboard.press("Escape");
        }
      }

      expect(problemas, problemas.join("\n")).toEqual([]);
    });
  }
}
