"use client";

import { useState } from "react";
import { euro, ivaDaImponibile, percento, scorporoIva } from "@/lib/seo/strumenti/calcoli";
import { Campo, erroreSe, Risultato, Scelta, Strumento } from "./comuni";

type Modo = "aggiungi" | "scorpora";

export default function CalcoloIva() {
  const [modo, setModo] = useState<Modo>("aggiungi");
  const [importo, setImporto] = useState("");
  const [aliquota, setAliquota] = useState("");
  const azzera = () => {
    setImporto("");
    setAliquota("");
  };
  const pronto = importo.trim() !== "" && aliquota.trim() !== "";
  const esito = !pronto ? null : modo === "aggiungi" ? ivaDaImponibile({ imponibile: importo, aliquota }) : scorporoIva({ lordo: importo, aliquota });
  const errori = esito && !esito.ok ? esito.errori : undefined;
  const r = esito?.ok ? esito.risultato : null;

  return (
    <Strumento titolo="Calcola l'IVA">
      <Scelta<Modo>
        etichetta="Che cosa vuoi calcolare?"
        valore={modo}
        onCambia={setModo}
        opzioni={[
          { valore: "aggiungi", testo: "Imponibile → IVA e totale" },
          { valore: "scorpora", testo: "Importo lordo → scorporo" },
        ]}
      />
      <div className="omnia-tool-campi">
        <Campo
          etichetta={modo === "aggiungi" ? "Imponibile" : "Importo lordo (IVA compresa)"}
          unita="€"
          segnaposto="1.000,00"
          valore={importo}
          onCambia={setImporto}
          errore={erroreSe(errori, modo === "aggiungi" ? "imponibile" : "lordo", importo)}
        />
        <Campo
          etichetta="Aliquota IVA"
          unita="%"
          segnaposto="Inseriscila tu"
          valore={aliquota}
          onCambia={setAliquota}
          errore={erroreSe(errori, "aliquota", aliquota)}
          suggerimento="L'aliquota applicabile alla prestazione non la decide lo strumento."
        />
      </div>
      <Risultato
        vuoto="Inserisci importo e aliquota per vedere il risultato."
        righe={
          r
            ? [
                { etichetta: "Imponibile", valore: euro(r.imponibile), principale: modo === "scorpora" },
                { etichetta: `IVA al ${percento(r.aliquota, 2)}`, valore: euro(r.imposta), principale: true },
                { etichetta: "Totale", valore: euro(r.totale), principale: modo === "aggiungi" },
              ]
            : null
        }
        formula={
          r &&
          (modo === "aggiungi" ? (
            <p>
              IVA = {euro(r.imponibile)} × {percento(r.aliquota, 2)} = {euro(r.imposta)}, arrotondata al centesimo. Totale = imponibile + IVA = {euro(r.totale)}.
            </p>
          ) : (
            <p>
              Imponibile = {euro(r.totale)} ÷ (1 + {percento(r.aliquota, 2)}) = {euro(r.imponibile)}, arrotondato al centesimo. IVA = lordo − imponibile = {euro(r.imposta)}.
            </p>
          ))
        }
        testoCopia={r ? `Imponibile ${euro(r.imponibile)} · IVA ${percento(r.aliquota, 2)} ${euro(r.imposta)} · totale ${euro(r.totale)}` : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
