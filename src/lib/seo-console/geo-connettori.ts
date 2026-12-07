// GEO Intelligence: CONNETTORI di osservazione via API (FASE 09 TER). Configurabili dalla console (modelli, ripetizioni, frequenza
// desiderata, costi, tetto); NESSUNA chiamata parte in questa fase (motiviBloccoConnettore li ferma senza autorizzazione, chiave e budget)
// e nessuna programmazione: la frequenza è solo memorizzata per il cron che verrà autorizzato a parte.
// Distinzione obbligatoria: un'osservazione via API (canale «api_modello») NON equivale a ciò che vede un utente nell'app pubblica
// (canale «app_manuale»): modello, ricerca, personalizzazione e interfaccia differiscono. Le due serie non si sommano mai.
// Gli analizzatori delle risposte sono PURI e collaudati su risposte di esempio con la forma documentata dai fornitori.
import { rilevaCitazioni } from "./geo";

export type IdConnettore = "anthropic" | "openai" | "gemini" | "perplexity";
export type DefinizioneConnettore = {
  id: IdConnettore;
  motore: string;
  envChiave: string;
  modelli: string[];
  /** USD per milione di token (ingresso/uscita) e per 1.000 ricerche: dal listino indicato, data di lettura in «verificatoIl». */
  prezzi: Record<string, { ingresso: number; uscita: number }>;
  ricercaPer1000Usd: number;
  documentazione: string;
  verificatoIl: string;
  nota: string;
};

/**
 * Definizioni. I prezzi dei modelli Anthropic vengono dal listino in uso nel motore; per gli altri fornitori sono riportati SOLO i
 * costi della ricerca letti nella documentazione ufficiale il 03/12/2026 (i prezzi dei token vanno inseriti e verificati alla
 * configurazione: senza prezzo il connettore resta bloccato).
 */
export const CONNETTORI: Record<IdConnettore, DefinizioneConnettore> = {
  anthropic: {
    id: "anthropic",
    motore: "Claude",
    envChiave: "SEO_GEO_ANTHROPIC_KEY",
    modelli: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"],
    prezzi: { "claude-sonnet-5-5": { ingresso: 2, uscita: 10 }, "claude-haiku-5-5": { ingresso: 0.1, uscita: 0.5 }, "claude-opus-5-5": { ingresso: 4, uscita: 20 } },
    ricercaPer1000Usd: 10,
    documentazione: "Messages API, strumento web_search_20260209",
    verificatoIl: "2026-12-03",
    nota: "Risposta del modello via API con ricerca web: non è l'app Claude.ai.",
  },
  openai: {
    id: "openai",
    motore: "ChatGPT",
    envChiave: "SEO_GEO_OPENAI_KEY",
    modelli: [],
    prezzi: {},
    ricercaPer1000Usd: 10,
    documentazione: "Responses API (POST /v1/responses), strumento «web_search»; citazioni «url_citation» nelle annotazioni del messaggio",
    verificatoIl: "2026-12-03",
    nota: "Modello e prezzi dei token da scegliere e verificare sul listino al momento dell'autorizzazione. Non è l'app ChatGPT.",
  },
  gemini: {
    id: "gemini",
    motore: "Gemini",
    envChiave: "SEO_GEO_GEMINI_KEY",
    modelli: [],
    prezzi: {},
    ricercaPer1000Usd: 14,
    documentazione: "generateContent con strumento google_search; fonti in groundingMetadata.groundingChunks[].web",
    verificatoIl: "2026-12-03",
    nota: "Quota gratuita mensile di ricerche indicata dal listino; oltre, 14 USD ogni 1.000. Non è l'app Gemini né Google AI Overviews.",
  },
  perplexity: {
    id: "perplexity",
    motore: "Perplexity",
    envChiave: "SEO_GEO_PERPLEXITY_KEY",
    modelli: [],
    prezzi: {},
    ricercaPer1000Usd: 2.5,
    documentazione: "Agent API (POST /v1/agent) con strumento web_search; fonti nell'elemento «search_results»",
    verificatoIl: "2026-12-03",
    nota: "2,50 USD ogni 1.000 ricerche più i token del modello scelto. Non è l'app Perplexity.",
  },
};

