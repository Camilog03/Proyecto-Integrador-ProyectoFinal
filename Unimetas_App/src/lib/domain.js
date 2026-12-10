// Reglas puras (sin pantalla ni red): se prueban con Vitest en tests/unit.

export const STATES = ["pending", "in_progress", "completed"];
export const MAX_MATERIAL = 10 * 1024 * 1024;
export const MAX_RECEIPT = 5 * 1024 * 1024;
export const MATERIAL_TYPES = ["application/pdf", "text/plain", "image/png", "image/jpeg"];
export const RECEIPT_TYPES = ["application/pdf", "image/png", "image/jpeg"];

/** Porcentaje de créditos aprobados. Plan vacío = 0. */
export function creditsProgress(subjects) {
  const total = subjects.reduce((n, s) => n + s.credits, 0);
  const sum = (estado) => subjects.filter((s) => s.status === estado).reduce((n, s) => n + s.credits, 0);
  const done = sum("completed");
  return { total, done, inProgress: sum("in_progress"), percent: total ? Math.round((100 * done) / total) : 0 };
}

/** Prerrequisitos de una materia que todavía NO están aprobados. */
export function missingPrereqs(subject, byId) {
  return (subject.prereqs ?? []).map((id) => byId[id]).filter((p) => p && p.status !== "completed");
}

/** Materias que dependen de esta (la tienen como prerrequisito). */
export function dependentsOf(id, subjects) {
  return subjects.filter((s) => (s.prereqs ?? []).includes(id));
}

export function indexById(subjects) {
  return Object.fromEntries(subjects.map((s) => [s.id, s]));
}

export function bySemester(subjects) {
  const map = new Map();
  for (const s of [...subjects].sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code))) {
    if (!map.has(s.semester)) map.set(s.semester, []);
    map.get(s.semester).push(s);
  }
  return [...map.entries()].map(([semester, items]) => ({ semester, items, ...creditsProgress(items) }));
}

/** ¿Se puede pasar la materia a este estado? Para cursar o aprobar hay que tener los prerrequisitos aprobados. */
export function canSetStatus(subject, status, byId) {
  if (status === "pending") return { ok: true, missing: [] };
  const missing = missingPrereqs(subject, byId);
  return { ok: missing.length === 0, missing };
}

/**
 * Cambio de estado en lote. Recorre las materias en orden de semestre y simula el resultado,
 * así "aprobar 1.º y 2.º semestre a la vez" funciona aunque 2.º dependa de 1.º.
 * Devuelve las que se pueden cambiar (`apply`), las omitidas por prerrequisitos (`skipped`)
 * y las que ya tenían ese estado (`unchanged`).
 */
export function planBatch(ids, status, subjects) {
  const sim = indexById(subjects.map((s) => ({ ...s })));
  const elegidas = [...new Set(ids)].map((id) => sim[id]).filter(Boolean).sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name));
  const apply = [], skipped = [], unchanged = [];
  // Para "pendiente" se procesa al revés (dependientes primero); no hay restricción.
  for (const m of status === "pending" ? elegidas.reverse() : elegidas) {
    if (m.status === status) { unchanged.push(m); continue; }
    const r = canSetStatus(m, status, sim);
    if (!r.ok) { skipped.push({ subject: m, missing: r.missing }); continue; }
    m.status = status;
    apply.push(m);
  }
  return { apply, skipped, unchanged };
}

/** Estado del plan a partir de los pagos propios: active | pending | none. */
export function accessInfo(payments, now = Date.now()) {
  const vigente = payments
    .filter((p) => p.status === "approved" && p.valid_until && Date.parse(p.valid_until) > now)
    .sort((a, b) => Date.parse(b.valid_until) - Date.parse(a.valid_until))[0];
  if (vigente) return { status: "active", validUntil: vigente.valid_until };
  // Solo un comprobante Bre-B cuenta como "en revisión"; un intento con tarjeta abandonado no.
  if (payments.some((p) => p.status === "pending" && (p.method ?? "breb") === "breb")) return { status: "pending", validUntil: null };
  return { status: "none", validUntil: null };
}

export function validFile(file, tipos, max) {
  if (!file || !file.size) return "empty";
  if (file.size > max) return "size";
  if (!tipos.includes(file.type)) return "type";
  return null;
}

export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
export const validPassword = (v) => String(v).length >= 8;

export function average(ratings) {
  return ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : 0;
}

export function formatCOP(n) {
  return n == null || n === "" || Number.isNaN(Number(n))
    ? ""
    : new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(n));
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export function slugFile(name) {
  const ext = (name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
  return `${crypto.randomUUID()}.${ext}`;
}
