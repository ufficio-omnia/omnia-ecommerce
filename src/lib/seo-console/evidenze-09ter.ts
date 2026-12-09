// Evidenze della FASE 09 TER per il dossier strategico: esplorazioni dei concorrenti (numeri CONTATI su dati pubblici) e fatti della
// ricerca specialistica VERIFICATI e APPROVATI da una persona. Puro: le letture dal database le fa il chiamante.
import { ETICHETTA_LIVELLO_EVIDENZA } from "./concorrenti/contenuto";
import type { RiepilogoEsplorazione } from "./concorrenti/esplorazione";
import type { FunzionalitaOsservata } from "./concorrenti/ingresso-crescita";
import { ETICHETTE_TIPO_PAGINA, VERSIONE_TIPO_PAGINA } from "./concorrenti/tipo-pagina";
import type { FattoRicercaDb } from "./intelligence-db";

export type EsplorazioneRiassunta = { nome: string; completata_il: string | null; riepilogo: RiepilogoEsplorazione | null };

/**
 * AUT-1 QUATER (C5): le funzionalità entrano nel dossier SOLO riclassificate per tipologia della pagina (`classificate`, per nome del
 * concorrente, dalle stesse evidenze del livello 1). Pagine prodotto, funzionalità, commerciali e di documentazione → affermazioni
 * commerciali dei concorrenti (mai funzionalità collaudate); guide e articoli → temi editoriali, che NON provano la disponibilità nel
 * prodotto; pagine legali, d'autore, di navigazione o non classificabili → escluse, con il solo conteggio. Senza classificazione nessuna
 * funzionalità entra (evidenze storiche non sufficientemente attendibili).
 */
export function evidenzeEsplorazioni(e: EsplorazioneRiassunta[], classificate?: Map<string, FunzionalitaOsservata[]>): { concorrente: string; testo: string; url: string | null; data: string }[] {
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
    const cl = classificate?.get(x.nome) ?? [];
    const commerciali = new Map<string, FunzionalitaOsservata>();
    const editoriali = new Map<string, FunzionalitaOsservata>();
    for (const f of cl) {
      if (f.attendibilita === "commerciale" && !commerciali.has(f.nome)) commerciali.set(f.nome, f);
      else if (f.attendibilita === "editoriale" && !editoriali.has(f.nome)) editoriali.set(f.nome, f);
    }
    for (const f of [...commerciali.values()].slice(0, 5))
      out.push({ concorrente: x.nome, testo: `funzionalità «${f.nome}» ${ETICHETTA_LIVELLO_EVIDENZA[f.livello]} in una ${ETICHETTE_TIPO_PAGINA[f.tipoPagina!]}: «${f.estratto.slice(0, 160)}» (affermazione commerciale del concorrente, non collaudata)`, url: f.url, data: f.data || data });
    for (const f of [...editoriali.values()].filter((f) => !commerciali.has(f.nome)).slice(0, 2))
      out.push({ concorrente: x.nome, testo: `tema editoriale «${f.nome}» trattato in una ${ETICHETTE_TIPO_PAGINA[f.tipoPagina!]}: utile per i contenuti, NON prova che la funzionalità sia nel prodotto`, url: f.url, data: f.data || data });
    const escluse = cl.filter((f) => f.attendibilita === "non_attendibile").length;
    const senzaClassificazione = classificate ? 0 : r.funzionalita.filter((f) => f.evidenze?.length && f.livello && f.livello !== "menu").length;
    if (escluse || senzaClassificazione)
      out.push({ concorrente: x.nome, testo: `${escluse + senzaClassificazione} evidenze di funzionalità escluse perché non sufficientemente attendibili (pagine legali, d'autore, di navigazione, in altre lingue o non classificabili; classificazione ${VERSIONE_TIPO_PAGINA})`, url: null, data });
    if (r.versione && !r.differenze.baseline && r.differenze.nuove.length) out.push({ concorrente: x.nome, testo: `${r.differenze.nuoveTotale ?? r.differenze.nuove.length} URL nuovi dall'esplorazione precedente${r.differenze.precedenteCompleta === false ? " (censimento precedente incompleto)" : ""}`, url: r.differenze.nuove[0] ?? null, data });
    if (r.versione && r.differenze.baseline) out.push({ concorrente: x.nome, testo: "prima rilevazione: baseline iniziale, differenze non ancora disponibili", url: null, data });
  }
  return out.slice(0, 50);
}

export const evidenzeFatti = (f: FattoRicercaDb[]) => f.filter((x) => x.verifica === "verificato" && x.revisione === "approvato").map((x) => ({ testo: x.testo, url: x.url, data: (x.data_fonte ?? x.rivisto_il ?? "").slice(0, 10) || "data non nota" }));
