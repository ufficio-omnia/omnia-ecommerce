// Evidenze della FASE 09 TER per il dossier strategico: esplorazioni dei concorrenti (numeri CONTATI su dati pubblici) e fatti della
// ricerca specialistica VERIFICATI e APPROVATI da una persona. Puro: le letture dal database le fa il chiamante.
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
    const funz = r.funzionalita.slice(0, 5);
    for (const f of funz) out.push({ concorrente: x.nome, testo: `funzionalità dichiarata: ${f.nome} (${f.pagine} pagine)`, url: f.esempio, data });
    if (r.differenze.nuove.length) out.push({ concorrente: x.nome, testo: `${r.differenze.nuove.length} pagine nuove dall'esplorazione precedente`, url: r.differenze.nuove[0] ?? null, data });
  }
  return out.slice(0, 50);
}

export const evidenzeFatti = (f: FattoRicercaDb[]) => f.filter((x) => x.verifica === "verificato" && x.revisione === "approvato").map((x) => ({ testo: x.testo, url: x.url, data: (x.data_fonte ?? x.rivisto_il ?? "").slice(0, 10) || "data non nota" }));
