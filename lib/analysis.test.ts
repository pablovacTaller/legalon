import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAnalysis, validateAnalysis } from "./analysis";

const valid = readFileSync("samples/esperado/COM-1520-2021-CA2.md", "utf8");

describe("parseAnalysis", () => {
  it("reads the Expediente and the eight fields", () => {
    const { expediente, fields } = parseAnalysis(valid);
    expect(expediente).toBe("COM 1520/2021/CA2");
    expect(fields.Fecha).toBe("11/05/2025 (fecha de firma digital)");
    expect(fields.Autos).toBe("FERRARI, JULIO CESAR c/ SEGUROS DEL ESTE S.A. s/ORDINARIO");
    expect(fields.Abogados).toBe("N/A");
    expect(fields.Jueces).toContain("- Ana Beatriz Roldán — Jueza de Cámara");
  });
});

describe("validateAnalysis", () => {
  it("finds no problems in a valid analysis", () => {
    expect(validateAnalysis(valid)).toEqual([]);
  });

  it("reports missing title, missing section, wrong order and long Sumario", () => {
    const longSumario = Array(300).fill("palabra").join(" ");
    const invalid = [
      "## Partes", "x", "## Fecha", "x", "## Autos", "x", "## Objeto", "x",
      "## Sumario", longSumario, "## Sumas", "x", "## Jueces", "x",
    ].join("\n");
    const problems = validateAnalysis(invalid);
    expect(problems).toContain("Falta el título con el Expediente (# …).");
    expect(problems).toContain("Falta la sección Abogados.");
    expect(problems.some((p) => p.startsWith("Las secciones no están en orden"))).toBe(true);
    expect(problems).toContain("El Sumario tiene 300 palabras (máximo 250).");
  });
});
