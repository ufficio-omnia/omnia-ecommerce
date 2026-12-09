// AUT-1 QUATER (C5) — tipologia della PAGINA da cui proviene un'evidenza dei concorrenti. Modulo PURO, deterministico, versionato.
// Si applica IN LETTURA ai dati già conservati (URL, title, H1, dati strutturati, lingua): le osservazioni originali non si toccano.
// Principio: la menzione di una funzionalità in un articolo, nelle condizioni contrattuali, in un profilo d'autore o nella navigazione
// NON dimostra che la funzionalità sia nel prodotto. Le pagine prodotto, funzionalità, commerciali e di documentazione valgono come
// AFFERMAZIONI COMMERCIALI del concorrente (mai come funzionalità collaudate); guide e articoli restano evidenze editoriali per la SEO.

export const VERSIONE_TIPO_PAGINA = "aut1quater-1";

export type TipoPagina = "prodotto" | "funzionalita" | "commerciale" | "documentazione" | "guida" | "articolo" | "legale" | "autore" | "navigazione" | "non_classificabile";

export const ETICHETTE_TIPO_PAGINA: Record<TipoPagina, string> = {
  prodotto: "pagina prodotto",
  funzionalita: "pagina funzionalità",
  commerciale: "pagina commerciale",
  documentazione: "documentazione prodotto",
  guida: "guida informativa",
  articolo: "articolo editoriale",
  legale: "pagina legale",
  autore: "profilo autore",
  navigazione: "navigazione",
  non_classificabile: "tipologia non determinabile",
};

/** Uso ammesso di un'evidenza secondo la tipologia della pagina. */
export type Attendibilita = "commerciale" | "editoriale" | "non_attendibile";
export const ETICHETTE_ATTENDIBILITA: Record<Attendibilita, string> = {
  commerciale: "affermazione commerciale del concorrente (non collaudata)",
  editoriale: "tema editoriale (non prova la disponibilità nel prodotto)",
  non_attendibile: "non sufficientemente attendibile (esclusa dalle conclusioni commerciali)",
};
const DA_TIPO: Record<TipoPagina, Attendibilita> = {
  prodotto: "commerciale",
  funzionalita: "commerciale",
  commerciale: "commerciale",
  documentazione: "commerciale",
  guida: "editoriale",
  articolo: "editoriale",
  legale: "non_attendibile",
  autore: "non_attendibile",
  navigazione: "non_attendibile",
  non_classificabile: "non_attendibile",
};
export const attendibilitaDi = (t: TipoPagina): Attendibilita => DA_TIPO[t];
/** Pagine che non possono sostenere né un'evidenza commerciale né un tema (rumore per le regole 14 e 15). */
export const PAGINE_DI_SERVIZIO = new Set<TipoPagina>(["legale", "autore", "navigazione"]);

export type PaginaDaClassificare = { url: string; title?: string | null; h1?: string | string[] | null; jsonLd?: string[] | null };
export type TipoPaginaEsito = { tipo: TipoPagina; regola: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function percorso(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname);
  } catch {
    return url.startsWith("/") ? url : "/";
  }
}

