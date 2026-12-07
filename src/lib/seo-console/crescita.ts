// Organic Growth Engine (FASE 09 M5): opportunità ricavate con regole DETERMINISTICHE dai dati reali della console. Modulo PURO.
//
// - Nessun modello, nessuna rete: ogni opportunità porta le evidenze (fonte, dato, data) che la giustificano, così una persona decide.
// - Mai dati simulati: le rilevazioni del Rank Tracker con fornitore «simulato» sono escluse a monte (rankDaRilevazioni).
// - Nessuna fonte = nessuna opportunità: Search Console non è configurata e non produce nulla finché non arrivano dati veri.
// - Una persona decide «pianificata» (la voce entra nel piano editoriale con origine «growth», nella stessa transazione del database)
//   o «scartata» con il motivo. Nessuna creazione di contenuti né pubblicazione da qui.
//
// FASE 09 BIS — livello 1 completato: Search Console (posizioni 8–20, CTR basso, cannibalizzazione), GA4 (cali delle landing organiche),
// temi presidiati dai concorrenti, funzionalità commerciali senza pagina, doppioni nel piano; deduplicazione tra fonti sullo stesso URL;
// impronta SOSTANZIALE (tipo, priorità, fonti) per la rivalutazione; scoperta di keyword fuori dal Master con provenienza, mai volumi.
// Il livello 2 (analisi strategica AI) è in strategia.ts e usa queste stesse evidenze.
import { esitoMarchio, MARCHIO_PREDEFINITO, type TermineMarchio } from "./classificazione-query";
import { posizioneDi, type KeywordMonitorata, type Rilevazione } from "./rank/modello";

export type OrigineOpportunita =
  | "search_console"
  | "ga4"
  | "rank_tracker"
  | "concorrenti"
  | "geo"
  | "google_ai"
  | "keyword_master"
  | "autorevolezza"
  | "contenuti"
  | "magazine"
  | "piano"
  | "funzionalita"
  | "motore"
  | "strategia_ai";
export type TipoOpportunita = "nuovo_contenuto" | "aggiornamento" | "ottimizzazione" | "collegamenti" | "autorevolezza" | "magazine" | "cannibalizzazione" | "anomalia" | "commerciale";
export type Evidenza = { fonte: string; testo: string; data?: string };
export type Opportunita = {
  chiave: string;
  origine: OrigineOpportunita;
  tipo: TipoOpportunita;
  titolo: string;
  urlProposto: string | null;
  keyword: string | null;
  evidenze: Evidenza[];
  priorita: "P1" | "P2" | "P3";
  /** impronta sostanziale: se cambia rispetto alla decisione, un'opportunità scartata o rinviata torna «da rivalutare» */
  impronta?: string;
  livello?: "deterministico" | "ai";
  motivazione?: string | null;
};

export const ETICHETTE_ORIGINE: Record<OrigineOpportunita, string> = {
  search_console: "Search Console",
  ga4: "Google Analytics 4",
  piano: "Piano editoriale",
  funzionalita: "Funzionalità OMNIA AI",
  strategia_ai: "Analisi strategica AI",
  rank_tracker: "Rank Tracker",
  concorrenti: "Concorrenti",
  geo: "GEO",
  google_ai: "Google AI",
  keyword_master: "Keyword Master",
  autorevolezza: "Autorevolezza",
  contenuti: "Contenuti esistenti",
  magazine: "Magazine",
  motore: "Motore",
};
export const ETICHETTE_TIPO: Record<TipoOpportunita, string> = {
  nuovo_contenuto: "Nuovo contenuto",
  aggiornamento: "Aggiornamento",
  ottimizzazione: "Ottimizzazione",
  collegamenti: "Collegamenti interni",
  autorevolezza: "Autorevolezza",
  magazine: "Magazine",
  cannibalizzazione: "Cannibalizzazione",
  anomalia: "Anomalia",
  commerciale: "Pagina commerciale",
};

