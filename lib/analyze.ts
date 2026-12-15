import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { parseAnalysis, validateAnalysis } from "./analysis";
import { addHistoryRecord, saveAnalysis, saveUpload } from "./storage";

export type Example = { mdPath: string; markdown: string };

export type AnalyzeResult = { id: string; markdown: string; mdPath: string } | { id: string; error: string };

const UNREADABLE = "No se pudo leer el documento";

/** Agent_Sentence's body without its frontmatter and without the Guardado section (the app saves through lib/storage). */
export async function loadAgentRules(): Promise<string> {
  const file = await fs.readFile(path.join(process.cwd(), ".claude/agents/Agent_Sentence.md"), "utf8");
  return file
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
    .split(/^## Guardado\s*$/m)[0]
    .trim();
}

export function buildAnalysisPrompt(rules: string, examples: Example[]): string {
  const parts = [
    rules,
    "## Respuesta",
    `Respondé ÚNICAMENTE con el análisis siguiendo la plantilla de salida: empezá por \`# <Expediente>\`, sin texto antes ni después y sin bloque de código. Si el documento no se puede leer, respondé únicamente: \`${UNREADABLE}\`.`,
  ];
  if (examples.length > 0) {
    parts.push(
      "## Ejemplos de análisis confirmados",
      ...examples.map((e, i) => `### Ejemplo ${i + 1}\n\n${e.markdown}`),
    );
  }
  return parts.join("\n\n");
}

function replyText(message: Anthropic.Beta.BetaMessage): string {
  return message.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("")
    .trim();
}

export async function analyzeRuling(
  input: { pdf: Buffer; sourceFileName: string; userEmail: string },
  client?: Anthropic,
): Promise<AnalyzeResult> {
  const id = randomUUID();
  const uploadPath = await saveUpload(id, input.pdf);
  const examples: Example[] = [];
  const base = {
    id,
    userEmail: input.userEmail,
    createdAt: new Date().toISOString(),
    sourceFileName: input.sourceFileName,
    uploadPath,
    confirmed: false,
    corrected: false,
    confirmedAt: null,
    examplesUsed: examples.map((e) => e.mdPath),
  };

  const fail = async (error: string): Promise<AnalyzeResult> => {
    await addHistoryRecord({ ...base, mdPath: null, expediente: null, autos: null, status: "error", error });
    return { id, error };
  };

  if (!process.env.ANTHROPIC_API_KEY) {
    return fail("Falta configurar la clave de la API de Anthropic (ANTHROPIC_API_KEY).");
  }
  const anthropic = client ?? new Anthropic();
  const system = buildAnalysisPrompt(await loadAgentRules(), examples);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: [
        {
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: input.pdf.toString("base64") },
        },
        { type: "text", text: "Analizá esta sentencia." },
      ],
    },
  ];

  let markdown = "";
  let problems: string[] = [];
  try {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const message = await anthropic.beta.messages
        .stream({
          model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
          max_tokens: 64000,
          output_config: { effort: "high" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system,
          messages,
        })
        .finalMessage();
      if (message.stop_reason === "refusal") return fail("El modelo se negó a analizar el documento.");
      markdown = replyText(message);
      if (markdown.startsWith(UNREADABLE)) return fail(`${UNREADABLE}.`);
      problems = validateAnalysis(markdown);
      if (problems.length === 0) break;
      messages.push(
        { role: "assistant", content: message.content },
        {
          role: "user",
          content: `La respuesta no cumple la plantilla:\n${problems.map((p) => `- ${p}`).join("\n")}\nRespondé de nuevo únicamente con el análisis corregido.`,
        },
      );
    }
  } catch (err) {
    return fail(`Error al consultar a Claude: ${(err as Error).message}`);
  }
  if (problems.length > 0) return fail(`El análisis no cumple la plantilla: ${problems.join(" ")}`);

  const mdPath = await saveAnalysis(markdown, input.sourceFileName);
  const parsed = parseAnalysis(markdown);
  await addHistoryRecord({
    ...base,
    mdPath,
    expediente: parsed.expediente || null,
    autos: parsed.fields.Autos || null,
    status: "ok",
    error: null,
  });
  return { id, markdown, mdPath };
}
