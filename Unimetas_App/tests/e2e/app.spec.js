import { test, expect } from "@playwright/test";
import { credenciales } from "../../src/services/demoCredentials.js";

const alumno = credenciales.student;
const admin = credenciales.admin;

async function entrarAlumno(page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Entrar como estudiante de demostración/ }).click();
  await expect(page.getByRole("heading", { name: /Hola, Alex/ })).toBeVisible();
}
async function entrarAdmin(page) {
  await page.goto("/admin/login");
  await page.getByRole("button", { name: /Entrar como administrador de demostración/ }).click();
  await expect(page.getByRole("heading", { name: "Panel de administración" })).toBeVisible();
}
async function cerrarSesion(page) {
  if (await page.locator(".btn-menu").isVisible()) await page.locator(".btn-menu").click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("portada: favicon 'UI' sin logo, manifest y título", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon.svg");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.getByRole("heading", { level: 1, name: "UNIMETAS" })).toBeVisible();
  const svg = await (await page.request.get("/favicon.svg")).text();
  expect(svg).not.toMatch(/<image|<text/); // solo trazos de la U y la I
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
});

test("accesos separados: el alumno no entra por el login de admin y viceversa", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(admin.email);
  await page.getByLabel("Contraseña").fill(admin.password);
  await page.getByRole("button", { name: "Ingresar" }).last().click();
  await expect(page.getByRole("alert")).toContainText("Esta cuenta es de administrador");
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/admin/login");
  await page.getByLabel("Correo electrónico").fill(alumno.email);
  await page.getByLabel("Contraseña").fill(alumno.password);
  await page.getByRole("button", { name: "Ingresar al panel" }).click();
  await expect(page.getByRole("alert")).toContainText("no es de administrador");
});

test("rutas protegidas: sin sesión van al login; el admin no ve pantallas de alumnos", async ({ page }) => {
  await page.goto("/malla");
  await expect(page).toHaveURL(/\/login\?siguiente=%2Fmalla/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await entrarAdmin(page);
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/apuntes");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Tus Apuntes" })).toHaveCount(0);
});

test("registro de un estudiante nuevo y entrada a la app", async ({ page }) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre completo").fill("Camila Prueba");
  await page.getByLabel("Correo electrónico").fill("camila@demo.test");
  await page.getByLabel("Programa académico").selectOption({ index: 1 });
  await page.getByLabel("Contraseña", { exact: true }).fill("clave-segura-1");
  await page.getByLabel("Confirmar contraseña").fill("clave-segura-1");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear cuenta" }).last().click();
  await expect(page.getByRole("heading", { name: /Hola, Camila/ })).toBeVisible();
});

test("malla real 3743: prerrequisitos, bloqueo y avance", async ({ page }) => {
  await entrarAlumno(page);
  await page.getByRole("link", { name: "Mi malla" }).first().click();
  await expect(page.getByRole("heading", { name: "Mi malla" })).toBeVisible();
  // 50 asignaturas en 10 semestres (154 créditos, Resolución 047)
  await expect(page.locator("button.materia")).toHaveCount(50);
  await expect(page.getByText("Semestre 10").first()).toBeVisible();
  const porcentaje = async () => await page.locator(".barra-llena").first().evaluate((el) => el.style.width);
  const antes = await porcentaje();
  const materia = (n) => page.locator(`button.materia[aria-label^="${n}"]`);

  // Simulación (5.º) exige Probabilidad y Ecuaciones (en curso en 4.º): bloqueada
  await materia("Simulación y Computación Numérica").click();
  await expect(page.locator(".materia.es-prereq")).toHaveCount(4);
  await page.getByRole("button", { name: "En curso", exact: true }).last().click();
  await expect(page.locator(".aviso-error")).toContainText("Primero debes aprobar: Probabilidad y Estadística, Ecuaciones Diferenciales");

  // se aprueban los prerrequisitos y ya se puede cursar
  for (const n of ["Probabilidad y Estadística", "Ecuaciones Diferenciales"]) {
    await materia(n).click();
    await page.getByRole("button", { name: "Aprobada", exact: true }).last().click();
  }
  expect(await porcentaje()).not.toBe(antes);
  await materia("Simulación y Computación Numérica").click();
  await page.getByRole("button", { name: "En curso", exact: true }).last().click();
  await expect(materia("Simulación y Computación Numérica")).toHaveAttribute("data-estado", "in_progress");

  // el avance persiste al recargar
  await page.reload();
  await expect(materia("Simulación y Computación Numérica")).toHaveAttribute("data-estado", "in_progress");
});