export type ConfigConnettore = { attivo: boolean; modello: string; ripetizioni: number; frequenzaGiorni: number; prezzoIngresso?: number; prezzoUscita?: number; maxUscita: number };
export type ConfigGeoConnettori = { connettori: Partial<Record<IdConnettore, ConfigConnettore>>; tettoPerOsservazioneUsd: number };
export const CONFIG_CONNETTORE_PREDEFINITA: ConfigConnettore = { attivo: false, modello: "", ripetizioni: 3, frequenzaGiorni: 14, maxUscita: 1500 };

/** Prezzi effettivi di un connettore: dal listino interno (Anthropic) o da quelli inseriti e verificati in configurazione. */
export function prezziDi(id: IdConnettore, c: ConfigConnettore): { ingresso: number; uscita: number } | null {
  const p = CONNETTORI[id].prezzi[c.modello];
  if (p) return p;
  return c.prezzoIngresso && c.prezzoIngresso > 0 && c.prezzoUscita && c.prezzoUscita > 0 ? { ingresso: c.prezzoIngresso, uscita: c.prezzoUscita } : null;
}
/** Stima massima di UNA osservazione (una domanda × ripetizioni): prompt breve, uscita massima, una ricerca per ripetizione. */
export function stimaOsservazione(id: IdConnettore, c: ConfigConnettore, caratteriDomanda: number): number {
  const p = prezziDi(id, c);
  if (!p) return 0;
  const perRipetizione = ((Math.ceil(caratteriDomanda / 3) + 3000) * p.ingresso + c.maxUscita * p.uscita) / 1_000_000 + CONNETTORI[id].ricercaPer1000Usd / 1000;
  return Math.ceil(perRipetizione * Math.max(1, c.ripetizioni) * 10_000) / 10_000;
}

/** Perché un connettore NON può partire (vuoto = potrebbe; in questa fase non parte comunque: nessuna azione lo invoca). */
export function motiviBloccoConnettore(id: IdConnettore, c: ConfigConnettore, generale: { attivo: boolean; tettoMensileUsd: number }, env: Record<string, string | undefined>): string[] {
  const m: string[] = [];
  if (!generale.attivo) m.push("osservazioni via API non autorizzate");
  if (!(generale.tettoMensileUsd > 0)) m.push("budget GEO a zero");
  if (!c.attivo) m.push("connettore spento");
  if (!c.modello) m.push("modello non scelto");
  if (!prezziDi(id, c)) m.push("prezzi del modello non inseriti o non verificati");
  if (!env[CONNETTORI[id].envChiave]) m.push(`chiave assente (${CONNETTORI[id].envChiave})`);
  if (c.ripetizioni < 1 || c.ripetizioni > 10) m.push("ripetizioni fuori dall'intervallo 1–10");
  return m;
}

