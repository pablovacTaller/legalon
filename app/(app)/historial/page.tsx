import Link from "next/link";
import { auth } from "@/auth";
import { listHistory } from "@/lib/storage";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });

export default async function HistorialPage() {
  const records = await listHistory((await auth())!.user!.email!);

  return (
    <>
      <h1>Historial</h1>
      {records.length === 0 ? (
        <p>
          Todavía no analizaste ninguna sentencia. <Link href="/analizar">Analizar una sentencia</Link>
        </p>
      ) : (
        <table className="history">
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th>Expediente</th>
              <th>Autos</th>
              <th>Archivo</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/historial/${r.id}`}>{formatDate(r.createdAt)}</Link>
                </td>
                <td>{r.expediente ?? "N/A"}</td>
                <td>{r.autos ?? "N/A"}</td>
                <td>{r.sourceFileName}</td>
                <td>
                  {r.status === "ok" ? "correcto" : <span className="error">error</span>}
                  {r.corrected ? " · Corregido" : r.confirmed ? " · Confirmado" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
