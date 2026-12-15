import { auth } from "@/auth";
import { analyzeRuling } from "@/lib/analyze";

// Fits the Anthropic API's 32 MB request limit once base64-encoded.
const MAX_BYTES = 20 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await auth();
  const userEmail = session?.user?.email;
  if (!userEmail) return Response.json({ error: "No autorizado" }, { status: 401 });

  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "No se recibió ningún archivo." }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return Response.json({ error: "Sólo se aceptan archivos PDF." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "El PDF supera el máximo de 20 MB." }, { status: 400 });
  }

  const result = await analyzeRuling({
    pdf: Buffer.from(await file.arrayBuffer()),
    sourceFileName: file.name,
    userEmail,
  });
  return Response.json(result, { status: "error" in result ? 502 : 200 });
}
