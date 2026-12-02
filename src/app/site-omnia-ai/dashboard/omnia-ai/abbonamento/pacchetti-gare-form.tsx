"use client";

import { useActionState } from "react";
import { startAcquistoPacchettoGare, type StatoCheckoutOffertaPiattaforma } from "@/app/actions/omnia-ai-offerta-piattaforma";
import { formattaEuroOfferta, giornoItaliano, testoGare, testoPacchetto, type PacchettoVista } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";
import SpecifichePacchetto from "@/components/omnia-ai/specifiche-pacchetto";

// I pacchetti di gare riservati al cliente (offerta dedicata, migrazione 0148), acquistabili dalla pagina Abbonamento.
// Prezzo e gare li rilegge il server al momento del pagamento.

const initialState: StatoCheckoutOffertaPiattaforma = {};

function PacchettoForm({ pacchetto }: { pacchetto: PacchettoVista }) {
  const [state, formAction, pending] = useActionState(startAcquistoPacchettoGare, initialState);
  return (
    <form action={formAction} className="omnia-doc" style={{ alignItems: "center" }}>
      <input type="hidden" name="pacchettoId" value={pacchetto.id} />
      <div className="nome">
        <strong>Pacchetto {testoGare(pacchetto.gare)}</strong> — {testoPacchetto(pacchetto)}
        <SpecifichePacchetto pacchetto={pacchetto} />
        {pacchetto.scadeIl && <span style={{ display: "block", fontSize: 12, color: "var(--fioco)" }}>Acquistabile fino al {giornoItaliano(pacchetto.scadeIl)}</span>}
        {state.error && (
          <span className="omnia-messaggio-stato errore" style={{ display: "block", marginTop: 8 }}>
            {state.error}
          </span>
        )}
      </div>
      <span className="omnia-doc-azioni">
        <button type="submit" disabled={pending} className="omnia-btn omnia-btn-s omnia-btn-piccolo">
          {pending ? "Avvio pagamento..." : `Acquista — ${formattaEuroOfferta(pacchetto.prezzoCentesimi)}`}
        </button>
      </span>
    </form>
  );
}

export default function PacchettiGareForm({ pacchetti }: { pacchetti: PacchettoVista[] }) {
  if (pacchetti.length === 0) {
    return (
      <p className="omnia-elenco-vuoto" style={{ marginTop: 12 }}>
        Al momento non ci sono pacchetti disponibili per te: scrivici dalla pagina Contatti e te ne prepariamo uno.
      </p>
    );
  }
  return (
    <div style={{ marginTop: 16 }}>
      {pacchetti.map((p) => (
        <PacchettoForm key={p.id} pacchetto={p} />
      ))}
    </div>
  );
}