test("malla: selección múltiple para aprobar o poner en curso varias materias a la vez", async ({ page }) => {
  await entrarAlumno(page);
  await page.goto("/malla");
  const semestre = (n) => page.locator(`section.semestre[aria-label="Semestre ${n}"]`);
  await page.locator("#modo-lote").click();
  await expect(page.locator(".barra-lote")).toContainText("Toca las materias");
  // el panel de detalle se oculta y las tarjetas pasan a ser casillas
  await expect(page.locator(".panel-materia")).toHaveCount(0);

  // 4.º semestre completo (estaba en curso) → aprobadas
  await semestre(4).getByRole("button", { name: "Todo el semestre" }).click();
  const n4 = await semestre(4).locator("button.materia").count();
  await expect(page.locator(".barra-lote")).toContainText(`${n4} seleccionadas`);
  await page.getByRole("button", { name: "Marcar aprobadas" }).click();
  await expect(page.locator(".aviso").last()).toContainText(`${n4} materias quedaron como «Aprobada»`);
  await expect(semestre(4).locator('button.materia[data-estado="completed"]')).toHaveCount(n4);

  // 5.º y 6.º en curso a la vez: 6.º no se puede (sus prerrequisitos de 5.º no están aprobados) y se avisa
  await semestre(5).getByRole("button", { name: "Todo el semestre" }).click();
  await semestre(6).getByRole("button", { name: "Todo el semestre" }).click();
  await page.getByRole("button", { name: "Marcar en curso" }).click();
  await expect(page.locator(".aviso-error").last()).toContainText("No se cambiaron por prerrequisitos sin aprobar");
  expect(await semestre(5).locator('button.materia[data-estado="in_progress"]').count()).toBeGreaterThan(0);
  await expect(page.locator(".barra-lote")).toContainText("Toca las materias");

  // al salir del modo vuelve el detalle; el avance persiste
  await page.locator("#modo-lote").click();
  await page.reload();
  await expect(semestre(4).locator('button.materia[data-estado="completed"]')).toHaveCount(n4);
});

test("horario: carga el Excel de la universidad, elige grupos y lo conecta con Ubicación", async ({ page }) => {
  await entrarAlumno(page);
  await page.getByRole("link", { name: "Mi horario" }).first().click();
  await page.locator("#archivo-horario").setInputFiles("tests/fixtures/horario-ejemplo.xlsx");
  await expect(page.getByRole("heading", { name: "Elige tus materias y grupos" })).toBeVisible();
  await expect(page.getByText(/oferta completa \(\d+ grupos\)/)).toBeVisible();
  // por defecto filtra el semestre del alumno (4.º)
  await page.getByLabel(/Bases de datos/).check();
  await page.getByLabel(/Probabilidad y Estadistica/i).check();
  await page.getByLabel(/Sistemas Operativos/i).check();
  await expect(page.getByText("3 materias seleccionadas")).toBeVisible();
  // un solo grupo por materia: elegir el otro grupo de Ecuaciones no suma dos
  await page.locator(".curso-opcion", { hasText: "Ecuaciones Diferenciales" }).first().locator("input").check();
  await expect(page.getByText("4 materias seleccionadas")).toBeVisible();
  await page.getByRole("button", { name: "Guardar horario" }).click();
  await expect(page.locator(".aviso").last()).toContainText("Horario guardado");
  await expect(page.locator(".hr-clase")).toHaveCount(5); // Ecuaciones tiene 2 sesiones
  // la clase lleva a Ubicación con su sede
  await page.locator(".hr-clase", { hasText: "Bases de Datos" }).click();
  await expect(page).toHaveURL(/\/ubicacion\?clase=/);
  await expect(page.locator(".tarjeta.activa")).toContainText("Sede Príncipe");
  await expect(page.locator(".pin-mapa").first()).toBeVisible();
  // y aparece en Inicio si hay clase hoy (no se puede asegurar el día; solo que la tarjeta existe)
  await page.getByRole("link", { name: "Inicio" }).first().click();
  await expect(page.getByRole("heading", { name: "Tus clases de hoy" })).toBeVisible();
});

