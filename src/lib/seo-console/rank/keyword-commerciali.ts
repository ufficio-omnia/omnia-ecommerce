// Keyword STRATEGICHE MONITORATE dal Rank Tracker (AUT-1 QUATER, 09/12/2026). Distinte dal Keyword Master ufficiale: il Master descrive
// la domanda (volumi solo da Keyword Planner), questa lista è la scelta del titolare di cosa MISURARE. Base: le 25 keyword del report 69,
// più le formulazioni esatte indicate dal titolare e un gruppo SEPARATO di controllo del marchio. Nessun volume e nessuna posizione qui:
// una keyword entra nel monitoraggio anche senza volume disponibile. Una sola pagina obiettivo per keyword (niente cannibalizzazione:
// famiglia «AI/intelligenza artificiale per gare» → home, famiglia «software» → /software-gare-appalto, offerta tecnica → /offerta-tecnica).
// Le pagine non pubblicate sono dichiarate tali. Solo server.
import { OMNIA_AI_ROUTES } from "@/app/sitemap";
import { vociSitemapRegistro } from "@/lib/seo/registro";
import { LISTA_STRATEGICA } from "@/lib/seo/keyword-intelligence/strategiche";
import { normalizzaKeyword } from "./modello";

export type GruppoKeyword = "strategica" | "controllo_marchio";
export type KeywordCommerciale = {
  keyword: string;
  pagina: string;
  /** pagina obiettivo pubblicata e indicizzabile su omnia-ai.it (registro o pagine fisse) */
  paginaPubblicata: boolean;
  gruppo: GruppoKeyword;
  /** priorità STRATEGICA del titolare (non calcolata dal sistema, che non ha ancora posizioni reali) */
  priorita: "P1" | "P2" | "P3";
  origine: "report 69 (AUT-1 TER)" | "titolare 03/12/2026" | "titolare 09/12/2026 (AUT-1 QUATER)";
  /** presente anche nella lista strategica del Keyword Master */
  nelMaster: boolean;
  nota?: string;
};

type Voce = Omit<KeywordCommerciale, "paginaPubblicata" | "nelMaster" | "keyword"> & { keyword: string };
const R69 = "report 69 (AUT-1 TER)" as const;
const T09 = "titolare 09/12/2026 (AUT-1 QUATER)" as const;
const NOTA_GSC = "OMNIA AI non compare nelle prime 4 pagine (osservazione del titolare, 03/12); posizione media 2 in Search Console su 1 impressione con query NON nota: non attribuibile a questa keyword.";

