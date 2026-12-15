import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeRuling, loadAgentRules } from "./analyze";
import { addHistoryRecord, type HistoryRecord, listHistory } from "./storage";

const USER = "user@example.com";
const pdf = Buffer.from("%PDF-1.4 test");
let root: string;
let valid: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "legalon-"));
  vi.stubEnv("DATA_ROOT", root);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  valid = await fs.readFile(path.join(process.cwd(), "samples/esperado/12.345-2021.md"), "utf8");
});
afterEach(() => vi.unstubAllEnvs());

/** A fake client whose replies are consumed in order; an Error entry is thrown. */
function fakeClient(replies: (string | Error)[]) {
  const stream = vi.fn((_params: Anthropic.Beta.MessageCreateParams) => ({
    finalMessage: async () => {
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      return { stop_reason: "end_turn", content: [{ type: "text", text: reply }] };
    },
  }));
  return { client: { beta: { messages: { stream } } } as unknown as Anthropic, stream };
}

const run = (client: Anthropic) => analyzeRuling({ pdf, sourceFileName: "fallo.pdf", userEmail: USER }, client);
const sentences = async () => fs.readdir(path.join(root, "sentences")).catch(() => []);

describe("analyzeRuling", () => {
  it("saves and records a valid reply", async () => {
    const { client, stream } = fakeClient([valid]);
    const result = await run(client);

    expect(result).toMatchObject({ markdown: valid.trim(), mdPath: "sentences/12.345-2021.md" });
    expect(await fs.readFile(path.join(root, "sentences/12.345-2021.md"), "utf8")).toBe(valid.trim());
    expect(await fs.readFile(path.join(root, `data/uploads/${result.id}.pdf`))).toEqual(pdf);
    const [record] = await listHistory(USER);
    expect(record).toMatchObject({
      id: result.id, status: "ok", confirmed: false, examplesUsed: [],
      mdPath: "sentences/12.345-2021.md", expediente: "12.345/2021",
    });
    const params = stream.mock.calls[0][0];
    expect(params.messages[0].content).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: "document" })]),
    );
  });

  it("retries once stating the problems, then saves the valid reply", async () => {
    const { client, stream } = fakeClient(["# 1/2020\n\n## Fecha\n01/01/2020", valid]);
    const result = await run(client);

    expect(stream).toHaveBeenCalledTimes(2);
    const retry = JSON.stringify(stream.mock.calls[1][0].messages.at(-1));
    expect(retry).toContain("Falta la sección Partes.");
    expect(result).toMatchObject({ mdPath: "sentences/12.345-2021.md" });
    expect((await listHistory(USER))[0].status).toBe("ok");
  });

  it("records an error after two invalid replies and writes no .md", async () => {
    const { client, stream } = fakeClient(["sin plantilla", "tampoco"]);
    const result = await run(client);

    expect(stream).toHaveBeenCalledTimes(2);
    expect(result).toHaveProperty("error");
    expect(await sentences()).toEqual([]);
    expect((await listHistory(USER))[0]).toMatchObject({ status: "error", mdPath: null });
  });

  it("records an API failure as an error", async () => {
    const { client } = fakeClient([new Error("overloaded")]);
    const result = await run(client);

    expect(result).toMatchObject({ error: "Error al consultar a Claude: overloaded" });
    expect(await sentences()).toEqual([]);
    expect((await listHistory(USER))[0]).toMatchObject({ status: "error", error: expect.stringContaining("overloaded") });
  });

  it("records an error when the model cannot read the document", async () => {
    const { client, stream } = fakeClient(["No se pudo leer el documento: fallo.pdf"]);
    const result = await run(client);

    expect(stream).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ error: "No se pudo leer el documento." });
    expect(await sentences()).toEqual([]);
  });

  it("records an error without calling the API when the key is missing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const { client, stream } = fakeClient([valid]);
    const result = await run(client);

    expect(stream).not.toHaveBeenCalled();
    expect(result).toMatchObject({ error: expect.stringContaining("ANTHROPIC_API_KEY") });
    expect((await listHistory(USER))[0].status).toBe("error");
    expect(await sentences()).toEqual([]);
  });

  it("sends the agent file's rules without the frontmatter or the Guardado section", async () => {
    const { client, stream } = fakeClient([valid]);
    await run(client);
    const system = stream.mock.calls[0][0].system as string;

    expect(system).toContain(await loadAgentRules());
    expect(system).toContain("## Reglas por campo");
    expect(system).toContain("## Plantilla de salida");
    expect(system).not.toContain("name: Agent_Sentence");
    expect(system).not.toContain("tools: Read");
    expect(system).not.toContain("## Guardado");
    expect(system).not.toContain("Al terminar, respondé con la ruta");
  });
});

