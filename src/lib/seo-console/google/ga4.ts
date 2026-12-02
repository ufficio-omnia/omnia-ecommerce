// Connettore Google Analytics 4 – Data API v1 (FASE 08), sola lettura.
//   POST https://analyticsdata.googleapis.com/v1beta/properties/{id}:runReport
// Riferimenti: developers.google.com/analytics/devguides/reporting/data/v1 e /quotas.
//
// NON tocca l'implementazione di GA4 sul sito (gtag, Consent Mode, Google Ads). Le conversioni si leggono SOLO tra gli eventi chiave
// effettivamente configurati nella proprietà: un evento mancante resta «non disponibile», mai stimato. Nessuna somma tra GA4 e Stripe.
import type { Esito } from "./chiamate";
import type { ContestoGoogle, Intervallo } from "./search-console";

export const METRICHE = ["activeUsers", "sessions", "engagementRate", "keyEvents", "eventCount"] as const;

/** Report standard della console. Il filtro «Organic Search» usa il raggruppamento predefinito dei canali di GA4. */
export function corpoReport(intervallo: Intervallo, opz: { dimensioni?: string[]; soloOrganico?: boolean; limite?: number } = {}) {
  return {
    dateRanges: [{ startDate: intervallo.da, endDate: intervallo.a }],
    dimensions: (opz.dimensioni ?? []).map((name) => ({ name })),
    metrics: METRICHE.map((name) => ({ name })),
    ...(opz.soloOrganico ? { dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } } } } : {}),
    limit: String(opz.limite ?? 250),
  };
}

export type RispostaGa4 = {
  dimensionHeaders?: { name: string }[];
  metricHeaders?: { name: string }[];
  rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
};

/** Righe del report come oggetti leggibili; valori numerici convertiti, quelli assenti restano null. */
export function righeGa4(r: RispostaGa4): Record<string, string | number | null>[] {
  const dim = (r.dimensionHeaders ?? []).map((h) => h.name);
  const met = (r.metricHeaders ?? []).map((h) => h.name);
  return (r.rows ?? []).map((riga) => {
    const o: Record<string, string | number | null> = {};
    dim.forEach((d, i) => (o[d] = riga.dimensionValues?.[i]?.value ?? null));
    met.forEach((m, i) => {
      const v = riga.metricValues?.[i]?.value;
      o[m] = v === undefined ? null : Number(v);
    });
    return o;
  });
}

/** Tipologia della landing page per i report per sezione (home, commerciali, settori, guide, glossario, strumenti). */
export function tipologiaLanding(percorso: string): "home" | "commerciale" | "settore" | "guida" | "glossario" | "strumento" | "altro" {
  const p = percorso.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  if (p.startsWith("/settori")) return "settore";
  if (p.startsWith("/guide")) return "guida";
  if (p.startsWith("/glossario")) return "glossario";
  if (p.startsWith("/strumenti")) return "strumento";
  if (["/software-gare-appalto", "/offerta-tecnica", "/analisi-documenti-gara", "/ai-specialistica-vs-ai-generica", "/piani", "/come-funziona", "/ricerca-gare", "/demo"].includes(p)) return "commerciale";
  return "altro";
}

/**
 * Report acquisiti con «Aggiorna da GA4» (FASE 09 M1): la pagina li legge dalla cache con le STESSE chiavi. Tutti in sola lettura, sul
 * canale «Organic Search» salvo i canali (per il confronto) e il totale del sito. Nessuna conversione inventata: «keyEvents» conta solo gli
 * eventi chiave configurati nella proprietà.
 */
export const REPORT_GA4 = {
  totaleSito: {},
  totaleOrganico: { soloOrganico: true },
  andamento: { soloOrganico: true, dimensioni: ["date"] },
  landing: { soloOrganico: true, dimensioni: ["landingPagePlusQueryString"] },
  dispositivi: { soloOrganico: true, dimensioni: ["deviceCategory"] },
  paesi: { soloOrganico: true, dimensioni: ["country"] },
  canali: { dimensioni: ["sessionDefaultChannelGroup"] },
} as const satisfies Record<string, { dimensioni?: readonly string[]; soloOrganico?: boolean }>;
export type NomeReportGa4 = keyof typeof REPORT_GA4;

