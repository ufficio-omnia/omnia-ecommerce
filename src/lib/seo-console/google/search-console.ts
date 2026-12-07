// Connettore Search Console (FASE 08), sola lettura. API ufficiali:
//   Search Analytics  POST https://searchconsole.googleapis.com/webmasters/v3/sites/{siteUrl}/searchAnalytics/query
//   URL Inspection    POST https://searchconsole.googleapis.com/v1/urlInspection/index:inspect
//   Sitemap           GET  https://searchconsole.googleapis.com/webmasters/v3/sites/{siteUrl}/sitemaps
// Riferimenti: developers.google.com/webmaster-tools/v1/api_reference_index e /limits.
//
// Cose che Google NON garantisce e che la console dichiara:
// - le query rare sono anonimizzate e non compaiono tra le righe: la somma delle righe per query è minore del totale del sito;
// - i dati hanno qualche giorno di ritardo; le righe sono al massimo 25.000 per richiesta (qui ne chiediamo meno);
// - URL Inspection restituisce lo stato nell'INDICE di Google, non un test dal vivo della pagina.
// L'Indexing API NON si usa (è riservata a offerte di lavoro e dirette video); niente invio o cancellazione di sitemap.
import type { ClientGoogle, Esito } from "./chiamate";
import type { FornitoreToken } from "./credenziali";

/** Contesto di una chiamata: client (cache e quote persistenti), token del service account, proprietà. */
export type ContestoGoogle = { client: ClientGoogle; token: FornitoreToken; proprieta: string };

const BASE = "https://searchconsole.googleapis.com";
const UN_GIORNO = 24 * 60 * 60 * 1000;

export type Dimensione = "query" | "page" | "date" | "device" | "country";
export type RigaGsc = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type RispostaGsc = { rows?: RigaGsc[]; responseAggregationType?: string };

export type Intervallo = { da: string; a: string }; // AAAA-MM-GG, estremi inclusi

/** Corpo della richiesta Search Analytics. */
export function corpoSearchAnalytics(intervallo: Intervallo, dimensioni: Dimensione[], opz: { righe?: number; filtroPagina?: string; dispositivo?: string } = {}) {
  const filtri = [
    ...(opz.filtroPagina ? [{ dimension: "page", operator: "contains", expression: opz.filtroPagina }] : []),
    ...(opz.dispositivo ? [{ dimension: "device", operator: "equals", expression: opz.dispositivo }] : []),
  ];
  return {
    startDate: intervallo.da,
    endDate: intervallo.a,
    dimensions: dimensioni,
    rowLimit: Math.min(opz.righe ?? 1000, 5000),
    ...(filtri.length ? { dimensionFilterGroups: [{ groupType: "and", filters: filtri }] } : {}),
  };
}

export type Totali = { clic: number; impressioni: number; ctr: number | null; posizioneMedia: number | null };

/**
 * Totali da un insieme di righe. La posizione media è PONDERATA sulle impressioni (Σ posizione × impressioni / Σ impressioni): la media
 * aritmetica delle posizioni medie delle righe darebbe lo stesso peso a una query con 1 impressione e a una con 10.000.
 */
export function totali(righe: RigaGsc[]): Totali {
  const clic = righe.reduce((s, r) => s + r.clicks, 0);
  const impressioni = righe.reduce((s, r) => s + r.impressions, 0);
  const pesata = righe.reduce((s, r) => s + r.position * r.impressions, 0);
  return { clic, impressioni, ctr: impressioni ? clic / impressioni : null, posizioneMedia: impressioni ? pesata / impressioni : null };
}

/** Periodo precedente della stessa lunghezza, subito prima. */
export function periodoPrecedente(i: Intervallo): Intervallo {
  const da = Date.parse(`${i.da}T00:00:00Z`);
  const a = Date.parse(`${i.a}T00:00:00Z`);
  const giorni = Math.round((a - da) / UN_GIORNO) + 1;
  const g = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { da: g(da - giorni * UN_GIORNO), a: g(da - UN_GIORNO) };
}

/** Intervalli rapidi della console (Search Console ha circa 2-3 giorni di ritardo: si termina 3 giorni fa). */
export function intervalloRapido(giorni: 7 | 28 | 90 | 180 | 365, oggi: Date): Intervallo {
  const fine = Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth(), oggi.getUTCDate()) - 3 * UN_GIORNO;
  return { da: new Date(fine - (giorni - 1) * UN_GIORNO).toISOString().slice(0, 10), a: new Date(fine).toISOString().slice(0, 10) };
}

