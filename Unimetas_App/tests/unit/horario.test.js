import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { leerXlsx, parseSchedule, cursos, cruces, hora, nombrePropio, ubicar } from "../../src/lib/horario.js";

const ARCHIVO = new URL("../fixtures/horario-ejemplo.xlsx", import.meta.url);

describe("horario: utilidades", () => {
  it("lee horas en varios formatos", () => {
    expect(hora("14:00:00")).toBe("14:00");
    expect(hora("7:00")).toBe("07:00");
    expect(hora("2:30 p. m.")).toBe("14:30");
    expect(hora("0.5")).toBe("12:00");
    expect(hora("hola")).toBeNull();
  });
  it("pasa nombres en mayúsculas a formato título", () => {
    expect(nombrePropio("ANÁLISIS Y DISEÑO DE ALGORITMOS II")).toBe("Análisis y Diseño de Algoritmos II");
    expect(nombrePropio("Mateo  Echeverry Correa")).toBe("Mateo Echeverry Correa");
  });
  it("detecta cruces de horario", () => {
    const a = { day: 2, start: "08:00", end: "12:00" };
    const b = { day: 2, start: "10:00", end: "13:00" };
    const c = { day: 2, start: "12:00", end: "14:00" };
    expect(cruces([a, b, c])).toEqual([[a, b], [b, c]]);
  });
  it("ubica la clase en la sede y el salón registrados", () => {
    const sedes = [{ name: "Sede Príncipe", classrooms: [{ room_code: "Salón 9" }] }, { name: "Sede Villa Campestre", classrooms: [] }];
    expect(ubicar({ building: "Sede Principe", room: "Salón 9" }, sedes).salon.room_code).toBe("Salón 9");
    expect(ubicar({ building: "Sede Villa Campestre", room: "Coliseo" }, sedes).sede.name).toBe("Sede Villa Campestre");
    expect(ubicar({ building: "Otra", room: "x" }, sedes).sede).toBeNull();
  });
  it("rechaza un archivo que no es un horario", () => {
    expect(() => parseSchedule([["a", "b"], ["1", "2"]])).toThrow("no_header");
  });
});

describe.runIf(existsSync(ARCHIVO))("horario: archivo real de la universidad", () => {
  it("lee el .xlsx y entiende todas las filas", async () => {
    const filas = await leerXlsx(readFileSync(ARCHIVO));
    const { entries, skipped } = parseSchedule(filas);
    expect(skipped).toBe(0);
    expect(entries.length).toBe(73);
    const bd = entries.find((e) => e.code === "750006C");
    expect(bd).toMatchObject({ name: "Bases de datos", day: 2, start: "08:00", end: "12:00", building: "Sede Principe", room: "Sala de Sistemas 2", group: "50", semester: 4 });
    const lista = cursos(entries);
    expect(lista.filter((c) => c.code === "106012C").map((c) => c.group).sort()).toEqual(["52", "53"]);
  });
});
