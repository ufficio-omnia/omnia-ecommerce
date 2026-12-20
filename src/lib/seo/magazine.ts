// OMNIA AI Magazine (FASE 09 M5): tipologia del CMS con HUB, archivio paginato e categorie. Modulo PURO.
//
// - Nessuna voce in menu o piè di pagina: il Magazine si raggiunge dai contenuti, dai collegamenti interni e dalla sitemap.
// - Distinto dalla Newsletter: nessuna tabella, modulo o invio in comune.
// - Firma unica «A cura di OMNIA AI» (responsabilità aziendale, FASE 07), come ogni pagina del sito.
// - Pensato per migliaia di articoli: tutto si calcola dall'indice dei pubblicati in cache (una sola lettura), pagine da 24 schede con
//   numeri «a finestra» (paginazione.ts), sotto-HUB per categoria con la stessa paginazione, correlati deterministici per ogni articolo.
import type { PubblicatoCms } from "./ambito";
import { PER_PAGINA_HUB, fetta, totalePagine, urlPagina } from "./paginazione";

export const BASE_MAGAZINE = "/magazine";
export const MAGAZINE = {
  titolo: "OMNIA AI Magazine",
  descrizione: "Normativa, novità sugli appalti, sentenze e approfondimenti professionali per chi prepara le gare d'appalto di servizi. A cura di OMNIA AI.",
} as const;

export const CATEGORIE_MAGAZINE = {
  normativa: "Normativa",
  "novita-appalti": "Novità sugli appalti",
  sentenze: "Sentenze",
  professionali: "Approfondimenti professionali",
  guide: "Guide pratiche",
} as const;
export type CategoriaMagazine = keyof typeof CATEGORIE_MAGAZINE;
export const categoriaMagazineValida = (c: unknown): c is CategoriaMagazine => typeof c === "string" && Object.hasOwn(CATEGORIE_MAGAZINE, c);
/** Categorie in cui un articolo cita sempre le fonti ufficiali (norma, delibera, sentenza). */
export const CATEGORIE_CON_FONTI: CategoriaMagazine[] = ["normativa", "sentenze"];

/**
 * Categoria dichiarata nel testo di un'opportunità o di una voce del piano: «categoria «Guide pratiche»» oppure il solo nome di una
 * categoria. Nessuna categoria se il testo non ne nomina una sola (mai una scelta presunta: in quel caso decide una persona).
 */
export function categoriaMagazineDaTesto(testo: string): CategoriaMagazine | null {
  const dichiarata = /categoria\s*«([^»]+)»/i.exec(testo)?.[1]?.trim().toLowerCase();
  const voci = Object.entries(CATEGORIE_MAGAZINE) as [CategoriaMagazine, string][];
  if (dichiarata) return voci.find(([, l]) => l.toLowerCase() === dichiarata)?.[0] ?? null;
  const t = testo.toLowerCase();
  const trovate = voci.filter(([, l]) => t.includes(`«${l.toLowerCase()}»`));
  return trovate.length === 1 ? trovate[0][0] : null;
}

/** Articoli pubblicati del Magazine, dal più recente (a parità di data: per URL, così l'ordine è stabile). */
export function articoliMagazine(pubblicati: PubblicatoCms[]): PubblicatoCms[] {
  return pubblicati.filter((p) => p.tipo === "magazine").sort((a, b) => b.pubblicatoIl.localeCompare(a.pubblicatoIl) || a.url.localeCompare(b.url));
}

export const baseCategoria = (c: CategoriaMagazine) => `${BASE_MAGAZINE}/categoria/${c}`;

/** Una pagina dell'archivio (generale o di categoria): null se la pagina non esiste (fuori intervallo o categoria vuota). */
export function paginaArchivio(articoli: PubblicatoCms[], pagina: number, categoria?: CategoriaMagazine) {
  const elenco = categoria ? articoli.filter((a) => a.dati.categoria === categoria) : articoli;
  const totale = totalePagine(elenco.length);
  if (!elenco.length || pagina < 1 || pagina > totale) return null;
  const base = categoria ? baseCategoria(categoria) : BASE_MAGAZINE;
  return { base, pagina, totale, articoli: fetta(elenco, pagina), conteggio: elenco.length, url: urlPagina(base, pagina) };
}

