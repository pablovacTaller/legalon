import { auth } from "@/auth";
import { listHistory } from "@/lib/storage";

export async function GET() {
  const userEmail = (await auth())?.user?.email;
  if (!userEmail) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await listHistory(userEmail));
}
