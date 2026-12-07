// Evidenze della FASE 09 TER per il dossier strategico: esplorazioni dei concorrenti (numeri CONTATI su dati pubblici) e fatti della
// ricerca specialistica VERIFICATI e APPROVATI da una persona. Puro: le letture dal database le fa il chiamante.
import { ETICHETTA_LIVELLO_EVIDENZA } from "./concorrenti/contenuto";
import type { RiepilogoEsplorazione } from "./concorrenti/esplorazione";
import type { FattoRicercaDb } from "./intelligence-db";

export type EsplorazioneRiassunta = { nome: string; completata_il: string | null; riepilogo: RiepilogoEsplorazione | null };

export function evidenzeEsplorazioni(e: EsplorazioneRiassunta[]): { concorrente: string; testo: string; url: string | null; data: string }[] {
  const out: { concorrente: string; testo: string; url: string | null; data: string }[] = [];
  for (const x of e) {
    const r = x.riepilogo;
    if (!r) continue;
    const data = (x.completata_il ?? "").slice(0, 10) || "data non nota";
    out.push({ concorrente: x.nome, testo: `${r.urlElencati}${r.urlTroncati ? "+" : ""} URL nelle sitemap; ${r.frequenza.ultimi90} con lastmod negli ultimi 90 giorni (${r.frequenza.nota})`, url: null, data });
    const fam = r.famiglie.slice(0, 4).map((f) => `${f.famiglia} ${f.url}`).join(", ");
    if (fam) out.push({ concorrente: x.nome, testo: `sezioni principali: ${fam}`, url: null, data });
    // AUT-1 BIS: funzionalità come EVIDENZA CONTESTUALE (livello, estratto, pagina); i riepiloghi precedenti (solo conteggi, menu
    // compresi) non entrano. «Nuove» solo dopo la prima rilevazione e solo con il calcolo corretto.
    for (const f of r.funzionalita.filter((f) => f.evidenze?.length && f.livello && f.livello !== "menu").slice(0, 5)) {
      const e = f.evidenze![0];
      out.push({ concorrente: x.nome, testo: `funzionalità «${f.nome}» ${ETICHETTA_LIVELLO_EVIDENZA[e.livello]}: «${e.estratto.slice(0, 160)}»`, url: e.url, data: e.data || data });
    }
    if (r.versione && !r.differenze.baseline && r.differenze.nuove.length) out.push({ concorrente: x.nome, testo: `${r.differenze.nuoveTotale ?? r.differenze.nuove.length} URL nuovi dall'esplorazione precedente${r.differenze.precedenteCompleta === false ? " (censimento precedente incompleto)" : ""}`, url: r.differenze.nuove[0] ?? null, data });
    if (r.versione && r.differenze.baseline) out.push({ concorrente: x.nome, testo: "prima rilevazione: baseline iniziale, differenze non ancora disponibili", url: null, data });
  }
  return out.slice(0, 50);
}

export const evidenzeFatti = (f: FattoRicercaDb[]) => f.filter((x) => x.verifica === "verificato" && x.revisione === "approvato").map((x) => ({ testo: x.testo, url: x.url, data: (x.data_fonte ?? x.rivisto_il ?? "").slice(0, 10) || "data non nota" }));
