// Fornitori SERP autorizzabili per il Rank Tracker (FASE 09 M2). Nessuno è attivo: un fornitore parte solo con
//  (1) configurazione «rank_tracker» salvata da una persona con fornitore scelto, attivo = true e tetto mensile > 0,
//  (2) le credenziali del fornitore nell'ambiente del server (mai nel database, mai nel codice),
//  (3) il costo stimato della rilevazione entro il tetto.
// Google non offre un'API di posizionamento e vieta lo scraping per controllare i ranking: si usano solo fornitori che vendono le SERP
// con contratto (valutazione in SEO_GEO_GROWTH_ENGINE/competitor-intelligence/raw/fornitori-e-google.md, 03/12/2026).
// Gli ADATTATORI qui sotto sono puri: costruiscono la richiesta e leggono la risposta documentata. Il fornitore «simulato» esiste solo per
// le prove locali e i suoi risultati sono marcati «simulato» ovunque (mai presentati come dati reali).
import { dominioDiUrl, type RisultatoSerp } from "./modello";

export type IdFornitore = "dataforseo" | "serpapi" | "simulato";
export type ConfigRank = { fornitore: IdFornitore | null; attivo: boolean; tettoMensileUsd: number; sogliaAvviso: number; note?: string };
export const CONFIG_RANK_PREDEFINITA: ConfigRank = { fornitore: null, attivo: false, tettoMensileUsd: 0, sogliaAvviso: 5 };

export type SchedaFornitore = { id: IdFornitore; nome: string; costoPer100Usd: number | null; nota: string; variabili: string[] };
/** Costi da listino PUBBLICO (DataForSEO riverificato il 09/12/2026, AUT-1 QUATER: il codice chiama il metodo Live, non la coda Standard): costo di UNA rilevazione a profondità 100. */
export const FORNITORI: SchedaFornitore[] = [
  { id: "dataforseo", nome: "DataForSEO · SERP API (Google Organic, metodo Live)", costoPer100Usd: 0.02, nota: "Consigliato: google.it, lingua it, località e dispositivo; organici, annunci e funzioni separati. Il codice usa il metodo Live (0,002 USD per blocco da 10 risultati, listino verificato il 09/12/2026): profondità 100 = 10 blocchi = 0,02 USD; i blocchi non restituiti sono rimborsati. Versamento minimo 50 USD.", variabili: ["SEO_DATAFORSEO_LOGIN", "SEO_DATAFORSEO_PASSWORD"] },
  { id: "serpapi", nome: "SerpApi · Google Search API", costoPer100Usd: null, nota: "Abbonamento mensile (da 75 USD); 100 risultati = 10 ricerche. Alternativa se serve un abbonamento fisso.", variabili: ["SEO_SERPAPI_KEY"] },
];

export function costoStimato(f: IdFornitore, profondita: number): number {
  if (f === "simulato") return 0;
  const s = FORNITORI.find((x) => x.id === f);
  if (!s?.costoPer100Usd) return 0.01; // abbonamento: costo marginale non a consumo, prudenza
  return Math.round(((s.costoPer100Usd * profondita) / 100) * 10_000) / 10_000;
}

/** Perché un fornitore NON può partire (vuoto = può partire). Il simulato parte solo in locale, mai in produzione. */
export function motiviBlocco(cfg: ConfigRank, env: Record<string, string | undefined>, spesoMeseUsd: number, costo: number): string[] {
  const m: string[] = [];
  if (!cfg.fornitore) m.push("nessun fornitore SERP scelto");
  if (cfg.fornitore === "simulato") {
    if (env.VERCEL || env.NODE_ENV === "production" || env.SEO_RANK_SIMULATO !== "1") m.push("il fornitore simulato è ammesso solo nel collaudo locale (SEO_RANK_SIMULATO=1)");
    return m;
  }
  if (!cfg.attivo) m.push("monitoraggio non attivato dal titolare");
  if (!(cfg.tettoMensileUsd > 0)) m.push("tetto mensile di spesa a zero");
  const s = FORNITORI.find((x) => x.id === cfg.fornitore);
  if (s && s.variabili.some((v) => !env[v])) m.push(`credenziali del fornitore assenti nell'ambiente (${s.variabili.join(", ")})`);
  if (cfg.tettoMensileUsd > 0 && spesoMeseUsd + costo > cfg.tettoMensileUsd) m.push("tetto mensile raggiunto");
  return m;
}

