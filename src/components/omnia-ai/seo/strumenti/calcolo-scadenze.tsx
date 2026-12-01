"use client";

import { useState } from "react";
import { dataEstesa, formatta, giorniTraDate, spostaData, type TipoGiorni } from "@/lib/seo/strumenti/calcoli";
import { Campo, Casella, erroreSe, Risultato, Scelta, Strumento } from "./comuni";

type Modo = "sposta" | "intervallo";

export default function CalcoloScadenze() {
  const [modo, setModo] = useState<Modo>("sposta");
  const [tipo, setTipo] = useState<TipoGiorni>("calendario");
  const [verso, setVerso] = useState<"avanti" | "indietro">("avanti");
  const [includi, setIncludi] = useState(false);
  const [data, setData] = useState("");
  const [giorni, setGiorni] = useState("");
  const [inizio, setInizio] = useState("");
  const [fine, setFine] = useState("");
  const azzera = () => {
    setData("");
    setGiorni("");
    setInizio("");
    setFine("");
  };
  const eA = modo === "sposta" && data && giorni.trim() ? spostaData({ data, giorni }, { verso, tipo, includiPartenza: includi }) : null;
  const eB = modo === "intervallo" && inizio && fine ? giorniTraDate({ inizio, fine }, { tipo, contaEntrambe: includi }) : null;
  const esito = eA ?? eB;
  const errori = esito && !esito.ok ? esito.errori : undefined;
  const tipoTesto = tipo === "calendario" ? "di calendario" : "lavorativi (lun–ven)";

  return (
    <Strumento titolo="Calcola giorni e date">
      <Scelta<Modo>
        etichetta="Che cosa vuoi calcolare?"
        valore={modo}
        onCambia={setModo}
        opzioni={[
          { valore: "sposta", testo: "Data più o meno giorni" },
          { valore: "intervallo", testo: "Giorni tra due date" },
        ]}
      />
      <Scelta<TipoGiorni>
        etichetta="Quali giorni contare?"
        valore={tipo}
        onCambia={setTipo}
        opzioni={[
          { valore: "calendario", testo: "Di calendario" },
          { valore: "lavorativi", testo: "Dal lunedì al venerdì" },
        ]}
      />
      {modo === "sposta" ? (
        <>
          <Scelta<"avanti" | "indietro">
            etichetta="Verso"
            valore={verso}
            onCambia={setVerso}
            opzioni={[
              { valore: "avanti", testo: "Aggiungi giorni" },
              { valore: "indietro", testo: "Togli giorni" },
            ]}
          />
          <div className="omnia-tool-campi">
            <Campo etichetta="Data di partenza" tipo="data" valore={data} onCambia={setData} errore={errori?.data} />
            <Campo etichetta="Numero di giorni" tipo="intero" segnaposto="35" valore={giorni} onCambia={setGiorni} errore={erroreSe(errori, "giorni", giorni)} />
          </div>
          <Casella etichetta="Conta anche il giorno di partenza" valore={includi} onCambia={setIncludi} />
        </>
      ) : (
        <>
          <div className="omnia-tool-campi">
            <Campo etichetta="Data iniziale" tipo="data" valore={inizio} onCambia={setInizio} errore={errori?.inizio} />
            <Campo etichetta="Data finale" tipo="data" valore={fine} onCambia={setFine} errore={errori?.fine} />
          </div>
          <Casella etichetta="Conta sia la data iniziale sia quella finale" valore={includi} onCambia={setIncludi} />
        </>
      )}
      <Risultato
        vuoto={modo === "sposta" ? "Inserisci la data di partenza e il numero di giorni." : "Inserisci le due date."}
        righe={
          eA?.ok
            ? [
                { etichetta: "Data risultante", valore: dataEstesa(eA.risultato.data), principale: true },
                { etichetta: "Giorni contati", valore: `${formatta(eA.risultato.giorniContati, 0)} ${tipoTesto}` },
              ]
            : eB?.ok
              ? [
                  { etichetta: `Giorni ${tipoTesto}`, valore: formatta(eB.risultato.giorni, 0), principale: true },
                  ...(tipo === "calendario" ? [{ etichetta: "Pari a", valore: `${eB.risultato.settimane} settimane e ${eB.risultato.resto} giorni` }] : []),
                ]
              : null
        }
        avvisi={esito?.ok ? esito.avvisi : []}
        formula={
          eA?.ok ? (
            <p>
              {includi ? "Il giorno di partenza conta come primo giorno." : "Il conteggio parte dal giorno successivo (o precedente) alla data indicata."}{" "}
              {tipo === "lavorativi" ? "Sabato e domenica sono saltati; le festività non sono considerate." : "Tutti i giorni contano, festività comprese."}
            </p>
          ) : eB?.ok ? (
            <p>
              {includi ? "Contate entrambe le date." : "Data iniziale esclusa, data finale inclusa."} {tipo === "lavorativi" ? "Contati solo i giorni dal lunedì al venerdì; festività non considerate." : ""}
            </p>
          ) : undefined
        }
        testoCopia={eA?.ok ? `Data risultante: ${dataEstesa(eA.risultato.data)} (${eA.risultato.giorniContati} giorni ${tipoTesto})` : eB?.ok ? `Giorni ${tipoTesto}: ${eB.risultato.giorni}` : undefined}
        onAzzera={azzera}
      />
    </Strumento>
  );
}
