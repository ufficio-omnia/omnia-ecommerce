"use client";

import { useState } from "react";
import { euro, percento, percentualeDaImporti, ribassoDaPercentuale } from "@/lib/seo/strumenti/calcoli";
import { Campo, erroreSe, Risultato, Scelta, Strumento } from "./comuni";

type Modo = "percentuale" | "inverso";

export default function CalcoloRibasso() {
  const [modo, setModo] = useState<Modo>("percentuale");
  const [importo, setImporto] = useState("");
  const [percentuale, setPercentuale] = useState("");
  const [finale, setFinale] = useState("");
  const azzera = () => {
    setImporto("");
    setPercentuale("");
    setFinale("");
  };
  const pronto = modo === "percentuale" ? importo.trim() !== "" && percentuale.trim() !== "" : importo.trim() !== "" && finale.trim() !== "";
  const esito = !pronto ? null : modo === "percentuale" ? ribassoDaPercentuale({ importo, percentuale }) : percentualeDaImporti({ iniziale: importo, finale });
  const errori = esito && !esito.ok ? esito.errori : undefined;
  const r = esito?.ok ? esito.risultato : null;

  return (
    <Strumento titolo="Calcola il ribasso">
      <Scelta<Modo>
        etichetta="Che cosa vuoi calcolare?"
        valore={modo}
        onCambia={setModo}
        opzioni={[
          { valore: "percentuale", testo: "Importo e percentuale → ribasso" },
          { valore: "inverso", testo: "Due importi → percentuale" },
        ]}
      />
      <div className="omnia-tool-campi">
        <Campo
          etichetta="Importo iniziale"
          unita="€"
          segnaposto="100.000,00"
          valore={importo}
          onCambia={setImporto}
          errore={erroreSe(errori, modo === "percentuale" ? "importo" : "iniziale", importo)}
          suggerimento="Usa la virgola per i decimali."
        />
        {modo === "percentuale" ? (
          <Campo etichetta="Ribasso percentuale" unita="%" segnaposto="12,5" valore={percentuale} onCambia={setPercentuale} errore={erroreSe(errori, "percentuale", percentuale)} suggerimento="Da 0 a 100." />
        ) : (
          <Campo etichetta="Importo finale" unita="€" segnaposto="87.500,00" valore={finale} onCambia={setFinale} errore={erroreSe(errori, "finale", finale)} />
        )}
      </div>
      <Risultato
        vuoto="Inserisci i due valori per vedere il risultato."
        righe={
          r
            ? [
                { etichetta: "Ribasso percentuale", valore: percento(r.percentuale), principale: modo === "inverso" },
                { etichetta: "Importo del ribasso", valore: euro(r.importoRibasso), principale: modo === "percentuale" },
                { etichetta: "Importo risultante", valore: euro(r.importoRisultante), principale: modo === "percentuale" },
              ]
            : null
        }
        avvisi={esito?.ok ? esito.avvisi : []}
        formula={
          r &&
          (modo === "percentuale" ? (
            <p>
              Ribasso = {euro(r.importoIniziale)} × {percento(r.percentuale)} = {euro(r.importoRibasso)}. Importo risultante = {euro(r.importoIniziale)} − {euro(r.importoRibasso)} ={" "}
              {euro(r.importoRisultante)}.
            </p>
          ) : (
            <p>
              Percentuale = ({euro(r.importoIniziale)} − {euro(r.importoRisultante)}) ÷ {euro(r.importoIniziale)} × 100 = {percento(r.percentuale)}.
            </p>
          ))
        }
        testoCopia={r ? `Importo iniziale ${euro(r.importoIniziale)} · ribasso ${percento(r.percentuale)} = ${euro(r.importoRibasso)} · importo risultante ${euro(r.importoRisultante)}` : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