const LISTA: Voce[] = [
  // famiglia AI per gare d'appalto → home (la pagina che presenta OMNIA AI come intelligenza artificiale per le gare)
  { keyword: "intelligenza artificiale per gare d'appalto", pagina: "/", gruppo: "strategica", priorita: "P1", origine: T09 },
  { keyword: "AI per gare d'appalto", pagina: "/", gruppo: "strategica", priorita: "P1", origine: T09, nota: "volume non disponibile nel Keyword Master (nessuna esportazione Keyword Planner per questa forma esatta, report 69)" },
  { keyword: "AI per appalti pubblici", pagina: "/", gruppo: "strategica", priorita: "P1", origine: T09, nota: "volume non disponibile nel Keyword Master (nessuna esportazione Keyword Planner per questa forma esatta, report 69)" },
  { keyword: "intelligenza artificiale gare appalto", pagina: "/", gruppo: "strategica", priorita: "P1", origine: R69, nota: "nel report 69 associata a /software-gare-appalto: spostata sulla home con la famiglia AI per non far competere due pagine sulla stessa ricerca" },
  // famiglia software → /software-gare-appalto
  { keyword: "software per gare d'appalto", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P1", origine: T09, nota: NOTA_GSC },
  { keyword: "software gare appalto", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "software gestione gare d appalto", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P1", origine: R69, nota: "intento in parte gestionale/amministrativo: la landing dichiara cosa non fa" },
  { keyword: "software ufficio gare", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "software appalti", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "software appalti pubblici", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "migliori software gare d'appalto", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P2", origine: R69, nota: "intento comparativo" },
  { keyword: "prezzi software gare d'appalto", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "demo software gare d'appalto", pagina: "/software-gare-appalto", gruppo: "strategica", priorita: "P2", origine: R69 },
  // offerta tecnica (funzionalità professionale a pagamento) → /offerta-tecnica
  { keyword: "software offerta tecnica", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "ai offerta tecnica", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "intelligenza artificiale offerta tecnica", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P1", origine: T09 },
  { keyword: "redazione offerta tecnica con AI", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P1", origine: T09 },
  { keyword: "ai relazione tecnica", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "generazione offerta tecnica con intelligenza artificiale", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "piattaforma AI offerte tecniche", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "redazione offerte tecniche", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "preparazione offerta tecnica", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P2", origine: R69 },
  { keyword: "generatore relazione tecnica", pagina: "/offerta-tecnica", gruppo: "strategica", priorita: "P2", origine: R69, nota: "il Keyword Master la associa a /strumenti (la parola «generatore» la porta nel cluster degli strumenti gratuiti): qui l'intento è la funzionalità professionale a pagamento. Verificare l'intento della SERP alla prima rilevazione" },
  // altre pagine commerciali
  { keyword: "consulenza gare d appalto", pagina: "/revisione-offerta-tecnica", gruppo: "strategica", priorita: "P2", origine: R69, nota: "intento di servizio: la pagina obiettivo non è ancora pubblicata" },
  { keyword: "AI generica o specialistica gare", pagina: "/ai-specialistica-vs-ai-generica", gruppo: "strategica", priorita: "P3", origine: R69 },
  // settore pulizie → /settori/pulizie-sanificazione
  { keyword: "software gare d'appalto pulizie", pagina: "/settori/pulizie-sanificazione", gruppo: "strategica", priorita: "P1", origine: "titolare 03/12/2026" },
  { keyword: "gara appalto pulizie", pagina: "/settori/pulizie-sanificazione", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "gare d appalto per imprese di pulizie", pagina: "/settori/pulizie-sanificazione", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "offerta tecnica gara pulizie", pagina: "/settori/pulizie-sanificazione", gruppo: "strategica", priorita: "P1", origine: R69 },
  { keyword: "appalti pubblici pulizie", pagina: "/settori/pulizie-sanificazione", gruppo: "strategica", priorita: "P2", origine: R69 },
  // guide informative con valore commerciale
  { keyword: "ufficio gare", pagina: "/guide/ufficio-gare", gruppo: "strategica", priorita: "P2", origine: R69, nota: "intento informativo: collegare a /software-gare-appalto per «software ufficio gare»" },
  { keyword: "offerta tecnica", pagina: "/guide/offerta-tecnica-gara-appalto", gruppo: "strategica", priorita: "P2", origine: R69, nota: "intento informativo: la funzionalità resta su /offerta-tecnica" },
  // controllo del MARCHIO: gruppo separato, non conta come visibilità non di marchio
  { keyword: "omnia ai", pagina: "/", gruppo: "controllo_marchio", priorita: "P2", origine: T09, nota: "controllo di marchio: esclusa dalla visibilità organica non di marchio" },
  { keyword: "omnia intelligenza artificiale", pagina: "/", gruppo: "controllo_marchio", priorita: "P2", origine: T09, nota: "controllo di marchio" },
  { keyword: "omnia ai gare d'appalto", pagina: "/", gruppo: "controllo_marchio", priorita: "P2", origine: T09, nota: "controllo di marchio" },
];

/** Pagine pubbliche di omnia-ai.it: pagine fisse più le schede del registro pubblicate e indicizzabili. */
export function pagineSitoPubblicate(): Set<string> {
  return new Set([...OMNIA_AI_ROUTES.map((r) => r.path), ...vociSitemapRegistro().map((v) => v.url)]);
}

/** Lista definitiva delle keyword da monitorare (strategiche, poi controllo del marchio), con lo stato della pagina obiettivo. */
export function keywordCommerciali(): KeywordCommerciale[] {
  const pubblicate = pagineSitoPubblicate();
  const nelMaster = new Set(LISTA_STRATEGICA.map((v) => normalizzaKeyword(v.keyword)));
  const visti = new Set<string>();
  const out: KeywordCommerciale[] = [];
  for (const v of LISTA) {
    const n = normalizzaKeyword(v.keyword);
    if (visti.has(n)) continue;
    visti.add(n);
    out.push({ ...v, keyword: n, paginaPubblicata: pubblicate.has(v.pagina), nelMaster: nelMaster.has(n) });
  }
  return out;
}

/** Gruppo di una keyword monitorata (anche se caricata prima di questa lista): il marchio si riconosce dalla lista. */
export function gruppoDi(keyword: string): GruppoKeyword | null {
  const n = normalizzaKeyword(keyword);
  return LISTA.find((v) => normalizzaKeyword(v.keyword) === n)?.gruppo ?? null;
}
/** Pagina obiettivo di una keyword della lista (null = keyword fuori lista). */
export function paginaObiettivoDi(keyword: string): string | null {
  const n = normalizzaKeyword(keyword);
  return LISTA.find((v) => normalizzaKeyword(v.keyword) === n)?.pagina ?? null;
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
