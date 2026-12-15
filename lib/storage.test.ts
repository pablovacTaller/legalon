import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addHistoryRecord,
  analysisBaseName,
  getHistoryRecord,
  type HistoryRecord,
  listHistory,
  readAnalysis,
  saveAnalysis,
  updateHistoryRecord,
} from "./storage";

let root: string;
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "legalon-"));
  process.env.DATA_ROOT = root;
});

const md = (exp: string) => `# ${exp}\n\n## Fecha\n01/02/2024\n`;

function record(id: string, userEmail: string, createdAt: string): HistoryRecord {
  return {
    id, userEmail, createdAt,
    sourceFileName: `${id}.pdf`, uploadPath: `data/uploads/${id}.pdf`, mdPath: null,
    expediente: null, autos: null, status: "ok", error: null,
    confirmed: false, corrected: false, confirmedAt: null, examplesUsed: [],
  };
}

describe("analysis file naming", () => {
  it("replaces /, \\ and spaces with hyphens", () => {
    expect(analysisBaseName("COM 3997/2020/CA1", "x.pdf")).toBe("COM-3997-2020-CA1");
    expect(analysisBaseName("12.345\\2021", "x.pdf")).toBe("12.345-2021");
  });

  it("uses the source file name when there is no Expediente", () => {
    expect(analysisBaseName("N/A", "fallo-escaneado.pdf")).toBe("fallo-escaneado");
    expect(analysisBaseName("", "fallo-escaneado.pdf")).toBe("fallo-escaneado");
  });

  it("adds -2 instead of overwriting", async () => {
    expect(await saveAnalysis(md("COM 3997/2020/CA1"), "a.pdf")).toBe("sentences/COM-3997-2020-CA1.md");
    expect(await saveAnalysis(md("COM 3997/2020/CA1"), "b.pdf")).toBe("sentences/COM-3997-2020-CA1-2.md");
  });

  it("never overwrites on concurrent saves", async () => {
    const a = `${md("1/2020")}A`;
    const b = `${md("1/2020")}B`;
    const paths = await Promise.all([saveAnalysis(a, "a.pdf"), saveAnalysis(b, "b.pdf")]);
    expect(new Set(paths)).toEqual(new Set(["sentences/1-2020.md", "sentences/1-2020-2.md"]));
    const contents = await Promise.all(paths.map(readAnalysis));
    expect(new Set(contents)).toEqual(new Set([a, b]));
  });
});

describe("history", () => {
  it("does not return another user's record", async () => {
    await addHistoryRecord(record("r1", "ana@example.com", "2026-01-01T00:00:00Z"));
    expect(await getHistoryRecord("r1", "ana@example.com")).not.toBeNull();
    expect(await getHistoryRecord("r1", "beto@example.com")).toBeNull();
    expect(await listHistory("beto@example.com")).toEqual([]);
  });

  it("serializes concurrent writes so no record is lost", async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        addHistoryRecord(record(`r${i}`, "ana@example.com", `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`)),
      ),
    );
    await Promise.all([
      updateHistoryRecord("r3", { confirmed: true }),
      addHistoryRecord(record("r20", "ana@example.com", "2026-01-02T00:00:00Z")),
    ]);
    const list = await listHistory("ana@example.com");
    expect(list).toHaveLength(21);
    expect(list[0].id).toBe("r20"); // newest first
    expect(list.find((r) => r.id === "r3")?.confirmed).toBe(true);
  });

  it("keeps both files and both records for the same Expediente", async () => {
    for (const id of ["a", "b"]) {
      const mdPath = await saveAnalysis(md("COM 3997/2020/CA1"), `${id}.pdf`);
      await addHistoryRecord({ ...record(id, "ana@example.com", new Date().toISOString()), mdPath });
    }
    const files = await fs.readdir(path.join(root, "sentences"));
    expect(files.sort()).toEqual(["COM-3997-2020-CA1-2.md", "COM-3997-2020-CA1.md"]);
    const history = JSON.parse(await fs.readFile(path.join(root, "data/history.json"), "utf8"));
    expect(history).toHaveLength(2);
  });
});
