// Verifica di AUT-SERP BIS (affidabilità del Rank Tracker, poisoned SERP). Nessuna chiamata a pagamento, nessun database, nessuna rete:
// le chiamate al fornitore passano da un fetch FINTO. Fixture: la risposta REALE degradata di DataForSEO per «omnia ai» del 09/12/2026
// (scripts/fixture/autserp-bis-serp-degradata-2026-12-09.json, ripulita dai token; il contenitore del task è RICOSTRUITO e dichiarato
// tale nella fixture). Le garanzie del database (riserva atomica, doppioni, tetto, invalidazione) sono provate sul TESTO della
// migrazione 0152, che non è applicata: la prova su un Postgres isolato è nel piano di rilascio (report 72).
// Uso: npx tsx scripts/verifica-seo-autserp-bis.ts → 0 se non ci sono errori.
import fs from "node:fs";
import { execSync } from "node:child_process";
import { ATTESO_ITALIA, hostBreadcrumb, qualitaDaRisultatiSalvati, reindirizzamentoNonRisolto, sanitizzaCheckUrl, valutaRispostaDataForSeo, type AttesoSerp } from "../src/lib/seo-console/rank/qualita";
import { attendibile, avviso, motivoNonAttendibile, posizioneDi, posizionePagina, quadroCompetitivo, testoPosizione, ultimeDi, variazione, type KeywordMonitorata, type Rilevazione } from "../src/lib/seo-console/rank/modello";
import { costoStimato, FORNITORI, richiestaDataForSeo } from "../src/lib/seo-console/rank/fornitori";
import { interrogaFornitore, MAX_PER_INVIO, TIMEOUT_CHIAMATA_MS } from "../src/lib/seo-console/rank/rete";
import { rankDaRilevazioni, rilevaOpportunita, type IngressoCrescita } from "../src/lib/seo-console/crescita";
import { chiaveUrlEquivalente, selezionaRappresentative } from "../src/lib/seo-console/concorrenti/url-equivalenti";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
// Release 10/12: nella build di Vercel il clone non ha origin/master (deploy a044e80 fallito qui). I controlli rispetto a master
// restano OBBLIGATORI fuori da Vercel (manca origin/master = errore); su Vercel si saltano dichiarandolo, come in verifica-seo-console.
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
const leggi = (f: string) => fs.readFileSync(f, "utf8");
const sezione = (t: string) => console.log(`--- ${t}`);

const FIX = JSON.parse(leggi("scripts/fixture/autserp-bis-serp-degradata-2026-12-09.json"));
const ATTESO: AttesoSerp = { keyword: "omnia ai", profondita: 100, dispositivo: "desktop", ...ATTESO_ITALIA };
const OMNIA = ["omnia-ai.it"];

// ───── risposte sintetiche (dichiarate tali) ─────
type El = { type: string; rank_group?: number; domain?: string; url?: string; title?: string; checks?: string[] | null; breadcrumb?: string };
const org = (n: number, dominio: string, percorso = "/", extra: Partial<El> = {}): El => ({ type: "organic", rank_group: n, domain: dominio, url: `https://${dominio}${percorso}`, title: `t${n}`, ...extra });
function risposta(items: El[], cambi: Record<string, unknown> = {}, task: Record<string, unknown> = {}) {
  return { tasks: [{ id: "12091999-0000-0000-0000-000000000001", status_code: 20000, status_message: "Ok.", cost: 0.022, data: { device: "desktop", keyword: "omnia ai", depth: 100 }, ...task, result: [{ keyword: "omnia ai", se_domain: "google.it", location_code: 2380, language_code: "it", check_url: "https://www.google.it/search?q=omnia+ai&hl=it&gl=IT&ie=UTF-8&uule=w+CAIQ&sxsrf=SEGRETO&ved=XYZ", datetime: "2026-12-10 08:00:00 +00:00", pages_count: 10, items_count: items.length, items, ...cambi }] }] };
}
const sane = (n = 30): El[] => Array.from({ length: n }, (_, i) => org(i + 1, i === 6 ? "omnia-ai.it" : `sito${i + 1}.it`, i === 6 ? "/software-gare-appalto" : "/"));
const ril = (e: ReturnType<typeof valutaRispostaDataForSeo>, cambi: Partial<Rilevazione> = {}): Rilevazione => {
  const stato = e.qualita === "valida" || e.qualita === "valida_ripristinata" ? "completata" : e.qualita === "errore" ? "fallita" : "non_attendibile";
  return { id: crypto.randomUUID(), keywordId: 1, fornitore: "dataforseo", stato, profonditaRichiesta: 100, profonditaLetta: e.profonditaLetta, costoUsd: e.costoUsd, errore: e.errore, rilevataIl: "2026-12-10T08:00:00Z", risultati: e.risultati, qualita: e.qualita, motivi: e.motivi, meta: e.meta, invalidataIl: null, ...cambi };
};

