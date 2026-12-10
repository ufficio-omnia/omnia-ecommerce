// AUT-SERP BIS: controllo di ATTENDIBILITÀ delle risposte SERP, prima di qualunque calcolo di posizione. Modulo PURO (nessuna rete).
// Origine: il 09/12/2026 DataForSEO ha restituito per «omnia ai» una SERP «avvelenata» (report 71): organici con domain «google.it» e URL
// «google.it/goto?…», ordine non corrispondente alla pagina reale. Regole:
//  - una risposta degradata o parziale NON diventa mai «non rilevato»: si salva come «non attendibile», con i motivi;
//  - breadcrumb e website_name servono SOLO alla diagnosi, mai per ricostruire una posizione;
//  - i link di reindirizzamento non si seguono e i loro parametri (token di sessione, identificativi) non si conservano;
//  - «from_web» nell'array checks = risultato ripristinato da DataForSEO (resolve_poisoned_results). La sua ASSENZA non prova nulla: una
//    SERP sana non ha nulla da ripristinare. Se DataForSEO non recupera la pagina di riferimento restituisce la SERP originale: per questo
//    i controlli valgono sempre, anche con resolve_poisoned_results attivo;
//  - organici, annunci, AI Overview e altri elementi restano separati (la posizione si conta solo tra gli organici).
import type { RisultatoSerp } from "./modello";

export type QualitaSerp = "valida" | "valida_ripristinata" | "degradata" | "parziale" | "errore";
export const ETICHETTE_QUALITA: Record<QualitaSerp, string> = {
  valida: "rilevazione valida",
  valida_ripristinata: "rilevazione valida con risultati ripristinati",
  degradata: "risposta degradata o non attendibile",
  parziale: "risposta parziale",
  errore: "errore tecnico del fornitore",
};
/** Qualità che consentono di usare le posizioni (metriche, variazioni, avvisi, baseline, Growth Engine). */
export const QUALITA_USABILI: QualitaSerp[] = ["valida", "valida_ripristinata"];

/** Tracciabilità della rilevazione (S4). Nessuna credenziale, nessun header, nessun token: check_url ridotto ai parametri di ricerca. */
export type MetaRilevazione = {
  taskId: string | null;
  keywordRichiesta: string;
  keywordRestituita: string | null;
  motore: string;
  seDomain: string | null;
  locationCode: number | null;
  languageCode: string | null;
  dispositivo: string | null;
  profonditaRichiesta: number;
  organiciRestituiti: number;
  pagine: number | null;
  elementi: number | null;
  checkUrl: string | null;
  rispostaIl: string | null;
  ripristinati: number;
  redirectNonRisolti: number;
  costoUsd: number;
  /** il fornitore ha comunicato il costo del task (campo «cost» numerico). Se manca su una risposta di errore, l'esito economico è incerto */
  costoComunicato: boolean;
  /** al massimo 8 campioni diagnostici delle anomalie (posizione, dominio dichiarato, host del breadcrumb): mai usati per posizioni */
  campioni: { posizione: number; dominio: string | null; breadcrumb: string | null }[];
};

export type AttesoSerp = { keyword: string; profondita: number; dispositivo: string; seDomain: string; locationCode: number; languageCode: string };
export const ATTESO_ITALIA = { seDomain: "google.it", locationCode: 2380, languageCode: "it" } as const;

export type EsitoQualita = {
  qualita: QualitaSerp;
  motivi: string[];
  /** organici (con flag ripristinato) e annunci; per le risposte degradate gli URL di reindirizzamento sono ridotti a host + percorso */
  risultati: (RisultatoSerp & { ripristinato?: boolean })[];
  profonditaLetta: number;
  costoUsd: number;
  errore: string | null;
  meta: MetaRilevazione;
};

type ElementoDfs = { type?: string; rank_group?: number; rank_absolute?: number; domain?: string; url?: string; title?: string; breadcrumb?: string; website_name?: string; checks?: string[] | null };
type RisultatoDfs = { keyword?: string; se_domain?: string; location_code?: number; language_code?: string; check_url?: string; datetime?: string; pages_count?: number; items_count?: number; se_results_count?: number; items?: ElementoDfs[] | null };
type TaskDfs = { id?: string; status_code?: number; status_message?: string; cost?: number; result_count?: number; data?: { device?: string; keyword?: string; depth?: number }; result?: RisultatoDfs[] | null };

