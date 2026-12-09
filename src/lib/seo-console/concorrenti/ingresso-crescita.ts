// AUT-1 BIS — dalle ESPLORAZIONI dei concorrenti agli ingressi del Growth Engine (livello 1). Modulo PURO: nessuna rete, nessun modello.
// Si passano dati CONTATI o LETTI (sezioni con il numero di URL in sitemap, tipi di contenuto, temi H1/H2 delle pagine lette,
// funzionalità con livello ed estratto, frequenza di aggiornamento dichiarata): mai stime di traffico, volumi o posizioni.
// Il livello 2 (analisi AI) può partire dagli stessi ingressi e approfondirli.
import type { LivelloEvidenza } from "./contenuto";
import type { PaginaConcorrente, RiepilogoEsplorazione } from "./esplorazione";
import { attendibilitaDi, linguaItaliana, tipoPagina, VERSIONE_TIPO_PAGINA, type Attendibilita, type TipoPagina } from "./tipo-pagina";

export type TipoContenutoConcorrente = "guide" | "glossario" | "magazine" | "strumenti" | "normativa" | "piattaforme" | "commerciale" | "categorie" | "altro";
export const ETICHETTE_TIPO_CONTENUTO: Record<TipoContenutoConcorrente, string> = {
  guide: "guide pratiche",
  glossario: "glossari e definizioni",
  magazine: "articoli e notizie",
  strumenti: "strumenti gratuiti, modelli e calcolatori",
  normativa: "approfondimenti normativi",
  piattaforme: "guide alle piattaforme di e-procurement",
  commerciale: "pagine commerciali (prodotto, funzionalità, prezzi, demo)",
  categorie: "categorie e settori",
  altro: "altre pagine",
};
/** Prefisso della sezione OMNIA AI che presidia lo stesso tipo (null = nessuna sezione corrispondente). */
export const SEZIONE_OMNIA: Partial<Record<TipoContenutoConcorrente, string>> = { guide: "/guide", glossario: "/glossario", magazine: "/magazine", strumenti: "/strumenti", normativa: "/approfondimenti", commerciale: "/soluzioni", categorie: "/settori" };

const REGOLE_TIPO: [TipoContenutoConcorrente, RegExp][] = [
  ["glossario", /\b(glossari[oa]?|glossary|dizionario|definizion[ei]|cos-e|che-cos|significato)\b/],
  ["strumenti", /\b(strumenti|tools?|calcolator[ei]|calcolo|simulator[ei]|generator[ei]|checklist|modell[oi]|template|fac-simile|facsimile|modulistica)\b/],
  ["piattaforme", /\b(mepa|sintel|empulia|sater|acquistinretepa|piattaform[ae]-telematic|e-procurement|eprocurement)\b/],
  ["normativa", /\b(normativ[ae]|codice-(degli-)?appalti|d-?lgs|decreto|sentenz[ae]|giurisprudenza|anac|correttivo|delibera)\b/],
  ["guide", /\b(guid[ae]|how-to|come-|tutorial|manuale|vademecum)\b/],
  ["magazine", /\b(blog|news|notizie|magazine|articol[oi]|approfondiment[oi]|insights?|risorse)\b/],
  ["categorie", /\b(categori[ae]|category|tag|settor[ei]|sector)\b/],
  ["commerciale", /\b(prezz[oi]|pricing|piani|demo|prova|funzionalit|features?|soluzion[ei]|prodott[oi]|software|product|contatt|abbonament)\b/],
];
/** Tipo di contenuto di un URL o di una sezione, dal percorso (minuscole, trattini). */
export function tipoContenuto(urlOFamiglia: string): TipoContenutoConcorrente {
  let p = urlOFamiglia;
  try {
    p = new URL(urlOFamiglia).pathname;
  } catch {
    /* già un percorso */
  }
  const t = decodeURIComponent(p).toLowerCase().replace(/[_/.]+/g, "-");
  if (t === "-" || !t) return "commerciale"; // home
  for (const [tipo, re] of REGOLE_TIPO) if (re.test(t)) return tipo;
  return "altro";
}

export type SezioneConcorrente = { famiglia: string; tipo: TipoContenutoConcorrente; url: number; ultimi90: number };
export type PaginaLettaIngresso = {
  url: string;
  tipo: TipoContenutoConcorrente;
  h1: string | null;
  titolo: string | null;
  h2: string[];
  /** AUT-1 QUATER: tipologia della pagina (derivata in lettura) e lingua dichiarata */
  tipoPagina?: TipoPagina;
  lingua?: string | null;
};
export type FunzionalitaOsservata = {
  nome: string;
  livello: LivelloEvidenza;
  url: string;
  estratto: string;
  data: string;
  /** AUT-1 QUATER (C5): tipologia della pagina di provenienza e uso ammesso dell'evidenza; assenti = non classificata (non attendibile) */
  tipoPagina?: TipoPagina;
  attendibilita?: Attendibilita;
  motivo?: string;
};
export type EsplorazioneIngresso = {
  concorrente: string;
  nome: string;
  data: string;
  perimetro: string;
  /** il riepilogo ha il formato AUT-1 BIS (funzionalità con livelli); i precedenti valgono solo per sezioni e frequenza */
  formatoAttuale: boolean;
  censimentoCompleto: boolean | null;
  urlElencati: number;
  sezioni: SezioneConcorrente[];
  frequenza: { ultimi30: number; ultimi90: number; senzaLastmod: number };
  pagine: PaginaLettaIngresso[];
  funzionalita: FunzionalitaOsservata[];
  /** AUT-1 QUATER: versione della classificazione derivata in lettura (le osservazioni originali restano invariate) */
  classificazione?: string;
};