// ───────────────────────── 1. preventivo corretto ─────────────────────────
function preventivo() {
  sezione("1. Preventivo (Live + resolve_poisoned_results = +1 pagina fissa)");
  prova("profondità 10 = 0,004 USD", costoStimato("dataforseo", 10) === 0.004);
  prova("profondità 20 = 0,006 USD", costoStimato("dataforseo", 20) === 0.006);
  prova("profondità 50 = 0,012 USD", costoStimato("dataforseo", 50) === 0.012);
  prova("profondità 100 = 0,022 USD", costoStimato("dataforseo", 100) === 0.022);
  prova("35 keyword a profondità 100 = 0,770 USD", Math.round(35 * costoStimato("dataforseo", 100) * 1000) / 1000 === 0.77);
  prova("primo collaudo (3 keyword) = 0,066 USD", Math.round(3 * costoStimato("dataforseo", 100) * 1000) / 1000 === 0.066);
  prova("le altre 32 = 0,704 USD; totale 0,770 entro il tetto mensile di 2 USD", Math.round(32 * 0.022 * 1000) / 1000 === 0.704 && 0.066 + 0.704 <= 2);
  prova("simulato = 0", costoStimato("simulato", 100) === 0);
  const s = FORNITORI.find((f) => f.id === "dataforseo")!;
  prova("listino: 0,002 per pagina + 1 pagina aggiuntiva", s.prezzoPaginaUsd === 0.002 && s.pagineAggiuntive === 1 && /0,022/.test(s.nota));
  const sql = leggi("supabase/migrations/0152_seo_rank_affidabilita.sql");
  prova("0152: la riserva non scende mai sotto (pagine + 1) × 0,002", /greatest\(costo, \(ceil\(k\.profondita \/ 10\.0\) \+ 1\) \* 0\.002\)/.test(sql));
  const pag = leggi("src/app/site-console/(app)/seo-geo/concorrenti/rank/page.tsx");
  prova("pagina: nessun vecchio importo «0,02 per profondità 100» né «max 20»", !/costoPer100Usd|max 20\)/.test(pag) && /resolve_poisoned_results compreso/.test(pag));
}