const PARAMETRI_CHECK_URL = new Set(["q", "hl", "gl", "uule", "num", "start", "ie"]);
/** check_url ridotto a host, percorso e parametri di ricerca (q, hl, gl, uule, num, start, ie): nessun token di sessione. */
export function sanitizzaCheckUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    const q = new URLSearchParams();
    for (const [k, v] of x.searchParams) if (PARAMETRI_CHECK_URL.has(k)) q.append(k, v);
    const s = `${x.protocol}//${x.hostname}${x.pathname}${[...q].length ? `?${q}` : ""}`;
    return s.slice(0, 600);
  } catch {
    return null;
  }
}

const hostDi = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return "";
  }
};
const senzaWww = (h: string) => h.replace(/^(www|m|amp)\./, "");
/** Host di Google che fanno da motore (non da destinazione): google.it, www.google.com, google.co.uk… Le proprietà vere (play.google.com,
 *  chromewebstore.google.com, support.google.com…) sono destinazioni legittime e NON sono reindirizzamenti. */
const MOTORE_GOOGLE = /^(www\.)?google\.[a-z.]{2,6}$/;
/** Vero se l'URL è un reindirizzamento non risolto del motore (google.*\/goto, /url, /aclk, /interstitial) o ha il motore come dominio. */
export function reindirizzamentoNonRisolto(url: string, dominio?: string | null): boolean {
  const h = hostDi(url);
  if (MOTORE_GOOGLE.test(h)) return true;
  return !!dominio && MOTORE_GOOGLE.test(dominio.toLowerCase());
}
/** Host dichiarato nel breadcrumb («https://omnia-ai.it › contatti»): SOLO diagnostico. */
export function hostBreadcrumb(b: string | null | undefined): string | null {
  const m = b?.match(/^\s*(https?:\/\/[^\s›]+)/);
  return m ? senzaWww(hostDi(m[1])) || null : null;
}
const coerente = (dominio: string, url: string) => {
  const d = senzaWww(dominio.toLowerCase());
  const h = senzaWww(hostDi(url));
  return !!d && !!h && (d === h || h.endsWith(`.${d}`) || d.endsWith(`.${h}`));
};
/** URL ridotto per l'archivio: per i reindirizzamenti solo host + percorso (via token e identificativi). */
const urlDaArchiviare = (url: string, redirect: boolean) => {
  if (!redirect) return url.slice(0, 600);
  try {
    const x = new URL(url);
    return `${x.protocol}//${x.hostname}${x.pathname}`.slice(0, 600);
  } catch {
    return "https://invalid.example/";
  }
};
/** Stessa pagina ripetuta con soli parametri di lingua diversi (es. la stessa app in 30 lingue): sintomo di SERP anomala. */
const chiaveSenzaLingua = (url: string) => {
  try {
    const x = new URL(url);
    for (const k of ["hl", "gl", "lang", "locale", "lr"]) x.searchParams.delete(k);
    return `${senzaWww(x.hostname)}${x.pathname.replace(/\/+$/, "")}?${x.searchParams}`;
  } catch {
    return url;
  }
};
const normKw = (k: string) => k.normalize("NFC").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();

const metaVuota = (a: AttesoSerp, t: TaskDfs | undefined): MetaRilevazione => ({
  taskId: t?.id?.slice(0, 80) ?? null,
  keywordRichiesta: a.keyword,
  keywordRestituita: null,
  motore: "google",
  seDomain: null,
  locationCode: null,
  languageCode: null,
  dispositivo: t?.data?.device ?? null,
  profonditaRichiesta: a.profondita,
  organiciRestituiti: 0,
  pagine: null,
  elementi: null,
  checkUrl: null,
  rispostaIl: null,
  ripristinati: 0,
  redirectNonRisolti: 0,
  costoUsd: Number(t?.cost ?? 0) || 0,
  costoComunicato: typeof t?.cost === "number" && Number.isFinite(t.cost),
  campioni: [],
});

/** Soglia: la stessa pagina (a meno della lingua) ripetuta almeno 3 volte tra gli organici = anomalia. */
const RIPETIZIONI_ANOMALE = 3;

/**
 * Valuta una risposta DataForSEO «google/organic/live/advanced» rispetto alla richiesta. Ordine dei controlli: errore del fornitore →
 * dati indispensabili → parametri → elementi organici (reindirizzamenti, coerenza dominio/URL, duplicati, rank) → qualità finale.
 */