/** Categorie con almeno un articolo (solo quelle compaiono nei collegamenti e in sitemap). */
export function categorieUsate(articoli: PubblicatoCms[]): { categoria: CategoriaMagazine; articoli: number; ultimo: string }[] {
  return (Object.keys(CATEGORIE_MAGAZINE) as CategoriaMagazine[]).flatMap((c) => {
    const a = articoli.filter((x) => x.dati.categoria === c);
    return a.length ? [{ categoria: c, articoli: a.length, ultimo: a.map((x) => x.aggiornatoIl).sort().at(-1)! }] : [];
  });
}

const VUOTE = new Set("il lo la i gli le un uno una di da in con su per tra fra e o a al alla ai agli alle del della dei degli delle nel nella che come cosa si non più è sono".split(" "));
const parole = (s: string) => new Set(s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !VUOTE.has(w)));

/**
 * Correlati di TUTTI gli articoli in un solo passaggio (deterministici). Punteggio: stessa categoria (+3), stesso cluster (+1), parole
 * in comune tra le keyword dell'articolo e keyword/titolo dell'altro (+1 ciascuna, fino a 3); a parità, il più recente (poi l'URL).
 * Se nessuno ha punti, l'articolo adiacente nell'archivio: nessun articolo resta senza vicini.
 * Pensato per migliaia di articoli: parole calcolate una volta per articolo, i migliori n tenuti in un vettore corto (niente ordinamenti
 * di tutto l'archivio per ogni articolo). 1.000 articoli = un milione di confronti, poche centinaia di millisecondi.
 */
export function correlatiDiTutti(articoli: PubblicatoCms[], n = 3): Map<string, PubblicatoCms[]> {
  // ordine dell'archivio (dal più recente, poi URL): scorrendo in quest'ordine, a parità di punti vince il primo incontrato
  const el = articoliMagazine(articoli);
  const dati = el.map((x) => ({
    x,
    categoria: x.dati.categoria ?? null,
    cluster: x.dati.cluster && x.dati.cluster !== "vari" ? x.dati.cluster : null,
    mie: parole(`${x.dati.keywordPrincipale} ${(x.dati.keywordSecondarie ?? []).join(" ")} ${x.dati.h1}`),
    titolo: [...parole(`${x.dati.keywordPrincipale} ${x.dati.h1}`)],
  }));
  const out = new Map<string, PubblicatoCms[]>();
  for (let i = 0; i < dati.length; i++) {
    const a = dati[i];
    const migliori: { p: number; j: number }[] = [];
    for (let j = 0; j < dati.length; j++) {
      if (j === i) continue;
      const y = dati[j];
      let p = 0;
      if (a.categoria && y.categoria === a.categoria) p += 3;
      if (a.cluster && y.cluster === a.cluster) p += 1;
      let comuni = 0;
      for (const w of y.titolo) if (a.mie.has(w) && ++comuni === 3) break;
      p += comuni;
      if (p === 0 || (migliori.length === n && p <= migliori[n - 1].p)) continue;
      let k = migliori.length;
      while (k > 0 && migliori[k - 1].p < p) k--;
      migliori.splice(k, 0, { p, j });
      if (migliori.length > n) migliori.pop();
    }
    const vicino = dati[i + 1] ?? dati[i - 1];
    out.set(a.x.url, migliori.length ? migliori.map((m) => dati[m.j].x) : vicino ? [vicino.x] : []);
  }
  return out;
}

/** Correlati di un solo articolo (stesse regole di correlatiDiTutti). */
export function correlatiMagazine(a: PubblicatoCms, articoli: PubblicatoCms[], n = 3): PubblicatoCms[] {
  return correlatiDiTutti(articoli.some((x) => x.url === a.url) ? articoli : [...articoli, a], n).get(a.url) ?? [];
}

/** Voci di sitemap del Magazine: HUB e categorie con articoli indicizzabili (le pagine 2, 3… no: canonical su se stesse, si raggiungono dai link). */
export function vociSitemapMagazine(pubblicati: PubblicatoCms[]): { path: string; lastModified: string }[] {
  const indicizzabili = articoliMagazine(pubblicati).filter((a) => a.dati.indicizzabile !== false);
  if (!indicizzabili.length) return [];
  return categorieUsate(indicizzabili).map((c) => ({ path: baseCategoria(c.categoria), lastModified: c.ultimo.slice(0, 10) }));
}

export { PER_PAGINA_HUB };
