import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import ReviewableAnalysis from "@/components/ReviewableAnalysis";
import { getHistoryRecord, readAnalysis } from "@/lib/storage";
import styles from "../historial.module.css";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

export default async function HistoryEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const record = await getHistoryRecord((await params).id, (await auth())!.user!.email!);
  if (!record) notFound();
  const md = record.mdPath ? await readAnalysis(record.mdPath) : null;

  return (
    <>
      <div className={`card ${styles.meta}`}>
        <Link href="/historial" className={styles.back}>
          <span aria-hidden="true">←</span> Volver al historial
        </Link>
        <div className={styles.metaRow}>
          <div className={styles.metaText}>
            <p className={styles.metaFile}>{record.sourceFileName}</p>
            <p className={styles.metaDate}>
              <time dateTime={record.createdAt}>{formatDate(record.createdAt)}</time>
            </p>
          </div>
          <div className={styles.metaActions}>
            <a href={`/api/history/${record.id}/pdf`} target="_blank" className="btn btn-secondary btn-sm">
              Ver PDF original
            </a>
            {md && (
              <a
                href={`data:text/markdown;charset=utf-8,${encodeURIComponent(md)}`}
                download={record.mdPath!.split("/").pop()}
                className="btn btn-secondary btn-sm"
              >
                Descargar .md
              </a>
            )}
          </div>
        </div>
      </div>
      {md ? (
        <div className="card">
          <ReviewableAnalysis id={record.id} markdown={md} confirmed={record.confirmed} corrected={record.corrected} />
        </div>
      ) : (
        <p className="alert alert-error" role="alert">
          {record.error}
        </p>
      )}
    </>
  );
}
