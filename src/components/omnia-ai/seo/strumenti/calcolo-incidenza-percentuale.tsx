"use client";

import { useState } from "react";
import { formatta, incidenza, parteDaPercentuale, percento } from "@/lib/seo/strumenti/calcoli";
import { Campo, erroreSe, Risultato, Scelta, Strumento } from "./comuni";

type Modo = "incidenza" | "parte";

export default function CalcoloIncidenza() {
  const [modo, setModo] = useState<Modo>("incidenza");
  const [parte, setParte] = useState("");
  const [totale, setTotale] = useState("");
  const [perc, setPerc] = useState("");
  const azzera = () => {
    setParte("");
    setTotale("");
    setPerc("");
  };
  const esitoA = modo === "incidenza" && parte.trim() && totale.trim() ? incidenza({ parte, totale }) : null;
  const esitoB = modo === "parte" && perc.trim() && totale.trim() ? parteDaPercentuale({ percentuale: perc, totale }) : null;
  const esito = esitoA ?? esitoB;
  const errori = esito && !esito.ok ? esito.errori : undefined;
  const num = (x: number, d = 2) => formatta(x, d, { minimi: 0 });

  return (
    <Strumento titolo="Calcola l'incidenza percentuale">
      <Scelta<Modo>
        etichetta="Che cosa vuoi calcolare?"
        valore={modo}
        onCambia={setModo}
        opzioni={[
          { valore: "incidenza", testo: "Parte e totale → percentuale" },
          { valore: "parte", testo: "Percentuale e totale → parte" },
        ]}
      />
      <div className="omnia-tool-campi">
        {modo === "incidenza" ? (
          <Campo etichetta="Valore parziale" segnaposto="35.000" valore={parte} onCambia={setParte} errore={erroreSe(errori, "parte", parte)} suggerimento="Nella stessa unità del totale (euro, ore, metri quadri…)." />
        ) : (
          <Campo etichetta="Percentuale" unita="%" segnaposto="35" valore={perc} onCambia={setPerc} errore={erroreSe(errori, "percentuale", perc)} />
        )}
        <Campo etichetta="Valore complessivo" segnaposto="100.000" valore={totale} onCambia={setTotale} errore={erroreSe(errori, "totale", totale)} />
      </div>
      <Risultato
        vuoto="Inserisci i due valori per vedere il risultato."
        righe={
          esitoA?.ok
            ? [{ etichetta: "Incidenza", valore: percento(esitoA.risultato.percentuale, 2), principale: true }]
            : esitoB?.ok
              ? [{ etichetta: "Valore parziale", valore: num(esitoB.risultato.parte), principale: true }]
              : null
        }
        avvisi={esito?.ok ? esito.avvisi : []}
        formula={
          esitoA?.ok ? (
            <p>
              Incidenza = valore parziale ÷ valore complessivo × 100 = {percento(esitoA.risultato.percentuale, 4)} (nel risultato arrotondata a due decimali).
            </p>
          ) : esitoB?.ok ? (
            <p>Valore parziale = valore complessivo × percentuale ÷ 100 = {num(esitoB.risultato.parte, 4)}.</p>
          ) : undefined
        }
        testoCopia={esitoA?.ok ? `Incidenza: ${percento(esitoA.risultato.percentuale, 2)}` : esitoB?.ok ? `Valore parziale: ${num(esitoB.risultato.parte)}` : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
