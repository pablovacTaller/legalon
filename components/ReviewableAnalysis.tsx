"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import AnalysisView from "@/components/AnalysisView";
import { FIELDS, type ParsedAnalysis, parseAnalysis } from "@/lib/analysis";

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

  const actions = (
    <div className="review">
      {corrected ? <strong>Corregido</strong> : confirmed && <strong>Confirmado</strong>}
      {!draft && (
        <>
          {!confirmed && (
            <button type="button" disabled={busy} onClick={() => post("confirm")}>
              Confirmar
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => setDraft(analysis)}>
            Corregir
          </button>
        </>
      )}
      {draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            post("correct", draft);
          }}
        >
          <label>
            Expediente
            <input value={draft.expediente} onChange={(e) => setDraft({ ...draft, expediente: e.target.value })} />
          </label>
          {FIELDS.map((f) => (
            <label key={f}>
              {f}
              <textarea
                rows={f === "Sumario" ? 8 : 2}
                value={draft.fields[f]}
                onChange={(e) => setDraft({ ...draft, fields: { ...draft.fields, [f]: e.target.value } })}
              />
            </label>
          ))}
          <div>
            <button type="submit" disabled={busy}>
              Guardar
            </button>{" "}
            <button
              type="button"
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
        <ul className="error">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );

  return <AnalysisView analysis={analysis} actions={actions} />;
}
