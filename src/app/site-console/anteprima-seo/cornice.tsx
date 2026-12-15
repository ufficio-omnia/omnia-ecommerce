import type { ReactNode } from "react";
import TemaAnteprima from "./[id]/tema";

// Cornice comune delle anteprime private (AUT-2 BIS): foglio di stile del sito SOLO in questo documento (iframe), tema chiaro di base,
// clic sui collegamenti verso il sito pubblico in una nuova scheda, etichetta che dichiara che cosa si sta guardando.
export function CorniceAnteprima({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <>
      {/* foglio del sito caricato a mano di proposito: deve valere SOLO in questo documento (iframe), mai nella console */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/anteprima-seo-stile" precedence="default" />
      <TemaAnteprima />
      <p className="omnia-anteprima-console" style={{ margin: 0, padding: "6px 12px", fontSize: 12, fontFamily: "monospace", color: "#92400e", background: "#fef3c7", textAlign: "center" }}>
        ANTEPRIMA PRIVATA DELLA CONSOLE · {etichetta} · non pubblicata da qui
      </p>
      {children}
    </>
  );
}
