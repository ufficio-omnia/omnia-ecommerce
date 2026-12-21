// Verifica di AUT-SERP QUATER BIS (redirect Google goto risolti, tempi di elaborazione, invio a gruppi in sequenza). Nessuna chiamata a
// pagamento, nessun database, nessuna rete: le chiamate al fornitore passano da un fetch FINTO, i tempi da un orologio FINTO (node:test
// mock.timers) e l'invio a gruppi da un'azione del server FINTA. Fixture: la risposta REALE di DataForSEO per «omnia ai» del 10/12/2026
// (task 12101738-…, report 76) sanitizzata (scripts/fixture/autserp-quater-serp-valida-2026-12-10.json) e la risposta reale degradata
// del 09/12/2026 di AUT-SERP BIS. Le protezioni della 0152 sono provate sul suo TESTO, che non deve cambiare.
// Uso: npx tsx scripts/verifica-seo-autserp-quater-bis.ts → 0 se non ci sono errori.
import fs from "node:fs";
import { execSync } from "node:child_process";
import { mock } from "node:test";
import { costoStimato, leggiDataForSeo, richiestaDataForSeo } from "../src/lib/seo-console/rank/fornitori";
import { controllaGruppo, costoPrevistoGruppo, eseguiGruppo, type EsitoSingolo, type RispostaServer, type StatoGruppo, type VoceGruppo } from "../src/lib/seo-console/rank/gruppo";
import { keywordCommerciali } from "../src/lib/seo-console/rank/keyword-commerciali";
import { attendibile, posizioneDi, posizionePagina, testoPosizione, type Rilevazione } from "../src/lib/seo-console/rank/modello";
import { ATTESO_ITALIA, valutaRispostaDataForSeo, type AttesoSerp } from "../src/lib/seo-console/rank/qualita";
import { interrogaFornitore, MAX_PER_GRUPPO, MAX_PER_INVIO, TIMEOUT_CHIAMATA_MS } from "../src/lib/seo-console/rank/rete";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8");
// come in verifica-seo-autserp-bis: i confronti con origin/master si saltano SOLO nella build di Vercel (clone senza quel riferimento)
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
  if (suVercelSenzaMaster) {
    saltatiSuVercel++;
    return;
  }
  if (!conMaster) return void prova(`${nome} (origin/master disponibile)`, false);
  const [cond, dettaglio] = controllo();
  prova(nome, cond, dettaglio);
};

const FIX_VALIDA_TESTO = leggi("scripts/fixture/autserp-quater-serp-valida-2026-12-10.json");
const FIX_VALIDA = JSON.parse(FIX_VALIDA_TESTO);
const FIX_DEGRADATA = JSON.parse(leggi("scripts/fixture/autserp-bis-serp-degradata-2026-12-09.json"));
const ATTESO: AttesoSerp = { keyword: "omnia ai", profondita: 100, dispositivo: "desktop", ...ATTESO_ITALIA };
const OMNIA = ["omnia-ai.it"];
const clona = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const ril = (e: ReturnType<typeof valutaRispostaDataForSeo>): Rilevazione => {
  const stato = e.qualita === "valida" || e.qualita === "valida_ripristinata" ? "completata" : e.qualita === "errore" ? "fallita" : "non_attendibile";
  return { id: "00000000-0000-4000-8000-000000000001", keywordId: 1, fornitore: "dataforseo", stato, profonditaRichiesta: 100, profonditaLetta: e.profonditaLetta, costoUsd: e.costoUsd, errore: e.errore, rilevataIl: "2026-12-10T17:40:32Z", risultati: e.risultati, qualita: e.qualita, motivi: e.motivi, meta: e.meta, invalidataIl: null };
};

