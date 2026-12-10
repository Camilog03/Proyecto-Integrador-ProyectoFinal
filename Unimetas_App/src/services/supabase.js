// Modo REAL: habla con Supabase (Auth + Postgres + Storage) desde el navegador.
// Solo se usa la clave PÚBLICA. La seguridad real está en las reglas RLS de supabase/migrations/.
import { createClient } from "@supabase/supabase-js";
import { fail } from "../lib/i18n.js";
import { normalizeNote } from "../lib/strokes.js";
import { slugFile } from "../lib/domain.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw fail("no_config", "Configura VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en .env.local");

const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
let current = null; // { id, email, role, profile }

/** Convierte un error de Supabase en un error con código que la pantalla sabe traducir. */
function mapError(error) {
  const msg = error?.message ?? "";
  if (/invalid login credentials/i.test(msg)) return fail("invalid_credentials");
  if (/email not confirmed/i.test(msg)) return fail("email_unconfirmed");
  if (/already registered/i.test(msg)) return fail("email_taken");
  if (/payments_one_pending/.test(msg)) return fail("payment_pending");
  if (error?.code === "23505") return fail("duplicate");
  if (error?.code === "42501" || /row-level security|permission denied|Administrator required/i.test(msg)) return fail("forbidden");
  // Errores frecuentes de Supabase Auth en un proyecto nuevo
  if (/rate limit|too many requests/i.test(msg) || error?.status === 429) return fail("rate_limit", msg);
  if (/sending (confirmation|recovery|magic link)? ?email|smtp|not authorized/i.test(msg)) return fail("email_send", msg);
  if (/database error saving new user/i.test(msg)) return fail("signup_db", msg);
  if (/signups? not allowed|signup is disabled/i.test(msg)) return fail("signup_disabled", msg);
  if (/password should|weak password/i.test(msg)) return fail("weak_password", msg);
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return fail("network", msg);
  // Desconocido: se muestra el mensaje real para poder diagnosticarlo
  return fail("unknown", msg || undefined);
}
/** { id: nombre } de una tabla del catálogo, para los ids dados. */
async function nombresDe(tabla, campo, ids) {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return {};
  const filas = ok(await sb.from(tabla).select(`id,${campo}`).in("id", unicos));
  return Object.fromEntries(filas.map((f) => [f.id, f[campo]]));
}
function ok(res) {
  if (res.error) throw mapError(res.error);
  return res.data;
}
const uid = () => {
  if (!current) throw fail("no_session");
  return current.id;
};

async function hydrate(user) {
  const [p, r] = await Promise.all([sb.from("profiles").select("*").eq("id", user.id).maybeSingle(), sb.from("user_roles").select("role").eq("user_id", user.id).maybeSingle()]);
  const profile = ok(p);
  const role = ok(r)?.role ?? "student";
  if (!profile) throw fail("no_profile");
  current = { id: user.id, email: user.email, role, profile };
  return current;
}