// Regole in ordine: vince la prima. Si leggono i SEGMENTI del percorso normalizzati («-parola-» evita le corrispondenze parziali).
const SUL_PERCORSO: [TipoPagina, string, RegExp][] = [
  ["legale", "percorso legale", /-(terms|terms-and-conditions|termini|termini-e-condizioni|condizioni|condizioni-generali|condizioni-d-uso|privacy|privacy-policy|cookie|cookies|cookie-policy|legal|legale|note-legali|gdpr|eula|tos|disclaimer|informativa|dpa|sla)-/],
  ["autore", "percorso autore", /-(author|authors|autore|autori|redazione|team-member)-/],
  ["navigazione", "percorso di navigazione", /-(tag|tags|category|categoria|categorie|page-\d+|pagina-\d+|archivio|archive|search|cerca|sitemap|feed|login|accedi|forgot-password|reset-password|password-dimenticata|logout|account)-/],
  ["documentazione", "percorso di documentazione", /-(docs|doc|documentazione|help|helpdesk|supporto|support|faq|knowledge-base|kb|manuale-utente|changelog|api-reference|developers)-/],
  ["articolo", "percorso editoriale", /-(blog|news|notizie|magazine|articolo|articoli|post|news-appalti-pubblici|comunicati|press|stampa|eventi|webinar)-|-\d{4}-\d{2}-/],
  ["guida", "percorso di guida", /-(guida|guide|risorse|resources|glossario|glossary|dizionario|approfondimenti|normativa|codice-appalti|codice-dei-contratti|academy|tutorial|strumenti|tools|come-[a-z]+|cos-e|che-cos-e)-/],
  ["funzionalita", "percorso funzionalità", /-(funzionalita|features|feature|caratteristiche)-/],
  ["commerciale", "percorso commerciale", /-(prezzi|prezzo|pricing|piani|plans|listino|demo|prenota-demo|richiedi-demo|contatti|contattaci|contact|prova-gratuita|trial|confronta|confronto|vs|alternativa|alternative|soluzioni|soluzione|settori|settore|per-[a-z]+|clienti|casi-studio|case-study|perche-[a-z]+)-/],
  ["prodotto", "percorso prodotto", /-(prodotto|prodotti|product|products|software|piattaforma|platform|gestionale|app)-/],
];
const SUL_TITOLO: [TipoPagina, string, RegExp][] = [
  // solo le formule dei documenti legali: «Privacy e appalti: cosa cambia» resta un articolo
  ["legale", "titolo legale", /^-?(termini-e-condizioni|termini-di-servizio|termini-d-uso|condizioni-generali|condizioni-d-uso|condizioni-di-servizio|privacy-policy|informativa-(sulla-)?privacy|informativa-sul-trattamento|cookie-policy|informativa-(sui-)?cookie|note-legali|terms-and-conditions|terms-of-service|terms-of-use|legal-notice)(-|$)/],
  ["autore", "titolo d'autore", /(^-?autore-|-autore-presso-|^-?author-|-author-at-)/],
];

/** Tipologia della pagina (con la regola che l'ha decisa). Senza segnali: la pagina di primo livello è una landing commerciale. */
export function tipoPagina(p: PaginaDaClassificare): TipoPaginaEsito {
  // la SEZIONE è il primo segmento dopo l'eventuale prefisso di lingua (/it/, /pt-br/…): una parola nel titolo di un articolo
  // («/news/privacy-e-appalti») non trasforma l'articolo in una pagina legale
  const segmenti = percorso(p.url)
    .split("/")
    .map(norm)
    .filter(Boolean)
    .map((s) => s.replace(/-(html?|php|aspx?)$/, ""))
    .filter((s, i, a) => !(i === 0 && a.length > 1 && /^(it|en|de|fr|es|pt)(-[a-z]{2})?$/.test(s)));
  const via = segmenti.length ? (/^\d{4}$/.test(segmenti[0]) ? "-2000-01-" : `-${segmenti[0]}-`) : "--";
  const titolo = norm([p.title ?? "", ...(Array.isArray(p.h1) ? p.h1 : [p.h1 ?? ""])].join(" "));
  const ld = new Set((p.jsonLd ?? []).map((x) => x.toLowerCase()));
  for (const [tipo, regola, re] of SUL_TITOLO) if (titolo && re.test(titolo)) return { tipo, regola };
  if (ld.has("profilepage")) return { tipo: "autore", regola: "dati strutturati ProfilePage" };
  // prima la SEZIONE dichiarata dal percorso, poi i dati strutturati: molti siti ripetono lo stesso JSON-LD su tutte le pagine
  for (const [tipo, regola, re] of SUL_PERCORSO) if (re.test(via)) return { tipo, regola };
  if (ld.has("article") || ld.has("blogposting") || ld.has("newsarticle")) return { tipo: "articolo", regola: "dati strutturati Article" };
  if (segmenti.length === 0) return { tipo: "commerciale", regola: "home page" };
  // pagine di secondo livello senza una sezione riconosciuta (es. schede di gara): non classificabili, anche con JSON-LD di prodotto
  if (segmenti.length > 1) return { tipo: "non_classificabile", regola: "nessun segnale sufficiente nella sezione" };
  if (ld.has("softwareapplication") || ld.has("product")) return { tipo: "prodotto", regola: "dati strutturati Product/SoftwareApplication" };
  return { tipo: "commerciale", regola: "pagina di primo livello senza segnali editoriali (landing)" };
}

/** Pagina in italiano (o lingua non dichiarata): le pagine in altre lingue non rappresentano il mercato italiano. */
export const linguaItaliana = (lingua: string | null | undefined) => !lingua || /^it\b/i.test(lingua.trim());
