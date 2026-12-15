import { auth } from "@/auth";
import { getHistoryRecord, readAnalysis } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userEmail = (await auth())?.user?.email;
  if (!userEmail) return Response.json({ error: "No autorizado" }, { status: 401 });

  const record = await getHistoryRecord((await params).id, userEmail);
  if (!record) return Response.json({ error: "No encontrado" }, { status: 404 });

  const markdown = record.mdPath ? await readAnalysis(record.mdPath) : null;
  return Response.json({ record, markdown });
}
