"use client";

import { useState } from "react";
import { formatta, riparametra } from "@/lib/seo/strumenti/calcoli";
import { Campo, erroreSe, Risultato, Strumento } from "./comuni";

const p = (x: number) => formatta(x, 2, { minimi: 0 });
const MASSIMO_RIGHE = 30;

export default function CalcoloRiparametrazione() {
  const [massimo, setMassimo] = useState("");
  const [punteggi, setPunteggi] = useState<string[]>(["", "", ""]);
  const azzera = () => {
    setMassimo("");
    setPunteggi(["", "", ""]);
  };
  const compilati = punteggi.filter((x) => x.trim());
  const pronto = massimo.trim() !== "" && compilati.length >= 2;
  const esito = pronto ? riparametra({ punteggi: compilati, massimo }) : null;
  const errori = esito && !esito.ok ? esito.errori : undefined;
  const r = esito?.ok ? esito.risultato : null;
  // gli errori dei punteggi sono indicizzati sui soli campi compilati: si riportano alla riga giusta
  const erroreRiga = (i: number) => {
    if (!punteggi[i].trim()) return undefined;
    const k = punteggi.slice(0, i + 1).filter((x) => x.trim()).length - 1;
    return errori?.[`p${k}`];
  };

  return (
    <Strumento titolo="Riparametra i punteggi">
      <div className="omnia-tool-campi">
        <Campo etichetta="Punteggio massimo di riferimento" segnaposto="70" valore={massimo} onCambia={setMassimo} errore={erroreSe(errori, "massimo", massimo)} suggerimento="Il punteggio che riceve l'offerta migliore dopo la riparametrazione." />
      </div>
      <fieldset className="omnia-tool-elenco">
        <legend>Punteggi da riparametrare</legend>
        {punteggi.map((v, i) => (
          <div key={i} className="omnia-tool-riga">
            <Campo etichetta={`Offerta ${i + 1}`} segnaposto={["52,4", "47,1", "38"][i] ?? ""} valore={v} onCambia={(x) => setPunteggi((a) => a.map((y, j) => (j === i ? x : y)))} errore={erroreRiga(i)} />
            {punteggi.length > 2 && (
              <button type="button" className="omnia-tool-togli" onClick={() => setPunteggi((a) => a.filter((_, j) => j !== i))} aria-label={`Togli l'offerta ${i + 1}`}>
                Togli
              </button>
            )}
          </div>
        ))}
        {punteggi.length < MASSIMO_RIGHE && (
          <button type="button" className="omnia-btn omnia-btn-s omnia-tool-aggiungi" onClick={() => setPunteggi((a) => [...a, ""])}>
            Aggiungi un punteggio
          </button>
        )}
      </fieldset>
      {r && (
        <div className="omnia-seo-tabella omnia-tool-tabella" tabIndex={0} role="region" aria-label="Tabella dei punteggi riparametrati">
          <table>
            <thead>
              <tr>
                <th scope="col">Offerta</th>
                <th scope="col">Punteggio</th>
                <th scope="col">Riparametrato</th>
              </tr>
            </thead>
            <tbody>
              {r.righe.map((x) => (
                <tr key={x.indice}>
                  <th scope="row">{x.indice}</th>
                  <td>{p(x.punteggio)}</td>
                  <td>{p(x.riparametrato)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Risultato
        vuoto="Inserisci il massimo di riferimento e almeno due punteggi."
        righe={r ? [{ etichetta: "Punteggio più alto inserito", valore: p(r.piuAlto) }, { etichetta: "Fattore applicato", valore: r.fattore === null ? "non applicabile" : formatta(r.fattore, 4, { minimi: 0 }), principale: true }] : null}
        avvisi={esito?.ok ? esito.avvisi : []}
        formula={
          r && r.fattore !== null ? (
            <p>
              Punteggio riparametrato = punteggio ÷ {p(r.piuAlto)} × {massimo.trim()}. L&apos;offerta con il punteggio più alto riceve {massimo.trim()}, le altre in proporzione.
            </p>
          ) : undefined
        }
        testoCopia={r ? r.righe.map((x) => `Offerta ${x.indice}: ${p(x.punteggio)} → ${p(x.riparametrato)}`).join("\n") : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
