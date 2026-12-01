"use client";

// Componenti condivisi degli strumenti gratuiti (FASE 07). Regole comuni a tutti gli strumenti:
// - i valori restano nello stato del componente: nessun modulo inviabile, nessun attributo name, nessun parametro nell'indirizzo,
//   nessun salvataggio nel browser, nessun evento di analisi, nessuna chiamata di rete;
// - campi con etichetta, suggerimento e messaggio d'errore collegati (aria-describedby), tastiera e lettori di schermo;
// - risultato annunciato (aria-live), pulsanti «Azzera» e «Copia risultato».
import { useId, useState, type ReactNode } from "react";
import { copiaTesto } from "@/lib/seo/strumenti/copia";

export function Campo({
  etichetta,
  valore,
  onCambia,
  errore,
  suggerimento,
  unita,
  tipo = "decimale",
  segnaposto,
}: {
  etichetta: string;
  valore: string;
  onCambia: (v: string) => void;
  errore?: string;
  suggerimento?: string;
  unita?: string;
  tipo?: "decimale" | "intero" | "data";
  segnaposto?: string;
}) {
  const id = useId();
  const idAiuto = `${id}-aiuto`;
  const idErrore = `${id}-errore`;
  const descritto = [suggerimento ? idAiuto : "", errore ? idErrore : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="omnia-tool-campo">
      <label htmlFor={id}>{etichetta}</label>
      <div className="omnia-tool-input">
        <input
          id={id}
          type={tipo === "data" ? "date" : "text"}
          inputMode={tipo === "data" ? undefined : tipo === "intero" ? "numeric" : "decimal"}
          autoComplete="off"
          spellCheck={false}
          placeholder={segnaposto}
          value={valore}
          aria-invalid={errore ? true : undefined}
          aria-describedby={descritto}
          onChange={(e) => onCambia(e.target.value)}
        />
        {unita && <span className="omnia-tool-unita" aria-hidden="true">{unita}</span>}
      </div>
      {suggerimento && (
        <p className="omnia-tool-aiuto" id={idAiuto}>
          {suggerimento}
        </p>
      )}
      {errore && (
        <p className="omnia-tool-errore" id={idErrore}>
          {errore}
        </p>
      )}
    </div>
  );
}

/** Scelta tra modalità (gruppo di pulsanti radio con l'aspetto di schede). */
export function Scelta<T extends string>({ etichetta, valore, opzioni, onCambia }: { etichetta: string; valore: T; opzioni: { valore: T; testo: string }[]; onCambia: (v: T) => void }) {
  const nome = useId();
  return (
    <fieldset className="omnia-tool-scelta">
      <legend>{etichetta}</legend>
      <div className="omnia-tool-scelta-opzioni">
        {opzioni.map((o) => (
          <label key={o.valore} className={o.valore === valore ? "omnia-tool-scelta-attiva" : undefined}>
            {/* «name» qui serve solo a raggruppare i radio: non c'è un modulo da inviare */}
            <input type="radio" name={nome} checked={o.valore === valore} onChange={() => onCambia(o.valore)} />
            {o.testo}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Casella({ etichetta, valore, onCambia }: { etichetta: string; valore: boolean; onCambia: (v: boolean) => void }) {
  return (
    <label className="omnia-tool-casella">
      <input type="checkbox" checked={valore} onChange={(e) => onCambia(e.target.checked)} />
      {etichetta}
    </label>
  );
}

export type RigaRisultato = { etichetta: string; valore: string; principale?: boolean };

/** Riquadro del risultato: righe, avvisi, formula applicata con i valori, azioni. Annunciato ai lettori di schermo. */
export function Risultato({
  righe,
  avvisi = [],
  formula,
  testoCopia,
  onAzzera,
  vuoto,
}: {
  righe: RigaRisultato[] | null;
  avvisi?: string[];
  formula?: ReactNode;
  testoCopia?: string;
  onAzzera: () => void;
  vuoto: string;
}) {
  const [stato, setStato] = useState<"pronto" | "copiato" | "errore">("pronto");
  return (
    <div className="omnia-tool-risultato">
      <div aria-live="polite" aria-atomic="true">
        {righe ? (
          <dl>
            {righe.map((r) => (
              <div key={r.etichetta} className={r.principale ? "omnia-tool-principale" : undefined}>
                <dt>{r.etichetta}</dt>
                <dd>{r.valore}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="omnia-tool-vuoto">{vuoto}</p>
        )}
        {avvisi.map((a) => (
          <p key={a} className="omnia-tool-avviso">
            {a}
          </p>
        ))}
      </div>
      {righe && formula && <div className="omnia-tool-formula">{formula}</div>}
      <div className="omnia-tool-azioni">
        <button
          type="button"
          className="omnia-btn omnia-btn-s"
          disabled={!righe || !testoCopia}
          onClick={async () => {
            if (!testoCopia) return;
            const ok = await copiaTesto(testoCopia);
            setStato(ok ? "copiato" : "errore");
            setTimeout(() => setStato("pronto"), 2000);
          }}
        >
          <span aria-live="polite">{stato === "copiato" ? "Copiato" : stato === "errore" ? "Copia non riuscita" : "Copia risultato"}</span>
        </button>
        <button type="button" className="omnia-btn omnia-btn-s" onClick={onAzzera}>
          Azzera
        </button>
      </div>
    </div>
  );
}

/** Contenitore comune: titolo della sezione interattiva e nota sulla riservatezza dei valori. */
export function Strumento({ titolo, children }: { titolo: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="omnia-seo-sezione omnia-tool" aria-labelledby={id}>
      <h2 id={id}>{titolo}</h2>
      {children}
      <p className="micro omnia-tool-privacy">Il calcolo avviene nel tuo browser: i valori non vengono inviati né salvati.</p>
    </section>
  );
}

/** Mostra un errore solo dopo che l'utente ha scritto qualcosa in quel campo (niente rosso su una pagina appena aperta). */
export function erroreSe(errori: Record<string, string> | undefined, campo: string, valore: string): string | undefined {
  return valore.trim() ? errori?.[campo] : undefined;
}
