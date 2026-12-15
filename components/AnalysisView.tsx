import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { FIELDS, type ParsedAnalysis } from "@/lib/analysis";

export default function AnalysisView({
  analysis,
  actions,
}: {
  analysis: ParsedAnalysis;
  actions?: ReactNode;
}) {
  return (
    <article>
      <h1>{analysis.expediente || "N/A"}</h1>
      {actions}
      {FIELDS.map((field) => {
        const body = analysis.fields[field];
        return (
          <section key={field}>
            <h2>{field}</h2>
            {!body || body === "N/A" ? <p>N/A</p> : <ReactMarkdown>{body}</ReactMarkdown>}
          </section>
        );
      })}
    </article>
  );
}