test("pago con tarjeta (pasarela simulada en demo) activa el plan al instante", async ({ page }) => {
  await entrarAlumno(page);
  await page.goto("/plan");
  await expect(page.getByText("la pasarela es simulada")).toBeVisible();
  await page.getByRole("button", { name: "Pagar con tarjeta" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Simular pago aprobado" }).click();
  await expect(page.locator("#estado-plan")).toContainText("Plan activo");
  await expect(page.getByRole("cell", { name: "Tarjeta" })).toBeVisible();
  // con el plan activo ya no se ofrece pagar (ni con tarjeta ni por Bre-B), ni siquiera al recargar
  await page.reload();
  await expect(page.locator("#estado-plan")).toContainText(/cuando venza/i);
  await expect(page.getByRole("button", { name: "Pagar con tarjeta" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Enviar pago" })).toHaveCount(0);
  await page.goto("/apuntes");
  await expect(page.getByRole("button", { name: "Nuevo cuaderno" }).first()).toBeVisible();
});

test("ninguna pantalla muestra 'null' ni 'undefined'", async ({ page }) => {
  await entrarAlumno(page);
  for (const ruta of ["/inicio", "/malla", "/horario", "/materiales", "/resenas", "/ubicacion", "/apuntes", "/plan", "/perfil"]) {
    await page.goto(ruta);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main"), ruta).not.toContainText(/\bnull\b|\bundefined\b|NaN/);
  }
});

test("pago → revisión del admin → Tus Apuntes → dibujar, guardar y borrar", async ({ page }) => {
  await entrarAlumno(page);
  // sin plan: bloqueado
  await page.getByRole("link", { name: "Tus Apuntes" }).first().click();
  await expect(page.getByRole("heading", { name: /parte del plan Premium/ })).toBeVisible();
  await page.getByRole("link", { name: "Activar el plan" }).click();

  // pago manual por llave Bre-B
  await expect(page.locator(".llave code")).toBeVisible();
  await page.getByLabel(/Número de referencia/).fill("TX-123456");
  await page.getByLabel("Comprobante de pago").setInputFiles({ name: "comprobante.png", mimeType: "image/png", buffer: Buffer.from("fake") });
  await page.getByRole("button", { name: "Enviar pago" }).click();
  await expect(page.locator("#estado-plan")).toContainText("Tu pago será revisado y pronto tendrás acceso a nuestro servicio");
  // con un comprobante en revisión no se puede pagar otra vez (ni Bre-B ni tarjeta)
  await expect(page.getByRole("button", { name: "Enviar pago" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pagar con tarjeta" })).toHaveCount(0);
  await cerrarSesion(page);

  // el administrador revisa y aprueba
  await entrarAdmin(page);
  await page.getByRole("link", { name: "Pagos" }).first().click();
  await expect(page.getByRole("cell", { name: /Alex Rivera/ })).toBeVisible();
  await page.getByRole("button", { name: "Aprobar", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Aprobar" }).click();
  await expect(page.locator(".aviso").last()).toContainText("Pago aprobado");
  await cerrarSesion(page);

  // el alumno ya tiene acceso: crea un cuaderno
  await entrarAlumno(page);
  await page.getByRole("link", { name: "Tus Apuntes" }).first().click();
  await page.getByRole("button", { name: "Nuevo cuaderno" }).first().click();
  await page.getByLabel("Nombre del cuaderno").fill("Cálculo II");
  await page.getByRole("dialog").getByRole("button", { name: "Crear" }).click();
  await expect(page.getByRole("heading", { name: "Cálculo II" })).toBeVisible();

  // lapicero
  const hoja = page.locator(".hoja");
  await hoja.scrollIntoViewIfNeeded();
  const box = await hoja.boundingBox();
  await page.mouse.move(box.x + 60, box.y + 300);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 60 + i * 15, box.y + 300 + Math.sin(i / 2) * 25);
  await page.mouse.up();
  // resaltador
  await page.getByRole("button", { name: "Resaltador" }).click();
  const b1 = await hoja.boundingBox();
  await page.mouse.move(b1.x + 60, b1.y + 380);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(b1.x + 60 + i * 25, b1.y + 380);
  await page.mouse.up();
  const contar = () => page.evaluate(() => JSON.parse(localStorage.getItem("unimetas-demo-v3")).notebooks[0].content.strokes.length);
    await expect.poll(contar, { timeout: 8000 }).toBe(2);

  // al recargar el trazo sigue ahí
  await page.reload();
  await expect(page.locator(".hoja canvas").first()).toBeVisible();
  expect(await contar()).toBe(2);

  // borrador: pasa sobre el lapicero y borra solo ese trazo
  await page.getByRole("button", { name: "Borrador" }).click();
  const box2 = await page.locator(".hoja").boundingBox();
  await page.mouse.move(box2.x + 50, box2.y + 300);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++) await page.mouse.move(box2.x + 50 + i * 15, box2.y + 300 + Math.sin(i / 2) * 25);
  await page.mouse.up();
  await expect.poll(contar, { timeout: 8000 }).toBe(1);
});

test("admin: métricas sin datos personales y alta de contenido", async ({ page }) => {
  await entrarAdmin(page);
  await expect(page.getByText("Estudiantes registrados")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Alex Rivera"); // sin datos personales de alumnos
  await expect(page.locator("main")).not.toContainText("@");
});

test("admin: agrega una materia desde el panel de contenido", async ({ page }) => {
  await entrarAdmin(page);
  await page.getByRole("link", { name: "Contenido", exact: true }).first().click();
  await page.getByRole("button", { name: "Materias", exact: true }).click();
  await page.getByRole("button", { name: "Agregar" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel(/Código/).fill("EJ-999");
  await dlg.getByLabel(/Nombre/).fill("Materia nueva");
  await dlg.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("cell", { name: "Materia nueva" })).toBeVisible();
});

test("moderación: un material subido por el alumno aparece al admin y se aprueba", async ({ page }) => {
  await entrarAlumno(page);
  await page.getByRole("link", { name: "Materiales" }).first().click();
  await page.getByLabel("Título").fill("Resumen de límites");
  await page.getByLabel("Materia", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Archivo").setInputFiles({ name: "resumen.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await page.getByRole("button", { name: "Subir material" }).click();
  await expect(page.getByText("Resumen de límites")).toBeVisible();
  await cerrarSesion(page);
  await entrarAdmin(page);
  await page.getByRole("link", { name: "Moderación" }).first().click();
  await expect(page.getByText("Resumen de límites")).toBeVisible();
  await page.getByRole("button", { name: "Aprobar" }).first().click();
  await expect(page.getByText("Resumen de límites")).toHaveCount(0);
});

test("idioma: cambia a inglés", async ({ page }) => {
  await entrarAlumno(page);
  await page.getByLabel("Idioma").selectOption("en");
  await expect(page.getByRole("heading", { name: /Hi, Alex/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "My curriculum" }).first()).toBeVisible();
});

test("celular: menú lateral, sin desbordes horizontales y panel de materia como hoja inferior", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarAlumno(page);
  const sinDesborde = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await sinDesborde();
  await page.locator(".btn-menu").click();
  await expect(page.locator(".lateral")).toHaveClass(/abierto/);
  await page.locator(".lateral").getByRole("link", { name: "Mi malla" }).click();
  await expect(page.locator(".lateral")).not.toHaveClass(/abierto/);
  await sinDesborde();
  await expect(page.locator(".panel-materia")).toBeHidden();
  await page.locator(`button.materia[aria-label^="Cálculo Monovariable"]`).click();
  await expect(page.locator(".panel-materia")).toBeVisible();
  for (const ruta of ["/horario", "/materiales", "/resenas", "/ubicacion", "/plan", "/perfil"]) {
    await page.locator(".btn-menu").click();
    await page.locator(`.lateral a[href="${ruta}"]`).click();
    await expect(page).toHaveURL(new RegExp(ruta));
    await sinDesborde();
  }
});
