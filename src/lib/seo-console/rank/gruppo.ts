// Invio a gruppi del Rank Tracker (AUT-SERP QUATER BIS). Con resolve_goto_urls una chiamata può durare fino a 260 s, quindi il server
// rileva UNA keyword per richiesta (MAX_PER_INVIO = 1). Per non obbligare a un clic per keyword, il BROWSER invia un gruppo di al massimo
// MAX_PER_GRUPPO keyword in SEQUENZA: una richiesta alla volta, la successiva parte solo dopo la conclusione CORRETTA della precedente.
// Niente orchestratore persistente, cron o migrazioni: lo stato del gruppo vive solo nella pagina aperta. Se la pagina viene chiusa o
// ricaricata nessuna altra keyword parte; la richiesta già inviata al server prosegue e si chiude da sola (registrata o «incerta»), e le
// protezioni della 0152 (riserva atomica, blocco di 20 ore, riconciliazione) impediscono di ripetere operazioni concluse o incerte.
// Modulo PURO: nessun React, nessuna rete; l'invio vero è la funzione «invia» passata dal componente (l'azione del server).
import { MAX_PER_GRUPPO } from "./rete";

/** Esito di UNA rilevazione restituito dal server (avviaRilevazioni con una sola keyword). */
export type EsitoSingolo = {
  keywordId: number;
  keyword: string;
  /** completata = attendibile e registrata; non_avviata = nessuna chiamata al fornitore (blocco, tetto, autorizzazione, tempo) */
  stato: "completata" | "non_attendibile" | "fallita" | "incerta" | "non_avviata";
  qualita: string | null;
  /** costo effettivo comunicato dal fornitore; null = sconosciuto (operazione incerta, riserva mantenuta) */
  costoUsd: number | null;
  riservatoUsd: number | null;
  /** true SOLO se la keyword è stata rilevata in modo attendibile e senza anomalie: unica condizione per proseguire */
  continua: boolean;
  motivo: string;
};
export type RispostaServer = { ok: boolean; messaggio: string; rilevazione?: EsitoSingolo };
export type VoceGruppo = { id: number; keyword: string; costoPrevistoUsd: number };

export type StatoGruppo = {
  fase: "pronto" | "in_corso" | "concluso" | "fermato" | "interrotto";
  corrente: VoceGruppo | null;
  completate: number;
  daElaborare: number;
  costoPrevistoUsd: number;
  costoEffettivoUsd: number;
  /** almeno un'operazione ha costo sconosciuto: il costo effettivo progressivo è un minimo */
  costoIncerto: boolean;
  esiti: { keyword: string; stato: EsitoSingolo["stato"] | "errore"; qualita: string | null; costoUsd: number | null; messaggio: string }[];
  motivoArresto: string | null;
};

const arrotonda = (n: number) => Math.round(n * 10_000) / 10_000;
export const costoPrevistoGruppo = (voci: VoceGruppo[]) => arrotonda(voci.reduce((s, v) => s + v.costoPrevistoUsd, 0));

/** Controlli prima di partire: da 1 a MAX_PER_GRUPPO keyword distinte e costo previsto entro il residuo del tetto (se noto). */
export function controllaGruppo(voci: VoceGruppo[], residuoUsd: number | null): string | null {
  if (!voci.length) return "Seleziona almeno una keyword.";
  if (voci.length > MAX_PER_GRUPPO) return `Seleziona al massimo ${MAX_PER_GRUPPO} keyword per gruppo.`;
  if (new Set(voci.map((v) => v.id)).size !== voci.length) return "Keyword ripetute nel gruppo.";
  const previsto = costoPrevistoGruppo(voci);
  if (residuoUsd !== null && previsto > residuoUsd + 1e-9) return `Budget insufficiente: costo massimo previsto ${previsto} USD, residuo del tetto ${arrotonda(Math.max(0, residuoUsd))} USD.`;
  return null;
}

export function statoIniziale(voci: VoceGruppo[]): StatoGruppo {
  return { fase: "pronto", corrente: null, completate: 0, daElaborare: voci.length, costoPrevistoUsd: costoPrevistoGruppo(voci), costoEffettivoUsd: 0, costoIncerto: false, esiti: [], motivoArresto: null };
}

/**
 * Elabora il gruppo in sequenza. Per ogni keyword: controlla l'interruzione, invia UNA richiesta, ATTENDE la risposta, controlla l'esito.
 * La successiva parte solo se l'esito ha continua = true. Qualunque altro caso (non attendibile, errore, esito economico incerto, timeout,
 * anomalia di costo, budget, autorizzazione persa, eccezione di rete) ferma l'intero gruppo. Nessun nuovo tentativo, mai.
 * «interrompi» non annulla la richiesta già inviata: impedisce solo l'avvio delle successive.
 */
export async function eseguiGruppo(
  voci: VoceGruppo[],
  invia: (v: VoceGruppo) => Promise<RispostaServer>,
  opz: { interrotto: () => boolean; aggiorna: (s: StatoGruppo) => void; residuoUsd?: number | null },
): Promise<StatoGruppo> {
  let s = statoIniziale(voci);
  const pubblica = (cambi: Partial<StatoGruppo>) => {
    s = { ...s, ...cambi };
    opz.aggiorna(s);
  };
  const errore = controllaGruppo(voci, opz.residuoUsd ?? null);
  if (errore) {
    pubblica({ fase: "fermato", motivoArresto: errore });
    return s;
  }
  pubblica({ fase: "in_corso" });
  for (const v of voci) {
    if (opz.interrotto()) {
      pubblica({ fase: "interrotto", corrente: null, motivoArresto: "interrotto dall'amministratore: le keyword restanti non sono partite" });
      return s;
    }
    pubblica({ corrente: v });
    let r: RispostaServer;
    try {
      r = await invia(v);
    } catch {
      // la richiesta può essere arrivata al server: nessun nuovo tentativo, l'eventuale operazione si controlla nello storico
      pubblica({ fase: "fermato", corrente: null, costoIncerto: true, esiti: [...s.esiti, { keyword: v.keyword, stato: "errore", qualita: null, costoUsd: null, messaggio: "risposta del server non ricevuta: controllare lo storico e le operazioni da riconciliare" }], motivoArresto: "risposta del server non ricevuta" });
      return s;
    }
    const e = r.rilevazione;
    const costo = e?.costoUsd ?? null;
    const chiamato = !!e && e.stato !== "non_avviata";
    pubblica({
      corrente: null,
      completate: s.completate + (chiamato ? 1 : 0),
      daElaborare: s.daElaborare - 1,
      costoEffettivoUsd: arrotonda(s.costoEffettivoUsd + (costo ?? 0)),
      costoIncerto: s.costoIncerto || (chiamato && costo === null),
      esiti: [...s.esiti, { keyword: v.keyword, stato: e?.stato ?? "errore", qualita: e?.qualita ?? null, costoUsd: costo, messaggio: r.messaggio }],
    });
    if (!r.ok || !e || !e.continua) {
      pubblica({ fase: "fermato", motivoArresto: e?.motivo || r.messaggio || "esito non valido" });
      return s;
    }
  }
  pubblica({ fase: "concluso", corrente: null });
  return s;
}
