// Prueba la migración REAL en una base PostgreSQL en memoria (PGlite).
// Los esquemas "auth" y "storage" de Supabase se imitan con lo mínimo necesario.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { seedSql, buildSeed } from "../../src/services/seedData.js";

const U1 = "10000000-0000-4000-8000-000000000001";
const U2 = "10000000-0000-4000-8000-000000000002";
const ADMIN = "10000000-0000-4000-8000-000000000003";
const PROGRAMA = buildSeed().programs[0].id;
const MATERIA = buildSeed().subjects[0].id;

let db;

async function como(uid, rol = "authenticated") {
  await db.exec("reset role");
  const claims = JSON.stringify({ sub: uid ?? "", email: uid ? `${uid.slice(-1)}@demo.test` : "" });
  await db.query("select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)", [uid ?? "", claims]);
  await db.exec(`set role ${rol}`);
}
async function rows(sql, params) {
  return (await db.query(sql, params)).rows;
}
async function falla(sql, params) {
  try {
    await db.query(sql, params);
  } catch (e) {
    return String(e.message);
  }
  return null;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth, storage to anon, authenticated;
    grant select, insert, delete on storage.objects to authenticated;
  `);
  // Todas las migraciones, en orden (igual que `supabase db push`)
  for (const f of readdirSync("supabase/migrations").filter((x) => x.endsWith(".sql")).sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  await db.exec(seedSql());
  const meta = (n, extra = {}) => JSON.stringify({ full_name: n, program_id: PROGRAMA, semester: 3, ...extra });
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1,'u1@demo.test',$2),($3,'u2@demo.test',$4),($5,'admin@demo.test',$6)", [
    U1, meta("Ana"), U2, meta("Beto", { role: "admin" }), ADMIN, meta("Admin"),
  ]);
  await db.query("update user_roles set role = 'admin' where user_id = $1", [ADMIN]);
});

afterAll(async () => {
  await db.close();
});

describe("registro y roles", () => {
  it("crea perfil y rol student, e ignora un 'role: admin' enviado en el formulario", async () => {
    const r = await rows("select user_id, role from user_roles where user_id in ($1,$2) order by user_id", [U1, U2]);
    expect(r.map((x) => x.role)).toEqual(["student", "student"]);
    expect((await rows("select semester, program_id from profiles where id = $1", [U1]))[0]).toEqual({ semester: 3, program_id: PROGRAMA });
  });

  it("un alumno no puede cambiar su rol ni leer perfiles ajenos", async () => {
    await como(U1);
    expect(await falla("update user_roles set role = 'admin' where user_id = $1", [U1])).toMatch(/permission denied/);
    expect((await rows("select id from profiles")).map((p) => p.id)).toEqual([U1]);
    expect(await rows("update profiles set semester = 9 where id = $1 returning id", [U2])).toEqual([]);
    expect((await rows("update profiles set semester = 4 where id = $1 returning semester", [U1]))[0].semester).toBe(4);
  });

  it("el anónimo lee programas pero no perfiles", async () => {
    await como(null, "anon");
    expect((await rows("select id from academic_programs")).length).toBe(1);
    expect(await falla("select * from profiles")).toMatch(/permission denied/);
  });
});

describe("malla y avance", () => {
  it("cada alumno solo ve y escribe su propio avance", async () => {
    await como(U1);
    await db.query("insert into student_subjects (user_id, subject_id, status) values ($1,$2,'completed')", [U1, MATERIA]);
    expect(await falla("insert into student_subjects (user_id, subject_id, status) values ($1,$2,'completed')", [U2, MATERIA])).toMatch(/row-level security/);
    await como(U2);
    expect(await rows("select * from student_subjects")).toEqual([]);
  });

  it("el catálogo lo escribe solo el administrador", async () => {
    await como(U1);
    expect(await falla("insert into subjects (code, name, credits) values ('X','Y',3)")).toMatch(/row-level security/);
    await como(ADMIN);
    await db.query("insert into subjects (code, name, credits) values ('ADM-1','Creada por admin',3)");
    await como(U1);
    expect((await rows("select 1 from subjects where code = 'ADM-1'")).length).toBe(1);
  });
});

describe("pago y Tus Apuntes", () => {
  let pagoId;
  it("sin pago aprobado no se pueden crear cuadernos", async () => {
    await como(U1);
    expect(await rows("select has_access() as a")).toEqual([{ a: false }]);
    expect(await falla("insert into notebooks (user_id, name) values ($1, 'Cálculo')", [U1])).toMatch(/row-level security/);
  });

  it("el alumno crea un pago pendiente propio, pero no con la carpeta de otro ni aprobado", async () => {
    await como(U1);
    expect(await falla("insert into payments (payer_name, reference, receipt_path) values ('Ana','REF1',$1)", [`${U2}/x.png`])).toMatch(/row-level security/);
    expect(await falla("insert into payments (payer_name, reference, receipt_path, status) values ('Ana','REF1',$1,'approved')", [`${U1}/x.png`])).toMatch(/permission denied/);
    const r = await rows("insert into payments (payer_name, reference, receipt_path) values ('Ana','REF1',$1) returning id, status, payer_email", [`${U1}/x.png`]);
    pagoId = r[0].id;
    expect(r[0].status).toBe("pending");
    expect(r[0].payer_email).toBe("1@demo.test");
    expect(await falla("insert into payments (payer_name, reference, receipt_path) values ('Ana','REF2',$1)", [`${U1}/y.png`])).toMatch(/duplicate key/);
  });

  it("el alumno no puede aprobarse a sí mismo", async () => {
    await como(U1);
    expect(await falla("update payments set status = 'approved' where id = $1", [pagoId])).toMatch(/permission denied/);
    expect(await falla("select review_payment($1, true)", [pagoId])).toMatch(/Administrator required/);
  });

  it("el administrador aprueba y el alumno obtiene acceso (30 días)", async () => {
    await como(ADMIN);
    expect((await rows("select id from payments")).length).toBe(1);
    await db.query("select review_payment($1, true, 'ok')", [pagoId]);
    await como(U1);
    expect(await rows("select has_access() as a")).toEqual([{ a: true }]);
    await db.query("insert into notebooks (user_id, name) values ($1, 'Cálculo')", [U1]);
    expect((await rows("select name from notebooks")).length).toBe(1);
  });

  it("los cuadernos son privados: ni otro alumno ni el administrador los ven", async () => {
    await como(U2);
    expect(await rows("select * from notebooks")).toEqual([]);
    await como(ADMIN);
    expect(await rows("select * from notebooks")).toEqual([]);
    expect((await rows("select id from profiles")).map((p) => p.id)).toEqual([ADMIN]); // solo el suyo
    expect(await rows("select * from student_subjects")).toEqual([]);
  });

  it("el alumno puede guardar trazos y renombrar su cuaderno", async () => {
    await como(U1);
    const content = JSON.stringify({ v: 1, w: 600, h: 1600, strokes: [{ t: "p", c: "#192A51", w: 2, p: [1, 2, 3, 4] }] });
    expect((await rows("update notebooks set name = 'Cálculo II', content = $1 where user_id = $2 returning name", [content, U1]))[0].name).toBe("Cálculo II");
  });
});

describe("materiales y reseñas (moderación)", () => {
  let materialId;
  it("un material nuevo queda pendiente y solo lo ve su dueño y el admin", async () => {
    await como(U1);
    expect(await falla("insert into materials (subject_id, uploaded_by, title, storage_path, file_type, file_size, status) values ($1,$2,'T',$3,'text/plain',5,'approved')", [MATERIA, U1, `${U1}/a`])).toMatch(/permission denied/);
    const r = await rows("insert into materials (subject_id, uploaded_by, title, storage_path, file_type, file_size) values ($1,$2,'Guía',$3,'text/plain',5) returning id, status", [MATERIA, U1, `${U1}/a`]);
    materialId = r[0].id;
    expect(r[0].status).toBe("pending");
    await como(U2);
    expect(await rows("select * from materials")).toEqual([]);
    await como(ADMIN);
    expect((await rows("select * from materials")).length).toBe(1);
  });

  it("al aprobarlo, los demás lo ven; un alumno no puede moderar", async () => {
    await como(U2);
    expect(await falla("select moderate_item('materials', $1, 'approved')", [materialId])).toMatch(/Administrator required/);
    await como(ADMIN);
    await db.query("select moderate_item('materials', $1, 'approved')", [materialId]);
    await como(U2);
    expect((await rows("select title from materials")).length).toBe(1);
  });

  it("una reseña nueva queda pendiente y volver a editarla la devuelve a revisión", async () => {
    const prof = buildSeed().professor_subjects[0];
    await como(U2);
    const r = await rows("insert into reviews (professor_id, subject_id, user_id, rating, comment) values ($1,$2,$3,5,'Excelente') returning id, status", [prof.professor_id, prof.subject_id, U2]);
    expect(r[0].status).toBe("pending");
    await como(ADMIN);
    await db.query("select moderate_item('reviews', $1, 'approved')", [r[0].id]);
    await como(U1);
    expect((await rows("select comment from reviews")).length).toBe(1);
    await como(U2);
    expect((await rows("update reviews set comment = 'Editado' where id = $1 returning status", [r[0].id]))[0].status).toBe("pending");
    await como(U1);
    expect(await rows("select * from reviews")).toEqual([]);
  });
});

describe("horario personal", () => {
  const entradas = JSON.stringify([{ code: "750006C", name: "Bases de datos", professor: "X", group: "50", day: 2, building: "Sede Principe", room: "Sala de Sistemas 2", start: "08:00", end: "12:00" }]);
  it("el alumno guarda su horario y nadie más lo ve (ni el administrador)", async () => {
    await como(U1);
    await db.query("insert into student_schedules (user_id, source_name, entries) values ($1, 'horario.xlsx', $2)", [U1, entradas]);
    expect((await rows("select jsonb_array_length(entries) as n from student_schedules"))[0].n).toBe(1);
    expect(await falla("insert into student_schedules (user_id, entries) values ($1, $2)", [U2, entradas])).toMatch(/row-level security/);
    await como(U2);
    expect(await rows("select * from student_schedules")).toEqual([]);
    await como(ADMIN);
    expect(await rows("select * from student_schedules")).toEqual([]);
  });
  it("volver a subir el horario actualiza sin tocar user_id (el upsert de PostgREST fallaba)", async () => {
    await como(U1);
    // Lo que hacía el upsert: reescribir user_id en el UPDATE → sin permiso
    expect(await falla("insert into student_schedules (user_id, source_name, entries) values ($1, 'b.xlsx', $2) on conflict (user_id) do update set user_id = excluded.user_id, entries = excluded.entries", [U1, entradas])).toMatch(/permission denied/);
    // Lo que hace ahora la app: update de las columnas permitidas
    const r = await db.query("update student_schedules set source_name = 'nuevo.xlsx', entries = $2 where user_id = $1 returning user_id", [U1, entradas]);
    expect(r.rows.length).toBe(1);
    expect((await rows("select source_name from student_schedules"))[0].source_name).toBe("nuevo.xlsx");
  });
  it("rechaza un horario que no es una lista", async () => {
    await como(U2);
    expect(await falla("insert into student_schedules (user_id, entries) values ($1, '{}')", [U2])).toMatch(/check constraint/);
  });
});

describe("pago con tarjeta (Wompi)", () => {
  const REF = "UM-prueba-1";
  it("un alumno no puede crear ni confirmar pagos con tarjeta", async () => {
    await como(U2);
    expect(await falla("insert into payments (payer_name, reference, receipt_path, method) values ('Beto','X',$1,'card')", [`${U2}/x.png`])).toMatch(/permission denied/);
    expect(await falla("select confirm_card_payment('X','tx','APPROVED',990000)")).toMatch(/permission denied/);
  });
  it("la Edge Function (service_role) confirma: valor incorrecto se rechaza, valor correcto activa el plan", async () => {
    await db.exec("reset role");
    await db.query("insert into payments (user_id, payer_name, amount_cop, reference, method) values ($1,'Beto',9900,'UM-malo','card'), ($1,'Beto',9900,$2,'card')", [U2, REF]);
    await db.exec("set role service_role");
    expect((await rows("select confirm_card_payment('UM-malo','tx-0','APPROVED',100) as r"))[0].r).toBe("amount_mismatch");
    expect((await rows("select confirm_card_payment($1,'tx-1','APPROVED',990000) as r", [REF]))[0].r).toBe("approved");
    expect((await rows("select confirm_card_payment($1,'tx-1','APPROVED',990000) as r", [REF]))[0].r).toBe("already_approved");
    expect((await rows("select confirm_card_payment('no-existe','tx','APPROVED',1) as r"))[0].r).toBe("unknown_reference");
    await como(U2);
    expect(await rows("select has_access() as a")).toEqual([{ a: true }]);
  });
  it("con el plan vigente no se puede registrar otro pago Bre-B", async () => {
    await como(U2);
    expect(await rows("select has_access() as a")).toEqual([{ a: true }]);
    expect(await falla("insert into payments (payer_name, reference, receipt_path) values ('Beto','BREB-1',$1)", [`${U2}/c.png`])).toMatch(/row-level security/);
  });
  it("un intento con tarjeta sin terminar no impide enviar un comprobante Bre-B (sin plan vigente)", async () => {
    await db.exec("reset role");
    await db.query("update payments set valid_until = now() - interval '1 day' where user_id = $1 and status = 'approved'", [U2]);
    await db.query("insert into payments (user_id, payer_name, amount_cop, reference, method) values ($1,'Beto',9900,'UM-abandonado','card')", [U2]);
    await como(U2);
    expect(await rows("select has_access() as a")).toEqual([{ a: false }]);
    const r = await rows("insert into payments (payer_name, reference, receipt_path) values ('Beto','BREB-1',$1) returning status", [`${U2}/c.png`]);
    expect(r[0].status).toBe("pending");
  });
  it("si de todos modos llega otro cobro aprobado con el plan vigente (dos pestañas), los días se suman", async () => {
    await como(ADMIN);
    const [{ id }] = await rows("select id from payments where reference = 'BREB-1'");
    await db.query("select review_payment($1, true)", [id]);
    await db.exec("reset role");
    await db.query("insert into payments (user_id, payer_name, amount_cop, reference, method) values ($1,'Beto',9900,'UM-doble','card')", [U2]);
    await db.exec("set role service_role");
    expect((await rows("select confirm_card_payment('UM-doble','tx-2','APPROVED',990000) as r"))[0].r).toBe("approved");
    await db.exec("reset role");
    const [{ dias }] = await rows("select extract(day from max(valid_until) - now())::int as dias from payments where user_id = $1 and status = 'approved'", [U2]);
    expect(dias).toBeGreaterThanOrEqual(58);
  });
});

describe("panel de administración", () => {
  it("las métricas son números agregados y solo las ve el administrador", async () => {
    await como(U1);
    expect(await falla("select admin_metrics()")).toMatch(/Administrator required/);
    await como(U1);
    await db.query("insert into activity_events (user_id) values ($1)", [U1]);
    await como(ADMIN);
    const m = (await rows("select admin_metrics() as m"))[0].m;
    expect(m.users).toBe(2);
    expect(m.premium_active).toBe(2);
    expect(m.active_30d).toBe(1);
    expect(m.notebooks).toBe(1);
    expect(m.logins_by_day.length).toBe(14);
    expect(JSON.stringify(m)).not.toMatch(/Ana|Beto|@/);
  });

  it("el administrador no puede leer los ingresos individuales", async () => {
    await como(ADMIN);
    expect(await falla("select * from activity_events")).toMatch(/permission denied/);
  });
});
