import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { FIELDS, parseAnalysis, validateAnalysis } from "./analysis";
import {
  addHistoryRecord,
  listConfirmedAnalyses,
  originalPath,
  readAnalysis,
  saveAnalysis,
  saveUpload,
} from "./storage";

export type Correction = { field: string; model: string; user: string };
export type Example = { mdPath: string; markdown: string; corrections?: Correction[] };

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

/** Confirmed analyses from every user: corrected first, then the most recently confirmed, capped by LEARNING_MAX_EXAMPLES. */
export async function loadExamples(): Promise<Example[]> {
  const max = Number(process.env.LEARNING_MAX_EXAMPLES || 3);
  const records = (await listConfirmedAnalyses())
    .filter((r) => r.status === "ok" && r.mdPath)
    .sort(
      (a, b) =>
        Number(b.corrected) - Number(a.corrected) || (b.confirmedAt ?? "").localeCompare(a.confirmedAt ?? ""),
    )
    .slice(0, max);
  return Promise.all(
    records.map(async (r) => {
      const mdPath = r.mdPath!;
      const markdown = await readAnalysis(mdPath);
      if (!r.corrected) return { mdPath, markdown };
      const before = parseAnalysis(await readAnalysis(originalPath(mdPath)));
      const after = parseAnalysis(markdown);
      const corrections = [
        { field: "Expediente", model: before.expediente, user: after.expediente },
        ...FIELDS.map((f) => ({ field: f, model: before.fields[f], user: after.fields[f] })),
      ].filter((c) => c.model !== c.user);
      return { mdPath, markdown, corrections };
    }),
  );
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
      "Estos análisis fueron confirmados por usuarios: seguilos en formato y criterio. Si un ejemplo contradice las reglas, prevalecen las reglas.",
      ...examples.map((e, i) => {
        const fixes = e.corrections?.length
          ? `\n\nCorrecciones del usuario en este ejemplo:\n${e.corrections
              .map((c) => `- ${c.field}: el modelo escribió «${c.model}»; el usuario lo corrigió a «${c.user}».`)
              .join("\n")}`
          : "";
        return `### Ejemplo ${i + 1}\n\n${e.markdown.trim()}${fixes}`;
      }),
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
  const examples = await loadExamples();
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
