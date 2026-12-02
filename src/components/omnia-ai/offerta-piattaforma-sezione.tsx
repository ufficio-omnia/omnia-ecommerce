import type { ReactNode } from "react";
import { pacchettoVista, type OffertaPiattaforma, type PacchettoGare } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";
import OffertaPiattaformaAttivazione from "./offerta-piattaforma-attivazione";

// Il riquadro dell'offerta dedicata per chi non è ancora abbonato (pagina di attivazione e pagina Abbonamento). Riceve offerta e
// pacchetti già letti dal server; al browser arrivano solo i dati da mostrare (niente note interne della console).
export default function OffertaPiattaformaSezione({
  offerta,
  pacchetti,
  documenti,
  children,
}: {
  offerta: OffertaPiattaforma;
  pacchetti: PacchettoGare[];
  documenti: { condizioniVersion: number; privacyVersion: number; allegatoVersion: number | null };
  // il modulo dei piani di listino, che resta disponibile ma chiuso sotto l'offerta
  children?: ReactNode;
}) {
  return (
    <>
      <OffertaPiattaformaAttivazione
        offerta={{ id: offerta.id, prezzoCentesimi: offerta.prezzoCentesimi }}
        pacchetti={pacchetti.map(pacchettoVista)}
        condizioniVersion={documenti.condizioniVersion}
        privacyVersion={documenti.privacyVersion}
        allegatoVersion={documenti.allegatoVersion}
      />
      {children && (
        <details className="omnia-riquadro" style={{ marginTop: 32 }}>
          <summary style={{ cursor: "pointer" }}>Preferisci un piano a listino, con le gare incluse ogni mese?</summary>
          <div style={{ marginTop: 16 }}>{children}</div>
        </details>
      )}
    </>
  );
}