export function valutaRispostaDataForSeo(json: unknown, a: AttesoSerp): EsitoQualita {
  const t = (json as { tasks?: TaskDfs[] } | null)?.tasks?.[0];
  const meta = metaVuota(a, t);
  const vuoto = (qualita: QualitaSerp, motivi: string[], errore: string | null): EsitoQualita => ({ qualita, motivi, risultati: [], profonditaLetta: 0, costoUsd: meta.costoUsd, errore, meta });
  if (!t) return vuoto("errore", ["risposta del fornitore senza task"], "risposta non valida");
  if (t.status_code !== 20000) return vuoto("errore", [`errore del fornitore ${t.status_code ?? "?"}`], (t.status_message ?? "errore del fornitore").slice(0, 200));
  const r = t.result?.[0];
  if (!r) return vuoto("parziale", ["risposta senza risultato (result vuoto)"], null);
  meta.keywordRestituita = r.keyword?.slice(0, 120) ?? null;
  meta.seDomain = r.se_domain ?? null;
  meta.locationCode = typeof r.location_code === "number" ? r.location_code : null;
  meta.languageCode = r.language_code ?? null;
  meta.checkUrl = sanitizzaCheckUrl(r.check_url);
  meta.rispostaIl = r.datetime?.slice(0, 40) ?? null;
  meta.pagine = typeof r.pages_count === "number" ? r.pages_count : null;
  meta.elementi = typeof r.items_count === "number" ? r.items_count : null;

  const motivi: string[] = [];
  let degradata = false;
  let parziale = false;
  // dati indispensabili
  if (!Array.isArray(r.items)) {
    parziale = true;
    motivi.push("risposta senza elenco di elementi (items)");
  }
  if (!r.datetime || !r.check_url || r.location_code === undefined || !r.language_code) {
    parziale = true;
    motivi.push("mancano dati indispensabili della risposta (data, check_url, località o lingua)");
  }
  // parametri: quelli della risposta devono coincidere con la richiesta
  if (r.se_domain && r.se_domain !== a.seDomain) {
    degradata = true;
    motivi.push(`motore diverso dalla richiesta (${r.se_domain} invece di ${a.seDomain})`);
  }
  if (typeof r.location_code === "number" && r.location_code !== a.locationCode) {
    degradata = true;
    motivi.push(`località diversa dalla richiesta (${r.location_code} invece di ${a.locationCode})`);
  }
  if (r.language_code && r.language_code !== a.languageCode) {
    degradata = true;
    motivi.push(`lingua diversa dalla richiesta (${r.language_code} invece di ${a.languageCode})`);
  }
  if (r.keyword && normKw(r.keyword) !== normKw(a.keyword)) {
    degradata = true;
    motivi.push("keyword restituita diversa da quella richiesta");
  }
  if (t.data?.device && t.data.device !== a.dispositivo) {
    degradata = true;
    motivi.push(`dispositivo diverso dalla richiesta (${t.data.device} invece di ${a.dispositivo})`);
  }

  const items = r.items ?? [];
  const organiciGrezzi = items.filter((x) => x.type === "organic");
  const risultati: EsitoQualita["risultati"] = [];
  let redirect = 0;
  let incoerenti = 0;
  let senzaUrl = 0;
  const campioni: MetaRilevazione["campioni"] = [];
  const campiona = (x: ElementoDfs) => {
    if (campioni.length < 8) campioni.push({ posizione: x.rank_group ?? 0, dominio: x.domain?.slice(0, 120) ?? null, breadcrumb: hostBreadcrumb(x.breadcrumb) });
  };
  for (const x of organiciGrezzi) {
    if (!x.url || !x.rank_group) {
      senzaUrl++;
      continue;
    }
    if (x.rank_group > a.profondita) continue;
    const red = reindirizzamentoNonRisolto(x.url, x.domain);
    if (red) {
      redirect++;
      campiona(x);
    } else if (x.domain && !coerente(x.domain, x.url)) {
      incoerenti++;
      campiona(x);
    }
    const dominio = red ? senzaWww(hostDi(x.url)) || "google.invalid" : senzaWww((x.domain ?? hostDi(x.url)).toLowerCase());
    risultati.push({ tipo: "organico", posizione: x.rank_group, dominio: dominio.slice(0, 120), url: urlDaArchiviare(x.url, red), titolo: x.title?.slice(0, 300) ?? null, ripristinato: !!x.checks?.includes("from_web") });
  }
  for (const x of items.filter((y) => y.type === "paid"))
    if (x.url && x.rank_group && x.rank_group <= 100) {
      const red = reindirizzamentoNonRisolto(x.url, x.domain);
      risultati.push({ tipo: "annuncio", posizione: x.rank_group, dominio: senzaWww((red ? hostDi(x.url) : (x.domain ?? hostDi(x.url))).toLowerCase()).slice(0, 120) || "google.invalid", url: urlDaArchiviare(x.url, red), titolo: x.title?.slice(0, 300) ?? null });
    }
  const organici = risultati.filter((x) => x.tipo === "organico");
  meta.organiciRestituiti = organici.length;
  meta.redirectNonRisolti = redirect;
  meta.ripristinati = organici.filter((x) => x.ripristinato).length;
  meta.campioni = campioni;

  if (redirect) {
    degradata = true;
    motivi.push(`${redirect} risultati organici con reindirizzamento del motore non risolto (es. google.it/goto)`);
  }
  if (incoerenti) {
    degradata = true;
    motivi.push(`${incoerenti} risultati organici con dominio non coerente con l'URL`);
  }
  if (senzaUrl) {
    parziale = true;
    motivi.push(`${senzaUrl} risultati organici senza URL o senza posizione`);
  }
  // rank organici: 1..n senza buchi né doppioni (le posizioni si contano solo tra gli organici)
  const rank = organici.map((x) => x.posizione).sort((p, q) => p - q);
  if (new Set(rank).size !== rank.length) {
    degradata = true;
    motivi.push("posizioni organiche duplicate");
  } else if (rank.some((p, i) => p !== i + 1)) {
    degradata = true;
    motivi.push("posizioni organiche non consecutive");
  }
  // risultati duplicati o anomali
  const perUrl = new Map<string, number>();
  for (const x of organici) if (!reindirizzamentoNonRisolto(x.url)) perUrl.set(x.url, (perUrl.get(x.url) ?? 0) + 1);
  if ([...perUrl.values()].some((n) => n > 1)) {
    degradata = true;
    motivi.push("lo stesso URL compare più volte tra gli organici");
  }
  const perPagina = new Map<string, number>();
  for (const x of organici) if (!reindirizzamentoNonRisolto(x.url)) perPagina.set(chiaveSenzaLingua(x.url), (perPagina.get(chiaveSenzaLingua(x.url)) ?? 0) + 1);
  const ripetute = [...perPagina.entries()].filter(([, n]) => n >= RIPETIZIONI_ANOMALE);
  if (ripetute.length) {
    degradata = true;
    motivi.push(`stessa pagina ripetuta in più lingue (${ripetute.map(([k, n]) => `${k.split("?")[0]} ×${n}`).slice(0, 2).join(", ")})`);
  }
  if (!organiciGrezzi.length && Array.isArray(r.items)) {
    parziale = true;
    motivi.push("nessun risultato organico nella risposta");
  }

  const profonditaLetta = Math.min(a.profondita, organici.length);
  const qualita: QualitaSerp = degradata ? "degradata" : parziale ? "parziale" : meta.ripristinati ? "valida_ripristinata" : "valida";
  if (qualita === "valida_ripristinata") motivi.push(`${meta.ripristinati} risultati ripristinati da DataForSEO (from_web)`);
  return { qualita, motivi: motivi.map((m) => m.slice(0, 200)).slice(0, 10), risultati, profonditaLetta, costoUsd: meta.costoUsd, errore: null, meta };
}

/**
 * Qualità RICAVATA dai risultati già salvati, per le rilevazioni registrate prima di AUT-SERP BIS (senza qualità in archivio): gli
 * organici con dominio o URL del motore (google.it/goto) rendono la rilevazione degradata. Serve come seconda protezione: la rilevazione
 * storica di «omnia ai» del 09/12/2026 risulta non attendibile anche prima dell'invalidazione formale.
 */
export function qualitaDaRisultatiSalvati(risultati: RisultatoSerp[]): { qualita: QualitaSerp; motivi: string[] } {
  const org = risultati.filter((x) => x.tipo === "organico");
  const red = org.filter((x) => reindirizzamentoNonRisolto(x.url, x.dominio)).length;
  if (red) return { qualita: "degradata", motivi: [`${red} risultati organici con reindirizzamento del motore non risolto (rilevazione registrata prima dei controlli di AUT-SERP BIS)`] };
  return { qualita: "valida", motivi: [] };
}