/** Soglie delle regole (dichiarate, modificabili in un punto solo). */
export const SOGLIE = {
  /** posizioni «a un passo»: 4–10 → P1, 11–20 → P2 */
  rankVicina: [4, 10] as const,
  rankSeconda: [11, 20] as const,
  /** calo di posizioni tra le ultime due rilevazioni reali */
  rankCalo: 5,
  /** keyword del Master per pagina oltre cui la pagina va potenziata */
  vociPerPagina: 15,
  /** opportunità dal Keyword Master (le migliori per punteggio) */
  maxKeywordMaster: 40,
  /** giorni senza aggiornamento: pagine in generale; Magazine con norme e sentenze */
  giorniPagina: 365,
  giorniMagazineFonti: 180,
  /** finestra delle osservazioni GEO considerate */
  giorniGeo: 90,
  /** quote cumulative del Magazine dal piano dei contenuti (tappe 2, 3, 4: 8, 8+17, 8+17+35) */
  quoteMagazine: [8, 25, 60] as const,
  /** Search Console (dati REALI del periodo): impressioni minime, posizioni «a un passo», CTR anomalo, quota per la cannibalizzazione */
  gscImpressioni: 50,
  gscPosizione: [8, 20] as const,
  gscCtrPosizioneMax: 5,
  gscCtrImpressioni: 200,
  gscCtrMinimo: 0.02,
  gscQuotaCannibalizzazione: 0.2,
  /** GA4: calo delle sessioni organiche di una landing rispetto al periodo precedente */
  ga4Calo: 0.3,
  ga4SessioniMinime: 30,
  /** temi dei concorrenti considerati (righe «osservate»), keyword scoperte */
  maxTemiConcorrenti: 30,
  scoperteImpressioniMinime: 10,
  /** Google AI: impressioni minime e CTR sotto cui una pagina va resa più citabile */
  googleAiImpressioni: 100,
  googleAiCtr: 0.01,
  maxScoperte: 200,
};

/** minuscole, senza accenti, solo lettere/cifre/spazi (la stessa forma della colonna «normalizzata» del database) */
export const normalizzaKeyword = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim().slice(0, 120).trim();

const PAROLE_VUOTE = new Set("della delle degli dello dell alla alle agli allo nella nelle negli nello sulla sulle sugli come cosa sono essere anche questo questa quali quale per con tra fra una uno gli dei del nel sul che non piu sia loro ogni dove quando".split(" "));
/** parole significative (≥ 4 lettere, niente parole vuote) */
export const paroleDi = (s: string) => new Set(normalizzaKeyword(s).split(" ").filter((p) => p.length >= 4 && !PAROLE_VUOTE.has(p)));

/** Impronta SOSTANZIALE: cambia con il tipo, la priorità o l'insieme delle fonti, non con i singoli numeri. */
export function improntaDi(o: Pick<Opportunita, "tipo" | "priorita" | "evidenze">): string {
  const fonti = [...new Set(o.evidenze.map((e) => e.fonte.split(" · ")[0].trim()))].sort();
  return `${o.tipo}|${o.priorita}|${fonti.join(",")}`.slice(0, 300);
}

export const slugDa = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");

