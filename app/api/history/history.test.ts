import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addHistoryRecord, type HistoryRecord } from "@/lib/storage";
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

beforeEach(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "legalon-"));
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