describe("learning from confirmed analyses", () => {
  const md = (exp: string, fecha: string) => valid.replace(/^# .+$/m, `# ${exp}`).replace(/(## Fecha\s*\n)[^\n]*/, `$1${fecha}`);

  async function seed(id: string, userEmail: string, extra: Partial<HistoryRecord>, markdown = md(id, "01/01/2024")) {
    const mdPath = `sentences/${id}.md`;
    await fs.mkdir(path.join(root, "sentences"), { recursive: true });
    await fs.writeFile(path.join(root, mdPath), markdown);
    await addHistoryRecord({
      id, userEmail, createdAt: "2026-01-01T00:00:00Z", sourceFileName: `${id}.pdf`,
      uploadPath: `data/uploads/${id}.pdf`, mdPath, expediente: id, autos: null, status: "ok", error: null,
      confirmed: false, corrected: false, confirmedAt: null, examplesUsed: [],
      ...extra,
    });
  }

  beforeEach(async () => {
    await seed("pendiente", "ana@example.com", {});
    await seed("viejo", "ana@example.com", { confirmed: true, confirmedAt: "2026-01-02T00:00:00Z" });
    await seed("nuevo", "beto@example.com", { confirmed: true, confirmedAt: "2026-01-04T00:00:00Z" });
    await seed("corregido", "beto@example.com", { confirmed: true, corrected: true, confirmedAt: "2026-01-03T00:00:00Z" },
      md("corregido", "15/03/2024"));
    await fs.mkdir(path.join(root, "data/originals"), { recursive: true });
    await fs.writeFile(path.join(root, "data/originals/corregido.md"), md("corregido", "15/03/2023"));
    await addHistoryRecord({
      id: "err", userEmail: "ana@example.com", createdAt: "2026-01-01T00:00:00Z", sourceFileName: "err.pdf",
      uploadPath: "data/uploads/err.pdf", mdPath: null, expediente: null, autos: null, status: "error", error: "x",
      confirmed: true, corrected: false, confirmedAt: "2026-01-05T00:00:00Z", examplesUsed: [],
    });
  });

  it("uses confirmed analyses from every user, corrected first, then the most recently confirmed, up to the cap", async () => {
    vi.stubEnv("LEARNING_MAX_EXAMPLES", "2");
    const { client, stream } = fakeClient([valid]);
    const result = await run(client);

    const record = (await listHistory(USER)).find((r) => r.id === result.id)!;
    expect(record.examplesUsed).toEqual(["sentences/corregido.md", "sentences/nuevo.md"]);
    const system = stream.mock.calls[0][0].system as string;
    expect(system).toContain("# nuevo");
    expect(system).not.toContain("# viejo");
    expect(system).not.toContain("# pendiente");
  });

  it("defaults to 3 examples and never includes unconfirmed or error analyses", async () => {
    const { client } = fakeClient([valid]);
    const result = await run(client);

    const record = (await listHistory(USER)).find((r) => r.id === result.id)!;
    expect(record.examplesUsed).toEqual(["sentences/corregido.md", "sentences/nuevo.md", "sentences/viejo.md"]);
  });

  it("tells Claude what the user corrected and that the rules prevail", async () => {
    const { client, stream } = fakeClient([valid]);
    await run(client);
    const system = stream.mock.calls[0][0].system as string;

    expect(system).toContain("confirmados por usuarios");
    expect(system).toContain("Si un ejemplo contradice las reglas, prevalecen las reglas.");
    expect(system).toContain("- Fecha: el modelo escribió «15/03/2023»; el usuario lo corrigió a «15/03/2024».");
    expect(system).not.toContain("- Partes: el modelo escribió");
    expect(JSON.stringify(stream.mock.calls[0][0].messages)).not.toContain("corregido");
  });
});
