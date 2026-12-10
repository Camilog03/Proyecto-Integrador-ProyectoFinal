// Modo DEMO: la misma interfaz que supabase.js pero con datos ficticios guardados en este navegador.
// Sirve para mostrar y probar la app sin internet ni cuenta de Supabase. NO es seguridad real.
import { buildSeed } from "./seedData.js";
import { fail } from "../lib/i18n.js";
import { normalizeNote, emptyNote } from "../lib/strokes.js";
import { accessInfo, slugFile } from "../lib/domain.js";
import { credenciales } from "./demoCredentials.js";

const KEY = "unimetas-demo-v3"; // v3: malla real 3743, horario, tarjeta y sedes reales
const seed = buildSeed();
const DAY = 864e5;
const iso = (offsetDays = 0) => new Date(Date.now() + offsetDays * DAY).toISOString();
const clone = (x) => structuredClone(x);
const uuid = () => crypto.randomUUID();


const ADMIN_TABLES = ["academic_programs", "subjects", "curriculum_subjects", "subject_prerequisites", "professors", "professor_subjects", "campuses", "classrooms"];

function fresh() {
  const sid = "demo-student";
  const aid = "demo-admin";
  const subj = seed.subjects;
  const semestre = Object.fromEntries(seed.curriculum.map((c) => [c.subject_id, c.semester]));
  // Alex va en 4.º semestre: aprobó 1.º a 3.º y cursa 4.º
  const estado = (s) => (semestre[s.id] <= 3 ? "completed" : semestre[s.id] === 4 ? "in_progress" : "pending");
  const ps = seed.professor_subjects[0];
  return {
    users: [
      { id: sid, email: credenciales.student.email, password: credenciales.student.password, role: "student", profile: { id: sid, full_name: "Alex Rivera", program_id: seed.programs[0].id, semester: 4, language: "es", created_at: iso(-20) } },
      { id: aid, email: credenciales.admin.email, password: credenciales.admin.password, role: "admin", profile: { id: aid, full_name: "Administrador", program_id: null, semester: 1, language: "es", created_at: iso(-60) } },
    ],
    academic_programs: clone(seed.programs),
    subjects: clone(seed.subjects),
    curriculum_subjects: clone(seed.curriculum),
    subject_prerequisites: clone(seed.prerequisites),
    professors: clone(seed.professors),
    professor_subjects: clone(seed.professor_subjects),
    campuses: clone(seed.campuses),
    classrooms: clone(seed.classrooms),
    student_schedules: [],
    student_subjects: subj.map((s) => ({ user_id: sid, subject_id: s.id, status: estado(s) })).filter((r) => r.status !== "pending"),
    materials: [
      { id: uuid(), subject_id: subj[0].id, uploaded_by: "otro", title: "Taller de funciones resuelto", description: "Ejercicios del primer corte", category: "workshop", storage_path: "otro/demo-1.txt", file_type: "text/plain", file_size: 1200, status: "approved", created_at: iso(-9) },
      { id: uuid(), subject_id: subj[2].id, uploaded_by: "otro", title: "Parcial de Programación Imperativa", description: "Primer parcial, semestre anterior", category: "exam", storage_path: "otro/demo-2.txt", file_type: "text/plain", file_size: 900, status: "approved", created_at: iso(-5) },
    ],
    reviews: [
      { id: uuid(), professor_id: ps.professor_id, subject_id: ps.subject_id, user_id: "otro", rating: 5, comment: "Explica con calma y deja claro qué evalúa.", status: "approved", created_at: iso(-12) },
    ],
    notebooks: [],
    payments: [],
    activity_events: [3, 5, 2, 6, 4, 1, 0, 5, 7, 6, 4, 8, 5, 6].flatMap((n, i) => Array.from({ length: n }, (_, k) => ({ id: uuid(), user_id: `sint-${i}-${k}`, created_at: iso(i - 13) }))),
    extraUsers: 24,
    sessionUserId: null,
  };
}

