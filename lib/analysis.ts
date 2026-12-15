export const FIELDS = ["Fecha", "Partes", "Autos", "Objeto", "Sumario", "Sumas", "Jueces", "Abogados"] as const;

export type Field = (typeof FIELDS)[number];

export type ParsedAnalysis = {
  expediente: string;
  fields: Record<Field, string>;
};

const MAX_SUMARIO_WORDS = 250;

export function parseAnalysis(md: string): ParsedAnalysis {
  const expediente = md.match(/^# (.+)$/m)?.[1].trim() ?? "";
  const fields = Object.fromEntries(FIELDS.map((f) => [f, ""])) as Record<Field, string>;
  // Split keeps each "## Heading" followed by its body.
  const parts = md.split(/^## (.+)$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const heading = parts[i].trim() as Field;
    if (FIELDS.includes(heading)) fields[heading] = parts[i + 1].trim();
  }
  return { expediente, fields };
}

export function validateAnalysis(md: string): string[] {
  const problems: string[] = [];
  if (!/^# .+$/m.test(md)) problems.push("Falta el título con el Expediente (# …).");

  const headings = [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  for (const f of FIELDS) {
    if (!headings.includes(f)) problems.push(`Falta la sección ${f}.`);
  }
  const present = headings.filter((h) => (FIELDS as readonly string[]).includes(h));
  const expectedOrder = FIELDS.filter((f) => present.includes(f));
  if (present.join("|") !== expectedOrder.join("|")) {
    problems.push(`Las secciones no están en orden: ${FIELDS.join(", ")}.`);
  }

  const words = parseAnalysis(md).fields.Sumario.split(/\s+/).filter(Boolean).length;
  if (words > MAX_SUMARIO_WORDS) {
    problems.push(`El Sumario tiene ${words} palabras (máximo ${MAX_SUMARIO_WORDS}).`);
  }
  return problems;
}

/** Inverse of parseAnalysis: the Agent_Sentence template filled with the given values. */
export function formatAnalysis(a: ParsedAnalysis): string {
  return [`# ${a.expediente.trim()}`, ...FIELDS.map((f) => `## ${f}\n${a.fields[f].trim()}`)].join("\n\n") + "\n";
}
