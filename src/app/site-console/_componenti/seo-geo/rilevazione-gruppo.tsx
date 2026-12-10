"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { costoPrevistoGruppo, eseguiGruppo, type RispostaServer, type StatoGruppo, type VoceGruppo } from "@/lib/seo-console/rank/gruppo";
import { MAX_PER_GRUPPO } from "@/lib/seo-console/rank/rete";

// Invio a gruppi del Rank Tracker (AUT-SERP QUATER BIS): fino a MAX_PER_GRUPPO keyword selezionate, inviate al server UNA alla volta e in
// sequenza (rank/gruppo.ts). Nessuno stato salvato nel browser: chiudendo o ricaricando la pagina nessuna altra keyword parte.
// Tutte le regole (amministratore, attivazione, riserva, tetto, doppioni, attendibilità) restano nell'azione del server.
const usd = (n: number) => `${n.toLocaleString("it-IT", { minimumFractionDigits: 3, maximumFractionDigits: 4 })} USD`;
const ETICHETTA_STATO: Record<string, string> = { completata: "attendibile", non_attendibile: "NON attendibile", fallita: "errore", incerta: "ESITO INCERTO", non_avviata: "non avviata", errore: "errore" };

export default function RilevazioneGruppo({
  azione,
  voci,
  residuoUsd,
  children,
}: {
  azione: (s: null, f: FormData) => Promise<RispostaServer>;
  voci: VoceGruppo[];
  residuoUsd: number | null;
  children: ReactNode;
}) {
  const [stato, setStato] = useState<StatoGruppo | null>(null);
  const [scelte, setScelte] = useState<VoceGruppo[]>([]);
  const fermati = useRef(false);
  const [interruzione, setInterruzione] = useState(false);
  const inCorso = stato?.fase === "in_corso";

  // durante l'elaborazione il browser avvisa prima di chiudere: la keyword già inviata prosegue sul server, le altre non partono
  useEffect(() => {
    if (!inCorso) return;
    const avvisa = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avvisa);
    return () => window.removeEventListener("beforeunload", avvisa);
  }, [inCorso]);

  const selezionate = (form: HTMLFormElement) => {
    const ids = new FormData(form).getAll("id").map(Number);
    return ids.map((id) => voci.find((v) => v.id === id)).filter((v): v is VoceGruppo => !!v);
  };

  async function avvia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inCorso) return;
    const gruppo = selezionate(e.currentTarget);
    fermati.current = false;
    setInterruzione(false);
    const ciclo = crypto.randomUUID();
    await eseguiGruppo(
      gruppo,
      (v) => {
        const f = new FormData();
        f.append("id", String(v.id));
        f.append("ciclo", ciclo);
        return azione(null, f);
      },
      { interrotto: () => fermati.current, aggiorna: setStato, residuoUsd },
    );
  }

  return (
    <form onSubmit={avvia} onChange={(e) => setScelte(selezionate(e.currentTarget))} className="cn-seo-modulo">
      <fieldset disabled={inCorso} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {children}
      </fieldset>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="submit" className="cn-btn primario" disabled={inCorso || !scelte.length || scelte.length > MAX_PER_GRUPPO}>
          {inCorso ? "Rilevazione in corso…" : `Rileva le keyword selezionate (max ${MAX_PER_GRUPPO}, una alla volta)`}
        </button>
        {inCorso && (
          <button
            type="button"
            className="cn-btn"
            onClick={() => {
              fermati.current = true;
              setInterruzione(true);
            }}
            disabled={interruzione}
          >
            Interrompi dopo la keyword in corso
          </button>
        )}
        <span className="cn-seo-fonte">
          {scelte.length} selezionate{scelte.length > MAX_PER_GRUPPO ? ` (troppe: al massimo ${MAX_PER_GRUPPO})` : ""} · costo massimo previsto {usd(costoPrevistoGruppo(scelte))}
          {residuoUsd !== null && ` · residuo del tetto ${usd(Math.max(0, residuoUsd))}`}
        </span>
      </div>
      {stato && (
        <div role="status" className="cn-seo-stato" style={{ display: "block" }}>
          <p>
            <b>
              {stato.fase === "in_corso" ? "In corso" : stato.fase === "concluso" ? "Gruppo concluso" : stato.fase === "interrotto" ? "Gruppo interrotto" : "Gruppo FERMATO"}
            </b>
            {stato.corrente && <> · keyword corrente: «{stato.corrente.keyword}» (può richiedere fino a 4 minuti e mezzo)</>}
            {" · "}completate {stato.completate} · ancora da elaborare {stato.daElaborare} · costo previsto {usd(stato.costoPrevistoUsd)} · costo effettivo {usd(stato.costoEffettivoUsd)}
            {stato.costoIncerto && " + operazioni con costo da riconciliare"}
          </p>
          {stato.fase === "in_corso" && interruzione && <p className="cn-seo-fonte">Interruzione richiesta: la keyword in corso termina sul fornitore, le successive non partiranno.</p>}
          {stato.motivoArresto && <p className={stato.fase === "interrotto" ? "cn-seo-fonte" : "cn-seo-problemi"}>Motivo: {stato.motivoArresto}</p>}
          {stato.esiti.length > 0 && (
            <ul className="cn-seo-elenco">
              {stato.esiti.map((x, i) => (
                <li key={i}>
                  «{x.keyword}»: {ETICHETTA_STATO[x.stato] ?? x.stato}
                  {x.costoUsd !== null ? ` · ${usd(x.costoUsd)}` : " · costo da riconciliare"} — {x.messaggio}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
