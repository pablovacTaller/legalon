import { notFound } from "next/navigation";
import { auth } from "@/auth";
import ReviewableAnalysis from "@/components/ReviewableAnalysis";
import { getHistoryRecord, readAnalysis } from "@/lib/storage";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

export default async function HistoryEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const record = await getHistoryRecord((await params).id, (await auth())!.user!.email!);
  if (!record) notFound();
  const md = record.mdPath ? await readAnalysis(record.mdPath) : null;

  return (
    <>
      <p>
        {formatDate(record.createdAt)} · {record.sourceFileName} ·{" "}
        <a href={`/api/history/${record.id}/pdf`} target="_blank">
          Ver PDF original
        </a>
        {md && (
          <>
            {" · "}
            <a
              href={`data:text/markdown;charset=utf-8,${encodeURIComponent(md)}`}
              download={record.mdPath!.split("/").pop()}
            >
              Descargar .md
            </a>
          </>
        )}
      </p>
      {md ? (
        <ReviewableAnalysis id={record.id} markdown={md} confirmed={record.confirmed} corrected={record.corrected} />
      ) : <p className="error">{record.error}</p>}
    </>
  );
}
