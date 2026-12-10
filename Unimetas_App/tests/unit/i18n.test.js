import { describe, it, expect } from "vitest";
import es from "../../src/locales/es.json";
import en from "../../src/locales/en.json";
import { recolectar } from "../../scripts/keys.mjs";

describe("traducciones", () => {
  it("es y en tienen exactamente las mismas claves", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });
  it("todas las claves que usa el código existen en es.json", () => {
    const { claves } = recolectar("src");
    // "landing.f1".."f6" se usan como prefijo (title/text) y no son claves por sí solas
    const faltan = claves.filter((k) => !(k in es) && !/^landing\.f\d$/.test(k));
    expect(faltan).toEqual([]);
  });
  it("las claves dinámicas (estados, días, categorías, errores) están completas", () => {
    const necesarias = [
      ...["pending", "in_progress", "completed", "approved", "rejected"].map((s) => `status.${s}`),
      ...[1, 2, 3, 4, 5, 6, 7].map((d) => `day.${d}`),
      ...["breb", "card"].map((m) => `plan.method.${m}`),
      ...["exam", "workshop", "quiz", "project", "guide", "other"].map((c) => `materials.cat.${c}`),
      ...["empty", "size", "type"].flatMap((e) => [`materials.err.${e}`, `plan.err.${e}`]),
      ...[1, 2, 3, 4, 5].map((n) => `reviews.stars.${n}`),
      ...["code", "name", "campus", "credits", "description", "program_id", "subject_id", "semester", "prerequisite_id", "full_name", "department", "professor_id", "address", "latitude", "longitude", "campus_id", "building", "room_code", "day_of_week", "start_time", "end_time", "period", "classroom_id"].map((f) => `admin.f.${f}`),
      ...["invalid_credentials", "email_unconfirmed", "email_taken", "forbidden", "duplicate", "payment_pending", "no_plan", "no_session", "no_config", "not_admin", "use_admin_login", "not_found", "no_profile", "storage_full", "payment_reviewed", "card_unavailable", "generic"].map((c) => `err.${c}`),
    ];
    expect(necesarias.filter((k) => !(k in es))).toEqual([]);
  });
  it("las variables {x} de cada texto coinciden entre idiomas", () => {
    const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(es)) expect(vars(en[k]), k).toEqual(vars(es[k]));
  });
});
