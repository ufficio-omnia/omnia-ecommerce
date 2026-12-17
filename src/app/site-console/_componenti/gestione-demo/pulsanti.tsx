"use client";

import { useActionState } from "react";
import { sincronizzaOra, verificaCollegamenti, type EsitoCollegamenti, type EsitoGestioneDemo } from "../../azioni/gestione-demo";

// Gestione Demo — pulsanti senza campi (sincronizzazione in sola lettura, verifica dei collegamenti), con l'esito accanto.

export function PulsanteSincronizza() {
  const [stato, esegui, inCorso] = useActionState<EsitoGestioneDemo>(() => sincronizzaOra(), {});
  return (
    <form action={esegui} className="cn-azione">
      <button type="submit" className="cn-btn piccolo" disabled={inCorso}>
        {inCorso ? "Sincronizzo…" : "Sincronizza ora (sola lettura)"}
      </button>
      {stato.errore && (
        <span className="cn-azione-errore" role="alert">
          {stato.errore}
        </span>
      )}
      {stato.avviso && (
        <span className={stato.ok ? "cn-azione-ok" : "cn-azione-avviso"} role="status">
          {stato.avviso}
        </span>
      )}
    </form>
  );
}

export function PulsanteCollegamenti() {
  const [stato, esegui, inCorso] = useActionState<EsitoCollegamenti>(() => verificaCollegamenti(), {});
  return (
    <form action={esegui}>
      <div className="cn-azione">
        <button type="submit" className="cn-btn piccolo" disabled={inCorso}>
          {inCorso ? "Verifico…" : "Verifica collegamenti Google e Resend"}
        </button>
        {stato.errore && (
          <span className="cn-azione-errore" role="alert">
            {stato.errore}
          </span>
        )}
      </div>
      {stato.google && (
        <dl className="cn-dl" style={{ padding: "6px 0 0" }}>
          <div>
            <dt>Google Calendar</dt>
            <dd>{stato.google}</dd>
          </div>
          <div>
            <dt>Resend</dt>
            <dd>{stato.resend}</dd>
          </div>
        </dl>
      )}
    </form>
  );
}
