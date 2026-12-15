import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIELDS, parseAnalysis } from "@/lib/analysis";
import { addHistoryRecord, getHistoryRecord, type HistoryRecord } from "@/lib/storage";
import { POST as confirm } from "./[id]/confirm/route";
import { POST as correct } from "./[id]/correct/route";
import { GET as getPdf } from "./[id]/pdf/route";
import { GET as getOne } from "./[id]/route";
import { GET as list } from "./route";

const session = vi.hoisted(() => ({ email: null as string | null }));
vi.mock("@/auth", () => ({
  auth: async () => (session.email ? { user: { email: session.email } } : null),
}));

const ANA = "ana@example.com";
const BETO = "beto@example.com";
const MD = "# 12.345/2021\n\n## Fecha\n01/02/2024\n";

function record(id: string, userEmail: string, createdAt: string, extra: Partial<HistoryRecord> = {}): HistoryRecord {
  return {
    id, userEmail, createdAt,
    sourceFileName: `${id}.pdf`, uploadPath: `data/uploads/${id}.pdf`, mdPath: `sentences/${id}.md`,
    expediente: "12.345/2021", autos: "A c/ B", status: "ok", error: null,
    confirmed: false, corrected: false, confirmedAt: null, examplesUsed: [],
    ...extra,
  };
}

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const req = new Request("http://localhost");

let root: string;
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "legalon-"));
  vi.stubEnv("DATA_ROOT", root);
  await fs.mkdir(path.join(root, "sentences"));
  await fs.mkdir(path.join(root, "data/uploads"), { recursive: true });
  for (const id of ["a1", "a2", "b1"]) {
    await fs.writeFile(path.join(root, `sentences/${id}.md`), MD);
    await fs.writeFile(path.join(root, `data/uploads/${id}.pdf`), `%PDF ${id}`);
  }
  await fs.writeFile(path.join(root, "data/uploads/err.pdf"), "%PDF err");
  await addHistoryRecord(record("a1", ANA, "2026-01-01T10:00:00Z"));
  await addHistoryRecord(record("b1", BETO, "2026-01-02T10:00:00Z"));
  await addHistoryRecord(record("a2", ANA, "2026-01-03T10:00:00Z", { confirmed: true }));
  await addHistoryRecord(
    record("err", ANA, "2026-01-02T12:00:00Z", {
      mdPath: null, expediente: null, autos: null, status: "error", error: "La respuesta no tiene el formato esperado.",
    }),
  );
  session.email = ANA;
});
afterEach(() => vi.unstubAllEnvs());

describe("/api/history", () => {
  it("lists only the signed-in user's analyses, newest first", async () => {
    const body = await (await list()).json();
    expect(body.map((r: HistoryRecord) => r.id)).toEqual(["a2", "err", "a1"]);

    session.email = BETO;
    expect((await (await list()).json()).map((r: HistoryRecord) => r.id)).toEqual(["b1"]);
  });

  it("returns the owner's record with its markdown", async () => {
    const res = await getOne(req, ctx("a2"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.record).toMatchObject({ id: "a2", confirmed: true, status: "ok" });
    expect(body.markdown).toBe(MD);
  });

  it("returns an error record's message without markdown", async () => {
    const body = await (await getOne(req, ctx("err"))).json();
    expect(body.record).toMatchObject({ status: "error", error: "La respuesta no tiene el formato esperado." });
    expect(body.markdown).toBeNull();
  });

  it("answers 404 for another user's record and PDF", async () => {
    session.email = BETO;
    expect((await getOne(req, ctx("a1"))).status).toBe(404);
    expect((await getPdf(req, ctx("a1"))).status).toBe(404);
  });

  it("serves the owner's PDF", async () => {
    const res = await getPdf(req, ctx("a1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(await res.text()).toBe("%PDF a1");
  });

  it("requires a session", async () => {
    session.email = null;
    expect((await list()).status).toBe(401);
    expect((await getOne(req, ctx("a1"))).status).toBe(401);
    expect((await getPdf(req, ctx("a1"))).status).toBe(401);
  });
});

describe("confirm and correct", () => {
  const fields = Object.fromEntries(FIELDS.map((f) => [f, "N/A"])) as Record<(typeof FIELDS)[number], string>;
  const correction = (extra: Partial<typeof fields> = {}) => ({ expediente: "12.345/2021", fields: { ...fields, ...extra } });
  const post = (body?: unknown) =>
    new Request("http://localhost", { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
  const read = (rel: string) => fs.readFile(path.join(root, rel), "utf8");

  it("confirms the owner's analysis", async () => {
    const res = await confirm(post(), ctx("a1"));
    expect(res.status).toBe(200);
    const saved = await getHistoryRecord("a1", ANA);
    expect(saved).toMatchObject({ confirmed: true, corrected: false });
    expect(saved!.confirmedAt).toEqual(expect.any(String));
  });

  it("saves a valid correction, keeping the model's original", async () => {
    const res = await correct(post(correction({ Fecha: "05/06/2024", Autos: "C c/ D" })), ctx("a1"));
    expect(res.status).toBe(200);

    expect(parseAnalysis(await read("sentences/a1.md")).fields.Fecha).toBe("05/06/2024");
    expect(await read("data/originals/a1.md")).toBe(MD);
    expect(await getHistoryRecord("a1", ANA)).toMatchObject({ confirmed: true, corrected: true, autos: "C c/ D" });

    // A second correction keeps the model's text, not the first correction.
    await correct(post(correction({ Fecha: "06/06/2024" })), ctx("a1"));
    expect(await read("data/originals/a1.md")).toBe(MD);
  });

  it("refuses an invalid correction in Spanish and leaves the file untouched", async () => {
    const res = await correct(post(correction({ Sumario: "palabra ".repeat(251) })), ctx("a1"));
    expect(res.status).toBe(400);
    expect((await res.json()).problems).toEqual(["El Sumario tiene 251 palabras (máximo 250)."]);
    expect(await read("sentences/a1.md")).toBe(MD);
    expect(await getHistoryRecord("a1", ANA)).toMatchObject({ confirmed: false, corrected: false });

    const noTitle = await correct(post({ ...correction(), expediente: " " }), ctx("a1"));
    expect((await noTitle.json()).problems).toContain("Falta el título con el Expediente (# …).");
  });

  it("refuses another user's analysis and error records", async () => {
    session.email = BETO;
    expect((await confirm(post(), ctx("a1"))).status).toBe(404);
    expect((await correct(post(correction()), ctx("a1"))).status).toBe(404);
    expect(await read("sentences/a1.md")).toBe(MD);
    expect(await getHistoryRecord("a1", ANA)).toMatchObject({ confirmed: false });

    session.email = ANA;
    expect((await confirm(post(), ctx("err"))).status).toBe(404);
  });

  it("requires a session", async () => {
    session.email = null;
    expect((await confirm(post(), ctx("a1"))).status).toBe(401);
    expect((await correct(post(correction()), ctx("a1"))).status).toBe(401);
  });
});