const api = {
  isDemo: false,

  async init() {
    const { data } = await sb.auth.getSession();
    if (data.session) {
      try {
        await hydrate(data.session.user);
      } catch {
        current = null;
      }
    }
  },
  session: () => (current ? { ...current, profile: { ...current.profile } } : null),
  onAuthChange(cb) {
    sb.auth.onAuthStateChange((event) => {
      // No se llama a Supabase dentro de este callback (puede bloquearse): se difiere.
      setTimeout(async () => {
        if (event === "PASSWORD_RECOVERY") {
          const { data } = await sb.auth.getSession();
          if (data.session) await hydrate(data.session.user).catch(() => {});
          cb("recovery");
        } else if (event === "SIGNED_OUT") {
          current = null;
          cb("signed_out");
        }
      }, 0);
    });
  },

  async signUp({ email, password, full_name, program_id, semester }) {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${location.origin}/login`, data: { full_name, program_id: program_id || null, semester: Number(semester) || 1 } },
    });
    if (error) throw mapError(error);
    if (data.user && data.user.identities?.length === 0) throw fail("email_taken");
    if (data.session) {
      await hydrate(data.user);
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
  },
  async signIn(email, password, expect = "student") {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw mapError(error);
    const u = await hydrate(data.user);
    const wrong = (expect === "admin" && u.role !== "admin" && "not_admin") || (expect === "student" && u.role === "admin" && "use_admin_login");
    if (wrong) {
      await sb.auth.signOut();
      current = null;
      throw fail(wrong);
    }
    if (u.role === "student") await sb.from("activity_events").insert({ user_id: u.id });
    return u;
  },
  async signOut() {
    await sb.auth.signOut();
    current = null;
  },
  async sendReset(email) {
    ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/nueva-clave` }));
  },
  async setPassword(pw) {
    ok(await sb.auth.updateUser({ password: pw }));
  },
  async updateProfile(patch) {
    const data = ok(await sb.from("profiles").update(patch).eq("id", uid()).select().single());
    current.profile = data;
    return api.session();
  },

  // --- Catálogo y malla ---
  async programs() {
    return ok(await sb.from("academic_programs").select("id,code,name,campus").order("name"));
  },
  async subjectsList() {
    return ok(await sb.from("subjects").select("*").order("code"));
  },
  async curriculum() {
    const pid = current?.profile.program_id;
    if (!pid) return [];
    const [cur, subs, pre, st] = await Promise.all([
      sb.from("curriculum_subjects").select("subject_id,semester").eq("program_id", pid),
      sb.from("subjects").select("id,code,name,credits,description"),
      sb.from("subject_prerequisites").select("subject_id,prerequisite_id"),
      sb.from("student_subjects").select("subject_id,status").eq("user_id", uid()),
    ]);
    const byId = Object.fromEntries(ok(subs).map((s) => [s.id, s]));
    const estado = Object.fromEntries(ok(st).map((r) => [r.subject_id, r.status]));
    const prereqs = ok(pre);
    return ok(cur)
      .filter((c) => byId[c.subject_id])
      .map((c) => ({ ...byId[c.subject_id], semester: c.semester, status: estado[c.subject_id] ?? "pending", prereqs: prereqs.filter((p) => p.subject_id === c.subject_id).map((p) => p.prerequisite_id) }));
  },
  async setStatuses(subject_ids, status) {
    if (!subject_ids.length) return;
    if (status === "pending") ok(await sb.from("student_subjects").delete().eq("user_id", uid()).in("subject_id", subject_ids));
    else ok(await sb.from("student_subjects").upsert(subject_ids.map((subject_id) => ({ user_id: uid(), subject_id, status })), { onConflict: "user_id,subject_id" }));
  },
  async setStatus(subject_id, status) {
    if (status === "pending") ok(await sb.from("student_subjects").delete().eq("user_id", uid()).eq("subject_id", subject_id));
    else ok(await sb.from("student_subjects").upsert({ user_id: uid(), subject_id, status }, { onConflict: "user_id,subject_id" }));
  },

  // --- Materiales ---
  async materials() {
    const rows = ok(await sb.from("materials").select("*, subjects(name)").order("created_at", { ascending: false }));
    return rows.map(({ subjects, ...m }) => ({ ...m, subject_name: subjects?.name ?? "", mine: m.uploaded_by === uid() }));
  },
  async uploadMaterial({ file, title, subject_id, category, description }) {
    const path = `${uid()}/${slugFile(file.name)}`;
    ok(await sb.storage.from("materials").upload(path, file, { contentType: file.type }));
    try {
      ok(await sb.from("materials").insert({ subject_id, uploaded_by: uid(), title, description: description || null, category, storage_path: path, file_type: file.type, file_size: file.size }));
    } catch (e) {
      await sb.storage.from("materials").remove([path]);
      throw e;
    }
  },
  async materialUrl(m) {
    return ok(await sb.storage.from("materials").createSignedUrl(m.storage_path, 60, { download: true })).signedUrl;
  },
  async deleteMaterial(id) {
    const row = ok(await sb.from("materials").select("storage_path").eq("id", id).maybeSingle());
    ok(await sb.from("materials").delete().eq("id", id));
    if (row) await sb.storage.from("materials").remove([row.storage_path]);
  },

  // --- Reseñas ---
  async professors() {
    const [p, r] = await Promise.all([
      sb.from("professors").select("*, professor_subjects(subjects(id,name,code))").order("full_name"),
      sb.from("reviews").select("professor_id,rating,status,user_id"),
    ]);
    const revs = ok(r);
    return ok(p).map(({ professor_subjects, ...prof }) => ({
      ...prof,
      subjects: professor_subjects.map((x) => x.subjects).filter(Boolean),
      ratings: revs.filter((x) => x.professor_id === prof.id && x.status === "approved").map((x) => x.rating),
      mine: revs.filter((x) => x.professor_id === prof.id && x.user_id === current?.id).length,
    }));
  },
  async reviews(professor_id) {
    // reviews solo tiene FK compuesta a professor_subjects: los nombres se buscan aparte.
    const rows = ok(await sb.from("reviews").select("*").eq("professor_id", professor_id).order("created_at", { ascending: false }));
    const nombres = await nombresDe("subjects", "name", rows.map((r) => r.subject_id));
    return rows.map((r) => ({ ...r, subject_name: nombres[r.subject_id] ?? "", mine: r.user_id === uid() }));
  },
  async saveReview({ professor_id, subject_id, rating, comment }) {
    const prev = ok(await sb.from("reviews").select("id").eq("professor_id", professor_id).eq("subject_id", subject_id).eq("user_id", uid()).maybeSingle());
    if (prev) ok(await sb.from("reviews").update({ rating, comment }).eq("id", prev.id));
    else ok(await sb.from("reviews").insert({ professor_id, subject_id, user_id: uid(), rating, comment }));
  },

  // --- Horario (privado del alumno) y sedes ---
  async places() {
    return ok(await sb.from("campuses").select("*, classrooms(*)").order("name"));
  },
  async schedule() {
    return ok(await sb.from("student_schedules").select("source_name, entries, updated_at").eq("user_id", uid()).maybeSingle());
  },
  async saveSchedule({ source_name, entries }) {
    // Sin upsert: PostgREST reescribiría user_id en el UPDATE y ese permiso no existe (a propósito).
    const datos = { source_name: source_name ?? null, entries };
    const actualizados = ok(await sb.from("student_schedules").update(datos).eq("user_id", uid()).select("user_id"));
    if (!actualizados.length) ok(await sb.from("student_schedules").insert({ user_id: uid(), ...datos }));
  },
  async deleteSchedule() {
    ok(await sb.from("student_schedules").delete().eq("user_id", uid()));
  },

  // --- Tus Apuntes ---
  async notebooks() {
    return ok(await sb.from("notebooks").select("id,name,created_at,updated_at").order("updated_at", { ascending: false }));
  },
  async createNotebook(name) {
    try {
      return ok(await sb.from("notebooks").insert({ user_id: uid(), name }).select("id,name").single());
    } catch (e) {
      throw e.code === "forbidden" ? fail("no_plan") : e;
    }
  },
  async renameNotebook(id, name) {
    const rows = ok(await sb.from("notebooks").update({ name }).eq("id", id).select("id"));
    if (!rows.length) throw fail("no_plan");
  },
  async deleteNotebook(id) {
    ok(await sb.from("notebooks").delete().eq("id", id));
  },
  async loadNotebook(id) {
    const n = ok(await sb.from("notebooks").select("id,name,content").eq("id", id).maybeSingle());
    if (!n) throw fail("not_found");
    return { id: n.id, name: n.name, content: normalizeNote(n.content) };
  },
  async saveNotebook(id, content) {
    // Con RLS, si ya no hay plan activo la actualización no falla: simplemente no cambia filas.
    const rows = ok(await sb.from("notebooks").update({ content }).eq("id", id).select("id"));
    if (!rows.length) throw fail("no_plan");
  },

  // --- Pago manual ---
  async payments() {
    return ok(await sb.from("payments").select("*").eq("user_id", uid()).order("created_at", { ascending: false }));
  },
  async submitPayment({ file, reference, amount }) {
    // La base de datos también lo impide; esto evita subir un comprobante que no se podrá registrar.
    if (ok(await sb.rpc("has_access"))) throw fail("plan_active");
    const path = `${uid()}/${slugFile(file.name)}`;
    ok(await sb.storage.from("receipts").upload(path, file, { contentType: file.type }));
    try {
      ok(await sb.from("payments").insert({ payer_name: current.profile.full_name, amount_cop: amount || null, reference, receipt_path: path }));
    } catch (e) {
      await sb.storage.from("receipts").remove([path]);
      throw e;
    }
  },

  // --- Administración ---
  async adminMetrics() {
    return ok(await sb.rpc("admin_metrics"));
  },
  async adminList(table) {
    return ok(await sb.from(table).select("*"));
  },
  async adminSave(table, row, pk = ["id"]) {
    if (pk.length === 1 && row[pk[0]]) {
      const { [pk[0]]: key, ...rest } = row;
      ok(await sb.from(table).update(rest).eq(pk[0], key));
    } else {
      const limpio = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined && v !== ""));
      ok(await sb.from(table).insert(limpio));
    }
  },
  async adminDelete(table, match) {
    let q = sb.from(table).delete();
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
    ok(await q);
  },
  // Tarjeta (Wompi): la Edge Function crea el pago con el precio del servidor y firma la transacción.
  // El navegador nunca ve la llave de integridad ni decide el valor ni el resultado.
  async startCardPayment() {
    const { data, error } = await sb.functions.invoke("wompi-checkout", { body: { redirect_url: `${location.origin}/plan` } });
    if (error) {
      // La función responde 409 con { error: "plan_active" | "payment_pending" }
      const codigo = await error.context?.json?.().then((b) => b?.error).catch(() => null);
      if (codigo === "plan_active" || codigo === "payment_pending") throw fail(codigo);
      throw fail("card_unavailable", error.message);
    }
    return data; // { checkout_url, params }
  },

  async adminPayments() {
    return ok(await sb.from("payments").select("*").order("created_at", { ascending: false }));
  },
  async receiptUrl(path) {
    return ok(await sb.storage.from("receipts").createSignedUrl(path, 60)).signedUrl;
  },
  async reviewPayment(id, approve, note) {
    ok(await sb.rpc("review_payment", { p_id: id, p_approve: approve, p_note: note || null }));
  },
  async moderationQueue() {
    const [m, r] = await Promise.all([
      sb.from("materials").select("*, subjects(name)").eq("status", "pending"),
      sb.from("reviews").select("*").eq("status", "pending"),
    ]);
    const revs = ok(r);
    const [materias, docentes] = await Promise.all([
      nombresDe("subjects", "name", revs.map((x) => x.subject_id)),
      nombresDe("professors", "full_name", revs.map((x) => x.professor_id)),
    ]);
    return {
      materials: ok(m).map(({ subjects, ...x }) => ({ ...x, subject_name: subjects?.name ?? "" })),
      reviews: revs.map((x) => ({ ...x, subject_name: materias[x.subject_id] ?? "", professor_name: docentes[x.professor_id] ?? "" })),
    };
  },
  async moderate(kind, id, status) {
    ok(await sb.rpc("moderate_item", { p_kind: kind, p_id: id, p_status: status }));
  },
};

export default api;
