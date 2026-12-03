// Organic Growth Engine (FASE 09 M5): opportunità ricavate con regole DETERMINISTICHE dai dati reali della console. Modulo PURO.
//
// - Nessun modello, nessuna rete: ogni opportunità porta le evidenze (fonte, dato, data) che la giustificano, così una persona decide.
// - Mai dati simulati: le rilevazioni del Rank Tracker con fornitore «simulato» sono escluse a monte (rankDaRilevazioni).
// - Nessuna fonte = nessuna opportunità: Search Console non è configurata e non produce nulla finché non arrivano dati veri.
// - Una persona decide «pianificata» (la voce entra nel piano editoriale con origine «growth», nella stessa transazione del database)
//   o «scartata» con il motivo. Nessuna creazione di contenuti né pubblicazione da qui.
import { posizioneDi, type KeywordMonitorata, type Rilevazione } from "./rank/modello";

export type OrigineOpportunita = "search_console" | "rank_tracker" | "concorrenti" | "geo" | "google_ai" | "keyword_master" | "autorevolezza" | "contenuti" | "magazine" | "motore";
export type TipoOpportunita = "nuovo_contenuto" | "aggiornamento" | "ottimizzazione" | "collegamenti" | "autorevolezza" | "magazine";
export type Evidenza = { fonte: string; testo: string; data?: string };
export type Opportunita = { chiave: string; origine: OrigineOpportunita; tipo: TipoOpportunita; titolo: string; urlProposto: string | null; keyword: string | null; evidenze: Evidenza[]; priorita: "P1" | "P2" | "P3" };

export const ETICHETTE_ORIGINE: Record<OrigineOpportunita, string> = {
  search_console: "Search Console",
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
};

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
};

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

  const peso = { P1: 0, P2: 1, P3: 2 } as const;
  return [...out.values()].sort((a, b) => peso[a.priorita] - peso[b.priorita] || a.chiave.localeCompare(b.chiave)).slice(0, 500);
}