// ───────────────────────── 1. payload ─────────────────────────
function payload() {
  sezione("1. Payload: resolve_poisoned_results e resolve_goto_urls espliciti, altri parametri invariati");
  const r = richiestaDataForSeo({ keyword: "omnia ai", dispositivo: "desktop", localita: null, profondita: 100 })[0] as Record<string, unknown>;
  prova("resolve_poisoned_results: true", r.resolve_poisoned_results === true);
  prova("resolve_goto_urls: true", r.resolve_goto_urls === true);
  const attese = ["keyword", "language_code", "location_name", "device", "depth", "se_domain", "resolve_poisoned_results", "resolve_goto_urls"];
  prova("esattamente gli 8 parametri attesi (nessun'altra opzione)", JSON.stringify(Object.keys(r).sort()) === JSON.stringify([...attese].sort()), Object.keys(r));
  prova("google.it, it, Italy, desktop, 100: invariati", r.se_domain === "google.it" && r.language_code === "it" && r.location_name === "Italy" && r.device === "desktop" && r.depth === 100 && r.keyword === "omnia ai");
  prova("payload identico a quello della prova reale del report 76 (data del task, senza «os» predefinito)", (() => {
    const d = { ...FIX_VALIDA.tasks[0].data } as Record<string, unknown>;
    return attese.every((k) => d[k] === r[k]);
  })());
  const fo = leggi("src/lib/seo-console/rank/fornitori.ts") + leggi("src/lib/seo-console/rank/rete.ts");
  prova("nessun nuovo endpoint: solo serp/google/organic/live/advanced (DataForSEO) e serpapi.com già presente", (fo.match(/https:\/\/[a-z.]+\/[^"`\s]*/g) ?? []).every((u) => u === "https://api.dataforseo.com/v3/serp/google/organic/live/advanced" || u.startsWith("https://serpapi.com/search.json")), fo.match(/https:\/\/[a-z.]+\/[^"`\s]*/g));
  prova("nessun Goto URL Converter né altri fornitori", !/goto_url_converter|appendix\/goto/.test(fo));
  prova("la scheda del fornitore dichiara resolve_goto_urls gratuito e la durata fino a 260 s", /resolve_goto_urls sempre inviato: gratuito, risposta fino a 260 s/.test(fo));
}

// ───────────────────────── 2. preventivo ─────────────────────────
function preventivo() {
  sezione("2. Preventivo invariato");
  prova("0,022 USD per keyword a profondità 100", costoStimato("dataforseo", 100) === 0.022);
  const voci = (n: number): VoceGruppo[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, keyword: `k${i}`, costoPrevistoUsd: costoStimato("dataforseo", 100) }));
  prova("0,110 USD per un gruppo di 5", costoPrevistoGruppo(voci(5)) === 0.11);
  prova("fase A: 3 keyword = 0,066 USD", costoPrevistoGruppo(voci(3)) === 0.066);
  prova("fase B: 32 keyword = 0,704 USD", costoPrevistoGruppo(voci(32)) === 0.704);
  prova("35 keyword configurate = 0,770 USD", keywordCommerciali().length === 35 && costoPrevistoGruppo(voci(35)) === 0.77, keywordCommerciali().length);
  prova("fase B in gruppi da al massimo 5: 7 gruppi (6×5 + 2)", Math.ceil(32 / MAX_PER_GRUPPO) === 7);
  prova("le tre keyword della fase A sono tra le 35", ["omnia ai", "ai per gare d'appalto", "software per gare d'appalto"].every((k) => keywordCommerciali().some((x) => x.keyword === k)));
}

// ───────────────────────── 3. fixture reale valida ─────────────────────────
function fixtureReale() {
  sezione("3. Risposta reale del 10/12/2026 (report 76): attendibile, nessuna posizione ricostruita");
  prova("fixture senza token di sessione o di clic (sxsrf, uds, ictx, gsessionid, srsltid, goto)", !/gsessionid|srsltid|\/goto\?|(sxsrf|uds|ictx)=(?!RIMOSSO)/.test(FIX_VALIDA_TESTO));
  const e = valutaRispostaDataForSeo(FIX_VALIDA, ATTESO);
  prova("classificata «valida con risultati ripristinati»", e.qualita === "valida_ripristinata", { q: e.qualita, m: e.motivi });
  const org = e.risultati.filter((x) => x.tipo === "organico");
  prova("77 risultati organici riconosciuti", org.length === 77 && e.meta.organiciRestituiti === 77, org.length);
  prova("0 redirect non risolti, 77 ripristinati (from_web)", e.meta.redirectNonRisolti === 0 && e.meta.ripristinati === 77);
  prova("profondità effettiva 77 (richiesta 100)", e.profonditaLetta === 77 && e.meta.profonditaRichiesta === 100);
  prova("task, costo 0,018, google.it, 2380, it tracciati", e.meta.taskId === "12101738-3447-0139-0000-14e473d7f078" && e.costoUsd === 0.018 && e.meta.seDomain === "google.it" && e.meta.locationCode === 2380 && e.meta.languageCode === "it");
  // nessuna posizione ricostruita: ogni organico archiviato ha la stessa posizione (rank_group) e lo stesso URL della risposta reale
  const sorgente = (FIX_VALIDA.tasks[0].result[0].items as { type: string; rank_group: number; url: string; domain: string }[]).filter((x) => x.type === "organic");
  prova("posizioni = rank_group del fornitore, URL e domini invariati", org.length === sorgente.length && org.every((x, i) => x.posizione === sorgente[i].rank_group && x.url === sorgente[i].url), org.slice(0, 3));
  prova("posizioni da 1 a 77 consecutive, nessun doppione", org.map((x) => x.posizione).join(",") === Array.from({ length: 77 }, (_, i) => i + 1).join(","));
  const r = ril(e);
  prova("rilevazione attendibile", attendibile(r));
  const p = posizioneDi(r, OMNIA);
  prova("homepage di OMNIA AI in posizione 3", p.stato === "rilevato" && p.posizione === 3 && p.url === "https://omnia-ai.it/", p);
  const piani = posizionePagina(r, OMNIA, "/piani");
  prova("pagina /piani in posizione 42", piani.stato === "rilevato" && piani.posizione === 42, piani);
  const assente = posizioneDi(r, ["dominio-assente.example"]);
  prova("dominio assente → «Non rilevato nei primi 77 risultati» (mai 100, mai un numero inventato)", assente.stato === "non_rilevato" && testoPosizione(assente) === "Non rilevato nei primi 77 risultati");
  const l = leggiDataForSeo(FIX_VALIDA, 100, "omnia ai", "desktop");
  prova("lettura semplificata coerente (77, 0,018, nessun errore)", l.profonditaLetta === 77 && l.costoUsd === 0.018 && l.errore === null);
  const az = leggi("src/app/site-console/azioni/seo-rank.ts");
  prova("l'azione registra come profondità letta quella effettiva (e.profonditaLetta) per le rilevazioni attendibili", /stato === "completata" \? e\.profonditaLetta/.test(az));
}

// ───────────────────────── 4. risposte degradate ─────────────────────────
function degradate() {
  sezione("4. Risposte degradate: continuano a essere escluse");
  const d = valutaRispostaDataForSeo(FIX_DEGRADATA, ATTESO);
  prova("SERP reale del 09/12 (49 goto) ancora «degradata»", d.qualita === "degradata" && d.meta.redirectNonRisolti === 49);
  prova("…e non attendibile", !attendibile(ril(d)));
  for (const n of [1, 10, 77]) {
    const x = clona(FIX_VALIDA);
    const org = (x.tasks[0].result[0].items as { type: string; url: string; domain: string }[]).filter((i) => i.type === "organic");
    for (const i of org.slice(0, n)) {
      i.url = `https://www.google.it/goto?url=${encodeURIComponent(i.url)}`;
      i.domain = "www.google.it";
    }
    const e = valutaRispostaDataForSeo(x, ATTESO);
    prova(`risposta reale con ${n} redirect non risolti (fornitore che lascia l'URL originale) → esclusa`, e.qualita === "degradata" && e.meta.redirectNonRisolti === n && !attendibile(ril(e)), { q: e.qualita, r: e.meta.redirectNonRisolti });
  }
  const loc = clona(FIX_VALIDA);
  loc.tasks[0].result[0].location_code = 2840;
  prova("località diversa da 2380 → non attendibile", !attendibile(ril(valutaRispostaDataForSeo(loc, ATTESO))));
  provaRispettoAMaster("qualita.ts e modello.ts identici a origin/master (controlli non indeboliti)",() => [execSync("git diff origin/master -- src/lib/seo-console/rank/qualita.ts src/lib/seo-console/rank/modello.ts", { encoding: "utf8" }).trim() === ""]);
}

// ───────────────────────── 5. tempi (orologio finto) ─────────────────────────
async function tempi() {
  sezione("5. Tempi: timeout 265 s comprensivo della lettura del corpo (orologio FINTO, nessuna attesa reale)");
  prova("timeout 265 s = 260 s documentati + 5", TIMEOUT_CHIAMATA_MS === 265_000);
  prova("una keyword per richiesta al server; gruppi fino a 5 dal browser", MAX_PER_INVIO === 1 && MAX_PER_GRUPPO === 5);
  const env = { SEO_DATAFORSEO_LOGIN: "finto", SEO_DATAFORSEO_PASSWORD: "finto" };
  const k = { keyword: "omnia ai", dispositivo: "desktop" as const, localita: null, profondita: 100 as const };
  const abortErr = () => Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
  const attendi = (ms: number, signal?: AbortSignal | null) =>
    new Promise<void>((res, rej) => {
      const t = setTimeout(res, ms);
      signal?.addEventListener("abort", () => {
        clearTimeout(t);
        rej(abortErr());
      });
    });
  /** fetch finto: intestazioni dopo «intestazioniMs», corpo leggibile dopo altri «corpoMs»; rispetta il segnale di interruzione */
  const lento = (intestazioniMs: number, corpoMs: number, corpo: unknown, conta: { n: number; corpo?: string }) =>
    (async (_u: unknown, init?: RequestInit) => {
      conta.n++;
      conta.corpo = String(init?.body ?? "");
      await attendi(intestazioniMs, init?.signal);
      return { ok: true, status: 200, json: async () => (await attendi(corpoMs, init?.signal), clona(corpo)) } as unknown as Response;
    }) as typeof fetch;
  const scenario = async (nome: string, intestazioniMs: number, corpoMs: number, avanza: number[]) => {
    const conta = { n: 0, corpo: "" as string | undefined };
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const p = interrogaFornitore("dataforseo", k, env, OMNIA, lento(intestazioniMs, corpoMs, FIX_VALIDA, conta));
      for (const ms of avanza) {
        await new Promise((r) => setImmediate(r));
        mock.timers.tick(ms);
      }
      // svuotamento: altri 600 s finti a passi di 30 s, così nessuno scenario resta appeso (un timeout sbagliato produce un esito sbagliato,
      // mai una batteria che si ferma in silenzio)
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setImmediate(r));
        mock.timers.tick(30_000);
      }
      const r = await p;
      return { r, conta, nome };
    } finally {
      mock.timers.reset();
    }
  };
  const a = await scenario("116 s", 116_000, 0, [116_000, 1]);
  prova("risposta valida dopo 116 s simulati → attendibile, una sola chiamata", a.r.tipo === "risposta" && a.r.esito.qualita === "valida_ripristinata" && a.conta.n === 1, a.r);
  prova("il corpo inviato contiene entrambi i parametri", (() => { const b = JSON.parse(a.conta.corpo ?? "[]")[0]; return b.resolve_goto_urls === true && b.resolve_poisoned_results === true; })());
  const b = await scenario("259,9 s", 200_000, 59_900, [200_000, 59_900, 1]);
  prova("risposta valida a 259,9 s (vicino al massimo documentato) → attendibile", b.r.tipo === "risposta" && b.r.esito.qualita === "valida_ripristinata", b.r);
  const c = await scenario("oltre il limite", 270_000, 0, [265_000, 10_000]);
  prova("intestazioni oltre 265 s → «incerta: tempo scaduto», nessun nuovo tentativo", c.r.tipo === "incerta" && c.r.motivo === "tempo scaduto" && c.conta.n === 1, c.r);
  const d = await scenario("corpo lento", 100_000, 170_000, [100_000, 165_000, 10_000]);
  prova("intestazioni a 100 s ma corpo completo a 270 s → il timeout copre la lettura: «incerta»", d.r.tipo === "incerta" && /tempo scaduto durante la lettura/.test(d.r.motivo) && d.conta.n === 1, d.r);
  const rete = leggi("src/lib/seo-console/rank/rete.ts");
  prova("il timer si azzera solo nel finally, dopo la lettura del corpo", rete.indexOf("await r.json()") > 0 && rete.indexOf("clearTimeout(t)") > rete.indexOf("await r.json()"));
  const az = leggi("src/app/site-console/azioni/seo-rank.ts");
  const pag = leggi("src/app/site-console/(app)/seo-geo/concorrenti/rank/page.tsx");
  prova("maxDuration 300 s invariato", /export const maxDuration = 300;/.test(pag));
  prova("margine: 300 − 265 = 35 s per autorizzazione, riserva, validazione, registrazione e chiusura; chiamata solo entro 5 s dall'inizio", 300_000 - TIMEOUT_CHIAMATA_MS === 35_000 && /BUDGET_TEMPO_MS = 300_000 - TIMEOUT_CHIAMATA_MS - 30_000/.test(az) && 300_000 - TIMEOUT_CHIAMATA_MS - 30_000 === 5_000);
  prova("ordine: autorizzazione → riserva → invio → chiamata → validazione/registrazione", (() => {
    const i = ["richiediAdminAzione()", "seo_rank_operazione_riserva", "seo_rank_operazione_invia", "interrogaFornitore(", "seo_rank_operazione_registra"].map((x) => az.indexOf(x, az.indexOf("export async function avviaRilevazioni")));
    return i.every((x) => x > 0) && i.every((x, j) => j === 0 || i[j - 1] < x);
  })());
  prova("una sola chiamata al fornitore nell'azione (nessun nuovo tentativo dopo timeout)", (az.match(/interrogaFornitore\(/g) ?? []).length === 1 && !/retry|riprova automatic/i.test(az));
}

