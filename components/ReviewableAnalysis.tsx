"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import AnalysisView from "@/components/AnalysisView";
import { FIELDS, type ParsedAnalysis, parseAnalysis } from "@/lib/analysis";
import styles from "./Analysis.module.css";

/** AnalysisView with the owner's Confirmar / Corregir actions. */
export default function ReviewableAnalysis(props: {
  id: string;
  markdown: string;
  confirmed: boolean;
  corrected: boolean;
}) {
  const router = useRouter();
  const [analysis, setAnalysis] = useState(() => parseAnalysis(props.markdown));
  const [confirmed, setConfirmed] = useState(props.confirmed);
  const [corrected, setCorrected] = useState(props.corrected);
  const [draft, setDraft] = useState<ParsedAnalysis | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function post(action: "confirm" | "correct", body?: ParsedAnalysis) {
    setBusy(true);
    setProblems([]);
    try {
      const res = await fetch(`/api/history/${props.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setProblems(data.problems ?? [data.error ?? "No se pudo guardar."]);
        return;
      }
      setConfirmed(true);
      if (action === "correct") {
        setCorrected(true);
        setAnalysis(parseAnalysis(data.markdown));
        setDraft(null);
      }
      router.refresh();
    } catch {
      setProblems(["No se pudo conectar con el servidor."]);
    } finally {
      setBusy(false);
    }
  }

  const badge = (
    <span role="status">
      {corrected ? (
        <span className="badge badge-success">Corregido</span>
      ) : (
        confirmed && <span className="badge badge-success">Confirmado</span>
      )}
    </span>
  );

  const actions = (
    <div className={styles.review}>
      {!draft && (
        <div className={styles.buttons}>
          {!confirmed && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              aria-busy={busy}
              onClick={() => post("confirm")}
            >
              Confirmar
            </button>
          )}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDraft(analysis)}>
            Corregir
          </button>
        </div>
      )}
      {draft && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            post("correct", draft);
          }}
        >
          <label className="field">
            <span className="field-label">Expediente</span>
            <input
              className="input"
              value={draft.expediente}
              onChange={(e) => setDraft({ ...draft, expediente: e.target.value })}
            />
          </label>
          {FIELDS.map((f) => (
            <label key={f} className="field">
              <span className="field-label">{f}</span>
              <textarea
                className={`input ${f === "Sumario" ? "" : styles.short}`}
                rows={f === "Sumario" ? 8 : 2}
                value={draft.fields[f]}
                onChange={(e) => setDraft({ ...draft, fields: { ...draft.fields, [f]: e.target.value } })}
              />
            </label>
          ))}
          <div className={styles.buttons}>
            <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
              Guardar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setProblems([]);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {problems.length > 0 && (
        <ul className={`alert alert-error ${styles.problems}`} role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );

  return <AnalysisView analysis={analysis} badge={badge} actions={actions} />;
}