const giorniTra = (da: string, a: string) => Math.floor((Date.parse(a) - Date.parse(da)) / 86_400_000);
const percorsoDi = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "") || "/";
  } catch {
    return null;
  }
};
const URL_VALIDO = /^\/[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;
const urlOk = (u: string | null | undefined) => (u && URL_VALIDO.test(u) && u.length <= 200 ? u : null);

// ───── Ingressi (già letti dal database o dall'archivio) ─────
export type RankKeyword = { keyword: string; priorita: "P1" | "P2" | "P3"; posizione: number | null; profondita: number; precedente: number | null; url: string | null; data: string };
export type KeywordIngresso = { keyword: string; priorita: "P1" | "P2" | "P3" | "P4"; intento: string; cluster: string; opportunitaEditoriale: string; paginaAssociata: string | null; punteggio: number | null };
export type DomandaGeo = { domanda: string; priorita: "P1" | "P2" | "P3"; osservazioni: { citaOmnia: boolean; concorrenti: string[]; data: string; motore: string }[] };
export type PaginaPubblicata = { url: string; titolo: string; aggiornataIl: string; magazine: boolean; categoria?: string | null };

export type IngressoCrescita = {
  oggi: string;
  /** URL già presenti nel registro, nel CMS o nel piano (nessuna proposta di «nuovo contenuto» su questi) */
  esistenti: string[];
  pagine: PaginaPubblicata[];
  rank: RankKeyword[];
  keyword: KeywordIngresso[];
  vociPerPagina: [string, number][];
  geo: DomandaGeo[];
  /** categorie del Magazine (id → etichetta) e articoli pubblicati per categoria */
  categorieMagazine: Record<string, string>;
  /** FASE 09 BIS — fonti facoltative: assenti = nessuna regola su quella fonte (mai valori inventati) */
  gsc?: QueryGsc[];
  /** periodo dei dati di Search Console, «AAAA-MM-GG/AAAA-MM-GG» */
  periodoGsc?: string;
  ga4?: LandingGa4[];
  concorrenti?: TemaConcorrente[];
  funzionalita?: FunzionalitaIngresso[];
  vociPiano?: VocePianoIngresso[];
  marchio?: TermineMarchio[];
  /** autorevolezza: righe della console (solo quelle segnate «opportunità» da una persona diventano proposte) */
  autorevolezza?: { dominio: string; tipo: string; stato: string; data: string }[];
  /** Google AI (esportazioni importate dalla console): righe per pagina delle superfici AI di Google */
  googleAi?: { pagina: string; clic: number; impressioni: number; periodo: string }[];
};

export type QueryGsc = { query: string; pagina: string; clic: number; impressioni: number; ctr: number; posizione: number };
export type LandingGa4 = { percorso: string; sessioni: number; sessioniPrecedenti: number };
export type TemaConcorrente = { concorrente: string; area: string; testo: string; fonte: string | null; data: string };
export type FunzionalitaIngresso = { id: string; nome: string; pagina: string; temi: string[]; fonte: string };
export type VocePianoIngresso = { url: string; keyword: string | null };

/** Aree dell'analisi dei concorrenti che descrivono TEMI presidiati (non prezzi o identità). */
export const AREE_TEMI_CONCORRENTI = ["Patrimonio editoriale", "Copertura delle keyword", "Landing page", "Architettura SEO"];

type AggregatoQuery = { query: string; impressioni: number; clic: number; posizione: number; pagine: { url: string; impressioni: number }[] };
/** Righe di Search Console (query × pagina) aggregate per query NON di marchio; posizione media pesata sulle impressioni. */
export function aggregaGsc(righe: QueryGsc[], marchio: TermineMarchio[] = MARCHIO_PREDEFINITO): AggregatoQuery[] {
  const m = new Map<string, AggregatoQuery>();
  for (const r of righe) {
    if (!r.query || !(r.impressioni > 0) || esitoMarchio(r.query, marchio).esito !== "non_brand") continue;
    const url = percorsoDi(r.pagina) ?? (r.pagina.startsWith("/") ? r.pagina : null);
    const a = m.get(r.query) ?? { query: r.query, impressioni: 0, clic: 0, posizione: 0, pagine: [] };
    a.posizione = (a.posizione * a.impressioni + r.posizione * r.impressioni) / (a.impressioni + r.impressioni);
    a.impressioni += r.impressioni;
    a.clic += r.clic;
    if (url) {
      const p = a.pagine.find((x) => x.url === url);
      if (p) p.impressioni += r.impressioni;
      else a.pagine.push({ url, impressioni: r.impressioni });
    }
    m.set(r.query, a);
  }
  return [...m.values()].map((a) => ({ ...a, pagine: a.pagine.sort((x, y) => y.impressioni - x.impressioni || x.url.localeCompare(y.url)) })).sort((x, y) => y.impressioni - x.impressioni || x.query.localeCompare(y.query));
}

/** Ultima e penultima rilevazione REALE di ogni keyword (le simulate e le fallite sono escluse: mai un dato simulato come reale). */
export function rankDaRilevazioni(keyword: KeywordMonitorata[], rilevazioni: Rilevazione[], domini: string[]): RankKeyword[] {
  return keyword
    .filter((k) => k.attiva)
    .flatMap((k) => {
      const mie = rilevazioni.filter((r) => r.keywordId === k.id && r.fornitore !== "simulato" && r.stato === "completata").sort((a, b) => b.rilevataIl.localeCompare(a.rilevataIl));
      if (!mie.length) return [];
      const att = posizioneDi(mie[0], domini);
      const pr = mie[1] ? posizioneDi(mie[1], domini) : null;
      return [
        {
          keyword: k.keyword,
          priorita: k.priorita,
          posizione: att.stato === "rilevato" ? att.posizione : null,
          profondita: mie[0].profonditaLetta,
          precedente: pr?.stato === "rilevato" ? pr.posizione : null,
          url: att.stato === "rilevato" ? percorsoDi(att.url) : null,
          data: mie[0].rilevataIl.slice(0, 10),
        },
      ];
    });
}

/** Tutte le opportunità, ordinate per priorità e poi per chiave (deterministico), al massimo 500 (limite della funzione SQL). */
export function rilevaOpportunita(i: IngressoCrescita): Opportunita[] {
  const esistenti = new Set(i.esistenti);
  const out = new Map<string, Opportunita>();
  const metti = (o: Opportunita) => {
    if (!/^[a-z0-9:/_.-]{3,200}$/.test(o.chiave) || o.titolo.trim().length < 5) return;
    o.titolo = o.titolo.slice(0, 200);
    o.urlProposto = urlOk(o.urlProposto);
    o.keyword = o.keyword ? o.keyword.slice(0, 120) : null;
    if (!out.has(o.chiave)) out.set(o.chiave, o);
  };

  // 1. Rank Tracker: posizioni vicine alla prima pagina, cali, keyword prioritarie assenti
  for (const r of i.rank) {
    const k = slugDa(r.keyword);
    const ev: Evidenza = { fonte: "Rank Tracker", testo: r.posizione === null ? `«${r.keyword}»: non rilevato nei primi ${r.profondita} risultati` : `«${r.keyword}»: posizione ${r.posizione}${r.url ? ` con ${r.url}` : ""}`, data: r.data };
    if (r.posizione !== null && r.precedente !== null && r.posizione - r.precedente >= SOGLIE.rankCalo) {
      metti({ chiave: `rank:calo:${k}`, origine: "rank_tracker", tipo: "aggiornamento", titolo: `Recuperare «${r.keyword}»: da ${r.precedente} a ${r.posizione}`, urlProposto: r.url, keyword: r.keyword, priorita: "P1", evidenze: [ev, { fonte: "Rank Tracker", testo: `rilevazione precedente: posizione ${r.precedente}` }] });
    } else if (r.posizione !== null && r.posizione >= SOGLIE.rankVicina[0] && r.posizione <= SOGLIE.rankSeconda[1]) {
      const vicina = r.posizione <= SOGLIE.rankVicina[1];
      metti({ chiave: `rank:posizione:${k}`, origine: "rank_tracker", tipo: "ottimizzazione", titolo: `${vicina ? "Portare in alto" : "Portare in prima pagina"} «${r.keyword}» (oggi ${r.posizione})`, urlProposto: r.url, keyword: r.keyword, priorita: vicina ? "P1" : "P2", evidenze: [ev] });
    } else if (r.posizione === null && r.priorita === "P1") {
      metti({ chiave: `rank:assente:${k}`, origine: "rank_tracker", tipo: "nuovo_contenuto", titolo: `Nessuna pagina di OMNIA AI per «${r.keyword}»`, urlProposto: null, keyword: r.keyword, priorita: "P2", evidenze: [ev] });
    }
  }

  // 2. Keyword Master: domanda senza pagina (raggruppata per pagina proposta), pagine con troppe keyword da coprire
  const perPagina = new Map<string, KeywordIngresso[]>();
  const candidate = i.keyword
    .filter((k) => (k.priorita === "P1" || k.priorita === "P2") && (k.opportunitaEditoriale === "nuovo_contenuto" || k.opportunitaEditoriale === "pagina_pianificata"))
    .filter((k) => !k.paginaAssociata || !esistenti.has(k.paginaAssociata))
    .sort((a, b) => (b.punteggio ?? -1) - (a.punteggio ?? -1) || a.keyword.localeCompare(b.keyword));
  for (const k of candidate) {
    const url = urlOk(k.paginaAssociata) ?? (k.intento === "informativo" || k.intento === "navigazionale" ? `/guide/${slugDa(k.keyword)}` : null);
    const chiave = url ?? `kw:${slugDa(k.keyword)}`;
    if (url && esistenti.has(url)) continue;
    if (!perPagina.has(chiave)) {
      if (perPagina.size >= SOGLIE.maxKeywordMaster) continue;
      perPagina.set(chiave, []);
    }
    perPagina.get(chiave)!.push(k);
  }
  for (const [chiave, ks] of perPagina) {
    const url = chiave.startsWith("/") ? chiave : null;
    const prima = ks[0];
    metti({
      chiave: `kw:nuovo:${url ? slugDa(url) : slugDa(prima.keyword)}`,
      origine: "keyword_master",
      tipo: "nuovo_contenuto",
      titolo: url ? `Nuova pagina ${url} (${ks.length} ${ks.length === 1 ? "keyword" : "keyword"} senza pagina)` : `Contenuto per «${prima.keyword}»`,
      urlProposto: url,
      keyword: prima.keyword,
      priorita: ks.some((k) => k.priorita === "P1") ? "P1" : "P2",
      evidenze: ks.slice(0, 10).map((k) => ({ fonte: "Keyword Master", testo: `«${k.keyword}» · ${k.priorita} · punteggio ${k.punteggio ?? "n.d."} · intento ${k.intento} · cluster ${k.cluster}` })),
    });
  }
  const pubblicate = new Map(i.pagine.map((p) => [p.url, p]));
  for (const [url, n] of i.vociPerPagina) {
    if (n < SOGLIE.vociPerPagina || !pubblicate.has(url)) continue;
    metti({ chiave: `kw:potenzia:${slugDa(url)}`, origine: "keyword_master", tipo: "ottimizzazione", titolo: `Potenziare ${url}: ${n} keyword del Master puntano qui`, urlProposto: url, keyword: null, priorita: "P2", evidenze: [{ fonte: "Keyword Master", testo: `${n} keyword associate alla pagina (soglia ${SOGLIE.vociPerPagina}): sezioni, domande frequenti o pagine figlie` }] });
  }

  // 3. GEO: domande in cui le risposte citano concorrenti e mai OMNIA AI (finestra recente)
  for (const d of i.geo) {
    const recenti = d.osservazioni.filter((o) => giorniTra(o.data, i.oggi) <= SOGLIE.giorniGeo);
    if (!recenti.length || recenti.some((o) => o.citaOmnia)) continue;
    const concorrenti = [...new Set(recenti.flatMap((o) => o.concorrenti))];
    if (!concorrenti.length) continue;
    metti({
      chiave: `geo:citazione:${slugDa(d.domanda)}`,
      origine: "geo",
      tipo: "ottimizzazione",
      titolo: `Risposta citabile per «${d.domanda.slice(0, 120)}»`,
      urlProposto: null,
      keyword: d.domanda.slice(0, 120),
      priorita: d.priorita === "P1" ? "P1" : "P2",
      evidenze: recenti.slice(0, 10).map((o) => ({ fonte: `GEO · ${o.motore}`, testo: `OMNIA AI non citata; citati: ${o.concorrenti.join(", ") || "nessuno"}`, data: o.data.slice(0, 10) })),
    });
  }

  // 4. Contenuti esistenti: pagine non aggiornate da troppo tempo (Magazine con norme o sentenze: soglia più corta)
  for (const p of i.pagine) {
    const conFonti = p.magazine && (p.categoria === "normativa" || p.categoria === "sentenze");
    const soglia = conFonti ? SOGLIE.giorniMagazineFonti : SOGLIE.giorniPagina;
    const g = giorniTra(p.aggiornataIl, i.oggi);
    if (g < soglia) continue;
    metti({ chiave: `contenuti:aggiorna:${slugDa(p.url)}`, origine: conFonti ? "magazine" : "contenuti", tipo: "aggiornamento", titolo: `Aggiornare «${p.titolo}» (${g} giorni)`, urlProposto: p.url, keyword: null, priorita: conFonti ? "P2" : "P3", evidenze: [{ fonte: "Contenuti", testo: `ultimo aggiornamento il ${p.aggiornataIl.slice(0, 10)} (soglia ${soglia} giorni${conFonti ? ": norme e sentenze cambiano" : ""})`, data: p.aggiornataIl.slice(0, 10) }] });
  }

  // 5. Magazine: quota della tappa e categorie ancora vuote
  const articoli = i.pagine.filter((p) => p.magazine);
  const quota = SOGLIE.quoteMagazine.find((q) => articoli.length < q);
  if (quota) {
    metti({ chiave: `magazine:quota:${quota}`, origine: "magazine", tipo: "magazine", titolo: `Magazine: ${articoli.length} articoli pubblicati, quota della tappa ${quota}`, urlProposto: null, keyword: null, priorita: articoli.length === 0 ? "P2" : "P3", evidenze: [{ fonte: "Piano dei contenuti", testo: `quote cumulative del Magazine ${SOGLIE.quoteMagazine.join(" · ")}: mancano ${quota - articoli.length} articoli (solo con fonte primaria e responsabile)` }] });
  }
  for (const [id, etichetta] of Object.entries(i.categorieMagazine)) {
    if (articoli.some((a) => a.categoria === id)) continue;
    metti({ chiave: `magazine:categoria:${id}`, origine: "magazine", tipo: "magazine", titolo: `Magazine: primo articolo della categoria «${etichetta}»`, urlProposto: null, keyword: null, priorita: "P3", evidenze: [{ fonte: "Magazine", testo: `nessun articolo pubblicato in «${etichetta}»: la categoria non ha ancora un archivio (404)` }] });
  }

  // 6. Search Console (dati reali del periodo, query NON di marchio): cannibalizzazione, posizioni «a un passo», CTR anomalo
  const periodo = i.periodoGsc ? ` (${i.periodoGsc.replace("/", " – ")})` : "";
  for (const q of aggregaGsc(i.gsc ?? [], i.marchio)) {
    const k = slugDa(q.query);
    if (!k || q.impressioni < SOGLIE.gscImpressioni) continue;
    const pos = Math.round(q.posizione * 10) / 10;
    const ctr = q.impressioni ? q.clic / q.impressioni : 0;
    const ev: Evidenza = { fonte: "Search Console", testo: `«${q.query}»: ${q.impressioni} impressioni, ${q.clic} clic, posizione media ${pos}${periodo}` };
    const concorrenti = q.pagine.filter((p) => p.impressioni / q.impressioni >= SOGLIE.gscQuotaCannibalizzazione);
    if (concorrenti.length >= 2) {
      metti({ chiave: `gsc:cannibal:${k}`, origine: "search_console", tipo: "cannibalizzazione", titolo: `Più pagine si contendono «${q.query}»`, urlProposto: concorrenti[0].url, keyword: q.query, priorita: "P2", evidenze: [ev, ...concorrenti.slice(0, 5).map((p) => ({ fonte: "Search Console", testo: `${p.url}: ${p.impressioni} impressioni (${Math.round((p.impressioni / q.impressioni) * 100)}%)` }))] });
    } else if (pos >= SOGLIE.gscPosizione[0] && pos <= SOGLIE.gscPosizione[1]) {
      metti({ chiave: `gsc:posizione:${k}`, origine: "search_console", tipo: "ottimizzazione", titolo: `«${q.query}» a un passo: posizione media ${pos}`, urlProposto: q.pagine[0]?.url ?? null, keyword: q.query, priorita: pos <= 10 ? "P1" : "P2", evidenze: [ev] });
    } else if (pos <= SOGLIE.gscCtrPosizioneMax && q.impressioni >= SOGLIE.gscCtrImpressioni && ctr < SOGLIE.gscCtrMinimo) {
      metti({ chiave: `gsc:ctr:${k}`, origine: "search_console", tipo: "ottimizzazione", titolo: `«${q.query}»: buona posizione ma pochi clic (title e description)`, urlProposto: q.pagine[0]?.url ?? null, keyword: q.query, priorita: "P2", evidenze: [ev, { fonte: "Search Console", testo: `CTR ${(ctr * 100).toFixed(1)}% con posizione ${pos} (soglia ${SOGLIE.gscCtrMinimo * 100}%)` }] });
    }
  }

  // 7. GA4: landing organiche in calo rispetto al periodo precedente (anomalia da analizzare, non una causa presunta)
  for (const l of i.ga4 ?? []) {
    const url = l.percorso.split("?")[0].replace(/\/+$/, "") || "/";
    if (l.sessioniPrecedenti < SOGLIE.ga4SessioniMinime) continue;
    const calo = (l.sessioniPrecedenti - l.sessioni) / l.sessioniPrecedenti;
    if (calo < SOGLIE.ga4Calo) continue;
    metti({ chiave: `ga4:calo:${slugDa(url) || "home"}`, origine: "ga4", tipo: "anomalia", titolo: `Visite organiche in calo su ${url} (−${Math.round(calo * 100)}%)`, urlProposto: url, keyword: null, priorita: "P1", evidenze: [{ fonte: "Google Analytics 4", testo: `sessioni organiche ${l.sessioni} contro ${l.sessioniPrecedenti} del periodo precedente: verificare indicizzazione, posizioni e stagionalità prima di intervenire` }] });
  }

  // 8. Concorrenti: temi OSSERVATI sui loro siti che nessuna nostra pagina, voce del piano o keyword del Master copre (mai copiare: si propone il tema)
  const copertura = [...i.pagine.map((p) => `${p.titolo} ${p.url}`), ...i.esistenti, ...i.keyword.map((k) => k.keyword), ...(i.vociPiano ?? []).map((v) => `${v.url} ${v.keyword ?? ""}`)].map(paroleDi);
  let temi = 0;
  for (const t of i.concorrenti ?? []) {
    if (temi >= SOGLIE.maxTemiConcorrenti || !AREE_TEMI_CONCORRENTI.includes(t.area)) continue;
    const parole = paroleDi(t.testo);
    if (parole.size < 2) continue;
    const coperto = copertura.some((c) => [...parole].filter((p) => c.has(p)).length >= Math.min(2, parole.size));
    if (coperto) continue;
    temi++;
    metti({ chiave: `conc:tema:${slugDa([...parole].sort().slice(0, 6).join(" ")).slice(0, 80)}`, origine: "concorrenti", tipo: "nuovo_contenuto", titolo: `Tema presidiato dai concorrenti e scoperto da OMNIA AI: ${t.testo.slice(0, 120)}`, urlProposto: null, keyword: null, priorita: "P3", evidenze: [{ fonte: `Concorrenti · ${t.concorrente}`, testo: `${t.area}: ${t.testo.slice(0, 300)}${t.fonte ? ` (${t.fonte})` : ""}`, data: t.data.slice(0, 10) }] });
  }

  // 9. Funzionalità commerciali DICHIARATE nei piani senza una pagina pubblica dedicata (né nel registro, né nel CMS, né nel piano)
  for (const f of i.funzionalita ?? []) {
    if (esistenti.has(f.pagina)) continue;
    metti({ chiave: `fz:pagina:${slugDa(f.id)}`, origine: "funzionalita", tipo: "commerciale", titolo: `Pagina commerciale per «${f.nome}»`, urlProposto: f.pagina, keyword: f.temi[0] ?? null, priorita: "P2", evidenze: [{ fonte: "Funzionalità OMNIA AI", testo: `${f.fonte}; nessuna pagina pubblica dedicata` }] });
  }

  // 10. Piano e pagine: più URL con la stessa keyword principale (cannibalizzazione PRIMA di scrivere)
  const perKeyword = new Map<string, Set<string>>();
  for (const v of i.vociPiano ?? []) {
    const k = v.keyword ? normalizzaKeyword(v.keyword) : "";
    if (k.length < 3) continue;
    perKeyword.set(k, (perKeyword.get(k) ?? new Set()).add(v.url));
  }
  for (const [k, urls] of perKeyword) {
    if (urls.size < 2) continue;
    const elenco = [...urls].sort();
    metti({ chiave: `piano:doppione:${slugDa(k)}`, origine: "piano", tipo: "cannibalizzazione", titolo: `Stessa keyword «${k}» su ${urls.size} pagine del piano`, urlProposto: null, keyword: k, priorita: "P2", evidenze: elenco.slice(0, 10).map((u) => ({ fonte: "Piano editoriale", testo: `${u}: keyword principale «${k}»` })) });
  }

  // 11. Autorevolezza: domini segnati come «opportunità» nella console (link o menzioni da ottenere)
  for (const r of i.autorevolezza ?? []) {
    if (r.stato !== "opportunita") continue;
    metti({ chiave: `aut:${slugDa(r.dominio)}`, origine: "autorevolezza", tipo: "autorevolezza", titolo: `Autorevolezza: contatto con ${r.dominio}`, urlProposto: null, keyword: null, priorita: "P3", evidenze: [{ fonte: "Autorevolezza", testo: `${r.dominio} (${r.tipo}) segnato come opportunità nella console`, data: r.data.slice(0, 10) }] });
  }

  // 12. Google AI (esportazioni ufficiali): pagine mostrate nelle superfici AI con molte impressioni e quasi nessun clic
  for (const g of i.googleAi ?? []) {
    const url = percorsoDi(g.pagina) ?? (g.pagina.startsWith("/") ? g.pagina : null);
    if (!url || g.impressioni < SOGLIE.googleAiImpressioni || g.clic / g.impressioni >= SOGLIE.googleAiCtr) continue;
    metti({ chiave: `gai:pagina:${slugDa(url) || "home"}`, origine: "google_ai", tipo: "ottimizzazione", titolo: `${url} compare nelle superfici AI di Google ma porta pochi clic`, urlProposto: url, keyword: null, priorita: "P3", evidenze: [{ fonte: "Google AI (esportazioni)", testo: `${g.impressioni} impressioni e ${g.clic} clic nel periodo ${g.periodo}: rendere la risposta più citabile e il collegamento più utile` }] });
  }

  // Deduplicazione tra fonti: proposte di NUOVA pagina sullo stesso URL diventano una sola (evidenze unite, priorità più alta)
  const peso = { P1: 0, P2: 1, P3: 2 } as const;
  const perUrl = new Map<string, Opportunita>();
  for (const o of [...out.values()].sort((a, b) => peso[a.priorita] - peso[b.priorita] || a.chiave.localeCompare(b.chiave))) {
    if (!o.urlProposto || !(o.tipo === "nuovo_contenuto" || o.tipo === "commerciale" || o.tipo === "magazine")) continue;
    const prima = perUrl.get(o.urlProposto);
    if (!prima) {
      perUrl.set(o.urlProposto, o);
      continue;
    }
    prima.evidenze = [...prima.evidenze, ...o.evidenze.filter((e) => !prima.evidenze.some((x) => x.testo === e.testo))].slice(0, 10);
    out.delete(o.chiave);
  }
  return [...out.values()]
    .map((o) => ({ ...o, evidenze: o.evidenze.slice(0, 10), impronta: improntaDi(o), livello: "deterministico" as const }))
    .sort((a, b) => peso[a.priorita] - peso[b.priorita] || a.chiave.localeCompare(b.chiave))
    .slice(0, 500);
}

// ───── Keyword scoperte (fuori dal Keyword Master) ─────
export type ProvenienzaScoperta = "search_console" | "geo" | "concorrenti" | "ai_strategica";
export type MisuraScoperta = { tipo: "impressioni_gsc"; valore: number; periodo: string };
export type KeywordScoperta = { keyword: string; normalizzata: string; provenienza: ProvenienzaScoperta; dettaglio: string; misura: MisuraScoperta | null; evidenze: Evidenza[] };

/**
 * Keyword che compaiono nelle fonti REALI ma non nel Master: query di Search Console (con le impressioni misurate del periodo, MAI un
 * volume di ricerca) e domande GEO osservate (senza misura). Restano «da validare»: entrano nel Master solo dopo approvazione e misura
 * con Keyword Planner, dal flusso esistente delle fonti.
 */
export function scopriKeyword(i: Pick<IngressoCrescita, "keyword" | "gsc" | "periodoGsc" | "geo" | "marchio">): KeywordScoperta[] {
  const nelMaster = new Set(i.keyword.map((k) => normalizzaKeyword(k.keyword)));
  const out = new Map<string, KeywordScoperta>();
  const periodoOk = i.periodoGsc && /^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(i.periodoGsc) ? i.periodoGsc : null;
  for (const q of aggregaGsc(i.gsc ?? [], i.marchio)) {
    const n = normalizzaKeyword(q.query);
    if (n.length < 3 || nelMaster.has(n) || out.has(n) || q.impressioni < SOGLIE.scoperteImpressioniMinime || !periodoOk) continue;
    out.set(n, { keyword: q.query.slice(0, 120), normalizzata: n, provenienza: "search_console", dettaglio: `query reale di Search Console, posizione media ${Math.round(q.posizione * 10) / 10}`, misura: { tipo: "impressioni_gsc", valore: Math.round(q.impressioni), periodo: periodoOk }, evidenze: [{ fonte: "Search Console", testo: `${q.impressioni} impressioni e ${q.clic} clic nel periodo ${periodoOk.replace("/", " – ")}${q.pagine[0] ? ` (pagina ${q.pagine[0].url})` : ""}` }] });
  }
  for (const d of i.geo) {
    const n = normalizzaKeyword(d.domanda);
    if (n.length < 3 || nelMaster.has(n) || out.has(n)) continue;
    const ultima = [...d.osservazioni].sort((a, b) => b.data.localeCompare(a.data))[0];
    out.set(n, { keyword: d.domanda.slice(0, 120), normalizzata: n, provenienza: "geo", dettaglio: "domanda monitorata nelle risposte dei modelli AI (nessuna misura di volume)", misura: null, evidenze: [{ fonte: "GEO", testo: `${d.osservazioni.length} osservazioni; OMNIA AI citata in ${d.osservazioni.filter((o) => o.citaOmnia).length}`, data: ultima?.data.slice(0, 10) }] });
  }
  return [...out.values()].sort((a, b) => (b.misura?.valore ?? -1) - (a.misura?.valore ?? -1) || a.normalizzata.localeCompare(b.normalizzata)).slice(0, SOGLIE.maxScoperte);
}

// ───── Stato delle fonti di una rilevazione ─────
export type StatoFonte = "usata" | "senza_dati" | "non_configurata" | "errore" | "non_integrata";
export type FonteRilevazione = { fonte: string; stato: StatoFonte; dettaglio: string; limitazione: string | null };
export const ETICHETTE_STATO_FONTE: Record<StatoFonte, string> = {
  usata: "usata",
  senza_dati: "nessun dato in questo ambiente",
  non_configurata: "non configurata in questo ambiente",
  errore: "errore di lettura",
  non_integrata: "non integrata",
};
/** Che cosa perdono le raccomandazioni quando una fonte manca (dichiarato in pagina e nel registro della rilevazione). */
export const LIMITAZIONI: Record<string, string> = {
  "Search Console": "nessuna regola su posizioni, CTR, cannibalizzazione reale e nessuna keyword scoperta con impressioni misurate",
  "Google Analytics 4": "nessuna anomalia di traffico organico sulle landing",
  "Rank Tracker": "nessuna opportunità di posizione sulle keyword commerciali monitorate",
  "Keyword Master": "nessuna proposta da domanda misurata (volumi Keyword Planner) e nessun controllo di copertura",
  Concorrenti: "nessun tema presidiato dai concorrenti",
  GEO: "nessuna opportunità di citazione nelle risposte dei modelli AI",
  "Google AI (esportazioni)": "nessun dato sulle superfici AI di Google",
  Autorevolezza: "nessuna opportunità di link o menzioni",
};
