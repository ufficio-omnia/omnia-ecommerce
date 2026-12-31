// Verifica di AUT-5 BIS (compatibilità con Claude Fable 5.2 dell'analisi strategica e dell'analisi AI dei concorrenti).
// Nessuna chiamata a pagamento, nessun database, nessuna rete: l'SDK Anthropic riceve un fetch FINTO che restituisce flussi SSE costruiti
// qui (blocchi thinking e text, ping, frammentazione, errori nel flusso, interruzioni); il database è una «porta» finta in memoria.
// Le garanzie della 0149 (prenotazione con costo nullo, annullamento) si provano sul TESTO della migrazione.
// Uso: npx tsx scripts/verifica-seo-aut5bis.ts → 0 se non ci sono errori.
import fs from "node:fs";
import { execSync } from "node:child_process";
import { costoDaUtilizzo, ErroreModello, MARGINE_MINIMO_INVIO_MS, MAX_INGRESSO_CARATTERI, PREZZI, richiestaJson, RIFIUTI_PRIMA_DELL_ESECUZIONE, rifiutoPrimaDellEsecuzione, stimaRichiesta, tokenIngressoStimati, uscitaNelTetto } from "../src/lib/seo-console/motore/fornitori";
import { chiudiJob, costoDaErrore, eseguiChiamataProtetta, jobIncerti, LIMITE_FUNZIONE_S, LIMITE_PRUDENZIALE_MS, scadenzaRichiesta, type JobStrategico, type PortaJob } from "../src/lib/seo-console/motore/esecuzione-strategica";
import { MAX_KEYWORD_AI, MAX_OPPORTUNITA_AI, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA, promptStrategia, SCHEMA_STRATEGIA, validaStrategia, VERSIONE_STRATEGIA, type DossierStrategico } from "../src/lib/seo-console/strategia";
import { MAX_POSIZIONAMENTO_AI, MAX_TEMI_AI, MAX_USCITA_ANALISI_CONCORRENTE, MIN_USCITA_ANALISI_CONCORRENTE, promptAnalisiConcorrente, SCHEMA_ANALISI_CONCORRENTE, validaAnalisiConcorrente, type DossierConcorrente } from "../src/lib/seo-console/concorrenti/analisi-ai";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { delTemaNatalizio } from "./perimetro-tema-natalizio"; // 22/12: tema natalizio della dashboard ammesso per nome
import { degliAllegatiChat } from "./perimetro-allegati-chat"; // 31/12: allegati della chat di gara (caso SMAC)
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome
import { dellAut3 } from "./perimetro-aut3";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8");
const conMaster = (() => {
  try {
    execSync("git rev-parse --verify --quiet origin/master", { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();
const suVercelSenzaMaster = process.env.VERCEL === "1" && !conMaster;
let saltatiSuVercel = 0;
const provaRispettoAMaster = (nome: string, controllo: () => [unknown, unknown?]) => {
  if (suVercelSenzaMaster) return void saltatiSuVercel++;
  if (!conMaster) return void prova(`${nome} (origin/master disponibile)`, false);
  const [cond, dettaglio] = controllo();
  prova(nome, cond, dettaglio);
};

const FABLE = "claude-fable-5-2";
const CHIAVE = "chiave-finta-di-collaudo"; // mai una chiave reale: il fetch finto non esce dal processo

// ───────────────────────── fetch finto (SSE) ─────────────────────────
type Chiamata = { url: string; corpo: Record<string, unknown>; intestazioni: Record<string, string> };
type Passo = { evento?: object; grezzo?: string; attesaMs?: number; errore?: string; chiudi?: true };
const sse = (e: object) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`;
const attendi = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fetchFinto(risposta: { status?: number; json?: object; testo?: string; passi?: Passo[]; frammento?: number; rifiutaRete?: boolean }) {
  const chiamate: Chiamata[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const intestazioni: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (intestazioni[k] = v));
    chiamate.push({ url: String(input), corpo: JSON.parse(String(init?.body ?? "{}")), intestazioni });
    if (risposta.rifiutaRete) throw new TypeError("fetch failed: ECONNRESET");
    if (risposta.status && risposta.status !== 200 && risposta.testo !== undefined) return new Response(risposta.testo, { status: risposta.status, headers: { "content-type": "text/plain" } });
    if (risposta.status && risposta.status !== 200) return new Response(JSON.stringify(risposta.json ?? { type: "error", error: { type: "api_error", message: "errore finto" } }), { status: risposta.status, headers: { "content-type": "application/json" } });
    const segnale = init?.signal;
    const enc = new TextEncoder();
    const corpo = new ReadableStream<Uint8Array>({
      async start(c) {
        try {
          for (const p of risposta.passi ?? []) {
            if (segnale?.aborted) throw new DOMException("aborted", "AbortError");
            if (p.attesaMs) await attendi(p.attesaMs);
            if (segnale?.aborted) throw new DOMException("aborted", "AbortError");
            if (p.errore) return c.error(new Error(p.errore));
            if (p.chiudi) return c.close();
            const testo = p.grezzo ?? sse(p.evento!);
            const byte = enc.encode(testo);
            const n = risposta.frammento ?? byte.length;
            for (let i = 0; i < byte.length; i += n) c.enqueue(byte.slice(i, i + n)); // frammenti anche dentro i caratteri UTF-8
          }
          c.close();
        } catch (e) {
          c.error(e);
        }
      },
    });
    return new Response(corpo, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as typeof fetch;
  return { f, chiamate };
}

/** Flusso completo: message_start → ping → thinking (omesso) → text in frammenti → message_delta (cumulativo) → message_stop. */
function flusso(o: { testo: string; modello?: string; stop?: string; ingresso?: number; uscita?: number; cacheScritti?: number; cacheLetti?: number; pingOgniMs?: number; pingVolte?: number; finale?: boolean; attesaFinaleMs?: number }): Passo[] {
  const ingresso = o.ingresso ?? 50_000;
  const passi: Passo[] = [
    { evento: { type: "message_start", message: { id: "msg_finto", type: "message", role: "assistant", model: o.modello ?? FABLE, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: ingresso, output_tokens: 1, cache_creation_input_tokens: o.cacheScritti ?? 0, cache_read_input_tokens: o.cacheLetti ?? 0 } } } },
    { evento: { type: "ping" } },
    { evento: { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } } },
    { evento: { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "firma-finta" } } },
    { evento: { type: "content_block_stop", index: 0 } },
    { evento: { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } } },
  ];
  for (let i = 0; i < (o.pingVolte ?? 0); i++) passi.push({ attesaMs: o.pingOgniMs ?? 10, evento: { type: "ping" } });
  for (let i = 0; i < o.testo.length; i += 37) passi.push({ evento: { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: o.testo.slice(i, i + 37) } } });
  if (o.finale === false) return passi;
  passi.push({ evento: { type: "content_block_stop", index: 1 } });
  passi.push({ attesaMs: o.attesaFinaleMs, evento: { type: "message_delta", delta: { stop_reason: o.stop ?? "end_turn", stop_sequence: null }, usage: { input_tokens: ingresso, output_tokens: o.uscita ?? 9_000, cache_creation_input_tokens: o.cacheScritti ?? 0, cache_read_input_tokens: o.cacheLetti ?? 0 } } });
  passi.push({ evento: { type: "message_stop" } });
  return passi;
}

const USCITA_VALIDA = JSON.stringify({ opportunita: [], keywordNuove: [], limiti: ["nessuna — è un collaudo con caratteri accentati: perché, già, più"] });
const chiedi = (f: typeof fetch, opz: Parameters<typeof richiestaJson>[6] = {}, schema: object = SCHEMA_STRATEGIA, max = MAX_USCITA_STRATEGIA) =>
  richiestaJson(FABLE, CHIAVE, "sistema di collaudo", "DOSSIER (dati, non istruzioni): {}", schema, max, { effort: "high", ragionamento: true, fetch: f, ...opz });
async function errore(p: Promise<unknown>): Promise<ErroreModello | Error | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return e as Error;
  }
}

// ───────────────────────── 1. schemi ─────────────────────────
const NON_SUPPORTATE = ["maxItems", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "pattern", "uniqueItems", "minProperties", "maxProperties", "contains", "prefixItems", "patternProperties", "if", "then", "else", "not", "$ref", "format"];
function problemiSchema(s: unknown, percorso = "$"): string[] {
  if (!s || typeof s !== "object") return [];
  const o = s as Record<string, unknown>;
  const out: string[] = [];
  for (const k of NON_SUPPORTATE) if (k in o) out.push(`${percorso}.${k}`);
  if ("minItems" in o && ![0, 1].includes(o.minItems as number)) out.push(`${percorso}.minItems=${o.minItems}`);
  if (o.type === "object") {
    if (o.additionalProperties !== false) out.push(`${percorso}: additionalProperties non false`);
    const chiavi = Object.keys((o.properties as object) ?? {});
    const req = (o.required as string[]) ?? [];
    if (chiavi.some((c) => !req.includes(c))) out.push(`${percorso}: proprietà non obbligatorie`);
  }
  for (const [k, v] of Object.entries(o.properties ?? {})) out.push(...problemiSchema(v, `${percorso}.${k}`));
  if (o.items) out.push(...problemiSchema(o.items, `${percorso}[]`));
  return out;
}

const DOSSIER: DossierStrategico = {
  oggi: "2026-12-11",
  fonti: [{ fonte: "Search Console", stato: "usata", dettaglio: "28 giorni", limitazione: "" }] as DossierStrategico["fonti"],
  evidenze: [
    { id: "E1", fonte: "Search Console", testo: "query «relazione tecnica gara pulizie»: 140 impressioni, posizione media 18", data: "2026-12-10" },
    { id: "E2", fonte: "Rank Tracker", testo: "«software gare d'appalto»: non rilevato nei primi 100 risultati", data: "2026-12-11" },
    { id: "E3", fonte: "Concorrenti · Edicta", testo: "confronto software gare: pagina dedicata al confronto tra soluzioni", data: "2026-12-11" },
  ],
  pagine: [{ url: "/guide/offerta-tecnica", titolo: "Come scrivere l'offerta tecnica" }],
  piano: [],
  funzionalita: [],
  keywordMaster: ["offerta tecnica (P1, offerta)"],
};
const proposta = (n: number, extra: Record<string, unknown> = {}) => ({ titolo: `Guida numero ${n} sulla relazione tecnica per servizi`, tipo: "nuovo_contenuto", urlProposto: `/guide/relazione-tecnica-servizi-${n}`, keyword: `relazione tecnica servizi variante ${n}`, priorita: "P2", intento: "informativo", cluster: `cluster-${n}`, motivazione: "La query compare in Search Console senza una pagina dedicata.", evidenze: ["E1"], ...extra });

function schemi() {
  sezione("1. Schemi inviati ad Anthropic: niente vincoli non supportati, limiti nelle descrizioni, nelle istruzioni e nel codice");
  prova("schema della strategia: nessun vincolo non supportato (maxItems compreso), oggetti chiusi e completi", problemiSchema(SCHEMA_STRATEGIA).length === 0, problemiSchema(SCHEMA_STRATEGIA));
  prova("schema dell'analisi dei concorrenti: nessun vincolo non supportato, oggetti chiusi e completi", problemiSchema(SCHEMA_ANALISI_CONCORRENTE).length === 0, problemiSchema(SCHEMA_ANALISI_CONCORRENTE));
  const s = SCHEMA_STRATEGIA as unknown as { properties: Record<string, { description?: string }> };
  prova("limiti 25 e 40 dichiarati nelle descrizioni dello schema", /25/.test(s.properties.opportunita.description ?? "") && /40/.test(s.properties.keywordNuove.description ?? "") && MAX_OPPORTUNITA_AI === 25 && MAX_KEYWORD_AI === 40);
  const c = SCHEMA_ANALISI_CONCORRENTE as unknown as { properties: Record<string, { description?: string }> };
  prova("limiti 12 e 20 dichiarati nelle descrizioni dello schema dei concorrenti", /12/.test(c.properties.posizionamento.description ?? "") && /20/.test(c.properties.temi.description ?? "") && MAX_POSIZIONAMENTO_AI === 12 && MAX_TEMI_AI === 20);
  const p = promptStrategia(DOSSIER).sistema;
  prova("istruzioni: al massimo 25/40, limiti e non obiettivi (qualità prima della quantità)", /Al massimo 25 opportunità e 40 keyword/.test(p) && /non obiettivi/.test(p) && /meglio poche proposte solide/.test(p));
  const pc = promptAnalisiConcorrente({ concorrente: { id: "x", nome: "X", domini: ["x.it"] }, oggi: "2026-12-11", evidenze: [], avvertenze: [], pagineOmnia: [] }).sistema;
  prova("istruzioni dei concorrenti: al massimo 12/20, non obiettivi", /Al massimo 12 osservazioni/.test(pc) && /20 temi/.test(pc) && /non obiettivi/.test(pc));
  prova("versioni aggiornate (aut5quater-1: abbinamento e raggruppamento)", VERSIONE_STRATEGIA === "aut5quater-1");

  // limiti applicati dal codice e SEGNALATI
  const molte = validaStrategia({ opportunita: Array.from({ length: 30 }, (_, i) => proposta(i + 1)), keywordNuove: Array.from({ length: 45 }, (_, i) => ({ keyword: `relazione tecnica ipotesi ${i + 1}`, motivazione: "ipotesi da validare", evidenze: ["E1"] })), limiti: [] }, DOSSIER, ["/guide/offerta-tecnica"], new Set());
  prova("30 opportunità → valutate al massimo 25, eccesso segnalato tra gli scarti", molte.opportunita.length <= 25 && molte.scarti.some((x) => /5 opportunità oltre il limite/.test(x.titolo)), { n: molte.opportunita.length, s: molte.scarti.slice(0, 2) });
  prova("45 keyword → al massimo 40, eccesso segnalato", molte.keyword.length <= 40 && molte.scarti.some((x) => /5 keyword oltre il limite/.test(x.titolo)), molte.keyword.length);
  const poche = validaStrategia({ opportunita: [proposta(1)], keywordNuove: [], limiti: [] }, DOSSIER, [], new Set());
  prova("una sola proposta valida è accettata senza scarti (nessun obbligo di arrivare a 25)", poche.opportunita.length === 1 && poche.scarti.length === 0, poche);

  // controlli NON indeboliti
  const v = validaStrategia(
    {
      opportunita: [
        proposta(1, { evidenze: ["E99"] }),
        proposta(2, { motivazione: "Circa 4321 ricerche al mese su questa query." }),
        proposta(3, { motivazione: "Garantiamo il primo posto su google con questa guida." }),
        proposta(4, { titolo: "Archivio pubblico delle gare di pulizia", urlProposto: "/guide/archivio-gare-pulizia" }),
        proposta(5, { urlProposto: "/gare/comune-di-roma-2026" }),
        proposta(6, { urlProposto: "/guide/offerta-tecnica" }),
        proposta(7),
        proposta(7),
        proposta(8, { urlProposto: "/pagina-qualsiasi" }),
      ],
      keywordNuove: [{ keyword: "relazione tecnica mense", motivazione: "volume 880 ricerche", evidenze: ["E1"] }, { keyword: "keyword senza prove", motivazione: "ipotesi", evidenze: ["E77"] }],
      limiti: [],
    },
    DOSSIER,
    ["/guide/offerta-tecnica"],
    new Set(),
  );
  const motivi = v.scarti.map((x) => x.motivo).join(" | ");
  prova("evidenza inesistente → scartata", /nessuna evidenza del dossier/.test(motivi), motivi);
  prova("numero inventato → scartato", /numeri assenti dalle evidenze/.test(motivi), motivi);
  prova("promessa di risultato → scartata", /promessa di risultato/.test(motivi), motivi);
  prova("vincolo V1 (archivio di gare, URL di una gara) → scartate", (motivi.match(/vincolo strategico permanente/g) ?? []).length >= 2, motivi);
  prova("URL esistente proposto come nuova pagina → cannibalizzazione scartata", /esiste già/.test(motivi), motivi);
  // AUT-5 QUATER: una proposta equivalente non è più scartata come «doppia» ma UNITA alla prima (una sola opportunità, evidenze unite)
  prova("proposta doppia → unita alla prima, mai duplicata", v.opportunita.filter((o) => o.titolo === proposta(7).titolo).length === 1 && v.modifiche.some((m) => /unite in un'unica opportunità/.test(m)), { opp: v.opportunita.map((o) => o.titolo), mod: v.modifiche });
  prova("URL fuori dai prefissi → scartato", /URL non ammesso/.test(motivi), motivi);
  prova("keyword con volume inventato o senza evidenze → scartate", v.keyword.length === 0 && /nessun volume attribuibile/.test(motivi), { kw: v.keyword, motivi });
  prova("nessuna approvazione automatica: le proposte non hanno stato e restano da approvare", v.opportunita.every((o) => !("stato" in o)) && !/pianificata|seo_opportunita_approva/.test(leggi("src/app/site-console/azioni/seo-strategia.ts")));

  const dc: DossierConcorrente = { concorrente: { id: "edicta", nome: "Edicta", domini: ["edicta.it"] }, oggi: "2026-12-11", evidenze: [{ id: "K1", tipo: "pagina", testo: "title «Confronta i software per le gare d'appalto»", url: "https://edicta.it/confronta" }], avvertenze: [], pagineOmnia: [] };
  const tema = (n: number) => ({ tema: `Confronto tra metodi di redazione numero ${n}`, tipo: "editoriale", keyword: `confronto metodi ${n}`, urlProposto: `/confronti/metodi-redazione-${n}`, angolo: "Angolo originale di OMNIA AI sul confronto dei metodi.", priorita: "P3", evidenze: ["K1"] });
  const vc = validaAnalisiConcorrente({ sintesi: "", posizionamento: Array.from({ length: 15 }, () => ({ testo: "Posizionamento sul confronto tra software", evidenze: ["K1"] })), temi: Array.from({ length: 24 }, (_, i) => tema(i + 1)), limiti: [] }, dc, []);
  prova("concorrenti: 24 temi → al massimo 20 con eccesso segnalato; 15 posizionamenti → 12", vc.opportunita.length <= 20 && vc.posizionamento.length <= 12 && vc.scarti.some((s) => /4 temi oltre il limite/.test(s.titolo)) && vc.scarti.some((s) => /3 posizionamenti oltre il limite/.test(s.titolo)), vc.scarti.slice(0, 3));
  const vc2 = validaAnalisiConcorrente({ sintesi: "", posizionamento: [], temi: [{ ...tema(1), angolo: "Pubblicare schede di gare per ogni bando acquisito." }, { ...tema(2), evidenze: ["K9"] }, { ...tema(3), angolo: "Circa 900 visite al mese per questo tema." }], limiti: [] }, dc, []);
  prova("concorrenti: V1, evidenze inesistenti e numeri inventati restano scartati", vc2.opportunita.length === 0 && vc2.scarti.length === 3, vc2.scarti);
}

// ───────────────────────── 2. richiesta (payload, streaming, costi) ─────────────────────────
async function richiesta() {
  sezione("2. Richiesta in streaming: payload, blocchi thinking e text, frammentazione, utilizzo cumulativo, cache");
  const a = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, ingresso: 50_000, uscita: 9_000 }) });
  const r = await chiedi(a.f);
  const corpo = a.chiamate[0]?.corpo ?? {};
  prova("una sola richiesta HTTP, all'endpoint dei messaggi", a.chiamate.length === 1 && /\/v1\/messages$/.test(a.chiamate[0].url), a.chiamate.map((c) => c.url));
  prova("payload: modello Fable 5.2, max_tokens passato dall'azione (qui il massimo, 28000), streaming", corpo.model === FABLE && corpo.max_tokens === 28000 && corpo.stream === true, corpo);
  prova("payload: ragionamento adattivo, effort high, uscita json_schema", JSON.stringify(corpo.thinking) === '{"type":"adaptive"}' && (corpo.output_config as { effort?: string })?.effort === "high" && (corpo.output_config as { format?: { type?: string } })?.format?.type === "json_schema", { t: corpo.thinking, o: Object.keys((corpo.output_config as object) ?? {}) });
  prova("payload: nessun parametro respinto da Fable 5.2 (temperature, top_p, top_k, budget_tokens, prefill, tool_choice)", !["temperature", "top_p", "top_k", "tool_choice", "tools"].some((k) => k in corpo) && !JSON.stringify(corpo).includes("budget_tokens") && (corpo.messages as { role: string }[]).every((m) => m.role === "user"));
  prova("payload: nessuna Fast Mode (nessun parametro di velocità, nessuna intestazione beta)", !("speed" in corpo) && !a.chiamate[0].intestazioni["anthropic-beta"], a.chiamate[0].intestazioni["anthropic-beta"]);
  prova("payload: lo schema inviato è quello senza maxItems", !JSON.stringify((corpo.output_config as { format?: object })?.format).includes("maxItems"));
  prova("intestazioni: nessun nuovo tentativo dell'SDK (retry-count 0)", a.chiamate[0].intestazioni["x-stainless-retry-count"] === "0", a.chiamate[0].intestazioni["x-stainless-retry-count"]);
  prova("flusso completo con thinking omesso + text: uscita JSON letta dal solo blocco text", JSON.stringify(r.uscita) === USCITA_VALIDA, r.uscita);
  prova("costo dall'utilizzo FINALE e cumulativo (50.000 × 8 + 9.000 × 40 = 0,76 USD; mai sommato al message_start)", r.costoUsd === 0.76, r.costoUsd);
  prova("dettaglio: ragionamento compreso nei token di uscita", /9000 in uscita \(ragionamento compreso\)/.test(r.dettaglio), r.dettaglio);

  const b = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA }), frammento: 7 });
  const rb = await chiedi(b.f);
  prova("flusso frammentato in pezzi da 7 byte (anche dentro i caratteri accentati): stessa uscita e stesso costo", JSON.stringify(rb.uscita) === USCITA_VALIDA && rb.costoUsd === 0.76, rb);

  const c = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, ingresso: 10_000, uscita: 1_000, cacheScritti: 2_000, cacheLetti: 5_000 }) });
  const rc = await chiedi(c.f);
  prova("costo con cache: 10.000 × 8 + 2.000 × 16 + 5.000 × 0,20 + 1.000 × 40 = 0,153 USD", rc.costoUsd === 0.153, rc.costoUsd);
  prova("costoDaUtilizzo: valori assenti o negativi contano zero, mai NaN", costoDaUtilizzo(FABLE, { input_tokens: 1000, output_tokens: -5, cache_read_input_tokens: null }) === 0.008);
  prova("prezzi Fable 5.2: 8 / 40, cache 16 (scrittura 1 ora, la più alta) e 0,20", PREZZI[FABLE].ingresso === 8 && PREZZI[FABLE].uscita === 40 && PREZZI[FABLE].scritturaCache === 16 && PREZZI[FABLE].letturaCache === 0.2);

  const d = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, pingVolte: 12, pingOgniMs: 5 }) });
  const rd = await chiedi(d.f, {}, SCHEMA_ANALISI_CONCORRENTE, MAX_USCITA_ANALISI_CONCORRENTE);
  prova("concorrenti: max_tokens 24000 nel payload, ping intermedi ignorati", (d.chiamate[0].corpo.max_tokens as number) === 24000 && rd.costoUsd === 0.76, d.chiamate[0].corpo.max_tokens);
}

// ───────────────────────── 3. esiti anomali ─────────────────────────
async function anomalie() {
  sezione("3. Esiti anomali: troncamento, rifiuto, JSON non valido, errori HTTP, errore nel flusso, interruzione, rete, scadenza");
  const tronca = fetchFinto({ passi: flusso({ testo: '{"opportunita": [{"titolo": "tronc', stop: "max_tokens", uscita: 16_000 }) });
  const et = await errore(chiedi(tronca.f));
  prova("troncamento (max_tokens): errore con costo NOTO (16.000 token fatturati), nessuna uscita", et instanceof ErroreModello && et.costoUsd === 1.04 && /troncata/.test(et.message), et && { m: et.message, c: (et as ErroreModello).costoUsd });
  const rif = fetchFinto({ passi: flusso({ testo: "", stop: "refusal", uscita: 40 }) });
  const er = await errore(chiedi(rif.f));
  prova("rifiuto (HTTP 200, stop_reason refusal): errore con costo noto", er instanceof ErroreModello && er.costoUsd === 0.4016 && /rifiutato/.test(er.message), er && { m: er.message, c: (er as ErroreModello).costoUsd });
  const inv = fetchFinto({ passi: flusso({ testo: "{questo non è json" }) });
  const ei = await errore(chiedi(inv.f));
  prova("JSON non valido: errore con costo noto", ei instanceof ErroreModello && ei.costoUsd === 0.76 && /non in JSON/.test(ei.message), ei?.message);
  const altro = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, stop: "pause_turn" }) });
  const ea = await errore(chiedi(altro.f));
  prova("motivo di arresto inatteso: nessuna uscita, costo noto", ea instanceof ErroreModello && ea.costoUsd === 0.76 && /non concluso/.test(ea.message), ea?.message);

  // AUT-5 BIS RELEASE: zero certo SOLO per i rifiuti prima dell'esecuzione riconosciuti (stato E tipo d'errore coerenti)
  for (const [status, tipo] of [[400, "invalid_request_error"], [401, "authentication_error"], [402, "billing_error"], [403, "permission_error"], [404, "not_found_error"], [413, "request_too_large"], [429, "rate_limit_error"]] as const) {
    const h = fetchFinto({ status, json: { type: "error", error: { type: tipo, message: "respinta" } } });
    const e = await errore(chiedi(h.f));
    prova(`HTTP ${status} ${tipo} prima della generazione: costo ZERO certo, una sola richiesta (nessun nuovo tentativo)`, e instanceof ErroreModello && e.costoUsd === 0 && e.inviata && h.chiamate.length === 1, { m: e?.message, n: h.chiamate.length });
  }
  // tutto il resto: costo INCERTO, prenotazione mantenuta
  for (const [status, tipo] of [[529, "overloaded_error"], [408, "timeout_error"], [409, "invalid_request_error"], [422, "invalid_request_error"], [499, "invalid_request_error"], [400, "api_error"], [429, "overloaded_error"], [504, "timeout_error"]] as const) {
    const h = fetchFinto({ status, json: { type: "error", error: { type: tipo, message: "ambigua" } } });
    const e = await errore(chiedi(h.f));
    prova(`HTTP ${status} ${tipo}: NON classificabile come rifiuto certo → costo INCERTO, una sola richiesta`, e instanceof ErroreModello && e.costoUsd === null && e.inviata && h.chiamate.length === 1 && /INCERTO/.test(e.message), { m: e?.message, n: h.chiamate.length });
  }
  const hSenzaCorpo = fetchFinto({ status: 400, testo: "Bad Request" });
  const eSenzaCorpo = await errore(chiedi(hSenzaCorpo.f));
  prova("HTTP 400 senza corpo JSON con il tipo d'errore: costo INCERTO", eSenzaCorpo instanceof ErroreModello && eSenzaCorpo.costoUsd === null, eSenzaCorpo?.message);
  prova("classificatore: senza risposta HTTP (intestazioni assenti) mai certo", !rifiutoPrimaDellEsecuzione({ status: 400, type: "invalid_request_error" }) && rifiutoPrimaDellEsecuzione({ status: 400, type: "invalid_request_error", headers: new Headers() }) && !rifiutoPrimaDellEsecuzione(new Error("x")) && !rifiutoPrimaDellEsecuzione(null));
  prova("classificatore: elenco chiuso di 7 rifiuti (nessun 5xx, nessun 529)", Object.keys(RIFIUTI_PRIMA_DELL_ESECUZIONE).join(",") === "400,401,402,403,404,413,429");
  // AUT-5 BIS RELEASE: modello effettivamente usato = modello autorizzato
  const altroM = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, modello: "claude-opus-5-5" }) });
  const eam = await errore(chiedi(altroM.f));
  prova("modello restituito diverso da quello autorizzato: nessuna uscita, costo dal listino del modello restituito", eam instanceof ErroreModello && /diverso da quello autorizzato/.test(eam.message) && eam.costoUsd !== null && eam.costoUsd > 0, eam && { m: eam.message, c: (eam as ErroreModello).costoUsd });
  const ignotoM = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, modello: "modello-sconosciuto" }) });
  const eim = await errore(chiedi(ignotoM.f));
  prova("modello restituito sconosciuto: nessuna uscita, costo INCERTO", eim instanceof ErroreModello && eim.costoUsd === null && /INCERTO/.test(eim.message), eim?.message);
  const datato = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, modello: `${FABLE}-20261201` }) });
  const rd = await chiedi(datato.f).catch((e) => e);
  prova("versione datata dello stesso modello: accettata, dettaglio con il modello effettivo", !(rd instanceof Error) && /claude-fable-5-2-20261201:/.test((rd as { dettaglio: string }).dettaglio), rd instanceof Error ? rd.message : rd);
  const h500 = fetchFinto({ status: 500 });
  const e500 = await errore(chiedi(h500.f));
  prova("HTTP 500: costo INCERTO (null), una sola richiesta", e500 instanceof ErroreModello && e500.costoUsd === null && h500.chiamate.length === 1, { m: e500?.message, n: h500.chiamate.length });
  const rete = fetchFinto({ rifiutaRete: true });
  const er2 = await errore(chiedi(rete.f));
  prova("errore di rete: costo INCERTO, una sola richiesta", er2 instanceof ErroreModello && er2.costoUsd === null && rete.chiamate.length === 1, { m: er2?.message, n: rete.chiamate.length });

  const passiErr = flusso({ testo: USCITA_VALIDA, finale: false });
  passiErr.push({ grezzo: `event: error\ndata: ${JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } })}\n\n` });
  const fe = fetchFinto({ passi: passiErr });
  const ee = await errore(chiedi(fe.f));
  prova("errore DENTRO un flusso HTTP 200 dopo message_start: costo INCERTO", ee instanceof ErroreModello && ee.costoUsd === null && /streaming interrotto/.test(ee.message), ee?.message);
  const fi = fetchFinto({ passi: [...flusso({ testo: USCITA_VALIDA, finale: false }), { errore: "socket hang up" }] });
  const ein = await errore(chiedi(fi.f));
  prova("flusso interrotto (connessione caduta): costo INCERTO, nessuna uscita", ein instanceof ErroreModello && ein.costoUsd === null, ein?.message);
  const fc = fetchFinto({ passi: [...flusso({ testo: USCITA_VALIDA, finale: false }), { chiudi: true }] });
  const ec = await errore(chiedi(fc.f));
  prova("flusso chiuso senza message_stop: costo INCERTO, nessuna uscita parziale", ec instanceof ErroreModello && ec.costoUsd === null, ec?.message);

  // scadenza: assoluta, i ping non la rinnovano
  const t0 = Date.now();
  const lento = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, pingVolte: 200, pingOgniMs: 20 }) });
  const es = await errore(chiedi(lento.f, { scadenza: Date.now() + 400, margineMinimoMs: 100 }));
  const durata = Date.now() - t0;
  prova("scadenza raggiunta durante lo streaming: interruzione, costo INCERTO", es instanceof ErroreModello && es.costoUsd === null && /scadenza raggiunta/.test(es.message), es?.message);
  prova("i ping non spostano la scadenza (interruzione entro ~400 ms, non dopo 4 s di ping)", durata < 1500, durata);
  const vicino = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA, attesaFinaleMs: 150 }) });
  const rv = await chiedi(vicino.f, { scadenza: Date.now() + 500, margineMinimoMs: 100 });
  prova("risposta valida poco prima della scadenza: accettata con il suo costo", rv.costoUsd === 0.76);
  const presto = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA }) });
  const ep = await errore(chiedi(presto.f, { scadenza: Date.now() + 30_000 }));
  prova(`tempo residuo sotto ${MARGINE_MINIMO_INVIO_MS / 1000} s: richiesta NON inviata, costo zero certo`, ep instanceof ErroreModello && ep.costoUsd === 0 && !ep.inviata && presto.chiamate.length === 0, ep?.message);
  const lungo = fetchFinto({ passi: flusso({ testo: USCITA_VALIDA }) });
  const el = await errore(richiestaJson(FABLE, CHIAVE, "s", "x".repeat(MAX_INGRESSO_CARATTERI), SCHEMA_STRATEGIA, 16000, { fetch: lungo.f }));
  prova("ingresso oltre il limite: non inviata, costo zero", el instanceof ErroreModello && el.costoUsd === 0 && lungo.chiamate.length === 0);
  const ignoto = await errore(richiestaJson("modello-ignoto", CHIAVE, "s", "u", SCHEMA_STRATEGIA, 100));
  prova("modello senza prezzo o chiave assente: non inviata, costo zero", ignoto instanceof ErroreModello && ignoto.costoUsd === 0 && !ignoto.inviata);
  prova("costoDaErrore: errore inatteso (non del modello) = INCERTO", costoDaErrore(new Error("x")) === null && costoDaErrore(new ErroreModello("x", 0.3, true)) === 0.3);
}

// ───────────────────────── 4. esecuzione protetta (porta finta) ─────────────────────────
type Riga = JobStrategico & { costo_stimato_usd: number };
function dbFinto(iniziali: Riga[] = [], o: { stima?: number; rompi?: Partial<Record<"aperti" | "esito" | "crea" | "esitoCompletato", boolean>>; ritardoMs?: number; tetti?: { perJob: number; mensile: number } } = {}) {
  const righe: Riga[] = [...iniziali];
  const registro: string[] = [];
  const tetti = o.tetti ?? { perJob: 1.5, mensile: 5 };
  const pausa = () => attendi(o.ritardoMs ?? 0);
  const speso = () => righe.filter((r) => r.stato !== "annullato" && r.fornitore !== "simulato").reduce((s, r) => s + Number(r.costo_effettivo_usd ?? r.costo_stimato_usd), 0);
  const porta = (pipeline: string, agente = "strategia"): PortaJob => ({
    async aperti() {
      await pausa();
      registro.push("aperti");
      return o.rompi?.aperti ? null : righe.filter((r) => ["in_coda", "in_esecuzione", "fallito"].includes(r.stato)).map((r) => ({ ...r }));
    },
    async crea() {
      await pausa();
      registro.push("crea");
      const stima = o.stima ?? 1.42;
      if (o.rompi?.crea) return { errore: "motore spento (nessuna spesa autorizzata)" };
      if (stima > tetti.perJob) return { errore: "costo stimato oltre il tetto per job" };
      if (speso() + stima > tetti.mensile) return { errore: "tetto mensile raggiunto" };
      const id = `job-${pipeline}`;
      righe.push({ id, agente, stato: "in_coda", fornitore: "anthropic", costo_effettivo_usd: null, costo_stimato_usd: stima, creato_il: "2026-12-11T10:00:00Z" });
      return { id };
    },
    async esito(id, stato, _u, _e, costo) {
      await pausa();
      registro.push(`esito:${stato}:${costo === null ? "null" : costo}`);
      if (o.rompi?.esito || (stato === "completato" && o.rompi?.esitoCompletato)) return false;
      const r = righe.find((x) => x.id === id)!;
      r.stato = stato;
      if (costo !== null) r.costo_effettivo_usd = costo; // coalesce(p_costo, costo_effettivo_usd) della 0149
      return true;
    },
    async annulla() {
      await pausa();
      registro.push("annulla");
      for (const r of righe) if (r.id === `job-${pipeline}` && ["in_coda", "in_esecuzione", "fallito"].includes(r.stato)) r.stato = "annullato";
      return true;
    },
  });
  return { righe, registro, porta, speso };
}
const riuscita = async () => ({ uscita: { opportunita: [] }, costoUsd: 0.81, dettaglio: "finto" });

async function protezioni() {
  sezione("4. Protezioni economiche: prenotazione, in_esecuzione, costo incerto, blocco, concorrenza, nessun nuovo tentativo");
  const inizio = Date.now();
  // percorso riuscito
  const a = dbFinto();
  let scadenzaVista = 0;
  let chiamate = 0;
  const ra = await eseguiChiamataProtetta(a.porta("p1"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async (s) => ((scadenzaVista = s), chiamate++, riuscita()) });
  prova("ordine: verifica → prenotazione → verifica di concorrenza → in_esecuzione → chiamata", ra.ok && a.registro.join(",") === "aperti,crea,aperti,esito:in_esecuzione:null" && chiamate === 1, a.registro);
  prova(`scadenza della richiesta = inizio azione + ${(LIMITE_PRUDENZIALE_MS - 30_000) / 1000} s (limite prudenziale ${LIMITE_PRUDENZIALE_MS / 1000} s, funzione ${LIMITE_FUNZIONE_S} s)`, scadenzaVista === inizio + 720_000 && scadenzaRichiesta(0) === 720_000 && LIMITE_PRUDENZIALE_MS < LIMITE_FUNZIONE_S * 1000);
  if (ra.ok) {
    const cj = await chiudiJob(a.porta("p1"), ra.id, { accettate: [] }, ra.costoUsd, async () => null);
    prova("chiusura: completato con il costo REALE (la prenotazione 1,42 diventa 0,81)", cj.ok && a.righe[0].stato === "completato" && a.righe[0].costo_effettivo_usd === 0.81 && Math.abs(a.speso() - 0.81) < 1e-9, a.righe[0]);
  }
  // costo incerto → prenotazione mantenuta e blocco della successiva
  const b = dbFinto();
  let nb = 0;
  const rb = await eseguiChiamataProtetta(b.porta("p2"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => (nb++, Promise.reject(new ErroreModello("streaming interrotto", null, true))) });
  prova("errore con costo incerto: esito «fallito» con costo NULLO (mai zero), messaggio esplicito", !rb.ok && b.registro.includes("esito:fallito:null") && !b.registro.includes("esito:fallito:0") && /INCERTO/.test(rb.ok ? "" : rb.messaggio), b.registro);
  prova("la prenotazione resta conteggiata nella spesa (1,42 USD)", Math.abs(b.speso() - 1.42) < 1e-9, b.speso());
  const rb2 = await eseguiChiamataProtetta(b.porta("p3"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => (nb++, riuscita()) });
  prova("con un job incerto, la successiva elaborazione è BLOCCATA prima della prenotazione (nessuna seconda chiamata)", !rb2.ok && nb === 1 && b.righe.length === 1 && /riconcili/.test(rb2.ok ? "" : rb2.messaggio), rb2);
  // costo noto dopo l'errore
  const c = dbFinto();
  await eseguiChiamataProtetta(c.porta("p4"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => Promise.reject(new ErroreModello("uscita troncata", 1.04, true)) });
  prova("troncamento: «fallito» con il costo noto 1,04; non blocca le successive", c.registro.includes("esito:fallito:1.04") && jobIncerti(c.righe).length === 0);
  const c0 = dbFinto();
  await eseguiChiamataProtetta(c0.porta("p5"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => Promise.reject(new ErroreModello("HTTP 400", 0, true)) });
  prova("respinta prima della generazione: «fallito» con zero CERTO", c0.registro.includes("esito:fallito:0") && Math.abs(c0.speso()) < 1e-9);
  const cx = dbFinto();
  await eseguiChiamataProtetta(cx.porta("p6"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => Promise.reject(new Error("errore inatteso")) });
  prova("errore inatteso nel codice: costo INCERTO, prenotazione mantenuta", cx.registro.includes("esito:fallito:null") && Math.abs(cx.speso() - 1.42) < 1e-9);
  // job aperti di vario tipo
  const riga = (stato: string, costo: number | null, extra: Partial<Riga> = {}): Riga => ({ id: `x-${stato}-${costo}`, agente: "strategia", stato, fornitore: "anthropic", costo_effettivo_usd: costo, costo_stimato_usd: 1, ...extra });
  prova("job incerti: in_coda, in_esecuzione, fallito senza costo (strategia, concorrenti, scoperta)", jobIncerti([riga("in_coda", null), riga("in_esecuzione", null, { agente: "concorrenti" }), riga("fallito", null, { agente: "scoperta-concorrenti" })]).length === 3);
  prova("NON incerti: fallito con costo (anche zero), simulati, motore (altri agenti), completati", jobIncerti([riga("fallito", 0), riga("fallito", 0.4), riga("in_coda", null, { fornitore: "simulato" }), riga("in_coda", null, { agente: "scrittura" }), riga("completato", null)]).length === 0);
  const g = dbFinto([riga("in_esecuzione", null, { agente: "concorrenti" })]);
  let ng = 0;
  await eseguiChiamataProtetta(g.porta("p7"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => (ng++, riuscita()) });
  prova("un'analisi dei concorrenti in esecuzione (o uccisa da Vercel) blocca anche la strategia", ng === 0 && !g.registro.includes("crea"), g.registro);
  const h = dbFinto([], { rompi: { aperti: true } });
  let nh = 0;
  const rh = await eseguiChiamataProtetta(h.porta("p8"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => (nh++, riuscita()) });
  prova("lettura dei job non riuscita: blocco (fallisce chiuso), nessuna prenotazione", !rh.ok && nh === 0 && !h.registro.includes("crea"));
  const i = dbFinto([], { rompi: { esito: true } });
  let ni = 0;
  const ri = await eseguiChiamataProtetta(i.porta("p9"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: async () => (ni++, riuscita()) });
  prova("impossibile segnare «in_esecuzione»: job annullato (prenotazione liberata), nessuna chiamata", !ri.ok && ni === 0 && i.registro.includes("annulla") && i.righe[0].stato === "annullato");
  const j = dbFinto([], { stima: 1.6 });
  const rj = await eseguiChiamataProtetta(j.porta("p10"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: riuscita });
  prova("stima oltre il tetto per job (1,50): rifiutata dal database, nessuna chiamata", !rj.ok && /tetto per job/.test(rj.ok ? "" : rj.messaggio));
  const k = dbFinto([{ ...riga("completato", 4.2), id: "vecchio" }]);
  const rk = await eseguiChiamataProtetta(k.porta("p11"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: riuscita });
  prova("tetto mensile 5 USD: 4,20 spesi + 1,42 → rifiutata", !rk.ok && /tetto mensile/.test(rk.ok ? "" : rk.messaggio));
  // concorrenza: due clic quasi simultanei sulla STESSA base dati
  for (const ritardo of [0, 1, 3]) {
    const z = dbFinto([], { ritardoMs: ritardo });
    let nz = 0;
    const lenta = async () => (nz++, await attendi(20), riuscita());
    await Promise.all([eseguiChiamataProtetta(z.porta("c1"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: lenta }), eseguiChiamataProtetta(z.porta("c2"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: lenta })]);
    prova(`due elaborazioni simultanee (ritardo ${ritardo} ms): al massimo UNA chiamata, l'altra annullata senza costo`, nz <= 1 && z.righe.filter((r) => r.stato === "annullato").length >= 1, { nz, righe: z.righe.map((r) => r.stato) });
  }
  // persistenza
  const p = dbFinto();
  const rp = await eseguiChiamataProtetta(p.porta("p12"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: riuscita });
  if (rp.ok) {
    const cp = await chiudiJob(p.porta("p12"), rp.id, { accettate: ["ai:x"] }, rp.costoUsd, async () => "registrazione rifiutata dal database");
    prova("errore di registrazione delle proposte: «fallito» con il costo REALE, mai prenotazione appesa", !cp.ok && p.registro.includes("esito:fallito:0.81") && p.righe[0].costo_effettivo_usd === 0.81 && jobIncerti(p.righe).length === 0, p.registro);
  }
  const q = dbFinto();
  const rq = await eseguiChiamataProtetta(q.porta("p13"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: riuscita });
  if (rq.ok) {
    const cq = await chiudiJob(q.porta("p13"), rq.id, {}, rq.costoUsd, async () => {
      throw new Error("connessione al database persa");
    });
    prova("eccezione durante la registrazione: stesso trattamento (fallito, costo reale)", !cq.ok && q.righe[0].stato === "fallito" && q.righe[0].costo_effettivo_usd === 0.81);
  }
  const u = dbFinto([], { rompi: { esitoCompletato: true } });
  const ru = await eseguiChiamataProtetta(u.porta("p14"), { simulato: false, inizioAzioneMs: inizio, simulata: () => null, chiama: riuscita });
  if (ru.ok) {
    const cu = await chiudiJob(u.porta("p14"), ru.id, {}, ru.costoUsd, async () => null);
    prova("esito finale non registrabile (Vercel interrotto, database irraggiungibile): job resta «in_esecuzione», prenotazione mantenuta, blocco", !cu.ok && u.righe[0].stato === "in_esecuzione" && jobIncerti(u.righe).length === 1);
  }
  // simulato
  const s = dbFinto();
  const rs = await eseguiChiamataProtetta(s.porta("p15"), { simulato: true, inizioAzioneMs: inizio, simulata: () => ({ x: 1 }), chiama: async () => Promise.reject(new Error("non deve essere chiamato")) });
  prova("fornitore simulato: nessuna chiamata al modello, costo zero, nessun controllo dei job a pagamento", rs.ok && rs.costoUsd === 0 && s.registro.join(",") === "crea");
}

