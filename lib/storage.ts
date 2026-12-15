import { promises as fs } from "node:fs";
import path from "node:path";
import { parseAnalysis } from "./analysis";

// The only module that touches disk. Paths stored in records are relative to DATA_ROOT.

export type HistoryRecord = {
  id: string;
  userEmail: string;
  createdAt: string;
  sourceFileName: string;
  uploadPath: string;
  mdPath: string | null;
  expediente: string | null;
  autos: string | null;
  status: "ok" | "error";
  error: string | null;
  confirmed: boolean;
  corrected: boolean;
  confirmedAt: string | null;
  examplesUsed: string[];
};

const root = () => process.env.DATA_ROOT || process.cwd();
const abs = (rel: string) => path.join(root(), rel);
const HISTORY = "data/history.json";

export async function saveUpload(id: string, data: Buffer): Promise<string> {
  const rel = `data/uploads/${id}.pdf`;
  await fs.mkdir(path.dirname(abs(rel)), { recursive: true });
  await fs.writeFile(abs(rel), data);
  return rel;
}

export function analysisBaseName(expediente: string, sourceFileName: string): string {
  const exp = expediente.trim();
  if (exp && exp !== "N/A") return exp.replace(/[/\\ ]/g, "-");
  return path.parse(sourceFileName).name;
}

/** Saves under sentences/ without ever overwriting (-2, -3…); returns the relative path used. */
export async function saveAnalysis(md: string, sourceFileName: string): Promise<string> {
  const base = analysisBaseName(parseAnalysis(md).expediente, sourceFileName);
  await fs.mkdir(abs("sentences"), { recursive: true });
  for (let n = 1; ; n++) {
    const rel = `sentences/${base}${n === 1 ? "" : `-${n}`}.md`;
    try {
      const file = await fs.open(abs(rel), "wx");
      try {
        await file.writeFile(md, "utf8");
      } finally {
        await file.close();
      }
      return rel;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
}

export async function readAnalysis(mdPath: string): Promise<string> {
  return fs.readFile(abs(mdPath), "utf8");
}

export const originalPath = (mdPath: string) => `data/originals/${path.basename(mdPath)}`;

/** Overwrites an analysis with a correction, keeping the model's first version in data/originals/. */
export async function replaceAnalysis(mdPath: string, md: string): Promise<void> {
  const original = await readAnalysis(mdPath);
  await fs.mkdir(path.dirname(abs(originalPath(mdPath))), { recursive: true });
  try {
    await fs.writeFile(abs(originalPath(mdPath)), original, { encoding: "utf8", flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
  }
  await fs.writeFile(abs(mdPath), md, "utf8");
}

export async function readUpload(uploadPath: string): Promise<Buffer> {
  return fs.readFile(abs(uploadPath));
}

async function readHistory(): Promise<HistoryRecord[]> {
  try {
    return JSON.parse(await fs.readFile(abs(HISTORY), "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

// Serializes every read-modify-write of history.json within this process.
let queue: Promise<unknown> = Promise.resolve();

function updateHistory<T>(change: (records: HistoryRecord[]) => T): Promise<T> {
  const run = queue.then(async () => {
    const records = await readHistory();
    const result = change(records);
    await fs.mkdir(path.dirname(abs(HISTORY)), { recursive: true });
    await fs.writeFile(abs(HISTORY + ".tmp"), JSON.stringify(records, null, 2));
    await fs.rename(abs(HISTORY + ".tmp"), abs(HISTORY));
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

export function addHistoryRecord(record: HistoryRecord): Promise<void> {
  return updateHistory((records) => {
    records.push(record);
  });
}

export function updateHistoryRecord(
  id: string,
  patch: Partial<Omit<HistoryRecord, "id" | "userEmail">>,
): Promise<HistoryRecord | null> {
  return updateHistory((records) => {
    const i = records.findIndex((r) => r.id === id);
    if (i === -1) return null;
    records[i] = { ...records[i], ...patch };
    return records[i];
  });
}

export async function listHistory(userEmail: string): Promise<HistoryRecord[]> {
  await queue;
  return (await readHistory())
    .filter((r) => r.userEmail === userEmail)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getHistoryRecord(id: string, userEmail: string): Promise<HistoryRecord | null> {
  await queue;
  return (await readHistory()).find((r) => r.id === id && r.userEmail === userEmail) ?? null;
}

export async function listConfirmedAnalyses(): Promise<HistoryRecord[]> {
  await queue;
  return (await readHistory()).filter((r) => r.confirmed);
}