let db;
const files = new Map(); // archivos subidos en esta pestaña (no se guardan al recargar)

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* datos dañados: se reinicia */
  }
  return fresh();
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw fail("storage_full", "El navegador no tiene más espacio para la demo.");
  }
}

// Si el alumno aún tiene días de plan, el pago nuevo se suma (igual que next_valid_until en SQL).
/** ¿Tiene un pago aprobado que sigue vigente? (igual que has_access() en Supabase) */
function planVigente(userId) {
  return db.payments.some((p) => p.user_id === userId && p.status === "approved" && p.valid_until && Date.parse(p.valid_until) > Date.now());
}
function nextValidUntil(uid) {
  const vigente = Math.max(Date.now(), ...db.payments.filter((p) => p.user_id === uid && p.status === "approved").map((p) => Date.parse(p.valid_until)));
  return new Date(vigente + 30 * DAY).toISOString();
}

const userOf = () => db.users.find((u) => u.id === db.sessionUserId) ?? null;
function need(role) {
  const u = userOf();
  if (!u) throw fail("no_session");
  if (role && u.role !== role) throw fail("forbidden");
  return u;
}
const publicUser = (u) => (u ? { id: u.id, email: u.email, role: u.role, profile: clone(u.profile) } : null);

const api = {
  isDemo: true,
  credenciales,

  async init() {
    db = load();
  },
  session: () => publicUser(userOf()),
  onAuthChange() {},

  async signUp({ email, password, full_name, program_id, semester }) {
    if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) throw fail("email_taken");
    const u = { id: uuid(), email, password, role: "student", profile: { id: "", full_name, program_id: program_id || null, semester: Number(semester) || 1, language: "es", created_at: iso() } };
    u.profile.id = u.id;
    db.users.push(u);
    db.sessionUserId = u.id;
    db.activity_events.push({ id: uuid(), user_id: u.id, created_at: iso() });
    save();
    return { needsConfirmation: false };
  },
  /** expect: "student" | "admin" → cada acceso solo admite su tipo de cuenta */
  async signIn(email, password, expect = "student") {
    const u = db.users.find((x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
    if (!u) throw fail("invalid_credentials");
    if (expect === "admin" && u.role !== "admin") throw fail("not_admin");
    if (expect === "student" && u.role === "admin") throw fail("use_admin_login");
    db.sessionUserId = u.id;
    if (u.role === "student") db.activity_events.push({ id: uuid(), user_id: u.id, created_at: iso() });
    save();
    return publicUser(u);
  },
  async signOut() {
    db.sessionUserId = null;
    save();
  },
  async sendReset() {},
  async setPassword(pw) {
    need().password = pw;
    save();
  },
  async updateProfile(patch) {
    const u = need("student");
    Object.assign(u.profile, patch);
    save();
    return publicUser(u);
  },

  // --- Catálogo y malla ---
  async programs() {
    return clone(db.academic_programs);
  },
  async subjectsList() {
    return clone(db.subjects);
  },
  async curriculum() {
    const u = need("student");
    const plan = db.curriculum_subjects.filter((c) => c.program_id === u.profile.program_id);
    return plan
      .map((c) => {
        const s = db.subjects.find((x) => x.id === c.subject_id);
        if (!s) return null;
        const st = db.student_subjects.find((r) => r.user_id === u.id && r.subject_id === s.id);
        return { ...clone(s), semester: c.semester, status: st?.status ?? "pending", prereqs: db.subject_prerequisites.filter((p) => p.subject_id === s.id).map((p) => p.prerequisite_id) };
      })
      .filter(Boolean);
  },
  async setStatuses(subject_ids, status) {
    for (const id of subject_ids) await api.setStatus(id, status);
  },
  async setStatus(subject_id, status) {
    const u = need("student");
    let row = db.student_subjects.find((r) => r.user_id === u.id && r.subject_id === subject_id);
    if (status === "pending") db.student_subjects = db.student_subjects.filter((r) => r !== row);
    else if (row) row.status = status;
    else db.student_subjects.push({ user_id: u.id, subject_id, status });
    save();
  },

  // --- Materiales ---
  async materials() {
    const u = need("student");
    return db.materials
      .filter((m) => m.status === "approved" || m.uploaded_by === u.id)
      .map((m) => ({ ...clone(m), subject_name: db.subjects.find((s) => s.id === m.subject_id)?.name ?? "", mine: m.uploaded_by === u.id }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async uploadMaterial({ file, title, subject_id, category, description }) {
    const u = need("student");
    const path = `${u.id}/${slugFile(file.name)}`;
    files.set(path, file);
    db.materials.push({ id: uuid(), subject_id, uploaded_by: u.id, title, description: description || null, category, storage_path: path, file_type: file.type, file_size: file.size, status: "pending", created_at: iso() });
    save();
  },
  async materialUrl(m) {
    const f = files.get(m.storage_path);
    return URL.createObjectURL(f ?? new Blob([`UniMetas · material de demostración\n${m.title}\n`], { type: "text/plain" }));
  },
  async deleteMaterial(id) {
    const u = need("student");
    db.materials = db.materials.filter((m) => !(m.id === id && m.uploaded_by === u.id));
    save();
  },

  // --- Reseñas ---
  async professors() {
    const u = need("student");
    return db.professors.map((p) => {
      const subs = db.professor_subjects.filter((x) => x.professor_id === p.id).map((x) => db.subjects.find((s) => s.id === x.subject_id)).filter(Boolean);
      const ratings = db.reviews.filter((r) => r.professor_id === p.id && r.status === "approved").map((r) => r.rating);
      return { ...clone(p), subjects: clone(subs), ratings, mine: db.reviews.filter((r) => r.professor_id === p.id && r.user_id === u.id).length };
    });
  },
  async reviews(professor_id) {
    const u = need("student");
    return db.reviews
      .filter((r) => r.professor_id === professor_id && (r.status === "approved" || r.user_id === u.id))
      .map((r) => ({ ...clone(r), subject_name: db.subjects.find((s) => s.id === r.subject_id)?.name ?? "", mine: r.user_id === u.id }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async saveReview({ professor_id, subject_id, rating, comment }) {
    const u = need("student");
    const prev = db.reviews.find((r) => r.professor_id === professor_id && r.subject_id === subject_id && r.user_id === u.id);
    if (prev) Object.assign(prev, { rating, comment, status: "pending" });
    else db.reviews.push({ id: uuid(), professor_id, subject_id, user_id: u.id, rating, comment, status: "pending", created_at: iso() });
    save();
  },

  // --- Horario (privado del alumno) y sedes ---
  async places() {
    need();
    return db.campuses.map((c) => ({ ...clone(c), classrooms: clone(db.classrooms.filter((r) => r.campus_id === c.id)) }));
  },
  async schedule() {
    const u = need("student");
    return clone(db.student_schedules.find((x) => x.user_id === u.id) ?? null);
  },
  async saveSchedule({ source_name, entries }) {
    const u = need("student");
    db.student_schedules = db.student_schedules.filter((x) => x.user_id !== u.id);
    db.student_schedules.push({ user_id: u.id, source_name: source_name ?? null, entries: clone(entries), updated_at: iso() });
    save();
  },
  async deleteSchedule() {
    const u = need("student");
    db.student_schedules = db.student_schedules.filter((x) => x.user_id !== u.id);
    save();
  },

  // --- Tus Apuntes ---
  async notebooks() {
    const u = need("student");
    return db.notebooks.filter((n) => n.user_id === u.id).map(({ id, name, created_at, updated_at }) => ({ id, name, created_at, updated_at }));
  },
  async createNotebook(name) {
    const u = need("student");
    if (accessInfo(db.payments.filter((p) => p.user_id === u.id)).status !== "active") throw fail("no_plan");
    const n = { id: uuid(), user_id: u.id, name, content: emptyNote(), created_at: iso(), updated_at: iso() };
    db.notebooks.push(n);
    save();
    return { id: n.id, name: n.name };
  },
  async renameNotebook(id, name) {
    const u = need("student");
    if (accessInfo(db.payments.filter((p) => p.user_id === u.id)).status !== "active") throw fail("no_plan");
    const n = db.notebooks.find((x) => x.id === id && x.user_id === u.id);
    if (n) Object.assign(n, { name, updated_at: iso() });
    save();
  },
  async deleteNotebook(id) {
    const u = need("student");
    db.notebooks = db.notebooks.filter((n) => !(n.id === id && n.user_id === u.id));
    save();
  },
  async loadNotebook(id) {
    const u = need("student");
    const n = db.notebooks.find((x) => x.id === id && x.user_id === u.id);
    if (!n) throw fail("not_found");
    return { id: n.id, name: n.name, content: normalizeNote(clone(n.content)) };
  },
  async saveNotebook(id, content) {
    const u = need("student");
    if (accessInfo(db.payments.filter((p) => p.user_id === u.id)).status !== "active") throw fail("no_plan");
    const n = db.notebooks.find((x) => x.id === id && x.user_id === u.id);
    if (!n) throw fail("not_found");
    n.content = content;
    n.updated_at = iso();
    save();
  },

  // --- Pago manual ---
  async payments() {
    const u = need("student");
    return clone(db.payments.filter((p) => p.user_id === u.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async submitPayment({ file, reference, amount }) {
    const u = need("student");
    if (planVigente(u.id)) throw fail("plan_active");
    if (db.payments.some((p) => p.user_id === u.id && p.status === "pending" && p.method === "breb")) throw fail("payment_pending");
    const path = `${u.id}/${slugFile(file.name)}`;
    files.set(path, file);
    db.payments.push({ id: uuid(), user_id: u.id, payer_name: u.profile.full_name, payer_email: u.email, amount_cop: amount || null, reference, method: "breb", receipt_path: path, provider_tx_id: null, status: "pending", note: null, created_at: iso(), reviewed_at: null, valid_until: null });
    save();
  },
  // Tarjeta: en la demo NO hay pasarela real. Se crea el intento y una ventana simulada decide el resultado.
  async startCardPayment(amount) {
    const u = need("student");
    if (planVigente(u.id)) throw fail("plan_active");
    if (db.payments.some((p) => p.user_id === u.id && p.status === "pending" && p.method === "breb")) throw fail("payment_pending");
    const reference = `UM-DEMO-${Date.now().toString(36).toUpperCase()}`;
    db.payments.push({ id: uuid(), user_id: u.id, payer_name: u.profile.full_name, payer_email: u.email, amount_cop: amount, reference, method: "card", receipt_path: null, provider_tx_id: null, status: "pending", note: null, created_at: iso(), reviewed_at: null, valid_until: null });
    save();
    return { demo: true, reference, amount };
  },
  async demoCardResult(reference, approved) {
    const u = need("student");
    const p = db.payments.find((x) => x.reference === reference && x.user_id === u.id && x.method === "card" && x.status === "pending");
    if (!p) throw fail("payment_reviewed");
    Object.assign(p, approved ? { status: "approved", note: "Pago simulado (demo)", reviewed_at: iso(), provider_tx_id: `demo-${uuid()}`, valid_until: nextValidUntil(u.id) } : { status: "rejected", note: "Pago simulado rechazado (demo)", reviewed_at: iso() });
    save();
  },

  // --- Administración (solo cuentas admin; nunca datos personales de alumnos) ---
  async adminMetrics() {
    need("admin");
    const students = db.users.filter((u) => u.role === "student");
    const dias = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() + (i - 13) * DAY).toISOString().slice(0, 10);
      return { day: d, count: db.activity_events.filter((e) => e.created_at.slice(0, 10) === d).length };
    });
    const activos = new Set(db.activity_events.filter((e) => Date.parse(e.created_at) > Date.now() - 30 * DAY).map((e) => e.user_id));
    return {
      users: students.length + db.extraUsers,
      new_7d: students.filter((u) => Date.parse(u.profile.created_at) > Date.now() - 7 * DAY).length + 5,
      active_30d: activos.size,
      logins_by_day: dias,
      premium_active: new Set(db.payments.filter((p) => p.status === "approved" && Date.parse(p.valid_until) > Date.now()).map((p) => p.user_id)).size,
      payments_pending: db.payments.filter((p) => p.status === "pending" && p.method === "breb").length,
      materials: db.materials.filter((m) => m.status === "approved").length,
      materials_pending: db.materials.filter((m) => m.status === "pending").length,
      reviews: db.reviews.filter((r) => r.status === "approved").length,
      reviews_pending: db.reviews.filter((r) => r.status === "pending").length,
      notebooks: db.notebooks.length,
    };
  },
  async adminList(table) {
    need("admin");
    if (!ADMIN_TABLES.includes(table)) throw fail("forbidden");
    return clone(db[table]);
  },
  async adminSave(table, row, pk = ["id"]) {
    need("admin");
    if (!ADMIN_TABLES.includes(table)) throw fail("forbidden");
    const existing = row[pk[0]] != null && db[table].find((r) => pk.every((k) => r[k] === row[k]));
    if (existing) Object.assign(existing, row);
    else {
      const nuevo = pk.length === 1 && pk[0] === "id" ? { id: uuid(), ...row } : { ...row };
      if (table === "subjects" && db.subjects.some((s) => s.code === nuevo.code)) throw fail("duplicate");
      if (pk.length > 1 && db[table].some((r) => pk.every((k) => r[k] === nuevo[k]))) throw fail("duplicate");
      db[table].push(nuevo);
    }
    save();
  },
  async adminDelete(table, match) {
    need("admin");
    if (!ADMIN_TABLES.includes(table)) throw fail("forbidden");
    db[table] = db[table].filter((r) => !Object.entries(match).every(([k, v]) => r[k] === v));
    if (table === "subjects") {
      const gone = (r) => !db.subjects.some((s) => s.id === r.subject_id);
      db.curriculum_subjects = db.curriculum_subjects.filter((r) => !gone(r));
      db.professor_subjects = db.professor_subjects.filter((r) => !gone(r));
      db.subject_prerequisites = db.subject_prerequisites.filter((r) => !gone(r) && db.subjects.some((s) => s.id === r.prerequisite_id));
    }
    save();
  },
  async adminPayments() {
    need("admin");
    return clone(db.payments).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async receiptUrl(path) {
    need("admin");
    const f = files.get(path);
    return f ? URL.createObjectURL(f) : URL.createObjectURL(new Blob(["Comprobante de demostración (el archivo real no se conserva al recargar la demo)."], { type: "text/plain" }));
  },
  async reviewPayment(pid, approve, note) {
    need("admin");
    const p = db.payments.find((x) => x.id === pid && x.status === "pending");
    if (!p) throw fail("payment_reviewed");
    Object.assign(p, { status: approve ? "approved" : "rejected", note: note || null, reviewed_at: iso(), valid_until: approve ? nextValidUntil(p.user_id) : null });
    save();
  },
  async moderationQueue() {
    need("admin");
    return {
      materials: db.materials.filter((m) => m.status === "pending").map((m) => ({ ...clone(m), subject_name: db.subjects.find((s) => s.id === m.subject_id)?.name ?? "" })),
      reviews: db.reviews.filter((r) => r.status === "pending").map((r) => ({ ...clone(r), professor_name: db.professors.find((p) => p.id === r.professor_id)?.full_name ?? "", subject_name: db.subjects.find((s) => s.id === r.subject_id)?.name ?? "" })),
    };
  },
  async moderate(kind, itemId, status) {
    need("admin");
    const row = db[kind]?.find((r) => r.id === itemId);
    if (row) row.status = status;
    save();
  },
  async resetDemo() {
    db = fresh();
    files.clear();
    save();
  },
};

export default api;
