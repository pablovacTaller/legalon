import Link from "next/link";
import { auth } from "@/auth";
import { listHistory } from "@/lib/storage";
import styles from "./historial.module.css";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

export default async function HistorialPage() {
  const records = await listHistory((await auth())!.user!.email!);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Historial</h1>
          <p className="page-header-subtitle">Las sentencias que analizaste y su estado de revisión.</p>
        </div>
      </div>
      {records.length === 0 ? (
        <div className={`card ${styles.empty}`}>
          <svg className={styles.emptyIcon} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
            <path d="M14 3v5h5M9 13h6M9 17h4" />
          </svg>
          <h2>Todavía no hay análisis</h2>
          <p>Todavía no analizaste ninguna sentencia. Cuando lo hagas, vas a encontrar acá cada análisis para revisarlo.</p>
          <Link href="/analizar" className="btn btn-primary">
            Analizar una sentencia
          </Link>
        </div>
      ) : (
        <div className={`card ${styles.tableCard}`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Fecha y hora</th>
                <th scope="col">Expediente</th>
                <th scope="col">Autos</th>
                <th scope="col">Archivo</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className={styles.row}>
                  <td className={styles.date}>
                    <Link href={`/historial/${r.id}`} className={styles.rowLink}>
                      {formatDate(r.createdAt)}
                    </Link>
                  </td>
                  <td className={styles.expediente} data-label="Expediente">
                    {r.expediente ?? "N/A"}
                  </td>
                  <td className={styles.autos} data-label="Autos">
                    <span title={r.autos ?? undefined}>{r.autos ?? "N/A"}</span>
                  </td>
                  <td className={styles.file} data-label="Archivo">
                    {r.sourceFileName}
                  </td>
                  <td className={styles.status}>
                    {r.status !== "ok" ? (
                      <span className="badge badge-danger">Error</span>
                    ) : r.corrected ? (
                      <span className="badge badge-success">Corregido</span>
                    ) : r.confirmed ? (
                      <span className="badge badge-success">Confirmado</span>
                    ) : (
                      <span className="badge">Correcto</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