// ───────────────────────── 6. invio a gruppi ─────────────────────────
async function gruppi() {
  sezione("6. Invio a gruppi: sequenziale, arresto, interruzione, chiusura del browser");
  const voci = (n: number): VoceGruppo[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, keyword: `kw${i + 1}`, costoPrevistoUsd: 0.022 }));
  const valida = (v: VoceGruppo, costo = 0.018): RispostaServer => ({ ok: true, messaggio: "ok", rilevazione: { keywordId: v.id, keyword: v.keyword, stato: "completata", qualita: "valida_ripristinata", costoUsd: costo, riservatoUsd: 0.022, continua: true, motivo: "valida" } });
  const conEsito = (v: VoceGruppo, x: Partial<EsitoSingolo>, ok = false): RispostaServer => ({ ok, messaggio: x.motivo ?? "", rilevazione: { keywordId: v.id, keyword: v.keyword, stato: "completata", qualita: null, costoUsd: null, riservatoUsd: 0.022, continua: false, motivo: "", ...x } });
  /** azione del server FINTA: registra l'ordine, misura il parallelismo, risponde con «risposte[i]» */
  const server = (risposte: ((v: VoceGruppo) => RispostaServer | Promise<RispostaServer>)[], durataMs = 5) => {
    const log = { chiamate: [] as number[], attive: 0, maxAttive: 0 };
    const invia = async (v: VoceGruppo) => {
      log.chiamate.push(v.id);
      log.attive++;
      log.maxAttive = Math.max(log.maxAttive, log.attive);
      await new Promise((r) => setTimeout(r, durataMs));
      log.attive--;
      const f = risposte[log.chiamate.length - 1] ?? valida;
      return f(v);
    };
    return { log, invia };
  };
  const stati: StatoGruppo[] = [];
  const opz = (interrotto = () => false, residuoUsd: number | null = null) => ({ interrotto, aggiorna: (s: StatoGruppo) => void stati.push(s), residuoUsd });

  const s5 = server([]);
  stati.length = 0;
  const g5 = await eseguiGruppo(voci(5), s5.invia, opz());
  prova("5 keyword valide: tutte, in ordine, UNA alla volta", s5.log.chiamate.join(",") === "1,2,3,4,5" && s5.log.maxAttive === 1, s5.log);
  prova("stato finale: concluso, 5 completate, 0 da elaborare", g5.fase === "concluso" && g5.completate === 5 && g5.daElaborare === 0);
  prova("costo previsto 0,110 e costo effettivo progressivo 0,090", g5.costoPrevistoUsd === 0.11 && g5.costoEffettivoUsd === 0.09 && !g5.costoIncerto);
  prova("durante l'elaborazione: keyword corrente, completate e da elaborare pubblicate", stati.some((s) => s.corrente?.keyword === "kw3" && s.completate === 2 && s.daElaborare === 3));
  prova("esiti qualitativi per keyword", g5.esiti.length === 5 && g5.esiti.every((x) => x.stato === "completata" && x.qualita === "valida_ripristinata"));

  const casi: [string, (v: VoceGruppo) => RispostaServer][] = [
    ["risposta non attendibile", (v) => conEsito(v, { stato: "non_attendibile", qualita: "degradata", costoUsd: 0.022, motivo: "96 redirect non risolti" }, true)],
    ["errore del fornitore", (v) => conEsito(v, { stato: "fallita", qualita: "errore", costoUsd: 0, motivo: "errore" }, true)],
    ["esito economico incerto", (v) => conEsito(v, { stato: "incerta", motivo: "esito economico incerto" })],
    ["timeout", (v) => conEsito(v, { stato: "incerta", motivo: "esito economico incerto (tempo scaduto)" })],
    ["anomalia di costo", (v) => conEsito(v, { stato: "completata", qualita: "valida", costoUsd: 0.03, motivo: "anomalia di costo" })],
    ["budget insufficiente (tetto)", (v) => conEsito(v, { stato: "non_avviata", costoUsd: 0, motivo: "tetto mensile raggiunto" })],
    ["blocco di 20 ore / doppione", (v) => conEsito(v, { stato: "non_avviata", costoUsd: 0, motivo: "keyword già rilevata nelle ultime 20 ore" })],
    ["autorizzazione persa", () => ({ ok: false, messaggio: "Non autorizzato." })],
    ["risposta valida ma ok = false", (v) => ({ ...valida(v), ok: false })],
  ];
  for (const [nome, f] of casi) {
    const s = server([valida, f]);
    const g = await eseguiGruppo(voci(5), s.invia, opz());
    prova(`arresto alla seconda keyword per «${nome}»: la terza non parte`, s.log.chiamate.join(",") === "1,2" && g.fase === "fermato" && g.daElaborare === 3 && !!g.motivoArresto, { c: s.log.chiamate, f: g.fase });
  }
  const sx = server([valida, () => Promise.reject(new TypeError("Failed to fetch"))]);
  const gx = await eseguiGruppo(voci(5), sx.invia, opz());
  prova("risposta del server non ricevuta → gruppo fermato, costo segnato come da riconciliare, nessun nuovo tentativo", sx.log.chiamate.join(",") === "1,2" && gx.fase === "fermato" && gx.costoIncerto);
  const si = server([valida, (v) => conEsito(v, { stato: "incerta", motivo: "esito economico incerto" })]);
  const gi = await eseguiGruppo(voci(3), si.invia, opz());
  prova("operazione incerta: costo effettivo NON inventato (resta la riserva, marcato da riconciliare)", gi.costoEffettivoUsd === 0.018 && gi.costoIncerto && gi.esiti[1].costoUsd === null);

  // interruzione volontaria durante la seconda keyword: la seconda termina, la terza non parte
  let fermati = false;
  const sint = server([valida, (v) => ((fermati = true), valida(v))]);
  const gint = await eseguiGruppo(voci(5), sint.invia, opz(() => fermati));
  prova("interruzione: la keyword già inviata si conclude, le successive non partono", sint.log.chiamate.join(",") === "1,2" && gint.fase === "interrotto" && gint.completate === 2 && gint.daElaborare === 3, { c: sint.log.chiamate, f: gint.fase });

  // limiti di partenza: nessuna chiamata
  for (const [nome, v, residuo] of [
    ["6 keyword (oltre il massimo di 5)", voci(6), null],
    ["nessuna keyword", voci(0), null],
    ["keyword ripetute", [...voci(2), voci(1)[0]], null],
    ["costo previsto 0,066 oltre il residuo 0,05", voci(3), 0.05],
  ] as [string, VoceGruppo[], number | null][]) {
    const s = server([]);
    const g = await eseguiGruppo(v, s.invia, opz(() => false, residuo));
    prova(`partenza rifiutata (${nome}): nessuna chiamata`, s.log.chiamate.length === 0 && g.fase === "fermato", g.motivoArresto);
  }
  prova("residuo sufficiente (0,066 ≤ 0,07) ammesso", controllaGruppo(voci(3), 0.07) === null);

  // chiusura del browser: il gruppo vive solo nella pagina; se la pagina sparisce durante la chiamata, nessun'altra keyword parte
  let sblocca: (r: RispostaServer) => void = () => {};
  const sb = server([valida, () => new Promise<RispostaServer>((r) => (sblocca = r))]);
  void eseguiGruppo(voci(5), sb.invia, opz());
  await new Promise((r) => setTimeout(r, 50));
  prova("pagina chiusa durante la seconda keyword: nessuna terza chiamata", sb.log.chiamate.join(",") === "1,2");
  void sblocca;
  const comp = leggi("src/app/site-console/_componenti/seo-geo/rilevazione-gruppo.tsx");
  const gr = leggi("src/lib/seo-console/rank/gruppo.ts");
  prova("nessuno stato persistente nel browser (localStorage, sessionStorage, IndexedDB, cookie)", !/localStorage|sessionStorage|indexedDB|document\.cookie/.test(comp + gr));
  prova("nessun avvio automatico al caricamento né timer ricorrenti", !/setInterval|useEffect\([^)]*avvia|eseguiGruppo\([^)]*\)\s*;?\s*\}\s*,\s*\[\]/.test(comp) && (comp.match(/eseguiGruppo\(/g) ?? []).length === 1 && /onSubmit=\{avvia\}/.test(comp));
  prova("avviso prima di chiudere la pagina durante l'elaborazione", /beforeunload/.test(comp));
  prova("nessuna chiamata parallela: Promise.all assente, await su ogni keyword", !/Promise\.all|Promise\.allSettled/.test(gr) && /r = await invia\(v\)/.test(gr));
  prova("il server rileva una sola keyword per richiesta (nessuna prosecuzione lato server)", MAX_PER_INVIO === 1);
  const az = leggi("src/app/site-console/azioni/seo-rank.ts");
  prova("il server autorizza la prosecuzione SOLO per rilevazioni attendibili senza anomalie", /continua: stato === "completata"/.test(az) && /if \(ultimo && interrotto\) ultimo = \{ \.\.\.ultimo, continua: false \}/.test(az));
  prova("operazioni incerte: riserva mantenuta (seo_rank_operazione_incerta, nessun annullamento)", (az.match(/seo_rank_operazione_incerta/g) ?? []).length >= 3 && !/operazione_annulla/.test(az));
}

