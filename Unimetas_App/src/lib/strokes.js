// Matemática de los trazos de "Tus Apuntes" (sin pantalla). Un trazo es:
//   { t: "p" (lapicero) | "h" (resaltador), c: "#hex", w: grosor, p: [x0, y0, x1, y1, ...] }
// Las coordenadas están en unidades lógicas: el cuaderno mide siempre NOTE_W de ancho.

export const NOTE_W = 600;
export const BAND_H = 800;
export const GRID = 30;

export const round1 = (n) => Math.round(n * 10) / 10;

/** Quita puntos casi iguales para que el JSON pese poco. */
export function simplify(points, minDist = 0.8) {
  if (points.length <= 4) return points.slice();
  const out = [points[0], points[1]];
  for (let i = 2; i < points.length - 2; i += 2) {
    if (Math.hypot(points[i] - out[out.length - 2], points[i + 1] - out[out.length - 1]) >= minDist) out.push(points[i], points[i + 1]);
  }
  out.push(points[points.length - 2], points[points.length - 1]);
  return out;
}

export function bounds(stroke) {
  const p = stroke.p;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    if (p[i] < minX) minX = p[i];
    if (p[i] > maxX) maxX = p[i];
    if (p[i + 1] < minY) minY = p[i + 1];
    if (p[i + 1] > maxY) maxY = p[i + 1];
  }
  const m = stroke.w / 2;
  return { minX: minX - m, minY: minY - m, maxX: maxX + m, maxY: maxY + m };
}

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** ¿El borrador (círculo de radio r en x,y) toca el trazo? */
export function hits(stroke, x, y, r) {
  const b = bounds(stroke);
  if (x < b.minX - r || x > b.maxX + r || y < b.minY - r || y > b.maxY + r) return false;
  const p = stroke.p;
  const reach = r + stroke.w / 2;
  if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= reach;
  for (let i = 0; i < p.length - 2; i += 2) {
    if (distSeg(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= reach) return true;
  }
  return false;
}

/** Contenido por defecto de un cuaderno nuevo. */
export const emptyNote = () => ({ v: 1, w: NOTE_W, h: BAND_H * 2, strokes: [] });

/** Valida y limpia lo que llega de la base (por si el JSON viene dañado). */
export function normalizeNote(raw) {
  const base = emptyNote();
  if (!raw || typeof raw !== "object") return base;
  const strokes = Array.isArray(raw.strokes)
    ? raw.strokes.filter((s) => s && (s.t === "p" || s.t === "h") && Array.isArray(s.p) && s.p.length >= 2 && s.p.length % 2 === 0 && typeof s.c === "string" && s.w > 0)
    : [];
  const maxY = strokes.reduce((m, s) => Math.max(m, bounds(s).maxY), 0);
  const h = Math.max(base.h, Math.ceil((Math.max(Number(raw.h) || 0, maxY + BAND_H) ) / BAND_H) * BAND_H);
  return { v: 1, w: NOTE_W, h, strokes };
}
