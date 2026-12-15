"use client";

import { type ReactNode, useRef, useState } from "react";
import ReviewableAnalysis from "@/components/ReviewableAnalysis";
import styles from "./Chat.module.css";

const MAX_BYTES = 20 * 1024 * 1024;
const GREETING = "Hola, soy Agent_Sentence. Adjuntá una sentencia en PDF y te devuelvo su resumen.";

type Message = { from: "agent" | "user"; body: ReactNode; wide?: boolean };

const errorAlert = (text: string) => (
  <p className="alert alert-error" role="alert">
    {text}
  </p>
);

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([{ from: "agent", body: GREETING }]);
  const [phase, setPhase] = useState<"waiting" | "sending" | "done">("waiting");
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = (m: Message) => setMessages((prev) => [...prev, m]);

  async function send(file: File) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      add({ from: "agent", body: errorAlert(`«${file.name}» no es un PDF. Sólo se aceptan archivos .pdf.`) });
      return;
    }
    if (file.size > MAX_BYTES) {
      add({ from: "agent", body: errorAlert(`«${file.name}» supera el máximo de 20 MB.`) });
      return;
    }
    setPhase("sending");
    add({
      from: "user",
      body: (
        <span className={styles.file}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M9 13h6M9 17h6" />
          </svg>
          <span>{file.name}</span>
        </span>
      ),
    });

    let answer: Message;
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/analyses", { method: "POST", body: form });
      const data = await res.json();
      answer = data.markdown
        ? {
            from: "agent",
            wide: true,
            body: (
              <>
                <p>Listo. Guardé el análisis como <code>{data.mdPath.split("/").pop()}</code>.</p>
                <ReviewableAnalysis id={data.id} markdown={data.markdown} confirmed={false} corrected={false} />
              </>
            ),
          }
        : { from: "agent", body: errorAlert(data.error ?? "No se pudo analizar la sentencia.") };
    } catch {
      answer = { from: "agent", body: errorAlert("No se pudo conectar con el servidor.") };
    }
    add(answer);
    setPhase("done");
  }

  function reset() {
    setMessages([{ from: "agent", body: GREETING }]);
    setPhase("waiting");
  }

  return (
    <section
      className={`card ${styles.chat}`}
      aria-label="Conversación con Agent_Sentence"
      onDragOver={(e) => {
        if (phase !== "waiting") return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        setDragging(false);
        if (phase !== "waiting") return;
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) send(file);
      }}
    >
      {messages.map((m, i) => (
        <div key={i} className={`${styles.message} ${styles[m.from]} ${m.wide ? styles.wide : ""}`}>
          {m.from === "agent" && <AgentMark />}
          <div className={styles.body}>{m.body}</div>
        </div>
      ))}
      <div role="status" aria-live="polite" className={`${styles.message} ${styles.agent} ${styles.progress}`}>
        {phase === "sending" && (
          <>
            <span className={styles.spinner} aria-hidden="true" />
            <span>Analizando la sentencia… puede tardar un minuto.</span>
          </>
        )}
      </div>
      {phase === "waiting" && (
        <div className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`}>
          <svg className={styles.uploadIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
          </svg>
          <input
            ref={input}
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) send(file);
            }}
          />
          <button type="button" className="btn btn-primary" onClick={() => input.current?.click()}>
            Adjuntar PDF
          </button>
          <p>o arrastrá el archivo acá</p>
          <p className={styles.hint}>Sólo archivos PDF, de hasta 20 MB.</p>
        </div>
      )}
      {phase === "done" && (
        <div className={styles.actions}>
          <button type="button" className="btn btn-secondary" onClick={reset}>
            Nuevo análisis
          </button>
        </div>
      )}
    </section>
  );
}

function AgentMark() {
  return (
    <div className={styles.sender}>
      <span className={styles.mark} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2 22 7H2z" />
          <rect x="3" y="8.5" width="18" height="1.5" />
          <rect x="5" y="11.5" width="2.5" height="7" />
          <rect x="10.75" y="11.5" width="2.5" height="7" />
          <rect x="16.5" y="11.5" width="2.5" height="7" />
        </svg>
      </span>
      Agent_Sentence
    </div>
  );
}
