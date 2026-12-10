import { describe, it, expect } from "vitest";
import { simplify, bounds, hits, normalizeNote, emptyNote, BAND_H } from "../../src/lib/strokes.js";

const trazo = (p, extra = {}) => ({ t: "p", c: "#000", w: 2, p, ...extra });

describe("trazos del cuaderno", () => {
  it("simplify conserva los extremos y quita puntos casi repetidos", () => {
    const s = simplify([0, 0, 0.1, 0, 0.2, 0, 5, 0, 5.1, 0, 10, 0]);
    expect(s.slice(0, 2)).toEqual([0, 0]);
    expect(s.slice(-2)).toEqual([10, 0]);
    expect(s.length).toBeLessThan(12);
  });
  it("bounds incluye el grosor", () => expect(bounds(trazo([10, 10, 20, 30], { w: 4 }))).toEqual({ minX: 8, minY: 8, maxX: 22, maxY: 32 }));
  it("el borrador toca un trazo cercano y no uno lejano", () => {
    const s = trazo([0, 0, 100, 0]);
    expect(hits(s, 50, 5, 9)).toBe(true);
    expect(hits(s, 50, 40, 9)).toBe(false);
    expect(hits(s, 200, 0, 9)).toBe(false);
  });
  it("un punto suelto también se puede borrar", () => expect(hits(trazo([10, 10]), 12, 10, 5)).toBe(true));
  it("normalizeNote descarta trazos dañados y fija la altura mínima", () => {
    const n = normalizeNote({ strokes: [trazo([1, 2, 3, 4]), { t: "x", p: [1, 2] }, { t: "p", c: "#000", w: 2, p: [1, 2, 3] }, null] });
    expect(n.strokes.length).toBe(1);
    expect(n.h).toBeGreaterThanOrEqual(BAND_H * 2);
    expect(normalizeNote(null)).toEqual(emptyNote());
  });
  it("normalizeNote deja espacio libre debajo del último trazo", () => {
    const n = normalizeNote({ strokes: [trazo([5, 3000, 9, 3100])] });
    expect(n.h).toBeGreaterThanOrEqual(3100 + BAND_H);
  });
});
