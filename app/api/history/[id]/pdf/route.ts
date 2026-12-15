import { auth } from "@/auth";
import { getHistoryRecord, readUpload } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userEmail = (await auth())?.user?.email;
  if (!userEmail) return Response.json({ error: "No autorizado" }, { status: 401 });

  const record = await getHistoryRecord((await params).id, userEmail);
  if (!record) return Response.json({ error: "No encontrado" }, { status: 404 });

  return new Response(new Uint8Array(await readUpload(record.uploadPath)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(record.sourceFileName)}`,
    },
  });
}
