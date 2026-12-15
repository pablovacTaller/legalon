import Chat from "./Chat";

export default function AnalizarPage() {
  return (
    <>
      <header className="page-header">
        <div>
          <h1>Analizar</h1>
          <p className="page-header-subtitle">
            Subí el PDF de una sentencia y Agent_Sentence te devuelve su análisis: partes, objeto, sumario, sumas y más.
          </p>
        </div>
      </header>
      <Chat />
    </>
  );
}
