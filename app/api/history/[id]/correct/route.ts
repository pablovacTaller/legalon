import { auth } from "@/auth";
import { formatAnalysis, type ParsedAnalysis, validateAnalysis } from "@/lib/analysis";
import { getHistoryRecord, replaceAnalysis, updateHistoryRecord } from "@/lib/storage";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userEmail = (await auth())?.user?.email;
  if (!userEmail) return Response.json({ error: "No autorizado" }, { status: 401 });

  const record = await getHistoryRecord((await params).id, userEmail);
  if (!record?.mdPath) return Response.json({ error: "No encontrado" }, { status: 404 });

  const correction: ParsedAnalysis = await request.json();
  const markdown = formatAnalysis(correction);
  const problems = validateAnalysis(markdown);
  if (problems.length > 0) return Response.json({ problems }, { status: 400 });

  await replaceAnalysis(record.mdPath, markdown);
  const updated = await updateHistoryRecord(record.id, {
    confirmed: true,
    corrected: true,
    confirmedAt: new Date().toISOString(),
    expediente: correction.expediente.trim() || null,
    autos: correction.fields.Autos.trim() || null,
  });
  return Response.json({ record: updated, markdown });
}