/**
 * Evidenze delle funzionalità di un'esplorazione, RICLASSIFICATE in lettura per tipologia della pagina (AUT-1 QUATER, C5).
 * Fonte: le evidenze conservate nel riepilogo (al massimo tre per funzionalità, già declassate a «menu» se ripetute) — nessuna nuova
 * richiesta. La pagina si cerca tra le pagine lette conservate (title, H1, dati strutturati, lingua); se non c'è più, si classifica dal
 * solo URL e lo si dichiara. Le evidenze dei riepiloghi precedenti ad AUT-1 BIS (senza livelli) non entrano.
 */
export function funzionalitaClassificate(r: RiepilogoEsplorazione, pagine: PaginaConcorrente[]): FunzionalitaOsservata[] {
  const perUrl = new Map(pagine.map((p) => [p.url, p]));
  const out: FunzionalitaOsservata[] = [];
  for (const f of r.funzionalita ?? [])
    for (const e of (f.evidenze ?? []).filter((e) => e.livello !== "menu")) {
      const p = perUrl.get(e.url);
      const t = tipoPagina({ url: e.url, title: p?.title ?? null, h1: p?.h1 ?? null, jsonLd: p?.jsonLd ?? null });
      let attendibilita = attendibilitaDi(t.tipo);
      let motivo = `${t.regola}${p ? "" : " (pagina non più in cache: classificata dal solo URL)"}`;
      if (p && !linguaItaliana(p.lingua)) {
        attendibilita = "non_attendibile";
        motivo = `pagina in lingua «${p.lingua}»: non rappresenta l'offerta sul mercato italiano`;
      }
      out.push({ nome: f.nome, livello: e.livello, url: e.url, estratto: e.estratto, data: e.data, tipoPagina: t.tipo, attendibilita, motivo });
    }
  return out;
}

/** Ingresso del livello 1 da un'esplorazione completata e dalle sue pagine lette (già normalizzate in lettura). */
export function ingressoDaEsplorazione(c: { id: string; nome: string }, completataIl: string, r: RiepilogoEsplorazione, pagine: PaginaConcorrente[]): EsplorazioneIngresso {
  return {
    concorrente: c.id,
    nome: c.nome,
    data: completataIl.slice(0, 10),
    perimetro: r.perimetro ?? "dominio intero",
    formatoAttuale: !!r.versione,
    censimentoCompleto: r.differenze?.censimentoCompleto ?? null,
    urlElencati: r.urlElencati,
    sezioni: r.famiglie.map((f) => ({ famiglia: f.famiglia, tipo: tipoContenuto(f.famiglia), url: f.url, ultimi90: f.ultimi90 })),
    frequenza: { ultimi30: r.frequenza.ultimi30, ultimi90: r.frequenza.ultimi90, senzaLastmod: r.frequenza.senzaLastmod },
    pagine: pagine
      .filter((p) => !p.iniezione.length)
      .slice(0, 300)
      .map((p) => ({ url: p.url, tipo: tipoContenuto(p.url), h1: p.h1[0] ?? null, titolo: p.title, h2: p.h2.slice(0, 8), tipoPagina: tipoPagina({ url: p.url, title: p.title, h1: p.h1, jsonLd: p.jsonLd }).tipo, lingua: p.lingua })),
    // solo funzionalità con evidenza AUT-1 BIS, nel contenuto (non solo menu), con la tipologia della pagina di provenienza
    funzionalita: funzionalitaClassificate(r, pagine),
    classificazione: VERSIONE_TIPO_PAGINA,
  };
}

/** Distribuzione per tipo (URL contati nelle sezioni del censimento). */
export function urlPerTipo(e: EsplorazioneIngresso): Map<TipoContenutoConcorrente, { url: number; ultimi90: number; sezioni: string[] }> {
  const m = new Map<TipoContenutoConcorrente, { url: number; ultimi90: number; sezioni: string[] }>();
  for (const s of e.sezioni) {
    const x = m.get(s.tipo) ?? { url: 0, ultimi90: 0, sezioni: [] };
    x.url += s.url;
    x.ultimi90 += s.ultimi90;
    if (x.sezioni.length < 4) x.sezioni.push(s.famiglia);
    m.set(s.tipo, x);
  }
  return m;
}
