import type { ReactNode } from "react";
import { PIANI } from "@/lib/omnia-ai-plans";
import { getCatalogoPiani } from "@/lib/omnia-ai-catalogo";
import type { OffertaPiattaforma, PacchettoGare } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";
import OffertaPiattaformaAttivazione from "./offerta-piattaforma-attivazione";

// Il riquadro dell'offerta dedicata per chi non è ancora abbonato (pagina di attivazione e pagina Abbonamento). Riceve offerta e
// pacchetti già letti dal server; al browser arrivano solo i dati da mostrare (niente note interne della console).
export default async function OffertaPiattaformaSezione({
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
  const catalogo = await getCatalogoPiani();
  const base = catalogo[offerta.pianoBase] ?? PIANI[offerta.pianoBase];
  return (
    <>
      <OffertaPiattaformaAttivazione
        offerta={{ id: offerta.id, prezzoCentesimi: offerta.prezzoCentesimi, nomePianoBase: base.nome, vociPianoBase: base.voci }}
        pacchetti={pacchetti.map((p) => ({ id: p.id, gare: p.gare, prezzoCentesimi: p.prezzoCentesimi, scadeIl: p.scadeIl }))}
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
