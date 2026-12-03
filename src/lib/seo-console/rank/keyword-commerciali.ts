// Keyword COMMERCIALI prioritarie per il Rank Tracker (FASE 09 M2, punto 5). Derivate dalla lista strategica del Keyword Master
// (strategiche.ts: entrano in ogni versione del Master) e dalle indicazioni del titolare del 03/12/2026. Nessun volume, nessuna posizione:
// sono keyword DA MISURARE. Una landing per keyword: nessuna seconda pagina concorrente per la stessa keyword (cannibalizzazione).
// Solo server (importa la lista strategica).
import { LISTA_STRATEGICA } from "@/lib/seo/keyword-intelligence/strategiche";
import { normalizzaKeyword } from "./modello";

export type KeywordCommerciale = { keyword: string; pagina: string; priorita: "P1" | "P2" | "P3"; origine: "lista strategica (Keyword Master)" | "titolare 03/12/2026"; nota?: string };

const DAL_TITOLARE: Omit<KeywordCommerciale, "origine">[] = [
  { keyword: "software per gare d'appalto", pagina: "/software-gare-appalto", priorita: "P1", nota: "OMNIA AI non compare nelle prime 4 pagine (osservazione del titolare, 03/12); posizione media 2 in Search Console su 1 impressione con query NON nota: non attribuibile a questa keyword" },
  { keyword: "intelligenza artificiale per gare d'appalto", pagina: "/", priorita: "P1" },
  { keyword: "software offerte tecniche", pagina: "/offerta-tecnica", priorita: "P1" },
  { keyword: "software ufficio gare", pagina: "/software-gare-appalto", priorita: "P1" },
  { keyword: "ai per relazioni tecniche", pagina: "/offerta-tecnica", priorita: "P1" },
  { keyword: "software gestione gare d'appalto", pagina: "/software-gare-appalto", priorita: "P1", nota: "intento in parte gestionale/amministrativo: la landing dichiara cosa non fa" },
  { keyword: "software ricerca bandi", pagina: "/ricerca-gare", priorita: "P2", nota: "pagina pianificata: misurare prima di spingere" },
  { keyword: "software gare d'appalto pulizie", pagina: "/settori/pulizie-sanificazione", priorita: "P1" },
];
/** Voci della lista strategica di tipo commerciale (pagine prodotto, piani, demo) da monitorare. */
const PAGINE_COMMERCIALI = new Set(["/", "/software-gare-appalto", "/offerta-tecnica", "/analisi-documenti-gara", "/revisione-offerta-tecnica", "/piani", "/ricerca-gare", "/piano-di-lavoro-pulizie"]);

export function keywordCommerciali(): KeywordCommerciale[] {
  const visti = new Set<string>();
  const out: KeywordCommerciale[] = [];
  const nelMaster = new Map(LISTA_STRATEGICA.map((v) => [normalizzaKeyword(v.keyword), v]));
  for (const k of DAL_TITOLARE) {
    const n = normalizzaKeyword(k.keyword);
    visti.add(n);
    out.push({ ...k, keyword: n, origine: nelMaster.has(n) ? "lista strategica (Keyword Master)" : "titolare 03/12/2026" });
  }
  for (const v of LISTA_STRATEGICA) {
    const n = normalizzaKeyword(v.keyword);
    if (visti.has(n) || !v.pagina || !PAGINE_COMMERCIALI.has(v.pagina) || out.length >= 28) continue;
    visti.add(n);
    out.push({ keyword: n, pagina: v.pagina, priorita: v.priorita as "P1" | "P2" | "P3", origine: "lista strategica (Keyword Master)", nota: v.note });
  }
  return out;
}

const VUOTE = new Set(["per", "di", "del", "della", "delle", "dei", "le", "la", "il", "lo", "l", "d", "e", "con", "a", "in", "un", "una"]);
const parole = (s: string) => normalizzaKeyword(s).replace(/['’]/g, " ").split(/[^a-z0-9àèéìòù]+/).filter((w) => w && !VUOTE.has(w));
/** Presenza della keyword in un testo: tutte le parole significative (senza preposizioni e articoli), anche non contigue. */
export function contieneKeyword(testo: string, keyword: string): boolean {
  const t = new Set(parole(testo));
  return parole(keyword).every((w) => t.has(w));
}

/** Confronto OGGETTIVO tra title/H1 attuali (registro) e proposta: presenza della keyword principale e lunghezze. */
export function valutaLanding(attuale: { title: string; h1: string; description: string }, keyword: string) {
  const riga = (cosa: string, testo: string, max: number) => ({ cosa, testo, caratteri: testo.length, entroIlLimite: testo.length <= max, limite: max, contieneKeyword: contieneKeyword(testo, keyword) });
  return {
    keyword,
    attuale: [riga("title", attuale.title, 60), riga("H1", attuale.h1, 90), riga("description", attuale.description, 160)],
    proposta: [riga("title", VALUTAZIONE_LANDING.proposta.title, 60), riga("H1", VALUTAZIONE_LANDING.proposta.h1, 90)],
  };
}

/** Valutazione della landing /software-gare-appalto (punto 5): PROPOSTA da esaminare, nessuna modifica al sito in questa fase. */
export const VALUTAZIONE_LANDING = {
  url: "/software-gare-appalto",
  datiSearchConsole: "03/12/2026, verificati dal titolare: indicizzata, HTTPS regolare, breadcrumb valido; 1 impressione il 01/12, posizione media 2, 0 clic, query non disponibile.",
  attenzione: "La posizione media 2 riguarda UNA impressione con query sconosciuta: non è la posizione per «software per gare d'appalto». La misura puntuale arriva solo dal Rank Tracker con un fornitore autorizzato.",
  proposta: { title: "Software per gare d'appalto con Intelligenza Artificiale | OMNIA AI", h1: "Il software AI per gare d'appalto e offerte tecniche professionali" },
};
