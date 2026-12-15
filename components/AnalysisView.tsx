import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { FIELDS, type Field, type ParsedAnalysis } from "@/lib/analysis";
import styles from "./Analysis.module.css";

/** Fields that take the full row; the rest pair up side by side on wide screens. */
const WIDE: Field[] = ["Autos", "Objeto", "Sumario", "Abogados"];

export default function AnalysisView({
  analysis,
  badge,
  actions,
}: {
  analysis: ParsedAnalysis;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <article className={styles.sheet}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Expediente</p>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{analysis.expediente || "N/A"}</h1>
          {badge}
        </div>
        {actions}
      </header>
      <dl className={styles.fields}>
        {FIELDS.map((field) => {
          const body = analysis.fields[field];
          return (
            <div
              key={field}
              className={`${styles.field} ${WIDE.includes(field) ? styles.wide : ""} ${field === "Sumario" ? styles.sumario : ""}`}
            >
              <dt className={styles.label}>{field}</dt>
              <dd className={styles.value}>
                {!body || body === "N/A" ? <p className={styles.na}>N/A</p> : <ReactMarkdown>{body}</ReactMarkdown>}
              </dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
