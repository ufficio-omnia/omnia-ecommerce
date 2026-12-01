"use client";

import { useState } from "react";
import { formatta, punteggioLineare } from "@/lib/seo/strumenti/calcoli";
import { Campo, Casella, erroreSe, Risultato, Strumento } from "./comuni";

const p = (x: number) => formatta(x, 2, { minimi: 0 });

export default function CalcoloPunteggioGara() {
  const [maxT, setMaxT] = useState("");
  const [maxE, setMaxE] = useState("");
  const [coefT, setCoefT] = useState("");
  const [coefE, setCoefE] = useState("");
  const [daRibassi, setDaRibassi] = useState(false);
  const [ribOff, setRibOff] = useState("");
  const [ribMax, setRibMax] = useState("");
  const azzera = () => {
    for (const f of [setMaxT, setMaxE, setCoefT, setCoefE, setRibOff, setRibMax]) f("");
  };
  const pronto = [maxT, maxE, coefT].every((x) => x.trim()) && (daRibassi ? ribOff.trim() && ribMax.trim() : coefE.trim());
  const esito = pronto
    ? punteggioLineare(
        daRibassi
          ? { massimoTecnico: maxT, massimoEconomico: maxE, coefficienteTecnico: coefT, ribassoOfferta: ribOff, ribassoMassimo: ribMax }
          : { massimoTecnico: maxT, massimoEconomico: maxE, coefficienteTecnico: coefT, coefficienteEconomico: coefE },
      )
    : null;
  const errori = esito && !esito.ok ? esito.errori : undefined;
  const r = esito?.ok ? esito.risultato : null;

  return (
    <Strumento titolo="Calcola il punteggio (esempio lineare)">
      <div className="omnia-tool-campi">
        <Campo etichetta="Punteggio tecnico massimo" segnaposto="70" valore={maxT} onCambia={setMaxT} errore={erroreSe(errori, "massimoTecnico", maxT)} suggerimento="Dal disciplinare della gara." />
        <Campo etichetta="Punteggio economico massimo" segnaposto="30" valore={maxE} onCambia={setMaxE} errore={erroreSe(errori, "massimoEconomico", maxE)} />
        <Campo etichetta="Coefficiente tecnico" segnaposto="0,80" valore={coefT} onCambia={setCoefT} errore={erroreSe(errori, "coefficienteTecnico", coefT)} suggerimento="Da 0 a 1." />
        {!daRibassi && <Campo etichetta="Coefficiente economico" segnaposto="0,90" valore={coefE} onCambia={setCoefE} errore={erroreSe(errori, "coefficienteEconomico", coefE)} suggerimento="Da 0 a 1." />}
      </div>
      <Casella etichetta="Ricava il coefficiente economico da due ribassi (formula lineare, solo come esempio)" valore={daRibassi} onCambia={setDaRibassi} />
      {daRibassi && (
        <div className="omnia-tool-campi">
          <Campo etichetta="Ribasso dell'offerta" unita="%" segnaposto="12" valore={ribOff} onCambia={setRibOff} errore={erroreSe(errori, "ribassoOfferta", ribOff)} />
          <Campo etichetta="Ribasso più alto tra le offerte" unita="%" segnaposto="15" valore={ribMax} onCambia={setRibMax} errore={erroreSe(errori, "ribassoMassimo", ribMax)} />
        </div>
      )}
      <Risultato
        vuoto="Inserisci punteggi massimi e coefficienti per vedere il risultato."
        righe={
          r
            ? [
                { etichetta: "Punteggio tecnico", valore: p(r.tecnico) },
                { etichetta: "Punteggio economico", valore: p(r.economico) },
                { etichetta: "Punteggio complessivo", valore: `${p(r.totale)} su ${p(r.massimoTotale)}`, principale: true },
              ]
            : null
        }
        avvisi={esito?.ok ? esito.avvisi : []}
        formula={
          r && (
            <p>
              Punteggio = coefficiente × punteggio massimo. Tecnico = {coefT.trim()} × {maxT.trim()} = {p(r.tecnico)}; economico = {formatta(r.coefficienteEconomico, 4, { minimi: 0 })} × {maxE.trim()} ={" "}
              {p(r.economico)}
              {daRibassi && <> (coefficiente economico = ribasso dell&apos;offerta ÷ ribasso più alto)</>}.
            </p>
          )
        }
        testoCopia={r ? `Tecnico ${p(r.tecnico)} · economico ${p(r.economico)} · complessivo ${p(r.totale)} su ${p(r.massimoTotale)}` : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