// ───────────────────────── 7. migrazione 0152 e vincoli ─────────────────────────
function vincoli() {
  sezione("7. 0152 invariata, nessuna migrazione, nessun cron, nessuna pagina pubblica");
  const m = leggi("supabase/migrations/0152_seo_rank_affidabilita.sql");
  prova("0152: blocco di 20 ore sulle rilevazioni non invalidate", /interval '20 hours'/.test(m) && /keyword già rilevata nelle ultime 20 ore/.test(m));
  prova("0152: riserva atomica con lucchetto e tetto", /pg_advisory_xact_lock|for update/i.test(m) && /tetto/i.test(m));
  // 17/12: la 0155 della Gestione Demo è ammessa per nome (scripts/perimetro-gestione-demo.ts)
  provaRispettoAMaster("nessuna migrazione nuova o modificata", () => { const d = execSync("git diff origin/master --name-only -- supabase", { encoding: "utf8" }).trim().split("\n").filter((f) => f && !dellaGestioneDemo(f) && !dellaFactory(f)).join("\n"); return [d === "", d]; });
  provaRispettoAMaster("file modificati solo nel perimetro del Rank Tracker", () => {
    const d = execSync("git diff origin/master --name-only", { encoding: "utf8" }).split("\n").filter(Boolean);
    const ammessi = [/^src\/lib\/seo-console\/rank\/(fornitori|rete|gruppo)\.ts$/, /^src\/app\/site-console\/azioni\/seo-rank\.ts$/, /^src\/app\/site-console\/_componenti\/seo-geo\/rilevazione-gruppo\.tsx$/, /^src\/app\/site-console\/\(app\)\/seo-geo\/concorrenti\/rank\/page\.tsx$/, /^scripts\/verifica-seo-autserp-(bis|quater-bis)\.ts$/, /^scripts\/fixture\/autserp-quater-serp-valida-2026-12-10\.json$/, /^package\.json$/];
    const fuori = d.filter((f) => !ammessi.some((r) => r.test(f)));
    // la release QUATER BIS è in origin/master (091ba86): il perimetro torna a valere solo per un ramo che tocca i file del Rank Tracker
    if (!d.some((f) => ammessi.slice(0, 4).some((r) => r.test(f)))) return [true];
    return [fuori.length === 0, fuori];
  });
  provaRispettoAMaster("package.json: solo la batteria nuova nel Livello 1", () => {
    const righe = execSync("git diff origin/master -U0 -- package.json", { encoding: "utf8" }).split("\n").filter((l) => /^[+-][^+-]/.test(l));
    const toccaRank = execSync("git diff origin/master --name-only -- src/lib/seo-console/rank src/app/site-console/azioni/seo-rank.ts", { encoding: "utf8" }).trim() !== "";
    if (!toccaRank) return [true]; // release già in origin/master: un ramo successivo può aggiungere la propria batteria
    return [righe.length === 0 || (righe.length === 2 && righe[1].replace("&& tsx scripts/verifica-seo-autserp-quater-bis.ts ", "") === righe[0].replace(/^-/, "+")), righe.map((r) => r.slice(0, 80))];
  });
  prova("vercel.json: nessun cron SEO o Rank Tracker (salvo i lotti di EDITORIAL FACTORY, 20/12)", !/seo|rank/i.test(JSON.stringify(JSON.parse(leggi("vercel.json")).crons ?? []).replace(/\/api\/cron\/seo-lotti/g, "")));
  prova("Rank Tracker spento per configurazione predefinita", /CONFIG_RANK_PREDEFINITA: ConfigRank = \{ fornitore: null, attivo: false/.test(leggi("src/lib/seo-console/rank/fornitori.ts")));
}

// guardia: se una promessa resta appesa il processo si svuota senza arrivare in fondo → deve FALLIRE, mai uscire con 0 in silenzio
let conclusa = false;
process.on("beforeExit", () => {
  if (conclusa) return;
  console.log("\nverifica-seo-autserp-quater-bis: INTERROTTA prima della fine (promessa appesa): FALLITA");
  process.exit(1);
});

async function main() {
  payload();
  preventivo();
  fixtureReale();
  degradate();
  await tempi();
  await gruppi();
  vincoli();
  conclusa = true;
  console.log(`\nverifica-seo-autserp-quater-bis: ${ok} superate, ${errori.length} fallite`);
  if (saltatiSuVercel) console.log(`AVVISO: ${saltatiSuVercel} controlli rispetto a origin/master SALTATI (build di Vercel, VERCEL=1, senza origin/master nel clone). Fuori da Vercel sono obbligatori e vanno eseguiti prima del push.`);
  for (const e of errori) console.log(`  ✗ ${e}`);
  process.exit(errori.length ? 1 : 0);
}
main();