// ───── Analizzatori delle risposte (puri) ─────
export type RispostaAnalizzata = { testo: string; urlCitati: string[]; ingresso: number; uscita: number; ricerche: number };
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const ogg = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const unici = (u: string[]) => [...new Set(u.filter((x) => /^https?:\/\//.test(x)).map((x) => x.split("#")[0]))].slice(0, 50);

/** Anthropic Messages API: testo dei blocchi «text», URL dai risultati di ricerca e dalle citazioni, uso con server_tool_use. */
export function analizzaAnthropic(r: unknown): RispostaAnalizzata {
  const o = ogg(r);
  const blocchi = arr(o.content).map(ogg);
  const urls: string[] = [];
  for (const b of blocchi) {
    if (b.type === "web_search_tool_result") for (const x of arr(b.content).map(ogg)) if (typeof x.url === "string") urls.push(x.url);
    if (b.type === "text") for (const c of arr(b.citations).map(ogg)) if (typeof c.url === "string") urls.push(c.url);
  }
  const u = ogg(o.usage);
  return { testo: blocchi.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("").trim(), urlCitati: unici(urls), ingresso: num(u.input_tokens), uscita: num(u.output_tokens), ricerche: num(ogg(u.server_tool_use).web_search_requests) };
}

/** OpenAI Responses API: elementi «message» → content[].text e annotations[] di tipo «url_citation»; ricerche = elementi «web_search_call». */
export function analizzaOpenAI(r: unknown): RispostaAnalizzata {
  const o = ogg(r);
  const out = arr(o.output).map(ogg);
  const urls: string[] = [];
  let testo = "";
  for (const m of out.filter((x) => x.type === "message")) {
    for (const c of arr(m.content).map(ogg)) {
      if (typeof c.text === "string") testo += c.text;
      for (const a of arr(c.annotations).map(ogg)) if (a.type === "url_citation" && typeof a.url === "string") urls.push(a.url);
    }
  }
  const u = ogg(o.usage);
  return { testo: testo.trim(), urlCitati: unici(urls), ingresso: num(u.input_tokens), uscita: num(u.output_tokens), ricerche: out.filter((x) => x.type === "web_search_call").length };
}

/** Gemini generateContent: candidates[0].content.parts[].text; fonti in groundingMetadata.groundingChunks[].web.uri; query in webSearchQueries. */
export function analizzaGemini(r: unknown): RispostaAnalizzata {
  const c = ogg(arr(ogg(r).candidates)[0]);
  const testo = arr(ogg(c.content).parts).map((p) => String(ogg(p).text ?? "")).join("").trim();
  const g = ogg(c.groundingMetadata);
  const urls = arr(g.groundingChunks).map((x) => String(ogg(ogg(x).web).uri ?? ""));
  const u = ogg(ogg(r).usageMetadata);
  return { testo, urlCitati: unici(urls), ingresso: num(u.promptTokenCount), uscita: num(u.candidatesTokenCount), ricerche: arr(g.webSearchQueries).length };
}

/** Perplexity Agent API: output_text o elemento «message»; fonti nell'elemento «search_results».results[].url. */
export function analizzaPerplexity(r: unknown): RispostaAnalizzata {
  const o = ogg(r);
  const out = arr(o.output).map(ogg);
  const testo = typeof o.output_text === "string" ? o.output_text : out.filter((x) => x.type === "message").flatMap((m) => arr(m.content).map((c) => String(ogg(c).text ?? ""))).join("");
  const urls = out.filter((x) => x.type === "search_results").flatMap((x) => arr(x.results).map((y) => String(ogg(y).url ?? "")));
  const u = ogg(o.usage);
  return { testo: testo.trim(), urlCitati: unici(urls), ingresso: num(u.input_tokens), uscita: num(u.output_tokens), ricerche: num(ogg(ogg(u.tool_calls_details).search_web).invocation) };
}

export const ANALIZZATORI: Record<IdConnettore, (r: unknown) => RispostaAnalizzata> = { anthropic: analizzaAnthropic, openai: analizzaOpenAI, gemini: analizzaGemini, perplexity: analizzaPerplexity };

/** Osservazione pronta per seo_geo_osservazione_registra (canale «api_modello», mai «app_manuale»). */
export function osservazioneDaRisposta(id: IdConnettore, modello: string, domanda: string, r: RispostaAnalizzata, concorrenti: { nome: string; domini: string[] }[], ripetizione: number, di: number, costoUsd: number) {
  const cit = rilevaCitazioni(r.testo, r.urlCitati, concorrenti);
  return {
    canale: "api_modello" as const,
    motore: CONNETTORI[id].motore,
    modello,
    domanda,
    testo: r.testo.slice(0, 20000) || "(risposta vuota)",
    citaOmnia: cit.citaOmnia,
    urlCitati: r.urlCitati,
    concorrenti: cit.concorrentiCitati,
    contesto: `API ${id} · ripetizione ${ripetizione}/${di} · ${r.ricerche} ricerche · costo ${costoUsd.toFixed(4)} USD · NON equivale all'app pubblica`.slice(0, 300),
  };
}
