// El encabezado del celular cabe en una línea: el logo no salta ni la página se desplaza de lado (iPhone 16 Pro Max = 440 px).
import { test, expect } from "@playwright/test";
for (const w of [440, 390, 360, 320]) test(`encabezado en ${w} px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 300 });
  const revisar = async (n) => {
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      const nav = document.querySelector(".nav-unimetas"), m = document.querySelector(".marca");
      const a = m.getBoundingClientRect(), b = nav.getBoundingClientRect();
      return { desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth, navAlto: Math.round(b.height), marcaDentro: a.top >= b.top && a.bottom <= b.bottom, imgAncho: Math.round(m.querySelector("img").getBoundingClientRect().width) };
    });
    expect(r.desborde, n).toBeLessThanOrEqual(0);
    expect(r.marcaDentro, n).toBe(true);
    expect(r.navAlto, n).toBe(64);
  };
  await page.goto("/"); await page.waitForLoadState("networkidle"); await revisar("pub");
  await page.goto("/login");
  await page.getByRole("button", { name: /Entrar como estudiante de demostración/ }).click();
  await page.getByRole("heading", { name: /Hola, Alex/ }).waitFor();
  await revisar("app");
});
