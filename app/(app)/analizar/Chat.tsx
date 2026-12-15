"use client";

import { type ReactNode, useRef, useState } from "react";
import ReviewableAnalysis from "@/components/ReviewableAnalysis";

const MAX_BYTES = 20 * 1024 * 1024;
const GREETING = "Hola, soy Agent_Sentence. Adjuntá una sentencia en PDF y te devuelvo su resumen.";

type Message = { from: "agent" | "user"; body: ReactNode };

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([{ from: "agent", body: GREETING }]);
  const [phase, setPhase] = useState<"waiting" | "sending" | "done">("waiting");
  const input = useRef<HTMLInputElement>(null);

  const add = (m: Message) => setMessages((prev) => [...prev, m]);

  async function send(file: File) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      add({ from: "agent", body: `«${file.name}» no es un PDF. Sólo se aceptan archivos .pdf.` });
      return;
    }
    if (file.size > MAX_BYTES) {
      add({ from: "agent", body: `«${file.name}» supera el máximo de 20 MB.` });
      return;
    }
    setPhase("sending");
    add({ from: "user", body: `📄 ${file.name}` });

    let answer: ReactNode;
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/analyses", { method: "POST", body: form });
      const data = await res.json();
      answer = data.markdown ? (
        <>
          <p>Listo. Guardé el análisis como <code>{data.mdPath.split("/").pop()}</code>.</p>
          <ReviewableAnalysis id={data.id} markdown={data.markdown} confirmed={false} corrected={false} />
        </>
      ) : (
        <p className="error">{data.error ?? "No se pudo analizar la sentencia."}</p>
      );
    } catch {
      answer = <p className="error">No se pudo conectar con el servidor.</p>;
    }
    add({ from: "agent", body: answer });
    setPhase("done");
  }

  function reset() {
    setMessages([{ from: "agent", body: GREETING }]);
    setPhase("waiting");
  }

  return (
    <div
      className="chat"
      onDragOver={(e) => phase === "waiting" && e.preventDefault()}
      onDrop={(e) => {
        if (phase !== "waiting") return;
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) send(file);
      }}
    >
      {messages.map((m, i) => (
        <div key={i} className={`bubble ${m.from}`}>
          {m.body}
        </div>
      ))}
      {phase === "sending" && (
        <div className="bubble agent">Analizando la sentencia… puede tardar un minuto.</div>
      )}
      <div className="chat-actions">
        {phase === "waiting" && (
          <>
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
            <button type="button" onClick={() => input.current?.click()}>
              Adjuntar PDF
            </button>
            <span>o arrastrá el archivo acá</span>
          </>
        )}
        {phase === "done" && (
          <button type="button" onClick={reset}>
            Nuevo análisis
          </button>
        )}
      </div>
    </div>
  );
}