// ───────────────────────── 2. S1: richiesta ─────────────────────────
function richiesta() {
  sezione("2. S1: resolve_poisoned_results esplicito, nessun'altra opzione a pagamento");
  const r = richiestaDataForSeo({ keyword: "omnia ai", dispositivo: "desktop", localita: null, profondita: 100 })[0] as Record<string, unknown>;
  prova("resolve_poisoned_results: true inviato esplicitamente", r.resolve_poisoned_results === true);
  prova("nessun udm, url, search_param, calculate_rectangles, load_async_ai_overview, people_also_ask_click_depth", !["udm", "url", "search_param", "calculate_rectangles", "load_async_ai_overview", "people_also_ask_click_depth", "expand_ai_overview"].some((k) => k in r), Object.keys(r));
  prova("parametri invariati: google.it, it, Italy, desktop, 100", r.se_domain === "google.it" && r.language_code === "it" && r.location_name === "Italy" && r.device === "desktop" && r.depth === 100);
  prova("nessun parametro udm inviato dal modulo rank (citato solo nei commenti)", !/udm\s*:|["']udm["']|[?&]udm=/.test(leggi("src/lib/seo-console/rank/fornitori.ts") + leggi("src/lib/seo-console/rank/rete.ts")));
}

// ───────────────────────── 3. S2/S3: attendibilità ─────────────────────────
function attendibilita() {
  sezione("3. S2/S3: controllo di attendibilità");
  // a) risposta REALE degradata del 09/12/2026
  const e = valutaRispostaDataForSeo(FIX, ATTESO);
  prova("SERP reale del 09/12: DEGRADATA", e.qualita === "degradata", { q: e.qualita, m: e.motivi });
  prova("SERP reale: 49 reindirizzamenti google.it non risolti contati", e.meta.redirectNonRisolti === 49 && e.motivi.some((m) => /49 risultati organici con reindirizzamento/.test(m)), e.motivi);
  prova("SERP reale: stessa app Play Store ripetuta in più lingue rilevata", e.motivi.some((m) => /stessa pagina ripetuta in più lingue/.test(m) && /play\.google\.com/.test(m)), e.motivi);
  prova("SERP reale: task, costo, località, lingua tracciati", e.meta.taskId === "12091457-3447-0139-0000-9c1094cc3718" && e.costoUsd === 0.018 && e.meta.locationCode === 2380 && e.meta.languageCode === "it" && e.meta.organiciRestituiti === 84);
  prova("SERP reale: nessun URL archiviato con token di reindirizzamento", e.risultati.every((x) => !/[?&](url|q|sxsrf|ved|gsessionid)=/.test(x.url) || !reindirizzamentoNonRisolto(x.url)));
  prova("SERP reale: campioni diagnostici solo host (breadcrumb), max 8", e.meta.campioni.length <= 8 && e.meta.campioni.length > 0);
  const r = ril(e);
  const p = posizioneDi(r, OMNIA);
  prova("degradata → «non attendibile», MAI «non rilevato»", p.stato === "non_attendibile" && testoPosizione(p) === "Rilevazione non attendibile", p);
  prova("degradata → posizione della pagina non attendibile", posizionePagina(r, OMNIA, "/").stato === "non_attendibile");
  prova("degradata → non attendibile anche se OMNIA comparisse (nessuna posizione ricostruita)", posizioneDi({ ...r, risultati: [...r.risultati, { tipo: "organico", posizione: 85, dominio: "omnia-ai.it", url: "https://omnia-ai.it/", titolo: null }] }, OMNIA).stato === "non_attendibile");

  // b) valida
  const v = valutaRispostaDataForSeo(risposta(sane()), ATTESO);
  prova("risposta sana → valida", v.qualita === "valida" && v.motivi.length === 0, v.motivi);
  prova("valida: OMNIA in posizione 7", posizioneDi(ril(v), OMNIA).stato === "rilevato" && (posizioneDi(ril(v), OMNIA) as { posizione: number }).posizione === 7);
  prova("check_url ripulito: niente sxsrf/ved, restano q/hl/gl/uule/ie", v.meta.checkUrl === "https://www.google.it/search?q=omnia+ai&hl=it&gl=IT&ie=UTF-8&uule=w+CAIQ", v.meta.checkUrl);
  prova("sanitizzaCheckUrl rifiuta URL non validi", sanitizzaCheckUrl("non un url") === null && sanitizzaCheckUrl(null) === null);
  prova("meta senza credenziali né header", !/authorization|basic |password|login/i.test(JSON.stringify(v.meta)));

  // c) from_web → valida con ripristinati; l'assenza di from_web non prova nulla
  const items = sane();
  items[2] = { ...items[2], checks: ["from_web"] };
  items[4] = { ...items[4], checks: ["from_web", "is_video"] };
  const w = valutaRispostaDataForSeo(risposta(items), ATTESO);
  prova("from_web → valida con risultati ripristinati (2)", w.qualita === "valida_ripristinata" && w.meta.ripristinati === 2 && w.risultati.filter((x) => x.ripristinato).length === 2, w);
  prova("ripristinata = attendibile", attendibile(ril(w)));
  prova("assenza di from_web su SERP sana: valida (non degradata)", v.qualita === "valida" && v.meta.ripristinati === 0);

  // d) ancora degradata nonostante resolve_poisoned_results (un solo reindirizzamento basta)
  const d1 = sane();
  d1[3] = { type: "organic", rank_group: 4, domain: "google.it", url: "https://google.it/goto?url=CAESXgTOKEN&sxsrf=X", title: "x", breadcrumb: "https://www.fareappalti.it › news" };
  const d = valutaRispostaDataForSeo(risposta(d1), ATTESO);
  prova("un reindirizzamento google.it/goto → degradata", d.qualita === "degradata" && d.meta.redirectNonRisolti === 1, d.motivi);
  prova("reindirizzamento archiviato senza token", d.risultati.find((x) => x.posizione === 4)?.url === "https://google.it/goto");
  prova("breadcrumb solo diagnostico (host)", hostBreadcrumb("https://www.fareappalti.it › news") === "fareappalti.it" && d.meta.campioni[0]?.breadcrumb === "fareappalti.it" && d.risultati.find((x) => x.posizione === 4)?.dominio !== "fareappalti.it");
  prova("/url? di google.com → reindirizzamento", reindirizzamentoNonRisolto("https://www.google.com/url?q=https://x.it"));
  prova("play.google.com e chromewebstore.google.com NON sono reindirizzamenti", !reindirizzamentoNonRisolto("https://play.google.com/store/apps/details?id=x", "play.google.com") && !reindirizzamentoNonRisolto("https://chromewebstore.google.com/detail/x", "chromewebstore.google.com"));

  // e) dominio incoerente con l'URL
  const i1 = sane();
  i1[5] = { ...i1[5], domain: "altro.it" };
  prova("dominio dichiarato ≠ host dell'URL → degradata", valutaRispostaDataForSeo(risposta(i1), ATTESO).qualita === "degradata");
  // f) duplicati e rank incoerenti
  const u1 = sane();
  u1[8] = { ...u1[8], url: u1[1].url, domain: u1[1].domain };
  prova("stesso URL due volte → degradata", valutaRispostaDataForSeo(risposta(u1), ATTESO).motivi.some((m) => /stesso URL/.test(m)));
  const r1 = sane();
  r1[9] = { ...r1[9], rank_group: 9 };
  prova("posizione duplicata → degradata", valutaRispostaDataForSeo(risposta(r1), ATTESO).motivi.some((m) => /duplicate/.test(m)));
  const r2 = sane().filter((x) => x.rank_group !== 5);
  prova("buco nelle posizioni → degradata", valutaRispostaDataForSeo(risposta(r2), ATTESO).motivi.some((m) => /non consecutive/.test(m)));
  const lingue = sane();
  for (const [i, hl] of ["vi", "mr", "bn"].entries()) lingue[10 + i] = org(11 + i, "app.example", `/store?id=x&hl=${hl}`);
  prova("stessa pagina in 3 lingue → degradata", valutaRispostaDataForSeo(risposta(lingue), ATTESO).motivi.some((m) => /più lingue/.test(m)));

  // g) parametri della risposta diversi dalla richiesta
  prova("località diversa → degradata", valutaRispostaDataForSeo(risposta(sane(), { location_code: 2840 }), ATTESO).motivi.some((m) => /località/.test(m)));
  prova("lingua diversa → degradata", valutaRispostaDataForSeo(risposta(sane(), { language_code: "en" }), ATTESO).motivi.some((m) => /lingua/.test(m)));
  prova("motore diverso → degradata", valutaRispostaDataForSeo(risposta(sane(), { se_domain: "google.com" }), ATTESO).qualita === "degradata");
  prova("keyword diversa → degradata", valutaRispostaDataForSeo(risposta(sane(), { keyword: "omnia" }), ATTESO).qualita === "degradata");
  prova("keyword uguale a meno di maiuscole/spazi → valida", valutaRispostaDataForSeo(risposta(sane(), { keyword: "  Omnia   AI " }), ATTESO).qualita === "valida");
  prova("dispositivo diverso → degradata", valutaRispostaDataForSeo(risposta(sane(), {}, { data: { device: "mobile" } }), ATTESO).qualita === "degradata");

  // h) parziali, errori, nessun risultato
  prova("risposta senza datetime/check_url → parziale", valutaRispostaDataForSeo(risposta(sane(), { datetime: undefined, check_url: undefined }), ATTESO).qualita === "parziale");
  prova("items assenti → parziale", valutaRispostaDataForSeo(risposta([], { items: null }), ATTESO).qualita === "parziale");
  prova("nessun organico → parziale (non «non rilevato»)", (() => {
    const z = valutaRispostaDataForSeo(risposta([{ type: "ai_overview", rank_group: 1 }]), ATTESO);
    return z.qualita === "parziale" && posizioneDi(ril(z), OMNIA).stato === "non_attendibile";
  })());
  prova("organico senza URL → parziale", valutaRispostaDataForSeo(risposta([...sane(5), { type: "organic", rank_group: 6 }]), ATTESO).qualita === "parziale");
  prova("result vuoto → parziale", valutaRispostaDataForSeo({ tasks: [{ status_code: 20000, cost: 0, result: [] }] }, ATTESO).qualita === "parziale");
  const er = valutaRispostaDataForSeo({ tasks: [{ status_code: 40501, status_message: "Invalid Field: 'udm'", cost: 0 }] }, ATTESO);
  prova("errore API → errore tecnico, costo 0", er.qualita === "errore" && er.errore === "Invalid Field: 'udm'" && er.costoUsd === 0);
  prova("errore tecnico → «Rilevazione non riuscita»", testoPosizione(posizioneDi(ril(er), OMNIA)) === "Rilevazione non riuscita");
  prova("risposta senza task → errore", valutaRispostaDataForSeo({}, ATTESO).qualita === "errore");

  // i) organici ≠ annunci ≠ AI Overview
  const misti = valutaRispostaDataForSeo(risposta([{ type: "paid", rank_group: 1, domain: "omnia-ai.it", url: "https://omnia-ai.it/" }, { type: "ai_overview", rank_group: 1 }, ...sane(10).map((x) => (x.domain === "omnia-ai.it" ? org(x.rank_group!, "sitox.it") : x))]), ATTESO);
  const pm = posizioneDi(ril(misti), OMNIA);
  prova("annuncio di OMNIA: non è una posizione organica", misti.qualita === "valida" && pm.stato === "non_rilevato" && pm.annuncio === true, pm);

  // l) dominio o pagina davvero assenti in una rilevazione valida
  const ass = valutaRispostaDataForSeo(risposta(sane().map((x) => (x.domain === "omnia-ai.it" ? org(x.rank_group!, "sitoz.it") : x))), ATTESO);
  prova("dominio assente in rilevazione valida → «Non rilevato nei primi 30 risultati»", testoPosizione(posizioneDi(ril(ass), OMNIA)) === "Non rilevato nei primi 30 risultati");
  prova("pagina obiettivo assente (dominio presente con altra pagina) → non rilevata", posizionePagina(ril(v), OMNIA, "/offerta-tecnica").stato === "non_rilevato" && posizionePagina(ril(v), OMNIA, "/software-gare-appalto").stato === "rilevato");
}

// ───────────────────────── 4. invalidazione storica ed esclusione da metriche e Growth Engine ─────────────────────────
function storico() {
  sezione("4. Rilevazione storica di «omnia ai» (09/12/2026 15:57): invalidazione ed esclusioni");
  const e = valutaRispostaDataForSeo(FIX, ATTESO);
  // riga com'è oggi in produzione: registrata prima di AUT-SERP BIS, stato «completata», qualità assente
  const storica: Rilevazione = { id: "00000000-0000-4000-8000-000000000071", keywordId: 1, fornitore: "dataforseo", stato: "completata", profonditaRichiesta: 100, profonditaLetta: 84, costoUsd: 0.018, errore: null, rilevataIl: "2026-12-09T14:57:49Z", risultati: e.risultati.map((x) => ({ tipo: x.tipo, posizione: x.posizione, dominio: x.dominio, url: x.url, titolo: x.titolo })), qualita: null, motivi: [], meta: null, invalidataIl: null };
  // i domini salvati nel 0149 per i reindirizzamenti erano «google.it»: la riga storica li conserva così
  storica.risultati = storica.risultati.map((x) => (reindirizzamentoNonRisolto(x.url) ? { ...x, dominio: "google.it" } : x));
  prova("riga storica (qualità assente): ricavata DEGRADATA dai risultati salvati", qualitaDaRisultatiSalvati(storica.risultati).qualita === "degradata");
  prova("riga storica: non attendibile ANCHE PRIMA dell'invalidazione formale", !attendibile(storica) && posizioneDi(storica, OMNIA).stato === "non_attendibile");
  const invalidata = { ...storica, invalidataIl: "2026-12-10T09:00:00Z", invalidataDa: "amministratore x", motivoInvalidazione: "SERP avvelenata del 09/12/2026 (report 71): reindirizzamenti google.it/goto" };
  prova("invalidata: motivo tracciato; costo, data, risultati e id invariati", motivoNonAttendibile(invalidata)?.startsWith("invalidata: SERP avvelenata") && invalidata.costoUsd === 0.018 && invalidata.rilevataIl === storica.rilevataIl && invalidata.risultati.length === storica.risultati.length);
  // esclusione: posizione corrente, variazioni, avvisi
  const kw: KeywordMonitorata = { id: 1, keyword: "omnia ai", paese: "IT", lingua: "it", dispositivo: "desktop", localita: null, profondita: 100, priorita: "P1", origine: "commerciali", frequenza: "manuale", attiva: true, revisione: 1 };
  const valida = ril(valutaRispostaDataForSeo(risposta(sane()), ATTESO), { rilevataIl: "2026-12-08T08:00:00Z" });
  const u = ultimeDi([invalidata, valida]);
  prova("posizione corrente: l'ultima ATTENDIBILE (non la storica)", u.ultima?.id === valida.id && u.ultimoTentativo?.id === invalidata.id && u.precedente === null);
  const vari = variazione(posizioneDi(valida, OMNIA), posizioneDi(invalidata, OMNIA));
  prova("variazione verso una non attendibile: non confrontabile", vari.tipo === "non_confrontabile");
  prova("nessun avviso «uscito dai risultati» da una SERP degradata", avviso(posizioneDi(valida, OMNIA), posizioneDi(invalidata, OMNIA)) === null && avviso(posizioneDi(valida, OMNIA), posizioneDi(storica, OMNIA)) === null);
  // Top 3/10/20/50/100 e visibilità non di marchio
  const q = quadroCompetitivo([kw, { ...kw, id: 2, keyword: "software gare appalto" }], [invalidata, { ...storica, keywordId: 2 }], [{ nome: "OMNIA AI", domini: OMNIA }]);
  prova("Top N: rilevazioni non attendibili escluse (0 misurate, 2 senza dato)", q.keywordMisurate === 0 && q.keywordSenzaDatoAttendibile === 2 && q.righe[0].nonRilevate === 0 && q.righe[0].fasce[100] === 0, q);
  const q2 = quadroCompetitivo([kw], [invalidata, valida], [{ nome: "OMNIA AI", domini: OMNIA }]);
  prova("Top N: usa l'ultima attendibile (OMNIA 7 → Top 10, non Top 3)", q2.righe[0].fasce[10] === 1 && q2.righe[0].fasce[3] === 0);
  const q3 = quadroCompetitivo([kw], [valida], [{ nome: "OMNIA AI", domini: OMNIA }], (k) => k === "omnia ai");
  prova("visibilità NON di marchio: la keyword di marchio è esclusa", q3.keywordMisurate === 0);
  // Growth Engine livello 1: nessun «calo», nessun «assente» da SERP degradata
  const rk = rankDaRilevazioni([kw], [storica, invalidata], OMNIA);
  prova("Growth Engine L1: rankDaRilevazioni esclude storica e invalidata", rk.length === 0, rk);
  const precedenteBuona = ril(valutaRispostaDataForSeo(risposta(sane()), ATTESO), { rilevataIl: "2026-12-01T08:00:00Z" });
  const rk2 = rankDaRilevazioni([kw], [precedenteBuona, valida, storica], OMNIA);
  const ingresso = (rank: ReturnType<typeof rankDaRilevazioni>): IngressoCrescita => ({ oggi: "2026-12-10", esistenti: [], pagine: [], rank, keyword: [], vociPerPagina: [], geo: [], categorieMagazine: {} });
  const opp = rilevaOpportunita(ingresso(rk2));
  prova("una SERP degradata non genera MAI un «calo» né un «assente»", !opp.some((o) => /^rank:(calo|assente):/.test(o.chiave)) && rk2[0]?.posizione === 7 && rk2[0]?.precedente === 7, { rk2, chiavi: opp.map((o) => o.chiave) });
  // senza i controlli, la storica avrebbe prodotto «assente» (P1, non rilevato): controprova
  const senzaControlli = rilevaOpportunita(ingresso([{ keyword: "omnia ai", priorita: "P1", posizione: null, profondita: 84, precedente: null, url: null, data: "2026-12-09" }]));
  prova("controprova: la stessa riga trattata come «non rilevato» avrebbe generato rank:assente", senzaControlli.some((o) => o.chiave === "rank:assente:omnia-ai"));
  // baseline competitiva e livello 2: unica porta d'ingresso attendibile()
  const crescita = leggi("src/lib/seo-console/crescita.ts");
  prova("Growth Engine: rankDaRilevazioni filtra con attendibile()", /r\.fornitore !== "simulato" && attendibile\(r\)/.test(crescita));
  const azioni = leggi("src/app/site-console/azioni/seo-rank.ts");
  prova("scoperta concorrenti dalla SERP solo da rilevazioni attendibili e non invalidate", /\.eq\("stato", "completata"\)\.is\("invalidata_il", null\)/.test(azioni) && /\.filter\(\(r\) => attendibile\(/.test(azioni));
  const strategia = leggi("src/lib/seo-console/strategia.ts");
  prova("livello 2: nessun uso diretto delle rilevazioni rank (solo opportunità del livello 1)", !/seo_rank_rilevazioni|leggiRank/.test(strategia));
}

// ───────────────────────── 5. S4: tracciabilità e migrazione 0152 ─────────────────────────
function migrazione() {
  sezione("5. S4/S5/S7: migrazione 0152 (non applicata) e protezioni server-side");
  const sql = leggi("supabase/migrations/0152_seo_rank_affidabilita.sql");
  const corpo = (f: string) => sql.slice(sql.indexOf(`function public.${f}(`), sql.indexOf("end $$;", sql.indexOf(`function public.${f}(`)));
  prova("0152: nessuna modifica a 0149/0150 (solo alter/add/create)", !/drop table|delete from|truncate|update public\.seo_rank_rilevazioni set (?!invalidata_il)/i.test(sql));
  prova("0152: stato «non_attendibile» e qualità vincolata allo stato", /'completata', 'fallita', 'non_attendibile'/.test(sql) && /stato = 'non_attendibile' and qualita in \('degradata', 'parziale'\)/.test(sql));
  prova("0152: meta limitata (≤6144 byte), motivi ≤10, task id con formato", /pg_column_size\(meta\) <= 6144/.test(sql) && /cardinality\(motivi\) <= 10/.test(sql) && /\^\[A-Za-z0-9-\]\{8,80\}\$/.test(sql));
  prova("0152: invalidazione con chi/quando/perché, mai annullabile, costo non toccato", /invalidata_il is not null and invalidata_da is not null and char_length\(motivo_invalidazione\) between 10 and 300/.test(sql) && /where id = p_id and invalidata_il is null/.test(corpo("seo_rank_rilevazione_invalida")) && !/costo_usd/.test(corpo("seo_rank_rilevazione_invalida")));
  prova("0152: azioni sensibili solo da una PERSONA (seo_richiedi_umano)", ["seo_rank_operazione_riserva", "seo_rank_operazione_registra", "seo_rank_operazione_riconcilia", "seo_rank_rilevazione_invalida", "seo_rank_operazione_incerta", "seo_rank_operazione_invia"].every((f) => /perform public\.seo_richiedi_umano\(\)/.test(corpo(f))));
  const ris = corpo("seo_rank_operazione_riserva");
  prova("S5: lucchetto transazionale (valido tra schede e istanze Vercel)", /pg_advisory_xact_lock\(hashtext\('seo_rank_operazioni'\)::bigint\)/.test(ris));
  prova("S5: verifica attivazione e tetto dal database, non dal browser", /cfg ->> 'attivo'/.test(ris) && /tettoMensileUsd/.test(ris) && /spesa \+ costo > tetto/.test(ris));
  prova("S5: un'operazione aperta o INCERTA per keyword blocca (indice unico parziale + controllo)", /create unique index if not exists seo_rank_operazioni_aperta_idx on public\.seo_rank_operazioni \(keyword_id\) where stato in \('riservata', 'inviata', 'incerta'\)/.test(sql) && /stato in \('riservata', 'inviata', 'incerta'\)\) then/.test(ris));
  prova("S5: nessun doppione nello stesso ciclo (unique ciclo+keyword)", /unique \(ciclo, keyword_id\)/.test(sql) && /where ciclo = p_ciclo and keyword_id = p_keyword_id/.test(ris));
  prova("S5: ripetizione nello stesso giorno ammessa SOLO dopo invalidazione (20 ore, invalidata_il is null)", /invalidata_il is null[\s\S]{0,120}rilevata_il > now\(\) - interval '20 hours'/.test(ris));
  prova("S5: gli errori tecnici (costo 0) non bloccano la ripetizione", /stato in \('completata', 'non_attendibile'\) and rilevata_il/.test(ris));
  prova("S5: riserve mai inviate scadono (annullate); le inviate restano da riconciliare a mano", /stato = 'riservata' and creata_il < now\(\) - interval '10 minutes'/.test(ris) && !/stato = 'inviata' and creata_il/.test(ris));
  prova("S7: spesa = costi effettivi + riserve aperte/incerte + riconciliate addebitate", /when stato in \('riservata', 'inviata', 'incerta'\) then costo_riservato/.test(corpo("seo_rank_spesa_mese")) && /stato = 'riconciliata' and rilevazione_id is null then coalesce\(costo_effettivo, 0\)/.test(corpo("seo_rank_spesa_mese")));
  prova("S7: costo riservato e costo effettivo separati", /costo_riservato numeric\(10, 4\) not null/.test(sql) && /costo_effettivo numeric\(10, 4\)/.test(sql) && /costo_effettivo = coalesce\(p_costo, 0\)/.test(corpo("seo_rank_operazione_registra")));
  prova("registrazione: keyword, fornitore e profondità dall'operazione (non dal chiamante)", /values \(o\.keyword_id, o\.fornitore, p_stato, o\.profondita/.test(corpo("seo_rank_operazione_registra")));
  prova("riconciliazione: nessuna nuova chiamata, nota obbligatoria", /char_length\(btrim\(coalesce\(p_nota, ''\)\)\) < 10/.test(corpo("seo_rank_operazione_riconcilia")));
  prova("sicurezza: RLS forzata, select solo admin, nessun anon", /force row level security/.test(sql) && /for select to authenticated using \(public\.is_admin\(\)\)/.test(sql) && /revoke all on function public\.%s from public, anon/.test(sql));
  prova("la registrazione diretta della 0149 viene tolta alla console e alla service_role", /revoke execute on function public\.seo_rank_rilevazione_registra\(bigint, text, text, integer, integer, numeric, text, timestamptz, jsonb\) from public, anon, authenticated, service_role/.test(sql));
  prova("0152 non applicata da questa sessione: nessuna traccia in supabase/.temp o script di push", !fs.existsSync("supabase/.temp/0152-applicata"));
  // codice: migrazione assente → nessuna rilevazione
  const db = leggi("src/lib/seo-console/intelligence-db.ts");
  prova("lettura compatibile senza 0152 (affidabilita=false) e blocco delle rilevazioni", /affidabilita = false/.test(db) && /migrazione 0152 \(affidabilità del Rank Tracker\) non applicata/.test(leggi("src/app/site-console/(app)/seo-geo/concorrenti/rank/page.tsx")));
}

// ───────────────────────── 6. rete: timeout, errori, nessun secondo tentativo ─────────────────────────
async function rete() {
  sezione("6. S5/S6: rete con fetch FINTO (nessuna chiamata reale)");
  const env = { SEO_DATAFORSEO_LOGIN: "finto", SEO_DATAFORSEO_PASSWORD: "finto" };
  const k = { keyword: "omnia ai", dispositivo: "desktop" as const, localita: null, profondita: 100 as const };
  let chiamate = 0;
  let corpo = "";
  const finto = (fn: () => Promise<Response>) => (async (_u: unknown, init?: RequestInit) => {
    chiamate++;
    corpo = String(init?.body ?? "");
    return fn();
  }) as typeof fetch;
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

  chiamate = 0;
  const a = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json(FIX)));
  prova("risposta degradata reale → valutata «degradata», una sola chiamata", a.tipo === "risposta" && a.esito.qualita === "degradata" && chiamate === 1);
  prova("il corpo inviato contiene resolve_poisoned_results: true", JSON.parse(corpo)[0].resolve_poisoned_results === true);
  chiamate = 0;
  const b = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ error: "x" }, 500)));
  prova("HTTP 500 → esito economico INCERTO (mai costo 0 presunto), nessun nuovo tentativo", b.tipo === "incerta" && b.motivo === "risposta HTTP 500" && chiamate === 1, b);
  chiamate = 0;
  const b2 = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ error: "x" }, 502)));
  prova("HTTP 502 (gateway) → incerta", b2.tipo === "incerta" && chiamate === 1);
  chiamate = 0;
  const b4 = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ status_code: 40100, status_message: "unauthorized" }, 401)));
  prova("HTTP 401 → rifiutata prima dell'esecuzione: certamente non addebitata (costo 0)", b4.tipo === "errore_http" && b4.stato === 401 && b4.esito.costoUsd === 0 && /non addebitata/.test(b4.esito.errore ?? "") && chiamate === 1);
  chiamate = 0;
  const b5 = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ status_code: 40200, status_message: "payment required" }, 402)));
  prova("HTTP 402 (fatturazione, documentato) → certamente non addebitata", b5.tipo === "errore_http" && b5.stato === 402 && b5.esito.costoUsd === 0 && chiamate === 1);
  for (const st of [400, 403, 408, 409, 422, 429]) {
    chiamate = 0;
    const b6 = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ error: "x" }, st)));
    prova(`HTTP ${st} (4xx NON documentato) → incerta, non «non addebitata»`, b6.tipo === "incerta" && b6.motivo === `risposta HTTP ${st}` && chiamate === 1, b6);
  }
  chiamate = 0;
  const bj = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => new Response("<html>gateway</html>", { status: 200 })));
  prova("corpo non leggibile → incerta", bj.tipo === "incerta" && bj.motivo === "risposta non leggibile");
  chiamate = 0;
  const c = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  prova("timeout dopo l'invio → «incerta», nessun secondo tentativo a pagamento", c.tipo === "incerta" && c.motivo === "tempo scaduto" && chiamate === 1);
  chiamate = 0;
  const d = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => Promise.reject(new TypeError("fetch failed"))));
  prova("errore di rete → «incerta»", d.tipo === "incerta" && d.motivo === "errore di rete" && chiamate === 1);
  chiamate = 0;
  const e = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ tasks: [{ status_code: 40501, status_message: "Invalid Field", cost: 0 }] })));
  prova("errore API con costo comunicato (0) → errore tecnico, costo noto", e.tipo === "risposta" && e.esito.qualita === "errore" && e.esito.meta.costoComunicato && e.esito.costoUsd === 0);
  const e2 = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ tasks: [{ status_code: 50000, status_message: "Internal Error", cost: 0.002 }] })));
  prova("errore API con costo comunicato > 0 → il costo reale si registra", e2.tipo === "risposta" && e2.esito.qualita === "errore" && e2.esito.costoUsd === 0.002 && e2.esito.meta.costoComunicato);
  const e3 = await interrogaFornitore("dataforseo", k, env, OMNIA, finto(async () => json({ tasks: [{ status_code: 50000, status_message: "Internal Error" }] })));
  prova("errore API SENZA costo comunicato → costo non noto (l'azione lo tratta come incerto)", e3.tipo === "risposta" && e3.esito.qualita === "errore" && !e3.esito.meta.costoComunicato);
  const azE = leggi("src/app/site-console/azioni/seo-rank.ts");
  prova("azione: errore senza costo comunicato → incerta e invio interrotto", /e\.qualita === "errore" && !e\.meta\.costoComunicato/.test(azE) && /interrotto = "esito economico incerto";\s*break;/.test(azE));
  prova("azione: costo effettivo oltre il riservato → registrato, invio interrotto, anomalia", /e\.costoUsd > Number\(riservato \?\? 0\)/.test(azE) && /interrotto = "costo effettivo oltre il riservato";\s*break;/.test(azE));
  prova("azione: invio annullato dal database (monitoraggio spento) → nessuna chiamata", /statoInvio !== "inviata"/.test(azE) && azE.indexOf('statoInvio !== "inviata"') < azE.indexOf("interrogaFornitore("));
  const s = await interrogaFornitore("simulato", k, {}, OMNIA);
  prova("simulato: nessuna rete, dichiarato SIMULATO", s.tipo === "risposta" && s.esito.motivi[0].includes("SIMULATI"));
  // AUT-SERP QUATER BIS: con resolve_goto_urls la chiamata può durare fino a 260 s → timeout 265 s e UNA keyword per richiesta
  prova("timeout per chiamata 265 s (QUATER BIS: 260 s documentati + 5)", TIMEOUT_CHIAMATA_MS === 265_000);

  const az = leggi("src/app/site-console/azioni/seo-rank.ts");
  prova("S6 (QUATER BIS): una sola keyword per richiesta al server", MAX_PER_INVIO === 1 && /ids\.length > MAX_PER_INVIO/.test(az));
  prova("S6 (QUATER BIS): nessuna chiamata se i passi preliminari superano 300 − 265 − 30 = 5 s", /BUDGET_TEMPO_MS = 300_000 - TIMEOUT_CHIAMATA_MS - 30_000/.test(az) && /Date\.now\(\) - inizio > BUDGET_TEMPO_MS/.test(az));
  const pag = leggi("src/app/site-console/(app)/seo-geo/concorrenti/rank/page.tsx");
  prova("S6: maxDuration = 300 sulla pagina del Rank Tracker", /export const maxDuration = 300;/.test(pag));
  prova("S5: ordine riserva → invia → chiamata → registra/incerta", (() => {
    const i = ["seo_rank_operazione_riserva", "seo_rank_operazione_invia", "interrogaFornitore(", "seo_rank_operazione_incerta", "seo_rank_operazione_registra"].map((x) => az.indexOf(x));
    return i.every((x) => x > 0) && i[0] < i[1] && i[1] < i[2] && i[2] < i[3] && i[3] < i[4];
  })());
  prova("S5: esito incerto o non attendibile → invio INTERROTTO (break)", /interrotto = "esito incerto";\s*break;/.test(az) && /interrotto = "risposta non attendibile[^"]*";\s*break;/.test(az));
  prova("S5: interrogaFornitore chiamato una sola volta per keyword (nessun ciclo di tentativi)", (az.match(/interrogaFornitore\(/g) ?? []).length === 1 && !/retry|tentativ[oi] automatic/i.test(az.replace(/mai un secondo tentativo/g, "")));
  prova("S5: id dell'operazione univoco (UUID casuale) e ciclo del gruppo dal browser", /const op = crypto\.randomUUID\(\)/.test(az) && /f\.append\("ciclo", ciclo\)/.test(leggi("src/app/site-console/_componenti/seo-geo/rilevazione-gruppo.tsx")));
  prova("ripresa: keyword già elaborate o incerte saltate dalla riserva, le altre proseguono", /continue;/.test(az) && /esiti\.push\(`\$\{k\.keyword\}: non avviata — \$\{m\}`\)/.test(az));
  prova("invalidazione e riconciliazione con conferma scritta", /!== "INVALIDA"/.test(az) && /!== "RICONCILIA"/.test(az));
  // 20/12: unica eccezione ammessa per nome, il cron dei lotti di EDITORIAL FACTORY (spento senza SEO_LOTTI_CRON=1); nessun cron del Rank Tracker
  const SENZA_FACTORY = (t: string) => t.replace(/\/api\/cron\/seo-lotti/g, "");
  prova("vercel.json: nessun cron SEO o Rank Tracker (salvo i lotti della Factory)", !/seo|rank/i.test(SENZA_FACTORY(JSON.stringify(JSON.parse(leggi("vercel.json")).crons ?? []))));
  provaRispettoAMaster("nessun cron aggiunto rispetto a origin/master (salvo i lotti della Factory)", () => [!/seo|rank/i.test(SENZA_FACTORY(execSync("git diff origin/master -- vercel.json", { encoding: "utf8" })))]);
}