// ───── DataForSEO: SERP API, Google Organic «live/advanced» ─────
export function richiestaDataForSeo(k: { keyword: string; dispositivo: "desktop" | "mobile"; localita: string | null; profondita: number }) {
  return [{ keyword: k.keyword, language_code: "it", location_name: k.localita ? `${k.localita},Italy` : "Italy", device: k.dispositivo, depth: k.profondita, se_domain: "google.it" }];
}
type ElementoDfs = { type?: string; rank_group?: number; rank_absolute?: number; domain?: string; url?: string; title?: string };
/** Legge la risposta documentata (tasks[0].result[0].items): organici = type «organic» con rank_group; annunci = «paid». */
export function leggiDataForSeo(json: unknown, profondita: number): { risultati: RisultatoSerp[]; profonditaLetta: number; costoUsd: number; errore: string | null } {
  const j = json as { status_code?: number; tasks?: { status_code?: number; status_message?: string; cost?: number; result?: { items?: ElementoDfs[]; items_count?: number }[] }[] };
  const t = j?.tasks?.[0];
  if (!t || t.status_code !== 20000) return { risultati: [], profonditaLetta: 0, costoUsd: Number(t?.cost ?? 0), errore: t?.status_message?.slice(0, 200) ?? "risposta non valida" };
  const items = t.result?.[0]?.items ?? [];
  const risultati: RisultatoSerp[] = [];
  for (const x of items) {
    if (!x.url) continue;
    if (x.type === "organic" && x.rank_group && x.rank_group <= 100) risultati.push({ tipo: "organico", posizione: x.rank_group, dominio: (x.domain ?? dominioDiUrl(x.url)).replace(/^www\./, ""), url: x.url, titolo: x.title?.slice(0, 300) ?? null });
    else if (x.type === "paid" && x.rank_group && x.rank_group <= 100) risultati.push({ tipo: "annuncio", posizione: x.rank_group, dominio: (x.domain ?? dominioDiUrl(x.url)).replace(/^www\./, ""), url: x.url, titolo: x.title?.slice(0, 300) ?? null });
  }
  const organici = risultati.filter((r) => r.tipo === "organico").length;
  // profondità letta = organici effettivamente restituiti (mai oltre la richiesta): se Google restituisce meno risultati, si dichiara
  return { risultati, profonditaLetta: Math.min(profondita, organici), costoUsd: Number(t.cost ?? 0), errore: null };
}

// ───── SerpApi: Google Search API ─────
export function richiestaSerpApi(k: { keyword: string; dispositivo: "desktop" | "mobile"; localita: string | null }, pagina: number) {
  return { engine: "google", q: k.keyword, google_domain: "google.it", gl: "it", hl: "it", device: k.dispositivo, start: String(pagina * 10), ...(k.localita ? { location: `${k.localita}, Italy` } : {}) };
}
export function leggiSerpApi(pagine: unknown[], profondita: number) {
  const risultati: RisultatoSerp[] = [];
  let errore: string | null = null;
  for (const p of pagine) {
    const j = p as { error?: string; organic_results?: { position?: number; link?: string; title?: string }[]; ads?: { position?: number; link?: string; title?: string }[] };
    if (j?.error) {
      errore = j.error.slice(0, 200);
      break;
    }
    for (const x of j.organic_results ?? []) if (x.link && x.position && x.position <= 100) risultati.push({ tipo: "organico", posizione: x.position, dominio: dominioDiUrl(x.link), url: x.link, titolo: x.title?.slice(0, 300) ?? null });
    for (const x of j.ads ?? []) if (x.link && x.position) risultati.push({ tipo: "annuncio", posizione: x.position, dominio: dominioDiUrl(x.link), url: x.link, titolo: x.title?.slice(0, 300) ?? null });
  }
  const organici = new Set(risultati.filter((r) => r.tipo === "organico").map((r) => r.posizione)).size;
  return { risultati: dedup(risultati), profonditaLetta: errore && !organici ? 0 : Math.min(profondita, organici), costoUsd: 0, errore };
}
const dedup = (r: RisultatoSerp[]) => [...new Map(r.map((x) => [`${x.tipo}:${x.posizione}`, x])).values()];

// ───── Simulato (solo collaudo locale, deterministico) ─────
/** SERP finta e deterministica per le prove: MAI salvata come dato reale (fornitore «simulato» in ogni riga e nella pagina). */
export function serpSimulata(keyword: string, profondita: number, domini: string[]): { risultati: RisultatoSerp[]; profonditaLetta: number } {
  let h = 0;
  for (const c of keyword) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const risultati: RisultatoSerp[] = [{ tipo: "annuncio", posizione: 1, dominio: "annuncio-simulato.example", url: "https://annuncio-simulato.example/", titolo: "Annuncio (simulato)" }];
  for (let i = 1; i <= profondita; i++) {
    const d = domini.length && (h + i) % 9 === 0 ? domini[(h + i) % domini.length] : `sito-simulato-${(h + i * 7) % 40}.example`;
    risultati.push({ tipo: "organico", posizione: i, dominio: d, url: `https://${d}/pagina-${i}`, titolo: `Risultato simulato ${i}` });
  }
  return { risultati, profonditaLetta: profondita };
}