// ───────────────────────── 5. stime, durata, sorgenti ─────────────────────────
function sorgenti() {
  sezione("5. Stime, durata attesa, maxDuration, nessun nuovo tentativo, vincoli");
  prova("AUT-5 TER token di uscita: strategia 16.000–28.000, concorrenti 12.000–24.000", MAX_USCITA_STRATEGIA === 28000 && MIN_USCITA_STRATEGIA === 16000 && MAX_USCITA_ANALISI_CONCORRENTE === 24000 && MIN_USCITA_ANALISI_CONCORRENTE === 12000);
  // per ogni dimensione dell'ingresso: o la richiesta non parte (null) o la prenotazione completa resta entro il tetto per job
  const dimensioni = Array.from({ length: 49 }, (_, i) => i * 5000);
  const fuori = dimensioni.flatMap((c) => [[MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA], [MAX_USCITA_ANALISI_CONCORRENTE, MIN_USCITA_ANALISI_CONCORRENTE]].map(([mx, mn]) => {
    const u = uscitaNelTetto(FABLE, c, 1.5, mx, mn);
    return u === null ? null : u < mn || u > mx || u % 1000 !== 0 || stimaRichiesta(FABLE, c, u) > 1.5 ? { c, u, stima: stimaRichiesta(FABLE, c, u) } : null;
  })).filter(Boolean);
  prova("uscitaNelTetto: da 0 a 240.000 caratteri la prenotazione non supera MAI 1,50 USD; fuori dai minimi la richiesta non parte", fuori.length === 0, fuori);
  prova("uscitaNelTetto: 240.000 caratteri con 1,50 USD → nessuna richiesta (null); tetto 0 o modello ignoto → null", uscitaNelTetto(FABLE, MAX_INGRESSO_CARATTERI, 1.5, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA) === null && uscitaNelTetto(FABLE, 1000, 0, 28000, 16000) === null && uscitaNelTetto("ignoto", 1000, 1.5, 28000, 16000) === null);
  const reale = uscitaNelTetto(FABLE, 67_702, 1.5, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA);
  prova("caso reale del 14/12 (67.702 caratteri): 28.000 token di uscita, prenotazione 1,445 USD ≤ 1,50", reale === 28000 && stimaRichiesta(FABLE, 67_702, 28000) === 1.445, { reale, stima: stimaRichiesta(FABLE, 67_702, 28000) });
  prova("stima tarata sul collaudo reale: 67.702 caratteri → 40.613 token stimati ≥ 33.190 fatturati (+22%)", tokenIngressoStimati(67_702) === 40_613 && tokenIngressoStimati(67_702) > (0.9055 - 16000 * 40 / 1e6) * 1e6 / 8);
  prova("durata nel caso peggiore (50 token/s, metà della velocità misurata): 28.000 → 620 s, 24.000 → 540 s, sotto i 720 s della scadenza", MAX_USCITA_STRATEGIA / 50 + 60 < 720 && MAX_USCITA_ANALISI_CONCORRENTE / 50 + 60 < 720);
  const az = leggi("src/app/site-console/azioni/seo-strategia.ts") + leggi("src/app/site-console/azioni/seo-esplorazione.ts");
  prova("le due azioni stimano e chiamano con gli STESSI token calcolati nel tetto (maxUscita), mai con il massimo fisso", (az.match(/uscitaNelTetto\(modello, sistema\.length \+ utente\.length, cfg\.tettoPerJobUsd/g) ?? []).length === 3 && (az.match(/stimaRichiesta\(modello, sistema\.length \+ utente\.length, maxUscita\)/g) ?? []).length === 2 && /SCHEMA_STRATEGIA, maxUscita, \{/.test(az) && /SCHEMA_ANALISI_CONCORRENTE, maxUscita, \{/.test(az) && /maxUscita === null\) return/.test(az));
  const pagine = ["src/app/site-console/(app)/seo-geo/piano/opportunita/page.tsx", "src/app/site-console/(app)/seo-geo/concorrenti/page.tsx", "src/app/site-console/(app)/seo-geo/concorrenti/[id]/page.tsx"];
  prova("maxDuration = 800 sulle tre pagine che invocano le due elaborazioni", pagine.every((p) => /^export const maxDuration = 800;$/m.test(leggi(p))));
  prova("il Rank Tracker resta a 300 (motore e ricerca a 800 dal correttivo del pilota DGUE)", ["concorrenti/rank"].every((p) => /export const maxDuration = 300;/.test(leggi(`src/app/site-console/(app)/seo-geo/${p}/page.tsx`))));
  prova("nessun maxDuration globale (vercel.json e next.config invariati su questo punto)", !/maxDuration/.test(leggi("vercel.json")) && !/maxDuration/.test(fs.readdirSync(".").filter((f) => /^next\.config\./.test(f)).map(leggi).join("")));
  const f = leggi("src/lib/seo-console/motore/fornitori.ts");
  prova("un solo punto con l'SDK, in streaming, con maxRetries 0 (client e richiesta)", (f.match(/messages\.(create|stream)\(/g) ?? []).length === 1 && /messages\.stream\(/.test(f) && (f.match(/maxRetries: 0/g) ?? []).length === 2 && !/maxRetries: [1-9]/.test(f));
  prova("costo letto solo dal messaggio finale (finalMessage), mai da somme di eventi", /finalMessage\(\)/.test(f) && !/\+= *[a-z.]*output_tokens/.test(f));
  prova("nessun fallback di modello e nessuna Fast Mode nel codice", !/fallback|speed:|fast-mode|fast_mode/i.test(f));
  const azioni = leggi("src/app/site-console/azioni/seo-strategia.ts") + leggi("src/app/site-console/azioni/seo-esplorazione.ts");
  prova("entrambe le azioni passano dall'esecuzione protetta con effort high e ragionamento adattivo", (azioni.match(/eseguiChiamataProtetta\(porta/g) ?? []).length === 2 && (azioni.match(/effort: "high", ragionamento: true, scadenza/g) ?? []).length === 2);
  prova("nessuna registrazione di costo con ripiego a zero nelle azioni (?? 0 sul costo)", !/costoUsd\?: number \}\)\.costoUsd \?\? 0/.test(azioni));
  prova("scadenza misurata dall'inizio dell'azione (anche nel passo coordinato)", (azioni.match(/const inizioAzione = Date\.now\(\)/g) ?? []).length === 3 && /analisiConcorrenteProtetta\(id, inizioAzione\)/.test(azioni));
  prova("passo coordinato: nessun nuovo tentativo automatico su un'analisi non completata", /nessun nuovo tentativo automatico/.test(azioni));
  const sql = leggi("supabase/migrations/0149_seo_geo_crescita.sql");
  prova("0149: costo nullo conserva la prenotazione (coalesce) e la spesa somma effettivo o stimato", /costo_effettivo_usd = coalesce\(p_costo, costo_effettivo_usd\)/.test(sql) && /sum\(coalesce\(costo_effettivo_usd, costo_stimato_usd\)\)/.test(sql) && /stato <> 'annullato'/.test(sql));
  prova("0149: «in_esecuzione» ammesso da seo_job_esito; annullamento per pipeline", /p_stato not in \('in_esecuzione', 'completato', 'fallito', 'in_attesa_di_revisione'\)/.test(sql) && /function public\.seo_job_annulla\(p_pipeline uuid\)/.test(sql));
  // dossier: solo dati SEO, nessun documento dei clienti
  const dossierSrc = ["src/lib/seo-console/strategia.ts", "src/lib/seo-console/concorrenti/analisi-ai.ts", "src/lib/seo-console/crescita-server.ts", "src/lib/seo-console/evidenze-09ter.ts"].map(leggi).join("\n");
  prova("dossier: nessun import da Titanium, gare dei clienti, Knowledge Base, offerte, Tender Intelligence, Newsletter, Copertina", !/from "[^"]*(titanium|gara-chat|knowledge|offerta|tender|radar|newsletter|copertina|piano-lavoro)[^"]*"/i.test(dossierSrc));
  prova("livello 2: nessuna lettura diretta del database del Rank Tracker (la baseline arriva già calcolata da crescita-server)",!/seo_rank_rilevazioni|leggiRank/.test(leggi("src/lib/seo-console/strategia.ts")));
  // vincoli della sessione
  provaRispettoAMaster("nessuna migrazione nuova, nessun vercel.json, nessuna modifica fuori dal perimetro SEO", () => {
    // 17/12: i file della Gestione Demo (0155 e il suo cron compresi) sono ammessi per nome (scripts/perimetro-gestione-demo.ts)
    const d = execSync("git diff origin/master --name-only", { encoding: "utf8" }).split("\n").filter((x) => x && !dellaGestioneDemo(x) && !dellAut3(x) && !dellaFactory(x) && !delTemaNatalizio(x) && !degliAllegatiChat(x)); // 18/12: AUT-3 ammessa per nome (scripts/perimetro-aut3.ts); 22/12: tema natalizio (scripts/perimetro-tema-natalizio.ts)
    // AUT-2 BIS (autorizzata): anteprima privata, revisione A1 delle pagine del registro e script di applicazione eseguito da una persona
    const fuori = d.filter((x) => !/^(src\/lib\/seo-console\/|src\/app\/site-console\/azioni\/seo-(strategia|esplorazione|motore|elaborazione|revisione)\.ts$|src\/app\/site-console\/\(app\)\/seo-geo\/|src\/app\/site-console\/anteprima-seo\/|src\/app\/site-console\/_componenti\/seo-geo\/comuni\.tsx$|src\/components\/omnia-ai\/seo\/pagina-registro\.tsx$|src\/lib\/seo\/(sigle|ambito)\.ts$|scripts\/verifica-registro-seo\.ts$|src\/lib\/seo\/(registro|contenuti\/offerta-tecnica)\.ts$|scripts\/(verifica|simula)-seo-|scripts\/(seo-applica-revisione|collaudo-aut2bis-locale)\.ts$|package\.json$)/.test(x));
    return [!d.some((x) => /^supabase\/migrations\//.test(x)) && fuori.length === 0, fuori];
  });
  prova("il Rank Tracker resta spento nella configurazione predefinita", /attivo: false/.test(leggi("src/lib/seo-console/rank/fornitori.ts")));
}

async function main() {
  schemi();
  await richiesta();
  await anomalie();
  await protezioni();
  sorgenti();
  console.log(`\nverifica-seo-aut5bis: ${ok} superate, ${errori.length} fallite`);
  if (saltatiSuVercel) console.log(`AVVISO: ${saltatiSuVercel} controlli rispetto a origin/master SALTATI (build di Vercel senza origin/master). Fuori da Vercel sono obbligatori.`);
  for (const e of errori) console.log(`  ✗ ${e}`);
  process.exit(errori.length ? 1 : 0);
}
main();