// ───────────────────────── 7. R19 ─────────────────────────
function r19() {
  sezione("7. R19: deduplicazione prudente delle evidenze");
  prova("www/non-www e barra finale equivalenti", chiaveUrlEquivalente("https://www.easygara.it/offerta-tecnica/") === chiaveUrlEquivalente("https://easygara.it/offerta-tecnica"));
  prova("http/https e maiuscole dell'host equivalenti", chiaveUrlEquivalente("http://WWW.Cato.com/x") === chiaveUrlEquivalente("https://cato.com/x"));
  prova("domini distinti MAI uniti (fareappalti.it ≠ fareappalti.ai)", chiaveUrlEquivalente("https://fareappalti.it/x") !== chiaveUrlEquivalente("https://fareappalti.ai/x"));
  prova("sottodomini, percorsi e query diversi restano distinti", chiaveUrlEquivalente("https://blog.x.it/a") !== chiaveUrlEquivalente("https://x.it/a") && chiaveUrlEquivalente("https://x.it/a") !== chiaveUrlEquivalente("https://x.it/b") && chiaveUrlEquivalente("https://x.it/a?p=1") !== chiaveUrlEquivalente("https://x.it/a?p=2"));
  const voci = [
    { c: "A", u: "https://a.it/1" },
    { c: "A", u: "https://www.a.it/1/" },
    { c: "A", u: "https://a.it/2" },
    { c: "A", u: "https://a.it/3" },
    { c: "A", u: "https://a.it/4" },
    { c: "A", u: "https://a.it/5" },
    { c: "A", u: "https://a.it/6" },
    { c: "B", u: "https://b.it/1" },
    { c: "C", u: "https://c.it/1" },
    { c: "C", u: "https://c.it/1/" },
  ];
  const sel = selezionaRappresentative(voci, 6, (x) => x.c, (x) => x.u);
  prova("tetto 6, varianti scartate prima del tetto", sel.length === 6 && new Set(sel.map((x) => chiaveUrlEquivalente(x.u))).size === 6);
  prova("rappresentatività: A, B e C tutti presenti (a turno)", ["A", "B", "C"].every((c) => sel.some((x) => x.c === c)) && sel.slice(0, 3).map((x) => x.c).join("") === "ABC", sel);
  prova("originali intatti (input non modificato)", voci.length === 10);
  prova("deterministica", JSON.stringify(sel) === JSON.stringify(selezionaRappresentative(voci, 6, (x) => x.c, (x) => x.u)));
  const cr = leggi("src/lib/seo-console/crescita.ts");
  prova("L1 regole 14 e 15: selezione rappresentativa entro 6", (cr.match(/selezionaRappresentative\(/g) ?? []).length >= 2);
  prova("L2: dossier deduplicati (strategia e analisi concorrenti)", /chiaveUrlEquivalente/.test(leggi("src/lib/seo-console/strategia.ts")) && /chiaveUrlEquivalente/.test(leggi("src/lib/seo-console/concorrenti/analisi-ai.ts")));
}

// ───────────────────────── 8. vincoli ─────────────────────────
function vincoli() {
  sezione("8. Vincoli: nessuna attivazione, nessun fornitore AI, nessun budget, nessuna pagina pubblica per le gare");
  // le batterie del Radar e delle fasi precedenti cambiano solo per ammettere la 0152 nelle loro liste di migrazioni: si guarda il codice
  // 17/12 (Gestione Demo, 0155): i file del modulo e il suo cron in vercel.json sono ammessi per nome (scripts/perimetro-gestione-demo.ts)
  const diff = () => execSync("git diff origin/master --name-only", { encoding: "utf8" }).split("\n").filter((f) => f && !/^scripts\/verifica-/.test(f) && !dellaGestioneDemo(f) && !dellaFactory(f)).join("\n");
  provaRispettoAMaster("batterie del Radar: modificate SOLO per ammettere la 0152", () => {
    const guardie = execSync("git diff origin/master -U0 -- scripts/verifica-radar-fondamenta.ts scripts/verifica-radar-b2.ts scripts/verifica-radar-0121.ts", { encoding: "utf8" });
    return [guardie.split("\n").filter((l) => /^[+-][^+-]/.test(l)).every((l) => /0152|0150_omnia_ai_sospensioni_account|0155/.test(l)), guardie.slice(0, 600)];
  });
  provaRispettoAMaster("nessuna modifica a vercel.json, .env, Titanium, Tender Intelligence, newsletter, copertina", () => { const d = diff(); return [!/vercel\.json|\.env|titanium|radar|newsletter|copertina|omnia-ai\/\(pubblico\)/i.test(d), d]; });
  provaRispettoAMaster("nessuna pagina pubblica nuova (vincolo V1)", () => [!/src\/app\/\(omnia-ai\)|src\/app\/\(ecommerce\)/.test(diff())]);
  prova("configurazione predefinita del Rank Tracker invariata (spento)", /attivo: false/.test(leggi("src/lib/seo-console/rank/fornitori.ts")));
}

async function main() {
  preventivo();
  richiesta();
  attendibilita();
  storico();
  migrazione();
  await rete();
  r19();
  vincoli();
  console.log(`\nverifica-seo-autserp-bis: ${ok} superate, ${errori.length} fallite`);
  if (saltatiSuVercel) console.log(`AVVISO: ${saltatiSuVercel} controlli rispetto a origin/master SALTATI (build di Vercel, VERCEL=1, senza origin/master nel clone). Fuori da Vercel sono obbligatori e vanno eseguiti prima del push.`);
  for (const e of errori) console.log(`  ✗ ${e}`);
  process.exit(errori.length ? 1 : 0);
}
main();