/** Serie giornaliera dal report per «date» (AAAAMMGG): giorni ordinati, valori assenti = giorno senza sessioni nel report. */
export function serieGiornaliera(r: RispostaGa4 | null | undefined, metrica: "sessions" | "activeUsers" = "sessions", intervallo?: Intervallo): { giorno: string; valore: number }[] {
  if (!r) return [];
  const valori = new Map<string, number>(
    righeGa4(r)
      .filter((x) => typeof x.date === "string" && /^\d{8}$/.test(x.date as string))
      .map((x) => [`${String(x.date).slice(0, 4)}-${String(x.date).slice(4, 6)}-${String(x.date).slice(6, 8)}`, Number(x[metrica] ?? 0)] as const),
  );
  if (!intervallo) return [...valori].map(([giorno, valore]) => ({ giorno, valore })).sort((a, b) => a.giorno.localeCompare(b.giorno));
  // GA4 omette i giorni senza sessioni: nell'intervallo richiesto un giorno assente vale 0 (allineamento corretto con il periodo precedente)
  const out: { giorno: string; valore: number }[] = [];
  for (let t = Date.parse(`${intervallo.da}T00:00:00Z`); t <= Date.parse(`${intervallo.a}T00:00:00Z`); t += 86_400_000) {
    const g = new Date(t).toISOString().slice(0, 10);
    out.push({ giorno: g, valore: valori.get(g) ?? 0 });
  }
  return out;
}

export const chiaveGa4 = (proprieta: string, i: Intervallo, opz: { dimensioni?: readonly string[]; soloOrganico?: boolean } = {}) =>
  `ga4:${proprieta}:${i.da}:${i.a}:${(opz.dimensioni ?? []).join(",")}:${opz.soloOrganico ? "org" : "tutto"}`;

export async function report(c: ContestoGoogle, intervallo: Intervallo, opz: { dimensioni?: readonly string[]; soloOrganico?: boolean; forza?: boolean } = {}): Promise<Esito<RispostaGa4>> {
  return c.client.richiedi<RispostaGa4>({ api: "ga4", chiave: chiaveGa4(c.proprieta, intervallo, opz), url: `https://analyticsdata.googleapis.com/v1beta/properties/${c.proprieta}:runReport`, token: c.token, corpo: corpoReport(intervallo, { ...opz, dimensioni: opz.dimensioni ? [...opz.dimensioni] : undefined }), ttlMs: 6 * 60 * 60 * 1000, forza: opz.forza });
}

/**
 * Eventi che il sito omnia-ai.it invia oggi a GA4, verificati nel codice del tag (src/lib/google-tag.ts, 01/12/2026): solo page_view.
 * Le richieste di demo NON sono un evento GA4: si contano nel database e si inviano a Google Ads lato server (sezione «DEMO e Google Ads»
 * della console). Registrazioni, avvio dell'acquisto e abbonamenti NON sono misurati in GA4 da omnia-ai.it: la console li mostra come
 * «non disponibili». Misurarli richiederebbe modifiche al tracciamento, fuori da questa fase (documentate in 41).
 */
export const EVENTI_INVIATI_DAL_SITO = ["page_view"] as const;

export type Conversione = { nome: string; fonte: "GA4" | "database" | "non disponibile"; nota: string };
export const CONVERSIONI: Conversione[] = [
  { nome: "Richieste demo", fonte: "database", nota: "Contate nella sezione «DEMO e Google Ads» (dati della console, non GA4); nessuna attribuzione automatica al traffico organico." },
  { nome: "Registrazioni", fonte: "non disponibile", nota: "Nessun evento GA4 inviato dal sito." },
  { nome: "Avvio dell'acquisto", fonte: "non disponibile", nota: "Nessun evento GA4 inviato dal sito." },
  { nome: "Abbonamenti e valore", fonte: "non disponibile", nota: "I ricavi sono in Stripe (sezione «Ricavi»): non si sommano né si attribuiscono al traffico organico." },
];
