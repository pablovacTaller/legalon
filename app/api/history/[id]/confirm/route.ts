import { auth } from "@/auth";
import { getHistoryRecord, updateHistoryRecord } from "@/lib/storage";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userEmail = (await auth())?.user?.email;
  if (!userEmail) return Response.json({ error: "No autorizado" }, { status: 401 });

  const record = await getHistoryRecord((await params).id, userEmail);
  if (!record?.mdPath) return Response.json({ error: "No encontrado" }, { status: 404 });

  const updated = await updateHistoryRecord(record.id, { confirmed: true, confirmedAt: new Date().toISOString() });
  return Response.json({ record: updated });
}
