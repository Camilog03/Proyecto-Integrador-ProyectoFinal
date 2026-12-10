// Lectura del horario de clases que entrega la universidad (Excel .xlsx exportado de AcademiApp).
// Sin librerías: un .xlsx es un ZIP con XML adentro. Se descomprime con DecompressionStream del navegador.

const sinTildes = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");
export const clave = (s) => sinTildes(s).toLowerCase().replace(/\s+/g, " ").trim();
const limpiar = (s) => String(s ?? "").replace(/[ \t]/g, " ").replace(/\s+/g, " ").trim();

// ---------- ZIP ----------
async function inflar(datos, metodo) {
  if (metodo === 0) return datos;
  if (metodo !== 8) throw new Error("zip_method");
  const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/** Devuelve { nombre: Uint8Array } solo para los archivos pedidos (o todos si no se pide ninguno). */
export async function leerZip(buffer, filtro = () => true) {
  const u8 = new Uint8Array(buffer);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  // Fin del directorio central: firma 0x06054b50 cerca del final.
  let fin = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("not_zip");
  const total = dv.getUint16(fin + 10, true);
  let p = dv.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  const salida = {};
  for (let n = 0; n < total; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("not_zip");
    const metodo = dv.getUint16(p + 10, true);
    const comprimido = dv.getUint32(p + 20, true);
    const largoNombre = dv.getUint16(p + 28, true);
    const largoExtra = dv.getUint16(p + 30, true);
    const largoComent = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nombre = dec.decode(u8.subarray(p + 46, p + 46 + largoNombre));
    p += 46 + largoNombre + largoExtra + largoComent;
    if (!filtro(nombre)) continue;
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    salida[nombre] = await inflar(u8.subarray(inicio, inicio + comprimido), metodo);
  }
  return salida;
}

// ---------- XLSX ----------
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m));
const textos = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => desescapar(m[1])).join("");
const columna = (ref) => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Lee la primera hoja de un .xlsx y devuelve una matriz de textos. */
export async function leerXlsx(buffer) {
  const arch = await leerZip(buffer, (n) => n === "xl/sharedStrings.xml" || n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const dec = new TextDecoder();
  const txt = (n) => (arch[n] ? dec.decode(arch[n]) : "");
  const compartidos = [...txt("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1]));

  // Primera hoja según workbook.xml (si no, sheet1.xml)
  let hoja = "xl/worksheets/sheet1.xml";
  const rid = txt("xl/workbook.xml").match(/<sheet\b[^>]*r:id="([^"]+)"/)?.[1];
  const destino = rid && txt("xl/_rels/workbook.xml.rels").match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`))?.[1];
  if (destino) hoja = "xl/" + destino.replace(/^\/?xl\//, "").replace(/^\//, "");
  const xml = txt(hoja) || txt(Object.keys(arch).find((n) => n.startsWith("xl/worksheets/")) ?? "");
  if (!xml) throw new Error("no_sheet");

  const filas = [];
  for (const fila of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const celdas = [];
    for (const c of fila[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const tipo = attrs.match(/\bt="(\w+)"/)?.[1];
      const cuerpo = c[2] ?? "";
      const v = cuerpo.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let valor = "";
      if (tipo === "s") valor = compartidos[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textos(cuerpo);
      else if (v != null) valor = desescapar(v);
      celdas[ref ? columna(ref) : celdas.length] = valor;
    }
    filas.push(Array.from(celdas, (x) => x ?? ""));
  }
  return filas;
}

// ---------- Horario ----------
const DIAS = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };

/** "14:00:00", "7:00", "2:00 p. m." o una fracción de día de Excel (0.5833) → "HH:MM" */
export function hora(v) {
  const s = clave(v);
  if (!s) return null;
  if (/^\d*\.?\d+$/.test(s) && Number(s) < 1) {
    const min = Math.round(Number(s) * 1440);
    return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  }
  const m = s.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?$/);
  if (!m) return null;
  let hh = Number(m[1]);
  if (m[3]?.startsWith("p") && hh < 12) hh += 12;
  if (m[3]?.startsWith("a") && hh === 12) hh = 0;
  return hh < 24 && Number(m[2]) < 60 ? `${String(hh).padStart(2, "0")}:${m[2]}` : null;
}
export const minutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// Nombres en MAYÚSCULAS → "Tipo Título" (respeta palabras cortas en español)
const MENORES = new Set(["de", "del", "la", "las", "los", "y", "e", "en", "a", "para", "por", "con", "el"]);
export function nombrePropio(s) {
  const t = limpiar(s);
  if (t !== t.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]/.test(t)) return t;
  return t
    .toLowerCase()
    .split(" ")
    .map((w, i) => (/^[ivx]+$/.test(w) && i > 0 ? w.toUpperCase() : i > 0 && MENORES.has(w) ? w : w.replace(/^\p{L}/u, (c) => c.toUpperCase())))
    .join(" ");
}
const salonBonito = (s) =>
  limpiar(s)
    .replace(/^sal[oó]n\b/i, "Salón")
    .split(" ")
    .map((w, i) => (i > 0 && MENORES.has(w.toLowerCase()) ? w.toLowerCase() : w.replace(/^\p{L}/u, (c) => c.toUpperCase())))
    .join(" ");

// Encabezados aceptados (sin tildes, minúsculas) → campo
const COLUMNAS = {
  semester: ["semestre"],
  code: ["asignatura", "codigo asignatura", "codigo de la asignatura", "codigo"],
  name: ["nombre de la asignatura", "nombre asignatura", "nombre"],
  professor: ["profesor", "docente"],
  group: ["grupo"],
  day: ["dia"],
  building: ["edificio", "sede"],
  room: ["espacio", "salon", "aula"],
  start: ["entrada", "hora inicio", "inicio"],
  end: ["salida", "hora fin", "fin"],
};

/**
 * Convierte las filas del Excel en sesiones de clase.
 * Devuelve { entries, skipped } o lanza Error("no_header") si no reconoce el formato.
 */
export function parseSchedule(filas) {
  const idx = filas.findIndex((f) => {
    const k = f.map(clave);
    return k.includes("dia") && (k.includes("asignatura") || k.includes("nombre de la asignatura")) && (k.includes("entrada") || k.includes("hora inicio"));
  });
  if (idx < 0) throw new Error("no_header");
  const cab = filas[idx].map(clave);
  const col = {};
  for (const [campo, nombres] of Object.entries(COLUMNAS)) {
    const i = nombres.map((n) => cab.indexOf(n)).find((i) => i >= 0);
    if (i !== undefined) col[campo] = i;
  }
  // "Asignatura" es el código cuando también existe "Nombre de la asignatura"
  if (col.code === col.name) delete col.code;

  const entries = [];
  let skipped = 0;
  for (const f of filas.slice(idx + 1)) {
    const get = (c) => (col[c] === undefined ? "" : limpiar(f[col[c]]));
    if (!get("day") && !get("start") && !get("end")) continue; // filas vacías o pie del informe
    const day = DIAS[clave(get("day"))];
    const start = hora(get("start"));
    const end = hora(get("end"));
    const name = nombrePropio(get("name") || get("code"));
    if (!day || !start || !end || !name || minutos(end) <= minutos(start)) {
      skipped++;
      continue;
    }
    entries.push({
      code: get("code").toUpperCase(),
      name,
      professor: nombrePropio(get("professor")),
      group: get("group"),
      semester: Number(get("semester")) || null,
      day,
      building: nombrePropio(get("building")),
      room: salonBonito(get("room")),
      start,
      end,
    });
  }
  entries.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  return { entries, skipped };
}

/** Agrupa sesiones en cursos (asignatura + grupo) para que el alumno elija los suyos. */
export function cursos(entries) {
  const mapa = new Map();
  for (const e of entries) {
    const k = `${e.code || e.name}|${e.group}`;
    if (!mapa.has(k)) mapa.set(k, { key: k, code: e.code, name: e.name, group: e.group, professor: e.professor, semester: e.semester, sessions: [] });
    mapa.get(k).sessions.push(e);
  }
  return [...mapa.values()].sort((a, b) => (a.semester ?? 99) - (b.semester ?? 99) || a.name.localeCompare(b.name) || a.group.localeCompare(b.group));
}

/** Pares de sesiones que se cruzan en el mismo día. */
export function cruces(entries) {
  const out = [];
  for (let i = 0; i < entries.length; i++)
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      if (a.day === b.day && minutos(a.start) < minutos(b.end) && minutos(b.start) < minutos(a.end)) out.push([a, b]);
    }
  return out;
}

/** Busca la sede y el salón registrados por el administrador que corresponden a una clase. */
export function ubicar(entry, sedes) {
  const nb = clave(entry.building).replace(/^sede /, "");
  const sede = sedes.find((s) => clave(s.name).replace(/^sede /, "") === nb) ?? sedes.find((s) => nb && clave(s.name).includes(nb));
  if (!sede) return { sede: null, salon: null };
  const nr = clave(entry.room).replace(/^salon /, "salón ");
  const salon = (sede.classrooms ?? []).find((r) => clave(r.room_code) === clave(entry.room) || clave(r.room_code) === nr) ?? null;
  return { sede, salon };
}
