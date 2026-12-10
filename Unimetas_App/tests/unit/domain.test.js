import { describe, it, expect } from "vitest";
import { creditsProgress, missingPrereqs, dependentsOf, bySemester, canSetStatus, planBatch, indexById, accessInfo, validFile, validEmail, average, formatCOP, MATERIAL_TYPES, MAX_MATERIAL } from "../../src/lib/domain.js";

const materia = (id, status, extra = {}) => ({ id, code: id, name: id, credits: 3, semester: 1, status, prereqs: [], ...extra });

describe("avance de la malla", () => {
  it("calcula el porcentaje de créditos aprobados (no de materias)", () => {
    const p = creditsProgress([materia("a", "completed", { credits: 4 }), materia("b", "pending", { credits: 2 }), materia("c", "in_progress", { credits: 4 })]);
    expect(p).toEqual({ total: 10, done: 4, inProgress: 4, percent: 40 });
  });
  it("un plan vacío da 0%", () => expect(creditsProgress([]).percent).toBe(0));
  it("agrupa por semestre con su propio avance", () => {
    const g = bySemester([materia("a", "completed", { semester: 2 }), materia("b", "pending", { semester: 1 }), materia("c", "pending", { semester: 2 })]);
    expect(g.map((x) => x.semester)).toEqual([1, 2]);
    expect(g[1].percent).toBe(50);
  });
});

describe("prerrequisitos", () => {
  const lista = [materia("calc1", "completed"), materia("calc2", "pending", { prereqs: ["calc1"] }), materia("fis", "pending", { prereqs: ["calc2", "calc1"] })];
  const byId = indexById(lista);
  it("lista los prerrequisitos sin aprobar", () => {
    expect(missingPrereqs(byId.fis, byId).map((m) => m.id)).toEqual(["calc2"]);
    expect(missingPrereqs(byId.calc2, byId)).toEqual([]);
  });
  it("no permite cursar o aprobar sin prerrequisitos, pero sí volver a pendiente", () => {
    expect(canSetStatus(byId.fis, "in_progress", byId).ok).toBe(false);
    expect(canSetStatus(byId.fis, "pending", byId).ok).toBe(true);
    expect(canSetStatus(byId.calc2, "completed", byId).ok).toBe(true);
  });
  it("encuentra qué materias desbloquea", () => expect(dependentsOf("calc1", lista).map((m) => m.id)).toEqual(["calc2", "fis"]));
});

describe("plan de pago", () => {
  const ahora = Date.parse("2027-03-01T00:00:00Z");
  it("activo solo con un pago aprobado y vigente", () => {
    expect(accessInfo([{ status: "approved", valid_until: "2027-03-10T00:00:00Z" }], ahora).status).toBe("active");
    expect(accessInfo([{ status: "approved", valid_until: "2027-02-10T00:00:00Z" }], ahora).status).toBe("none");
  });
  it("pendiente si hay un pago en revisión; rechazado no da acceso", () => {
    expect(accessInfo([{ status: "pending", valid_until: null }], ahora).status).toBe("pending");
    expect(accessInfo([{ status: "rejected", valid_until: null }], ahora).status).toBe("none");
  });
});

describe("validaciones", () => {
  it("archivos: vacío, tamaño y tipo", () => {
    expect(validFile({ size: 0, type: "text/plain" }, MATERIAL_TYPES, MAX_MATERIAL)).toBe("empty");
    expect(validFile({ size: MAX_MATERIAL + 1, type: "text/plain" }, MATERIAL_TYPES, MAX_MATERIAL)).toBe("size");
    expect(validFile({ size: 5, type: "application/zip" }, MATERIAL_TYPES, MAX_MATERIAL)).toBe("type");
    expect(validFile({ size: 5, type: "application/pdf" }, MATERIAL_TYPES, MAX_MATERIAL)).toBeNull();
  });
  it("correo, promedio y dinero", () => {
    expect(validEmail("a@b.co")).toBe(true);
    expect(validEmail("a@b")).toBe(false);
    expect(average([5, 4])).toBe(4.5);
    expect(average([])).toBe(0);
    expect(formatCOP(9900).replace(/\s/g, "")).toMatch(/9\.900/);
  });
});

describe("cambio de estado en lote", () => {
  const base = () => [
    materia("intro", "pending", { semester: 1 }),
    materia("calc1", "pending", { semester: 1 }),
    materia("calc2", "pending", { semester: 2, prereqs: ["calc1"] }),
    materia("fis", "pending", { semester: 3, prereqs: ["calc2"] }),
    materia("ya", "completed", { semester: 1 }),
  ];
  it("aprueba varios semestres a la vez aunque dependan entre sí (sin importar el orden elegido)", () => {
    const r = planBatch(["fis", "calc2", "calc1", "intro"], "completed", base());
    expect(r.apply.map((m) => m.id)).toEqual(["calc1", "intro", "calc2", "fis"]);
    expect(r.skipped).toEqual([]);
  });
  it("omite las que tienen prerrequisitos fuera del lote y no modifica la lista original", () => {
    const lista = base();
    const r = planBatch(["intro", "fis"], "completed", lista);
    expect(r.apply.map((m) => m.id)).toEqual(["intro"]);
    expect(r.skipped.map((x) => [x.subject.id, x.missing.map((p) => p.id)])).toEqual([["fis", ["calc2"]]]);
    expect(lista.every((m) => m.id === "ya" || m.status === "pending")).toBe(true);
  });
  it("«en curso» exige prerrequisitos aprobados: los del mismo lote en curso no cuentan", () => {
    const r = planBatch(["calc1", "calc2"], "in_progress", base());
    expect(r.apply.map((m) => m.id)).toEqual(["calc1"]);
    expect(r.skipped.map((x) => x.subject.id)).toEqual(["calc2"]);
  });
  it("separa las que ya tenían ese estado y permite volver a pendiente sin restricciones", () => {
    expect(planBatch(["ya", "intro"], "completed", base()).unchanged.map((m) => m.id)).toEqual(["ya"]);
    expect(planBatch(["ya"], "pending", base()).apply.map((m) => m.id)).toEqual(["ya"]);
  });
});
