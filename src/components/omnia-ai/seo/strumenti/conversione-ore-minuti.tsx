"use client";

import { useState } from "react";
import { decimaliInOreMinuti, formatta, minutiInOre, oreMinutiInDecimali } from "@/lib/seo/strumenti/calcoli";
import { Campo, erroreSe, Risultato, Scelta, Strumento } from "./comuni";

type Modo = "decimali" | "oreminuti" | "minuti";

const hm = (o: number, m: number) => `${formatta(o, 0)} h ${m} min`;

export default function ConversioneOreMinuti() {
  const [modo, setModo] = useState<Modo>("decimali");
  const [decimali, setDecimali] = useState("");
  const [ore, setOre] = useState("");
  const [minuti, setMinuti] = useState("");
  const [soloMinuti, setSoloMinuti] = useState("");
  const azzera = () => {
    setDecimali("");
    setOre("");
    setMinuti("");
    setSoloMinuti("");
  };
  const eA = modo === "decimali" && decimali.trim() ? decimaliInOreMinuti({ ore: decimali }) : null;
  const eB = modo === "oreminuti" && (ore.trim() || minuti.trim()) ? oreMinutiInDecimali({ ore, minuti }) : null;
  const eC = modo === "minuti" && soloMinuti.trim() ? minutiInOre({ minuti: soloMinuti }) : null;
  const esito = eA ?? eB ?? eC;
  const errori = esito && !esito.ok ? esito.errori : undefined;

  const righe = eA?.ok
    ? [{ etichetta: "Ore e minuti", valore: hm(eA.risultato.ore, eA.risultato.minuti), principale: true }]
    : eB?.ok
      ? [
          { etichetta: "Ore decimali", valore: `${formatta(eB.risultato.decimali, 2)} h`, principale: true },
          { etichetta: "Valore più preciso", valore: `${formatta(eB.risultato.decimali, 4, { minimi: 0 })} h` },
          { etichetta: "Minuti totali", valore: formatta(eB.risultato.minutiTotali, 2, { minimi: 0 }) },
        ]
      : eC?.ok
        ? [
            { etichetta: "Ore decimali", valore: `${formatta(eC.risultato.decimali, 2)} h`, principale: true },
            { etichetta: "Ore e minuti", valore: hm(eC.risultato.ore, eC.risultato.minuti) },
          ]
        : null;

  return (
    <Strumento titolo="Converti ore e minuti">
      <Scelta<Modo>
        etichetta="Che cosa vuoi convertire?"
        valore={modo}
        onCambia={setModo}
        opzioni={[
          { valore: "decimali", testo: "Ore decimali → ore e minuti" },
          { valore: "oreminuti", testo: "Ore e minuti → ore decimali" },
          { valore: "minuti", testo: "Minuti → ore" },
        ]}
      />
      <div className="omnia-tool-campi">
        {modo === "decimali" && <Campo etichetta="Ore decimali" unita="h" segnaposto="7,75" valore={decimali} onCambia={setDecimali} errore={erroreSe(errori, "ore", decimali)} suggerimento="Usa la virgola per i decimali: 7,75 = 7 ore e 45 minuti." />}
        {modo === "oreminuti" && (
          <>
            <Campo etichetta="Ore" tipo="intero" unita="h" segnaposto="7" valore={ore} onCambia={setOre} errore={erroreSe(errori, "ore", ore)} />
            <Campo etichetta="Minuti" unita="min" segnaposto="45" valore={minuti} onCambia={setMinuti} errore={erroreSe(errori, "minuti", minuti)} />
          </>
        )}
        {modo === "minuti" && <Campo etichetta="Minuti" unita="min" segnaposto="135" valore={soloMinuti} onCambia={setSoloMinuti} errore={erroreSe(errori, "minuti", soloMinuti)} />}
      </div>
      <Risultato
        vuoto="Inserisci un valore per vedere la conversione."
        righe={righe}
        avvisi={esito?.ok ? esito.avvisi : []}
        formula={
          eA?.ok ? (
            <p>Minuti = parte decimale × 60, arrotondati al minuto. Esempio: 0,75 h × 60 = 45 min.</p>
          ) : eB?.ok ? (
            <p>Ore decimali = ore + minuti ÷ 60. Nel risultato principale due decimali, arrotondati.</p>
          ) : eC?.ok ? (
            <p>Ore decimali = minuti ÷ 60; ore e minuti = quoziente e resto della divisione per 60.</p>
          ) : undefined
        }
        testoCopia={righe ? righe.map((r) => `${r.etichetta}: ${r.valore}`).join(" · ") : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