export type EsitoIspezione = {
  verdetto: string | null;
  statoCopertura: string | null;
  statoIndicizzazione: string | null;
  ultimaScansione: string | null;
  canonicalDichiarato: string | null;
  canonicalGoogle: string | null;
  robots: string | null;
  recupero: string | null;
  collegamento: string | null;
};

/** Legge la risposta di URL Inspection (campi assenti = null, mai inventati). */
export function leggiIspezione(r: unknown): EsitoIspezione {
  const i = (r as { inspectionResult?: { inspectionResultLink?: string; indexStatusResult?: Record<string, string> } })?.inspectionResult;
  const s = i?.indexStatusResult ?? {};
  return {
    verdetto: s.verdict ?? null,
    statoCopertura: s.coverageState ?? null,
    statoIndicizzazione: s.indexingState ?? null,
    ultimaScansione: s.lastCrawlTime ?? null,
    canonicalDichiarato: s.userCanonical ?? null,
    canonicalGoogle: s.googleCanonical ?? null,
    robots: s.robotsTxtState ?? null,
    recupero: s.pageFetchState ?? null,
    collegamento: i?.inspectionResultLink ?? null,
  };
}

export type SitemapGsc = { path: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; warnings?: string; errors?: string; contents?: { type: string; submitted?: string; indexed?: string }[] };

/** Collegamento diretto a Search Console per le azioni manuali (richiesta di indicizzazione, invio sitemap). */
export function linkSearchConsole(proprieta: string, url?: string): string {
  const base = `https://search.google.com/search-console?resource_id=${encodeURIComponent(proprieta)}`;
  return url ? `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(proprieta)}&id=${encodeURIComponent(url)}` : base;
}

// ───── Chiavi della cache (le pagine leggono la cache con le stesse chiavi) ─────
export const chiaveSa = (proprieta: string, i: Intervallo, dimensioni: readonly string[]) => `gsc:sa:${proprieta}:${i.da}:${i.a}:${dimensioni.join(",")}`;
export const chiaveIspezione = (proprieta: string, url: string) => `gsc:ui:${proprieta}:${url}`;
export const chiaveSitemap = (proprieta: string) => `gsc:sm:${proprieta}`;

// ───── Chiamate (solo con integrazione configurata e su comando dell'amministratore) ─────

export async function searchAnalytics(c: ContestoGoogle, intervallo: Intervallo, dimensioni: Dimensione[], opz: { forza?: boolean } = {}): Promise<Esito<RispostaGsc>> {
  return c.client.richiedi<RispostaGsc>({ api: "searchAnalytics", chiave: chiaveSa(c.proprieta, intervallo, dimensioni), url: `${BASE}/webmasters/v3/sites/${encodeURIComponent(c.proprieta)}/searchAnalytics/query`, token: c.token, corpo: corpoSearchAnalytics(intervallo, dimensioni), ttlMs: 6 * 60 * 60 * 1000, forza: opz.forza });
}

export async function ispezionaUrl(c: ContestoGoogle, url: string, opz: { forza?: boolean } = {}): Promise<Esito<EsitoIspezione>> {
  const e = await c.client.richiedi<unknown>({ api: "urlInspection", chiave: chiaveIspezione(c.proprieta, url), url: `${BASE}/v1/urlInspection/index:inspect`, token: c.token, corpo: { inspectionUrl: url, siteUrl: c.proprieta, languageCode: "it-IT" }, ttlMs: UN_GIORNO, forza: opz.forza });
  return e.ok ? { ...e, dati: leggiIspezione(e.dati) } : { ok: false, errore: e.errore, stato: e.stato };
}

export async function elencoSitemap(c: ContestoGoogle, opz: { forza?: boolean } = {}): Promise<Esito<{ sitemap?: SitemapGsc[] }>> {
  return c.client.richiedi({ api: "sitemaps", chiave: chiaveSitemap(c.proprieta), url: `${BASE}/webmasters/v3/sites/${encodeURIComponent(c.proprieta)}/sitemaps`, token: c.token, ttlMs: 12 * 60 * 60 * 1000, forza: opz.forza });
}
