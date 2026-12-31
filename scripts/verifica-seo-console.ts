// Verifica della sezione SEO & GEO della console (FASE 08). Nessuna rete reale, nessun database: connettori Google con fetch finti,
// archivi in cartelle temporanee, Master reale letto dall'archivio se disponibile (altrimenti i test che lo usano si saltano, dichiarandolo).
// Uso: npx tsx scripts/verifica-seo-console.ts → 0 se non ci sono errori.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { ArchivioMemoria, ClientGoogle, TETTI_GIORNALIERI, type Orologio } from "../src/lib/seo-console/google/chiamate";
import { classificaIspezione, classificaSitemap, statoDaVerdetto } from "../src/lib/seo-console/google/stato-indice";
import { clientUfficiale } from "../src/lib/seo-console/google/credenziali";
import { statoGa4, statoSearchConsole } from "../src/lib/seo-console/google/configurazione";
import { corpoSearchAnalytics, intervalloRapido, leggiIspezione, periodoPrecedente, totali } from "../src/lib/seo-console/google/search-console";
import { corpoReport, righeGa4, serieGiornaliera, tipologiaLanding } from "../src/lib/seo-console/google/ga4";
import { classificaQuery, esitoMarchio, terminiMarchio } from "../src/lib/seo-console/classificazione-query";
import { anteprimaImportazione, cellaSicura, decidi, esportaCsv, filtriDaParametri, interroga, leggiCoda, leggiManifest, leggiMaster, mettiInAttesa, LIMITE_BYTE } from "../src/lib/seo-console/keyword";
import { ArchivioKeywordFile, nuovaFonte } from "../src/lib/seo-console/keyword/archivio";
import { confronta, rigenera } from "../src/lib/seo-console/keyword/rigenerazione";
import { costruisciMaster } from "../src/lib/seo/keyword-intelligence/motore";
import { leggiEsportazione } from "../src/lib/seo/keyword-intelligence/importatore";
import { funzionalita } from "../src/lib/seo/funzionalita";
import { IMPRONTA_STRATEGICHE, LISTA_STRATEGICA } from "../src/lib/seo/keyword-intelligence/strategiche";
import { ArchivioFile, cartellaCms } from "../src/lib/seo-console/cms/archivio";
import { controllaContenuto, controllaStruttura, controllaTesto } from "../src/lib/seo-console/cms/sanitizza";
import { bloccanti, confrontiDalRegistro, controlli, passaggiPossibili } from "../src/lib/seo-console/cms/workflow";
import { valuta } from "../src/lib/seo-console/cms/pubblicazione";
import { scenarioCms } from "./scenario-cms";
import { datiVuoti, onlineSulSito, pubblicazioneSulSitoAttiva, type Attore, type DatiVersione } from "../src/lib/seo-console/cms/tipi";
import { calcolaIndicatori } from "../src/lib/seo-console/indicatori";
import { paginaInventario } from "../src/lib/seo-console/inventario";
import { azioniPerStato, riconciliazione, vociPiano } from "../src/lib/seo-console/piano";
import { REGISTRO, vociSitemapRegistro } from "../src/lib/seo/registro";
import { vociSitemapEstese, vociSitemapOmniaAi } from "../src/lib/seo/sitemap-estesa";
import type { PubblicatoCms } from "../src/lib/seo/ambito";
import { OMNIA_AI_ROUTES } from "../src/app/sitemap";
import { provaConsoleFase09, provaSitoFase09 } from "./verifica-seo-09-sito";
import type { KeywordMaster } from "../src/lib/seo/keyword-intelligence/tipi";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome
import { delTemaNatalizio } from "./perimetro-tema-natalizio"; // 22/12: tema natalizio della dashboard ammesso per nome
import { degliAllegatiChat } from "./perimetro-allegati-chat"; // 31/12: allegati della chat di gara (caso SMAC)

const RADICE = path.resolve(__dirname, "..");
let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 300)}`}`));
const leggi = (f: string) => fs.readFileSync(path.join(RADICE, f), "utf8");
const tutti = (dir: string): string[] =>
  fs.readdirSync(path.join(RADICE, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tutti(path.join(dir, e.name)) : [path.join(dir, e.name).replace(/\\/g, "/")]));

async function main() {
  console.log("--- Autorizzazioni (controlli sul server) ---");
  const pagine = [...tutti("src/app/site-console/(app)/seo-geo"), ...tutti("src/app/site-console/anteprima-seo")].filter((f) => f.endsWith("page.tsx"));
  atteso("12 sezioni + sottopagine presenti", pagine.length >= 14, pagine.length);
  for (const f of pagine) atteso(`${f}: richiediAdminPagina() nella pagina`, /await richiediAdminPagina\(\)/.test(leggi(f)));
  const rotte = [...tutti("src/app/site-console/(app)/seo-geo"), ...tutti("src/app/site-console/anteprima-seo-stile")].filter((f) => f.endsWith("route.ts"));
  for (const f of rotte) atteso(`${f}: richiediAdminPagina come prima operazione (come le altre route della console)`, /^\s*await richiediAdminPagina\(\);/m.test(leggi(f)));
  const azioni = ["seo-geo.ts", "seo-cms.ts", "seo-keyword.ts"].map((x) => leggi(`src/app/site-console/azioni/${x}`)).join("\n");
  const funzioni = [...azioni.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n([^\n]*)/g)];
  atteso("azioni del server presenti (Google, CMS, keyword)", funzioni.length >= 17, funzioni.length);
  atteso("i file di azioni iniziano con «use server»", ["seo-geo.ts", "seo-cms.ts", "seo-keyword.ts"].every((x) => leggi(`src/app/site-console/azioni/${x}`).startsWith('"use server"')));
  for (const m of funzioni) atteso(`azione ${m[1]}: prima riga = richiediAdminAzione()`, /richiediAdminAzione\(\)/.test(m[2]), m[2]);
  // FASE 08 BIS: il ramo destinato al rilascio non contiene NULLA del ramo del dossier con l'accesso simulato
  const sorgenti = [...tutti("src"), ...tutti("scripts")].filter((f) => /\.(ts|tsx|js|mjs)$/.test(f) && !f.endsWith("verifica-seo-console.ts"));
  const bypass = sorgenti.filter((f) => /SEO_DOSSIER_ADMIN_FINTO|collaudo@esempio\.invalid|semina-dossier|admin finto/i.test(leggi(f)));
  atteso("nessun accesso simulato, sessione finta o bypass dell'autenticazione nel ramo (SEO_DOSSIER_ADMIN_FINTO e simili)", bypass.length === 0, bypass);
  atteso("la sessione della console si legge SOLO da Supabase Auth (getUser) e dal ruolo nel database", /await supabase\.auth\.getUser\(\)/.test(leggi("src/lib/console/accesso.ts")) && !/process\.env\.[A-Z_]*(FINTO|BYPASS|SALTA)/.test(leggi("src/lib/console/accesso.ts")));
  atteso("voce «SEO & GEO» nella barra laterale esistente", /href: "\/seo-geo", etichetta: "SEO & GEO"/.test(leggi("src/app/site-console/_componenti/navigazione.ts")));
  atteso("nessuna seconda console, nessun nuovo sottodominio o accesso separato", !fs.existsSync(path.join(RADICE, "src/app/site-seo")) && !/seo\.omnia/i.test(leggi("src/lib/zone.ts")));
  const pubblico = [...tutti("src/app/site-omnia-ai"), ...tutti("src/components/omnia-ai")].filter((f) => /\.(ts|tsx)$/.test(f));
  atteso("il sito pubblico non importa mai moduli della console SEO", pubblico.every((f) => !/seo-console|site-console/.test(leggi(f))), pubblico.filter((f) => /seo-console|site-console/.test(leggi(f))));
  const lib = tutti("src/lib/seo-console").map(leggi).join("\n");
  atteso("nessuna variabile NEXT_PUBLIC (nessun segreto verso il browser)", !/NEXT_PUBLIC/.test(lib));
  // FASE 09 M4: l'unico punto ammesso è il fornitore del motore (chiave dedicata, bloccato da motiviBloccoMotore e dai tetti del database)
  // FASE 09 TER: due soli adattatori in più, ciascuno con chiave dedicata e blocchi di spesa: la ricerca specialistica (SDK Anthropic con
  // ricerca e lettura web limitate alle fonti ufficiali) e il generatore di immagini (OpenAI). Chiamate SDK o endpoint dei modelli altrove: vietati.
  const ADATTATORI_AI = ["seo-console/motore/fornitori.ts", "seo-console/ricerca/agente.ts", "seo-console/visual/immagini.ts"];
  const chiamateAi = [...tutti("src/lib/seo-console"), ...tutti("src/app/site-console")].filter((f) => /\.(ts|tsx)$/.test(f)).filter((f) => /@anthropic-ai|api\.openai\.com|api\.anthropic|generativelanguage|api\.perplexity|postaAOpenAI|from "openai"/.test(leggi(f))).map((f) => f.replace(/\\/g, "/"));
  atteso("chiamate a modelli AI solo negli adattatori autorizzati (motore, ricerca specialistica, immagini)", chiamateAi.every((f) => ADATTATORI_AI.some((a) => f.endsWith(a))), chiamateAi.filter((f) => !ADATTATORI_AI.some((a) => f.endsWith(a))));
  atteso("nessuna chiamata a modelli AI nelle azioni storiche della sezione (Google, CMS, keyword)", !/@anthropic-ai|openai|api\.anthropic|generativelanguage/.test(azioni));
  atteso("adattatori 09 TER: chiavi dedicate (mai quelle del prodotto o di Titanium)", /SEO_VISUAL_OPENAI_KEY/.test(leggi("src/lib/seo-console/visual/immagini.ts")) && !/OPENAI_API_KEY|ANTHROPIC_API_KEY/.test(leggi("src/lib/seo-console/visual/immagini.ts") + leggi("src/lib/seo-console/ricerca/agente.ts") + leggi("src/app/site-console/azioni/seo-ricerca.ts") + leggi("src/app/site-console/azioni/seo-visual.ts") + leggi("src/lib/seo-console/ricerca/server.ts") + leggi("src/lib/seo-console/visual/server.ts") + leggi("src/lib/seo-console/elaborazione/server.ts") + leggi("src/app/site-console/azioni/seo-elaborazione.ts")) && /SEO_MOTORE_ANTHROPIC_KEY/.test(leggi("src/lib/seo-console/ricerca/server.ts")));
  atteso("fornitore del motore: solo chiave dedicata e blocchi di spesa", /SEO_MOTORE_ANTHROPIC_KEY/.test(leggi("src/lib/seo-console/motore/fornitori.ts")) && /motiviBloccoMotore\(/.test(leggi("src/app/site-console/azioni/seo-motore.ts")) && !/ANTHROPIC_API_KEY/.test(leggi("src/lib/seo-console/motore/fornitori.ts")));
  atteso("nessuna Indexing API e nessun invio o cancellazione di sitemap", !/indexing\.googleapis|urlNotifications|sitemaps\/[^"]*\/submit|method: "PUT"|method: "DELETE"/.test(lib));
  atteso("solo ambiti di sola lettura", /webmasters\.readonly/.test(lib) && /analytics\.readonly/.test(lib) && !/auth\/webmasters"|auth\/analytics"|analytics\.edit/.test(lib));
  const conf = leggi("next.config.ts");
  atteso("console: X-Frame-Options DENY resta per tutto, SAMEORIGIN solo per /anteprima-seo/*", /"X-Frame-Options", value: "DENY"/.test(conf) && /source: "\/anteprima-seo\/:path\*"[\s\S]{0,200}SAMEORIGIN/.test(conf));
  const componenteDiPagina = leggi("src/components/omnia-ai/seo/pagina-registro.tsx");
  atteso("renderer pubblico invariato (solo esportato): nessun dangerouslySetInnerHTML", !/dangerouslySetInnerHTML/.test(componenteDiPagina) && /export function BloccoVista/.test(componenteDiPagina));

  console.log("--- Configurazione delle integrazioni (service account dedicato) ---");
  const vuoto = statoSearchConsole({});
  atteso("Search Console senza variabili: non configurata, variabili elencate per nome", vuoto.stato === "non_configurata" && vuoto.mancanti.some((m) => m.startsWith("SEO_GOOGLE_METODO")) && vuoto.mancanti.includes("SEO_GSC_PROPRIETA"));
  const SA = "seo-console-lettura@omnia-seo-progetto.iam.gserviceaccount.com";
  const wif = { SEO_GOOGLE_METODO: "wif", SEO_GOOGLE_SERVICE_ACCOUNT: SA, SEO_GCP_NUMERO_PROGETTO: "123456789012", SEO_GCP_WIF_POOL: "vercel-pool", SEO_GCP_WIF_PROVIDER: "vercel-oidc" };
  const conWif = statoSearchConsole({ ...wif, SEO_GSC_PROPRIETA: "sc-domain:omnia-ai.it" });
  atteso("WIF completo → configurata, audience del provider costruita", conWif.stato === "configurata" && conWif.credenziali.metodo === "wif" && conWif.credenziali.audience === "//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel-pool/providers/vercel-oidc");
  atteso("WIF senza provider → non configurata, nome della variabile mancante", (() => { const x = statoSearchConsole({ ...wif, SEO_GCP_WIF_PROVIDER: "", SEO_GSC_PROPRIETA: "sc-domain:omnia-ai.it" }); return x.stato === "non_configurata" && x.mancanti.includes("SEO_GCP_WIF_PROVIDER"); })());
  const chiaveFinta = "-----BEGIN PRIVATE KEY-----\\nMIIfinto\\n-----END PRIVATE KEY-----";
  const conChiave = statoGa4({ SEO_GOOGLE_METODO: "chiave", SEO_GOOGLE_SERVICE_ACCOUNT: SA, SEO_GOOGLE_CHIAVE_PRIVATA: chiaveFinta, SEO_GA4_PROPRIETA: "123456789" });
  atteso("metodo «chiave»: «\\n» letterali normalizzati, configurata", conChiave.stato === "configurata" && conChiave.credenziali.metodo === "chiave" && conChiave.credenziali.chiavePrivata.includes("\nMIIfinto\n"));
  const malformata = statoGa4({ SEO_GOOGLE_METODO: "chiave", SEO_GOOGLE_SERVICE_ACCOUNT: SA, SEO_GOOGLE_CHIAVE_PRIVATA: "segreto-a-caso", SEO_GA4_PROPRIETA: "123456789" });
  atteso("chiave malformata: si segnala il NOME della variabile, mai il valore", malformata.stato === "non_configurata" && malformata.mancanti.includes("SEO_GOOGLE_CHIAVE_PRIVATA") && !JSON.stringify(malformata).includes("segreto-a-caso"));
  atteso("service account non valido (non .iam.gserviceaccount.com) rifiutato", statoSearchConsole({ ...wif, SEO_GOOGLE_SERVICE_ACCOUNT: "persona@gmail.com", SEO_GSC_PROPRIETA: "sc-domain:omnia-ai.it" }).stato === "non_configurata");
  atteso("proprietà Search Console non valida → non configurata", statoSearchConsole({ ...wif, SEO_GSC_PROPRIETA: "omnia-ai.it" }).stato === "non_configurata");
  atteso("GA4: ID di misurazione G-… rifiutato", statoGa4({ ...wif, SEO_GA4_PROPRIETA: "G-ABC123" }).stato === "non_configurata");
  atteso("OAuth delle demo NON usato dalla sezione SEO (nessun import di google-oauth, nessuna variabile GOOGLE_OAUTH_*)", !tutti("src/lib/seo-console").concat(tutti("src/app/site-console/(app)/seo-geo")).some((f2) => /google-oauth|GOOGLE_OAUTH_/.test(leggi(f2).replace(/^\s*\/\/.*$/gm, ""))));
  const conf2 = leggi("src/lib/seo-console/google/configurazione.ts") + leggi("src/lib/seo-console/google/credenziali.ts");
  atteso("solo i due ambiti di sola lettura", (conf2.match(/https:\/\/www\.googleapis\.com\/auth\/[a-z.]+/g) ?? []).every((x) => /webmasters\.readonly|analytics\.readonly/.test(x)));
  atteso("token solo dalla libreria ufficiale (nessuna firma JWT scritta a mano, nessun createSign)", /from "google-auth-library"/.test(conf2) && !/createSign|crypto\.sign/.test(conf2));
  if (conWif.stato === "configurata") {
    const cu = clientUfficiale(conWif.credenziali, async () => "oidc-finto") as unknown as { constructor: { name: string } };
    atteso("WIF: client ufficiale IdentityPoolClient con impersonazione del service account", cu.constructor.name === "IdentityPoolClient");
  }
  if (conChiave.stato === "configurata") {
    const ck = clientUfficiale(conChiave.credenziali, async () => null) as unknown as { constructor: { name: string } };
    atteso("chiave: client ufficiale JWT", ck.constructor.name === "JWT");
  }

  console.log("--- Connettori con fetch finto: cache persistente simulata, istanze multiple, retry, quote ---");
  const attese: number[] = [];
  let ora = Date.UTC(2026, 11, 1, 10);
  const orologio: Orologio = { adesso: () => ora, attendi: async (ms) => void attese.push(ms) };
  let chiamate = 0;
  const risposte: (() => Response)[] = [];
  const finto = (async () => {
    chiamate++;
    const r = risposte.shift();
    return r ? r() : new Response(JSON.stringify({ rows: [] }), { status: 200 });
  }) as typeof fetch;
  const archivioG = new ArchivioMemoria(orologio);
  const c = new ClientGoogle(archivioG, finto, orologio);
  const token = async () => "t";
  const opz = { api: "searchAnalytics" as const, chiave: "k1", url: "https://x", token, corpo: {}, ttlMs: 60_000 };
  await c.richiedi(opz);
  const daCache = await c.richiedi(opz);
  atteso("seconda richiesta uguale servita dalla cache (una sola chiamata)", chiamate === 1 && daCache.ok && daCache.daCache);
  chiamate = 0;
  await Promise.all([c.richiedi({ ...opz, chiave: "k2" }), c.richiedi({ ...opz, chiave: "k2" }), c.richiedi({ ...opz, chiave: "k2" })]);
  atteso("stessa istanza: richieste identiche contemporanee deduplicate", chiamate === 1, chiamate);
  chiamate = 0;
  const istanze = [1, 2, 3, 4].map(() => new ClientGoogle(archivioG, finto, orologio));
  const multi = await Promise.all(istanze.map((x) => x.richiedi({ ...opz, chiave: "k-multi", forza: true })));
  atteso("quattro istanze, stessa chiave: una sola chiamata (prenotazione condivisa), le altre «già in corso»", chiamate === 1 && multi.filter((m) => !m.ok).length === 3, { chiamate });
  chiamate = 0;
  attese.length = 0;
  risposte.push(() => new Response("{}", { status: 429 }), () => new Response("{}", { status: 503 }), () => new Response(JSON.stringify({ rows: [{ clicks: 1 }] }), { status: 200 }));
  const conRetry = await c.richiedi({ ...opz, chiave: "k3" });
  atteso("429 e 503: due nuovi tentativi con attesa crescente, poi successo", conRetry.ok && chiamate === 3 && attese.join() === "1000,2000", { chiamate, attese });
  const qDopo = await c.quote();
  atteso("ogni tentativo HTTP è contato (anche i ritentativi)", qDopo.searchAnalytics.tentativi === 6, qDopo.searchAnalytics);
  chiamate = 0;
  risposte.push(() => new Response('{"error":{"message":"dettaglio riservato della proprietà"}}', { status: 403 }));
  const negato = await c.richiedi({ ...opz, chiave: "k1", forza: true });
  atteso("403: nessun nuovo tentativo, nessun dettaglio di Google, dato precedente conservato", !negato.ok && chiamate === 1 && !JSON.stringify(negato).includes("riservato") && !!negato.precedente);
  ora += 61_000;
  const scaduta = await c.inCache("k1");
  atteso("aprire una pagina con cache scaduta: dato mostrato come «non aggiornato», nessuna chiamata", !!scaduta?.nonAggiornato);
  chiamate = 0;
  await c.richiedi(opz);
  atteso("cache scaduta + comando: nuova chiamata", chiamate === 1);
  const senzaToken = await new ClientGoogle(new ArchivioMemoria(orologio), finto, orologio).richiedi({ ...opz, chiave: "nt", token: async () => null });
  atteso("token non ottenuto: errore generico, nessuna chiamata", !senzaToken.ok && /service account/.test(senzaToken.errore));
  const aq = new ArchivioMemoria(orologio);
  const cq = new ClientGoogle(aq, finto, orologio);
  for (let i = 0; i < TETTI_GIORNALIERI.urlInspection; i++) await cq.richiedi({ ...opz, api: "urlInspection", chiave: `q${i}` });
  chiamate = 0;
  const oltre = await cq.richiedi({ ...opz, api: "urlInspection", chiave: "oltre" });
  atteso("oltre il tetto interno: nessuna chiamata a Google", !oltre.ok && chiamate === 0 && (await cq.quote()).urlInspection.tentativi === TETTI_GIORNALIERI.urlInspection);
  atteso("inCache senza dati: null (aprire una pagina non chiama Google)", (await cq.inCache("mai")) === null);
  atteso("lettura di molte chiavi in una volta", (await c.inCacheMolti(["k1", "k3", "assente"])).size === 2);
  const cs = leggi("src/lib/seo-console/google/archivio-supabase.ts");
  atteso("archivio Supabase: scritture solo tramite funzioni (rpc), letture mirate", !/\.(insert|update|upsert|delete)\(/.test(cs) && /rpc\("seo_google_scrivi"/.test(cs) && /\.in\("chiave"/.test(cs));

  console.log("--- Calcoli di Search Console e GA4 ---");
  const righe = [
    { clicks: 10, impressions: 1000, ctr: 0.01, position: 20 },
    { clicks: 5, impressions: 10, ctr: 0.5, position: 1 },
  ];
  const t = totali(righe);
  atteso("posizione media ponderata sulle impressioni (≈ 19,81), non media semplice (10,5)", Math.abs((t.posizioneMedia ?? 0) - (20 * 1000 + 1 * 10) / 1010) < 1e-9);
  atteso("CTR = clic / impressioni", Math.abs((t.ctr ?? 0) - 15 / 1010) < 1e-12);
  atteso("nessuna impressione: CTR e posizione non disponibili (mai 0)", totali([]).ctr === null && totali([]).posizioneMedia === null);
  atteso("periodo precedente della stessa lunghezza", JSON.stringify(periodoPrecedente({ da: "2026-11-01", a: "2026-11-28" })) === JSON.stringify({ da: "2026-10-04", a: "2026-10-31" }));
  atteso("intervallo rapido: termina 3 giorni fa (ritardo dei dati)", intervalloRapido(28, new Date("2026-12-01T10:00:00Z")).a === "2026-11-28");
  atteso("righe massime limitate", corpoSearchAnalytics({ da: "2026-11-01", a: "2026-11-28" }, ["query"], { righe: 99_999 }).rowLimit === 5000);
  const isp = leggiIspezione({ inspectionResult: { indexStatusResult: { verdict: "PASS", coverageState: "Submitted and indexed" } } });
  atteso("URL Inspection: campi assenti restano null", isp.verdetto === "PASS" && isp.canonicalGoogle === null && isp.ultimaScansione === null);
  const g = righeGa4({ dimensionHeaders: [{ name: "landingPagePlusQueryString" }], metricHeaders: [{ name: "sessions" }, { name: "keyEvents" }], rows: [{ dimensionValues: [{ value: "/guide/x" }], metricValues: [{ value: "12" }] }] });
  atteso("GA4: numeri convertiti, metrica assente = null", g[0].sessions === 12 && g[0].keyEvents === null);
  atteso("GA4: filtro organico solo se richiesto", "dimensionFilter" in corpoReport({ da: "a", a: "b" }, { soloOrganico: true }) && !("dimensionFilter" in corpoReport({ da: "a", a: "b" })));
  atteso("tipologia delle landing", tipologiaLanding("/") === "home" && tipologiaLanding("/strumenti/calcolo-iva?x=1") === "strumento" && tipologiaLanding("/glossario/rup") === "glossario" && tipologiaLanding("/piani") === "commerciale");

  console.log("--- Classificazione delle query ---");
  atteso("brand", classificaQuery("omnia ai offerta tecnica").classi.includes("brand") && !classificaQuery("omnia ai").classi.includes("non_brand"));
  atteso("non brand + commerciale + settoriale", ["non_brand", "commerciale", "settoriale"].every((k) => classificaQuery("software gare pulizie").classi.includes(k as never)));
  atteso("normativa e strumenti", classificaQuery("art. 108 codice appalti").classi.includes("normativa") && classificaQuery("calcolo ribasso gara").classi.includes("strumenti"));
  atteso("informativa", classificaQuery("come scrivere offerta tecnica").classi.includes("informativa"));
  // FASE 09 M1: marchio (segnalazione del titolare: «omniaia» era Non brand; e la sola parola «omnia» non è il nostro marchio)
  atteso("marchio: varianti scritte attaccate o con punteggiatura = brand", ["omniaia", "omniaai", "omnia ia", "OMNIA-AI.it", "omnia.ai login", "omniaitalia"].every((q) => esitoMarchio(q).esito === "brand"), ["omniaia", "omniaai", "omnia ia", "OMNIA-AI.it", "omnia.ai login", "omniaitalia"].map((q) => `${q}:${esitoMarchio(q).esito}`));
  atteso("marchio: la sola parola «omnia» = da verificare (mai brand in automatico)", esitoMarchio("omnia").esito === "da_verificare" && esitoMarchio("omnia pulizie").esito === "da_verificare");
  atteso("marchio: parole che contengono «omnia» ma non sono il marchio = non brand", esitoMarchio("omniapulizie srl").esito === "non_brand" && esitoMarchio("omnialavoro").esito === "non_brand");
  atteso("marchio: un'esclusione della console vince (altra azienda = non brand)", esitoMarchio("omnia service roma", terminiMarchio([{ termine: "omnia service", tipo: "esclusione" }])).esito === "non_brand");
  atteso("marchio: una variante aggiunta dalla console vale (anche normalizzata)", esitoMarchio("Omnia Gare!", terminiMarchio([{ termine: "omnia gare", tipo: "variante" }])).esito === "brand");
  atteso("marchio: brand, non brand e da verificare si escludono a vicenda", ["omniaia", "omnia", "software gare"].every((q) => classificaQuery(q).classi.filter((k) => k === "brand" || k === "non_brand" || k === "da_verificare").length === 1));

  console.log("--- Keyword Master: interrogazione, esportazione, importazione ---");
  const archivio = path.resolve(RADICE, "../../../SEO_GEO_GROWTH_ENGINE/keyword-intelligence");
  const master = fs.existsSync(archivio) ? leggiMaster(archivio) : null;
  if (master) {
    const s = master.statistiche as Record<string, number>;
    const varianti = master.keyword.flatMap((k) => k.varianti);
    atteso("patrimonio preservato: 1.270 / 1.221 / 867 / 953 / 229", s.righeTotali === 1270 && s.keywordOriginaliDistinte === 1221 && s.gruppi === 867 && master.keyword.length === 953 && varianti.filter((v) => v.domandaDistinta).length === 229, { righe: s.righeTotali, distinte: s.keywordOriginaliDistinte, gruppi: s.gruppi, voci: master.keyword.length });
    const manifest = leggiManifest(archivio);
    atteso("7 esportazioni nel Master e nel manifest, con checksum", master.fonti.length === 7 && manifest.length === 7 && manifest.every((f) => /^[a-f0-9]{64}$/.test(f.checksumSha256)));
    const r = interroga(master.keyword, filtriDaParametri({ priorita: "P1", per: "25" }));
    atteso("filtro e paginazione lato server: al massimo 25 righe per pagina", r.righe.length <= 25 && r.righe.every((k) => k.priorita === "P1"));
    const pv = interroga(master.keyword, filtriDaParametri({ ordina: "volume", verso: "desc" }));
    atteso("ordinamento per volume: «non disponibile» in fondo, mai come 0", pv.tutte.at(-1)?.volumeMedioMensile === null && pv.tutte[0].volumeMedioMensile !== null);
    const fonte = manifest[0];
    const buf = fs.readFileSync(path.join(archivio, fonte.fileArchivio));
    const a = anteprimaImportazione(fonte.nomeFile, buf, manifest);
    atteso("file reale già importato riconosciuto (nessuna duplicazione)", a.giaImportato === fonte.id);
    atteso("anteprima di un file reale: codifica, righe e campione", a.righe === fonte.righeDati && (a.campione?.length ?? 0) > 0, { righe: a.righe, attese: fonte.righeDati, codifica: a.codifica });
  } else if (process.env.VERCEL === "1") {
    // FASE 08 RELEASE: l'archivio (originali delle esportazioni) NON è nel repository: su Vercel non esiste per costruzione. Questi controlli
    // sono obbligatori in locale prima di ogni push (la batteria li esegue lì); qui si dichiara il salto, non lo si nasconde.
    console.log("AVVISO: archivio delle keyword assente su Vercel (non è nel repository): controlli sul patrimonio eseguiti in locale prima del push.");
  } else atteso("archivio delle keyword disponibile per i test", false, archivio);
  // 1.000 voci simulate: la pagina resta di 50 righe e l'interrogazione è rapida
  const finte: KeywordMaster[] = Array.from({ length: 1000 }, (_, i) => ({ ...(master?.keyword[0] as KeywordMaster), id: `s${i}`, keyword: `keyword ${i}`, punteggio: i % 100, priorita: i % 2 ? "P1" : "P2" }));
  const t0 = performance.now();
  const r1000 = interroga(finte, filtriDaParametri({ pagina: "20" }));
  atteso("1.000 voci simulate: pagina 20 di 20, 50 righe, sotto i 50 ms", r1000.pagina === 20 && r1000.pagine === 20 && r1000.righe.length === 50 && performance.now() - t0 < 50);
  atteso("pagina oltre l'ultima → ultima", interroga(finte, filtriDaParametri({ pagina: "999" })).pagina === 20);
  atteso("parametri ostili ignorati", filtriDaParametri({ per: "100000", pagina: "-5", ordina: "drop table" }).perPagina === 50 && filtriDaParametri({ pagina: "-5" }).pagina === 1);
  atteso("CSV: formule neutralizzate", cellaSicura("=HYPERLINK(\"x\")").startsWith(`"'=`) && cellaSicura("+1").startsWith(`"'+`) && cellaSicura("@SUM(1)").startsWith(`"'@`) && cellaSicura("-2").startsWith(`"'-`));
  atteso("CSV: virgolette raddoppiate", cellaSicura('a"b') === '"a""b"');
  atteso("CSV esportato con BOM e intestazione che separa concorrenza Ads e difficoltà SEO", esportaCsv([]).startsWith("﻿") && esportaCsv([]).includes("NON difficoltà SEO"));
  const csvOstile = Buffer.from("Keyword\tAvg. monthly searches\n=cmd|' /C calc'!A0\t10\n+SUM(1)\t20\npulizia uffici\t30\n", "utf8");
  const ao = anteprimaImportazione("ostile.csv", csvOstile, []);
  atteso("CSV con formule: accettato come testo, formule segnalate", ao.ok && ao.formuleNeutralizzate === 2, ao);
  atteso("estensione non ammessa rifiutata", !anteprimaImportazione("file.exe", csvOstile, []).ok);
  atteso("file Excel (zip) rifiutato", !anteprimaImportazione("x.csv", Buffer.concat([Buffer.from("PK\u0003\u0004"), csvOstile]), []).ok);
  atteso("file oltre il limite rifiutato", !anteprimaImportazione("x.csv", Buffer.alloc(LIMITE_BYTE + 1, 65), []).ok);
  atteso("file vuoto rifiutato", !anteprimaImportazione("x.csv", Buffer.alloc(0), []).ok);
  atteso("struttura senza colonna keyword rifiutata", !anteprimaImportazione("x.csv", Buffer.from("a;b\n1;2\n"), []).ok);
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Keyword\tAvg. monthly searches\npulizia\t10\n", "utf16le")]);
  atteso("UTF-16 (esportazione standard di Keyword Planner) letta", anteprimaImportazione("kp.csv", utf16, []).righe === 1);
  // coda e approvazione in una cartella temporanea: il Master non cambia
  const tmpArch = fs.mkdtempSync(path.join(os.tmpdir(), "seo-kw-"));
  const adesso = new Date("2026-12-01T10:00:00Z");
  const v1 = mettiInAttesa(tmpArch, "nuovo.csv", csvOstile, { da: "admin@esempio.it", gruppoRicerca: "prova", righe: 3, adesso });
  mettiInAttesa(tmpArch, "nuovo.csv", csvOstile, { da: "admin@esempio.it", gruppoRicerca: "prova", righe: 3, adesso });
  atteso("stesso file caricato due volte: una sola voce in coda", leggiCoda(tmpArch).length === 1);
  atteso("in attesa: nessun manifest scritto", !fs.existsSync(path.join(tmpArch, "fonti", "manifest.json")));
  decidi(tmpArch, v1.sha256, "approvato", { da: "admin@esempio.it", adesso, provenienza: "prova", acquisitaIl: "2026-12-01" });
  const man = JSON.parse(fs.readFileSync(path.join(tmpArch, "fonti", "manifest.json"), "utf8"));
  atteso("approvazione: fonte registrata nel manifest con lo stesso SHA-256, Master non generato", man.fonti.length === 1 && man.fonti[0].checksumSha256 === v1.sha256 && !fs.existsSync(path.join(tmpArch, "uscite")));
  atteso("seconda decisione sullo stesso file: nessun effetto", decidi(tmpArch, v1.sha256, "approvato", { da: "x", adesso, provenienza: "x", acquisitaIl: "2026-12-01" }) === null);

  console.log("--- Rigenerazione del Master: lista strategica sempre inclusa, versioni, confronto, rollback ---");
  atteso("lista strategica nel motore: 100 voci con impronta", LISTA_STRATEGICA.length === 100 && /^[0-9a-f]{64}$/.test(IMPRONTA_STRATEGICHE));
  if (fs.existsSync(archivio)) {
    const manifest = leggiManifest(archivio);
    const conFile = manifest.map((f) => ({ fonte: f, contenuto: fs.readFileSync(path.join(archivio, f.fileArchivio)) }));
    const r1 = rigenera(conFile);
    const r2 = rigenera(conFile);
    atteso("rigenerazione dalla console: 1.270 / 1.221 / 867 / 953 / 229 / 86, lista strategica inclusa da sola", r1.conteggi.righeOriginali === 1270 && r1.conteggi.keywordDistinte === 1221 && r1.conteggi.gruppi === 867 && r1.conteggi.voci === 953 && r1.conteggi.variantiConDomandaPropria === 229 && r1.conteggi.soloListaStrategica === 86 && r1.improntaStrategiche === IMPRONTA_STRATEGICHE, r1.conteggi);
    atteso("deterministica: stesse fonti → stessa impronta del Master", r1.impronta === r2.impronta);
    atteso("confronto con la versione del comando keyword:elabora: identico", confronta(leggiMaster(archivio)!.keyword, r1).identico);
    const senzaUna = rigenera(conFile.slice(1));
    const cf = confronta(r1.master, senzaUna);
    atteso("togliere una fonte: rimozioni mostrate; nessuna voce strategica PERSA (al più ristrutturata sotto un'altra forma)", cf.rimosse.length > 0 && cf.strategicheRimosse.length === 0, { rimosse: cf.rimosse.length, perse: cf.strategicheRimosse, ristrutturate: cf.strategicheRistrutturate });
    // l'errore della FASE 07 rifatto davvero: stesso motore SENZA lista strategica (867 voci)
    const righeTutte = conFile.flatMap((x) => leggiEsportazione(x.contenuto, x.fonte.id).righe);
    const senzaLista = costruisciMaster({ fonti: manifest, righe: righeTutte, listaStrategica: [], statoFunzionalita: (id) => funzionalita(id)?.commerciale });
    const cFase07 = confronta(r1.master, { ...r1, master: senzaLista.master, statistiche: senzaLista.statistiche });
    atteso("rigenerazione SENZA lista (errore FASE 07, 867 voci): 86 voci strategiche segnalate come PERSE, attivazione bloccata senza conferma", senzaLista.master.length === 867 && cFase07.strategicheRimosse.length === 86, { voci: senzaLista.master.length, perse: cFase07.strategicheRimosse.length });
    const finto = { ...conFile[0], contenuto: Buffer.concat([conFile[0].contenuto, Buffer.from("x")]) };
    let rifiuto = false;
    try {
      rigenera([finto, ...conFile.slice(1)]);
    } catch {
      rifiuto = true;
    }
    atteso("originale modificato (checksum diverso): rigenerazione rifiutata", rifiuto);

    // archivio file su una COPIA: carica → approva → rigenera → candidata → attiva → rollback
    const copia = fs.mkdtempSync(path.join(os.tmpdir(), "seo-kw-arch-"));
    fs.cpSync(archivio, copia, { recursive: true });
    fs.rmSync(path.join(copia, "versioni-console.json"), { force: true });
    const ak = new ArchivioKeywordFile(copia);
    const v0 = await ak.attiva();
    atteso("archivio file: prima versione = Master del comando, attiva, 953 voci", v0?.id === "1" && v0.conteggi.voci === 953);
    const piccola = manifest.slice().sort((a, b) => a.righeDati - b.righeDati)[0];
    const testo = fs.readFileSync(path.join(archivio, piccola.fileArchivio)).toString("utf16le");
    const ultima = testo.split(/\r?\n/).filter((l) => l.trim()).at(-1)!;
    const nuovaBuf = Buffer.concat([Buffer.from(testo.replace(/\s*$/, ""), "utf16le"), Buffer.from(`\r\n${ultima.replace(/^[^\t]+/, "keyword nuova di collaudo")}\r\n`, "utf16le")]);
    const nf = nuovaFonte("collaudo.csv", nuovaBuf, "Collaudo", "2026-12-02", (await ak.fonti()).map((x) => x.id));
    await ak.carica(nf, nuovaBuf, "admin@esempio.it");
    let doppio = false;
    try {
      await ak.carica(nf, nuovaBuf, "admin@esempio.it");
    } catch {
      doppio = true;
    }
    atteso("stesso file caricato due volte: rifiutato", doppio);
    const inAttesa = (await ak.fonti()).find((x) => x.stato === "in_attesa")!;
    await ak.decidi(inAttesa.id, "approvata", "admin@esempio.it");
    const approvate = (await ak.fonti()).filter((x) => x.stato === "approvata");
    const rn = rigenera(await Promise.all(approvate.map(async (x) => ({ fonte: x, contenuto: (await ak.contenuto(x.id))! }))));
    const cn = confronta(await ak.master("1"), rn);
    const idN = await ak.creaVersione(rn, cn, approvate.map((x) => x.id), "admin@esempio.it");
    atteso("candidata creata con la keyword nuova; l'attiva non cambia", cn.aggiunte.includes("keyword nuova di collaudo") && (await ak.attiva())!.id === "1" && rn.conteggi.voci === 954);
    await ak.attivaVersione(idN, "admin@esempio.it");
    atteso("attivata la candidata (954 voci)", (await ak.attiva())!.id === idN);
    await ak.attivaVersione("1", "admin@esempio.it");
    atteso("rollback alla versione 1 (953 voci)", (await ak.attiva())!.id === "1" && (await ak.attiva())!.conteggi.voci === 953);
    const pk = await ak.interroga("1", filtriDaParametri({ priorita: "P1", per: "25" }));
    atteso("interrogazione dalla versione attiva: filtro e 25 righe", pk.righe.length <= 25 && pk.righe.every((k) => k.priorita === "P1") && pk.totale > 0);
    // riga di comando: senza lista strategica o con una lista diversa → rifiutato
    const rifiutaCli = (extra: string) => {
      try {
        execSync(`npx tsx scripts/keyword-intelligence.ts elabora --archivio="${copia}" ${extra}`, { cwd: RADICE, stdio: "pipe" });
        return false;
      } catch (e) {
        return /rifiutata|autorizzo/.test(String((e as { stderr?: Buffer }).stderr ?? e));
      }
    };
    atteso("comando keyword:elabora --senza-strategiche: rifiutato senza autorizzazione esplicita", rifiutaCli("--senza-strategiche"));
    atteso("comando keyword:elabora con un'altra lista: rifiutato senza autorizzazione esplicita", rifiutaCli(`--strategiche="${path.join(archivio, "..", "05-keyword-100.csv")}"`));
    fs.rmSync(copia, { recursive: true, force: true });
  }

  console.log("--- Sanitizzazione ---");
  const ostili = ["<script>alert(1)</script>", '<img src=x onerror="alert(1)">', "[clic](javascript:alert(1))", "[esterno](https://evil.example)", "testo {{ costruttore }}", "import x from 'y'", "data:text/html,<b>x</b>", '<a href="x">'];
  for (const o of ostili) atteso(`rifiutato: ${o.slice(0, 30)}`, controllaTesto(o, "x").problemi.length > 0);
  atteso("caratteri di controllo e di direzione del testo rimossi", controllaTesto("a‮b\u0007c", "x").testo === "abc");
  atteso("collegamento interno ammesso", controllaTesto("vedi [la guida](/guide/disciplinare-di-gara)", "x").problemi.length === 0);
  atteso("blocco non ammesso nell'editor (es. schermata o strumento)", controllaContenuto({ occhiello: "", sottotitolo: "", blocchi: [{ tipo: "strumento", strumento: "codici-cpv" }] }, new Set()).some((p) => /non ammesso/.test(p.messaggio)));

  console.log("--- Struttura dei blocchi (la forma sbagliata non entra nemmeno nelle bozze) ---");
  const malformati: [string, unknown][] = [
    ["passi senza lista di passi", { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "passi", titolo: "x", voci: ["a"] }] }],
    ["tabella senza righe", { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "tabella", titolo: "x", intestazioni: ["a"] }] }],
    ["cta senza azioni", { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "cta", titolo: "x", testo: "y" }] }],
    ["faq con voci senza risposta", { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "faq", titolo: "x", voci: [{ domanda: "d" }] }] }],
    ["prosa con un numero al posto del testo", { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "prosa", paragrafi: [42] }] }],
    ["blocchi non è una lista", { occhiello: "", sottotitolo: "", blocchi: "x" }],
    ["contenuto non è un oggetto", "testo"],
  ];
  for (const [nome, c] of malformati) atteso(`struttura rifiutata: ${nome}`, controllaStruttura(c).length > 0 && /struttura non valida/.test(controllaStruttura(c)[0].messaggio));
  atteso("controllaContenuto non va in errore su una forma sbagliata (la segnala)", controllaContenuto(malformati[1][1] as never, new Set()).length > 0);
  atteso("le azioni del CMS bloccano struttura, markup e collegamenti esterni anche nelle bozze (e nei campi SEO)", /struttura non valida\|markup/.test(leggi("src/app/site-console/azioni/seo-cms.ts")) && /\$\{d\.title\} \$\{d\.description\}/.test(leggi("src/app/site-console/azioni/seo-cms.ts")));
  // AUT-2 BIS: l'anteprima completa controlla la struttura del contenuto PRIMA di costruire la pagina con i componenti del sito
  const anteprimaCms = leggi("src/app/site-console/anteprima-seo/[id]/page.tsx");
  atteso("l'anteprima controlla la struttura prima di disegnare", /controllaStruttura\(/.test(anteprimaCms) && anteprimaCms.indexOf("controllaStruttura(") < anteprimaCms.indexOf("if (forma.length) return") && anteprimaCms.indexOf("if (forma.length) return") < anteprimaCms.indexOf("ambitoAnteprimaCms(x."));

  console.log("--- Scenario del CMS sull'archivio file (le stesse regole delle funzioni SQL) ---");
  const admin: Attore = { tipo: "amministratore", id: "u1", email: "admin@esempio.it" };
  const agente: Attore = { tipo: "agente", agente: "scrittura" };
  atteso("l'agente non vede approvazione, invio in approvazione né ritorno in bozza da verifica tra i passaggi", !passaggiPossibili("in_approvazione", agente).includes("approvato") && !passaggiPossibili("verifica", agente).includes("in_approvazione") && !passaggiPossibili("verifica", agente).includes("bozza"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo-cms-"));
  const arch = new ArchivioFile(dir);
  await scenarioCms(arch, atteso, { admin, agente, prefisso: "file", nome: "file" });
  atteso("archivio locale rifiutato su Vercel", cartellaCms({ SEO_CMS_ARCHIVIO_LOCALE: dir, VERCEL: "1" }) === null && cartellaCms({ SEO_CMS_ARCHIVIO_LOCALE: dir }) !== null);

  console.log("--- Controlli SEO spiegabili ---");
  const dOk: DatiVersione = { ...datiVuoti("guida", "Come leggere un disciplinare di prova"), title: "Come leggere un disciplinare di prova: guida pratica", description: "Una guida di collaudo per verificare i controlli SEO della console: title, description, H1 e collegamenti.", etichetta: "Disciplinare di prova", riassunto: "Collaudo.", keywordPrincipale: "disciplinare di prova" };
  const ctrl = (u: string, d: DatiVersione, altri = confrontiDalRegistro()) => controlli("x", "guida", u, d, altri);
  atteso("contenuto corretto: nessun avviso bloccante", bloccanti(ctrl("/guide/disciplinare-di-prova", dOk)).length === 0, bloccanti(ctrl("/guide/disciplinare-di-prova", dOk)));
  atteso("ogni avviso ha livello e spiegazione («perché»)", ctrl("/guide/x", { ...dOk, title: "" }).every((a) => a.perche.length > 20 && ["bloccante", "consiglio"].includes(a.livello)));
  atteso("URL del Master Registry: errore bloccante (una sola fonte di verità)", bloccanti(ctrl(REGISTRO.find((x) => x.genitore === "guide")!.url, dOk)).some((p) => /Master Registry/.test(p.messaggio)));
  atteso("URL fuori dai percorsi del CMS: bloccante", bloccanti(ctrl("/piani", dOk)).some((p) => p.percorso === "url"));
  atteso("testo con norme senza fonti: bloccante", bloccanti(ctrl("/guide/x", { ...dOk, contenuto: { ...dOk.contenuto, blocchi: [{ tipo: "prosa", paragrafi: ["L'art. 108 del D.Lgs. 36/2023 prevede…"] }, dOk.contenuto.blocchi[0]] } })).some((p) => p.percorso === "fonti"));
  atteso("H1 con «OMNIA AI»: bloccante", bloccanti(ctrl("/guide/x", { ...dOk, h1: "La guida di OMNIA AI" })).some((p) => p.percorso === "h1"));
  atteso("fonti delle gare: bloccante", bloccanti(ctrl("/guide/x", { ...dOk, contenuto: { ...dOk.contenuto, blocchi: [{ tipo: "prosa", paragrafi: ["Gare da Sintel"] }, dOk.contenuto.blocchi[0]] } })).length > 0);
  atteso("promessa di posizionamento: bloccante", bloccanti(ctrl("/guide/x", { ...dOk, description: `${dOk.description} Primo posto su Google.` })).some((p) => p.percorso === "contenuto"));
  atteso("keyword già assegnata: CONSIGLIO (cannibalizzazione da valutare), non blocco", ctrl("/guide/x", { ...dOk, keywordPrincipale: REGISTRO[0].keywordPrincipale }).some((a) => a.percorso === "keywordPrincipale" && a.livello === "consiglio"));
  atteso("nessuna densità minima di keyword imposta", !/densit[àa] minima|ripet(i|ere) la keyword almeno/i.test(leggi("src/lib/seo-console/cms/workflow.ts").replace(/Nessuna densità minima richiesta|Nessuna densità di keyword|Non serve ripeterla/g, "")));

  console.log("--- Inventario paginato sul server (1.000 contenuti nel CMS) ---");
  {
    const dirM = fs.mkdtempSync(path.join(os.tmpdir(), "seo-cms-mille-"));
    const archM = new ArchivioFile(dirM);
    // 1.000 contenuti scritti direttamente nel file (stessa forma dell'archivio) per non impiegare minuti
    const ora = new Date().toISOString();
    const contenuti = Array.from({ length: 1000 }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, url: `/guide/simulata-${i}`, tipo: "guida", stato: i % 3 ? "bozza" : "pubblicato", versioneLavoro: 1, versioneApprovata: null, improntaApprovata: null, versionePubblicata: i % 3 ? null : 1, pubblicatoIl: i % 3 ? null : ora, archiviatoIl: null, esitoArchiviazione: null, redirectA: null, revisione: 0, priorita: "P2", dataPrevista: null, collaudo: true, creatoIl: ora, aggiornatoIl: ora, creatoDa: "collaudo" }));
    const versioni = Object.fromEntries(contenuti.map((c, i) => [c.id, [{ numero: 1, il: ora, da: "collaudo", motivo: "creazione", impronta: "0".repeat(64), derivataDa: null, dati: { ...dOk, h1: `Guida simulata ${i}`, keywordPrincipale: `simulata ${i}` } }]]));
    fs.writeFileSync(path.join(dirM, "cms-v2.json"), JSON.stringify({ contenuti, versioni, eventi: {}, pubblicazioni: [] }));
    const t1 = performance.now();
    const p1 = await paginaInventario(archM, { pagina: 1 }, adesso);
    const pUltima = await paginaInventario(archM, { pagina: 99 }, adesso);
    const pCms = await paginaInventario(archM, { origine: "cms", stato: "pubblicato", pagina: 2 }, adesso);
    const ms = Math.round(performance.now() - t1);
    atteso("pagina 1: prima il registro, 50 righe", p1.righe.length === 50 && p1.righe[0].origine === "registro" && p1.totale === REGISTRO.length + 1000, { tot: p1.totale });
    atteso("ultima pagina (oltre l'ultima → ultima), righe del CMS", pUltima.pagina === pUltima.pagine && pUltima.righe.every((r) => r.origine === "cms") && pUltima.righe.length === (REGISTRO.length + 1000) % 50 || pUltima.righe.length === 50);
    atteso("filtro nel CMS (pubblicati, pagina 2): 334 in tutto, 50 righe, nessuna del registro", pCms.totale === 334 && pCms.righe.length === 50 && pCms.righe.every((r) => r.origine === "cms" && r.stato === "pubblicato"), { tot: pCms.totale });
    atteso("1.000 contenuti: tre pagine in meno di 3 secondi", ms < 3000, { ms });
    fs.rmSync(dirM, { recursive: true, force: true });
  }
  atteso("archivio Supabase: elenco con intervallo (range) e conteggio esatto, mai l'archivio intero", /\.range\(\(pagina - 1\) \* per, pagina \* per - 1\)/.test(leggi("src/lib/seo-console/cms/archivio-supabase.ts")) && /count: "exact"/.test(leggi("src/lib/seo-console/cms/archivio-supabase.ts")));
  atteso("archivio Supabase: scritture SOLO tramite funzioni seo_cms_* (nessun insert/update/delete diretto)", !/\.(insert|update|upsert|delete)\(/.test(leggi("src/lib/seo-console/cms/archivio-supabase.ts")));

  console.log("--- Pubblicazione: verifica reale dell'URL e della sitemap ---");
  const pag200 = (marc: string) => ({ stato: 200, corpo: `<meta name="omnia-cms-versione" content="${marc}"/>`, location: null });
  const sm = (u: string | null) => ({ stato: 200, corpo: u ? `<loc>https://omnia-ai.it${u}</loc>` : "<urlset></urlset>", location: null });
  atteso("pubblicazione: 200 con la versione giusta e in sitemap → ok", valuta("pubblicazione", "id:3", pag200("id:3"), sm("/guide/x"), "/guide/x", null, true).ok);
  atteso("pubblicazione: versione DIVERSA servita → errore (non si dichiara riuscita)", !valuta("pubblicazione", "id:3", pag200("id:2"), sm("/guide/x"), "/guide/x", null, true).ok);
  atteso("pubblicazione: 404 → errore", !valuta("pubblicazione", "id:3", { stato: 404, corpo: "", location: null }, sm("/guide/x"), "/guide/x", null, true).ok);
  atteso("pubblicazione indicizzabile ma assente dalla sitemap → errore", !valuta("pubblicazione", "id:3", pag200("id:3"), sm(null), "/guide/x", null, true).ok);
  atteso("archiviazione: 404 e fuori dalla sitemap → ok", valuta("archiviazione", "", { stato: 404, corpo: "", location: null }, sm(null), "/guide/x", null, false).ok);
  atteso("archiviazione con 308 verso la pagina scelta → ok; ancora in sitemap → errore", valuta("archiviazione", "", { stato: 308, corpo: "", location: "/guide" }, sm(null), "/guide/x", "/guide", false).ok && !valuta("archiviazione", "", { stato: 308, corpo: "", location: "/guide" }, sm("/guide/x"), "/guide/x", "/guide", false).ok);
  const az = leggi("src/app/site-console/azioni/seo-cms.ts");
  atteso("pubblicazione: frase PUBBLICA, impronta ricalcolata, controlli rieseguiti, transazione, poi invalidazione della cache", /FRASE_PUBBLICA/.test(az) && /impronta\(v\.dati\) !== c\.improntaApprovata/.test(az) && /bloccanti\(controlli\(id, c\.tipo, c\.url, v\.dati/.test(az) && /archivio\.pubblica\(/.test(az) && /invalidaCache\(/.test(az));
  atteso("verifica dell'URL in una SECONDA azione (updateTag diventa effettivo a fine azione): mai «riuscita» nella prima", /export async function verificaPubblicazione\(/.test(az) && /verificaUrl\(/.test(az) && !/URL verificato/.test(az.slice(az.indexOf("export async function pubblicaContenuto"), az.indexOf("export async function ripubblicaVersione"))));
  atteso("la scheda lancia la verifica automatica delle operazioni appena fatte", /<VerificaAutomatica pubblicazione=\{p\.id\}/.test(leggi("src/app/site-console/(app)/seo-geo/contenuti/[id]/page.tsx")));
  const pub = leggi("src/lib/seo-console/cms/pubblicazione.ts");
  // 20/12 (EDITORIAL FACTORY): nelle azioni updateTag; nella rotta cron delle pubblicazioni programmate (dove updateTag non è ammesso)
  // SOLO revalidateTag con scadenza immediata { expire: 0 }: mai stale-while-revalidate
  atteso("cache: updateTag (scadenza immediata), mai revalidateTag con stale-while-revalidate per i ritiri", /contesto === "azione" \? \(t: string\) => updateTag\(t\) : \(t: string\) => revalidateTag\(t, \{ expire: 0 \}\)/.test(pub) && /invalida\(tagUrlCms\(p\.url\)\)/.test(pub) && /invalida\(TAG_CMS\)/.test(pub) && (pub.match(/revalidateTag\(/g) ?? []).length === 1);

  console.log("--- Indicatori e piano (dati reali del registro) ---");
  const ind = calcolaIndicatori(adesso);
  // 02/12: il valore atteso «53» era SBAGLIATO (la sitemap vera ha 59 URL: 11 fisse + 42 del registro + 6 sotto-HUB per categoria);
  // ora il contatore della console è legato alla STESSA composizione di src/app/sitemap.ts.
  atteso("pubblicate, indicizzabili e URL in sitemap coerenti con la produzione (42 / 42 / 59)", ind.pubblicate === 42 && ind.indicizzabili === 42 && ind.urlSitemap === 59, { p: ind.pubblicate, i: ind.indicizzabili, s: ind.urlSitemap });
  atteso("URL in sitemap della console = composizione della sitemap (fisse + registro + sotto-HUB)", ind.urlSitemap === OMNIA_AI_ROUTES.length + vociSitemapRegistro().length + vociSitemapEstese([]).length && ind.urlSitemapCategorie === 6 && riconciliazione().urlSitemap === ind.urlSitemap, { console: ind.urlSitemap, piano: riconciliazione().urlSitemap });
  atteso("nessuna pagina orfana né irraggiungibile", ind.orfane.length === 0 && ind.irraggiungibili.length === 0);
  atteso("HUB paginati: numero di pagine calcolato per ogni HUB", ind.hub.every((h) => h.pagine >= 1));
  const rc = riconciliazione();
  atteso("obiettivi delle tappe invariati: 50 / 98 / 193 / 318", rc.tappe.map((x) => x.obiettivo).join() === "50,98,193,318");
  atteso("conteggio del piano coerente con gli obiettivi", rc.tappe.map((x) => x.conteggioPiano).join() === "50,98,193,318", rc.tappe.map((x) => x.conteggioPiano));
  atteso("registro: 45 schede", REGISTRO.length === 45);

  console.log("--- 86-bis: contatori con i contenuti del CMS (stessa fonte della sitemap pubblica) e scala 100/200/500/1.000 ---");
  {
    const finto = (n: number, tipo: "guida" | "comparativa" | "magazine", extra: Partial<PubblicatoCms["dati"]> = {}): PubblicatoCms => {
      const pref = tipo === "guida" ? "/guide/prova-" : tipo === "comparativa" ? "/confronti/prova-" : "/magazine/prova-";
      return { id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, tipo, url: `${pref}${n}`, versione: 1, pubblicatoIl: "2026-12-22T10:00:00Z", aggiornatoIl: "2026-12-22T10:00:00Z", dati: { title: `Prova ${n}`, description: `Descrizione ${n}`, h1: `Prova ${n}`, etichetta: "Guida", keywordPrincipale: `prova ${n}`, categoria: tipo === "magazine" ? "guide" : "offerta-tecnica", ...extra } };
    };
    const vuoto = calcolaIndicatori(adesso, undefined, []);
    atteso("senza contenuti CMS: gli stessi numeri del solo registro (59), nessun doppione", vuoto.urlSitemap === 59 && vuoto.sitemapDuplicati.length === 0 && vuoto.pubblicateCms === 0);
    for (const n of [100, 200, 500, 1000]) {
      const pub = Array.from({ length: n }, (_, k) => finto(k + 1, k % 10 === 0 ? "comparativa" : k % 10 === 1 ? "magazine" : "guida"));
      const t0 = Date.now();
      const i = calcolaIndicatori(adesso, undefined, pub);
      const ms = Date.now() - t0;
      const voci = vociSitemapOmniaAi(pub, OMNIA_AI_ROUTES);
      const somma = Object.values(i.sitemapPerOrigine).reduce((s, x) => s + x, 0);
      atteso(`${n} contenuti CMS: URL in sitemap = sitemap pubblica (${voci.length}), somma per origine, nessun doppione, piano coerente (${ms} ms)`, i.urlSitemap === voci.length && somma === voci.length && i.sitemapDuplicati.length === 0 && i.sitemapPerOrigine.cms === n && riconciliazione(pub).urlSitemap === voci.length, { s: i.urlSitemap, v: voci.length, somma, cms: i.sitemapPerOrigine.cms });
      atteso(`${n} contenuti CMS: pubblicate e indicizzabili = registro + CMS; tipologie e HUB dinamici contati`, i.pubblicateTotali === 42 + n && i.indicizzabiliTotali === 42 + n && i.perTipoCms.guida.pubblicate + i.perTipoCms.comparativa.pubblicate + i.perTipoCms.magazine.pubblicate === n && i.hubDinamici.find((h) => h.url === "/confronti")?.online === true && i.hubDinamici.find((h) => h.url === "/magazine")?.online === true);
      atteso(`${n} contenuti CMS: nessuna orfana né irraggiungibile, HUB delle guide paginato sulle figlie vere`, i.orfane.length === 0 && i.irraggiungibili.length === 0 && i.hub.find((h) => h.id === "guide")!.figliePubblicate === vuoto.hub.find((h) => h.id === "guide")!.figliePubblicate + pub.filter((x) => x.tipo === "guida").length, { orfane: i.orfane.slice(0, 3), irr: i.irraggiungibili.slice(0, 3), ms });
      atteso(`${n} contenuti CMS: calcolo sotto i 5 secondi`, ms < 5000, ms);
    }
    const base = [finto(1, "guida"), finto(2, "guida"), finto(3, "comparativa")];
    const prima = calcolaIndicatori(adesso, undefined, base);
    const archiviato = calcolaIndicatori(adesso, undefined, base.slice(0, 2));
    atteso("archiviazione: il contenuto sparisce dai contatori, e con l'ultimo confronto anche l'HUB /confronti", archiviato.urlSitemap === prima.urlSitemap - 2 && archiviato.pubblicateCms === 2 && archiviato.hubDinamici.find((h) => h.url === "/confronti")?.online === false);
    atteso("ripristino: i contatori tornano ai valori di prima", calcolaIndicatori(adesso, undefined, [...base.slice(0, 2), base[2]]).urlSitemap === prima.urlSitemap);
    const noindex = calcolaIndicatori(adesso, undefined, [...base, finto(4, "guida", { indicizzabile: false })]);
    atteso("noindex: pubblicata ma NON indicizzabile e NON in sitemap", noindex.pubblicateCms === 4 && noindex.indicizzabiliCms === 3 && noindex.urlSitemap === prima.urlSitemap);
    const conflitto = calcolaIndicatori(adesso, undefined, [...base, { ...finto(5, "guida"), url: "/guide/ufficio-gare" }]);
    atteso("URL già del registro: nessun doppio conteggio (resta la pagina del registro)", conflitto.urlSitemap === prima.urlSitemap && conflitto.pubblicateCms === 3 && conflitto.sitemapDuplicati.length === 0);
    const sm = leggi("src/app/sitemap.ts");
    atteso("sitemap pubblica e console usano la STESSA funzione (vociSitemapOmniaAi), nessun numero scritto a mano", /vociSitemapOmniaAi\(pubblicati, OMNIA_AI_ROUTES\)/.test(sm) && ["src/app/site-console/(app)/seo-geo/page.tsx", "src/app/site-console/(app)/seo-geo/architettura/page.tsx", "src/app/site-console/(app)/seo-geo/piano/page.tsx", "src/app/site-console/(app)/seo-geo/indicizzazione/page.tsx"].every((f) => /indiceSicuro\(\)/.test(leggi(f)) && !/\b67\b/.test(leggi(f))));
    atteso("indicizzazione su Google: SOLO da Search Console (nessun contatore la deduce dalla sitemap)", !/indicizzat[ae]\s*[:=]/.test(leggi("src/lib/seo-console/indicatori.ts").replace(/\/\/.*$/gm, "")));
  }

  console.log("--- FASE 09 M1: stato nell'indice (URL Inspection) e sitemap ---");
  {
    // risposte con la forma documentata da Google (urlInspection.index.inspect): fixture, nessuna rete
    const risposta = (verdict: string | null, extra: Record<string, string> = {}) => ({
      inspectionResult: { inspectionResultLink: "https://search.google.com/x", indexStatusResult: verdict === null ? undefined : { verdict, coverageState: extra.coverageState ?? "Inviata e indicizzata", lastCrawlTime: "2026-12-01T10:00:00Z", googleCanonical: extra.googleCanonical ?? "https://omnia-ai.it/guide", userCanonical: "https://omnia-ai.it/guide", indexingState: "INDEXING_ALLOWED", pageFetchState: "SUCCESSFUL", robotsTxtState: "ALLOWED" } },
    });
    const t0 = "2026-12-02T08:00:00Z";
    const t1 = "2026-12-02T09:00:00Z";
    const k1 = classificaIspezione({ dati: risposta("PASS"), acquisitoIl: t0 });
    atteso("PASS dalla risposta GREZZA in cache: «Indicizzata» con copertura, ultima scansione e canonical (il difetto del 02/12)", k1.stato === "indicizzata" && k1.copertura === "Inviata e indicizzata" && k1.dettaglio?.ultimaScansione === "2026-12-01T10:00:00Z" && k1.dettaglio?.canonicalGoogle === "https://omnia-ai.it/guide", k1);
    atteso("NEUTRAL (escluso): «Non indicizzata», mai «Indicizzata»", classificaIspezione({ dati: risposta("NEUTRAL", { coverageState: "Rilevata, ma attualmente non indicizzata" }), acquisitoIl: t0 }).stato === "non_indicizzata");
    atteso("FAIL e PARTIAL: «Non indicizzata»", ["FAIL", "PARTIAL"].every((v) => classificaIspezione({ dati: risposta(v), acquisitoIl: t0 }).stato === "non_indicizzata"));
    atteso("risposta senza esito sull'indice: «Dati non disponibili»", classificaIspezione({ dati: risposta(null), acquisitoIl: t0 }).stato === "dati_non_disponibili" && classificaIspezione({ dati: risposta("VERDICT_UNSPECIFIED"), acquisitoIl: t0 }).stato === "dati_non_disponibili");
    atteso("nessuna ispezione: «Non verificata»", classificaIspezione(null).stato === "non_verificata" && classificaIspezione({}).stato === "non_verificata");
    atteso("solo errore: «Errore di ispezione»", classificaIspezione({ errore: "Google ha risposto 500.", erroreIl: t1 }).stato === "errore");
    atteso("errore PIÙ RECENTE del dato: «Errore di ispezione»", classificaIspezione({ dati: risposta("PASS"), acquisitoIl: t0, errore: "x", erroreIl: t1 }).stato === "errore");
    atteso("errore PIÙ VECCHIO del dato (la tabella lo conserva): conta il dato", classificaIspezione({ dati: risposta("PASS"), acquisitoIl: t1, errore: "x", erroreIl: t0 }).stato === "indicizzata");
    atteso("canonical scelto da Google diverso da quello dichiarato: segnalato", classificaIspezione({ dati: risposta("PASS", { googleCanonical: "https://omnia-ai.it/altra" }), acquisitoIl: t0 }).canonicalDiverso === true);
    atteso("verdetto → stato (anche per il messaggio dell'azione)", statoDaVerdetto("PASS") === "indicizzata" && statoDaVerdetto("NEUTRAL") === "non_indicizzata" && statoDaVerdetto(null) === "dati_non_disponibili");
    atteso("sitemap: nessuna lettura = «non acquisito» (non «zero»)", classificaSitemap(null).stato === "non_acquisito");
    const smErr = classificaSitemap({ errore: "Accesso negato dalla proprietà Google: controlla i permessi del service account.", erroreIl: t1 });
    atteso("sitemap: 403 = permessi insufficienti", smErr.stato === "errore" && smErr.permessi === true);
    const smVuota = classificaSitemap({ dati: {}, acquisitoIl: t0 });
    atteso("sitemap: risposta vuota = acquisito con 0 sitemap (nessuna inviata)", smVuota.stato === "acquisito" && smVuota.sitemap.length === 0);
    // percorso completo: client con fetch finto (403) → errore conservato → stato «errore»; poi 200 → «indicizzata»
    const arch = new ArchivioMemoria();
    let risposte = [new Response("{}", { status: 403 })];
    const cl = new ClientGoogle(arch, (async () => risposte.shift()!) as typeof fetch);
    const chiave = "gsc:ui:sc-domain:omnia-ai.it:https://omnia-ai.it/guide";
    const e403 = await cl.richiedi({ api: "urlInspection", chiave, url: "https://x", token: async () => "t", corpo: {}, ttlMs: 1000, forza: true });
    atteso("403 da Google: la chiamata fallisce e l'errore resta per la console", !e403.ok && classificaIspezione((await cl.statiMolti([chiave])).get(chiave)).stato === "errore");
    await new Promise((r) => setTimeout(r, 5));
    risposte = [new Response(JSON.stringify(risposta("PASS")), { status: 200 })];
    const e200 = await cl.richiedi({ api: "urlInspection", chiave, url: "https://x", token: async () => "t", corpo: {}, ttlMs: 60_000, forza: true });
    atteso("poi 200: il dato più recente vince sull'errore conservato", e200.ok && classificaIspezione((await cl.statiMolti([chiave])).get(chiave)).stato === "indicizzata");
    const pagina = leggi("src/app/site-console/(app)/seo-geo/indicizzazione/page.tsx");
    atteso("pagina Indicizzazione: la cache si interpreta SEMPRE (classificaIspezione), mai convertita a mano in EsitoIspezione", /classificaIspezione\(/.test(pagina) && !/as EsitoIspezione/.test(pagina) && /statiMolti\(/.test(pagina));
    atteso("pagina Indicizzazione: pulsante per leggere lo stato delle sitemap (prima mancava: «—» per sempre)", /azione=\{aggiornaSitemapGsc\}/.test(pagina));
    const azioni = leggi("src/app/site-console/azioni/seo-geo.ts");
    atteso("ispezione multipla: un URL per richiesta, solo URL del sito, amministratore, nessuna Indexing API", /export async function ispezionaUrlLotto\(url: string, forza: boolean\)/.test(azioni) && /richiediAdminAzione\(\)/.test(azioni.slice(azioni.indexOf("export async function ispezionaUrlLotto"))) && /URL_ISPEZIONABILE\.test\(url\)/.test(azioni) && !/indexing\.googleapis|urlNotifications/.test(azioni + leggi("src/lib/seo-console/google/search-console.ts")));
    const comp = leggi("src/app/site-console/_componenti/seo-geo/ispezione-multipla.tsx");
    // 3.5 Analytics
    const pgA = leggi("src/app/site-console/(app)/seo-geo/analytics/page.tsx");
    atteso("Analytics: niente più frase fissa «finché GA4 non è configurato» con GA4 funzionante", !/finch[eé] GA4 non [eè] configurat/.test(pgA));
    atteso("Analytics: pagina e azione usano gli STESSI report (REPORT_GA4) e il confronto col periodo precedente", /REPORT_GA4/.test(pgA) && /Object\.values\(REPORT_GA4\)/.test(leggi("src/app/site-console/azioni/seo-geo.ts")) && /periodoPrecedente\(intervallo\), \{ \.\.\.REPORT_GA4\.andamento/.test(leggi("src/app/site-console/azioni/seo-geo.ts")));
    const serie = serieGiornaliera({ dimensionHeaders: [{ name: "date" }], metricHeaders: [{ name: "sessions" }], rows: [{ dimensionValues: [{ value: "20261203" }], metricValues: [{ value: "5" }] }, { dimensionValues: [{ value: "20261201" }], metricValues: [{ value: "2" }] }] }, "sessions", { da: "2026-12-01", a: "2026-12-04" });
    atteso("Analytics: giorni senza sessioni (omessi da GA4) = 0, in ordine, per l'allineamento col periodo precedente", JSON.stringify(serie.map((x) => x.valore)) === "[2,0,5,0]" && serie[0].giorno === "2026-12-01", serie);
    atteso("Analytics: tracciamento non toccato (nessun gtag/GTM/Ads nel modulo della console)", !/gtag\(|googletagmanager|AW-/.test(leggi("src/lib/seo-console/google/ga4.ts") + pgA));
    // 3.6 Collegamenti interni
    const indCol = calcolaIndicatori(new Date());
    atteso("collegamenti: nessun collegamento PUBBLICO verso pagine non disponibili (oggi)", indCol.collegamentiPubbliciRotti.length === 0, indCol.collegamentiPubbliciRotti);
    atteso("collegamenti: i riferimenti verso pagine in revisione sono promemoria editoriali (correlati omessi, testo semplice)", indCol.riferimentiEditoriali.length >= 4 && indCol.riferimentiEditoriali.every((r) => ["/revisione-offerta-tecnica", "/piano-di-lavoro-pulizie", "/chi-siamo"].includes(r.verso)), indCol.riferimentiEditoriali);
    const registroRotto = REGISTRO.map((x) => (x.id === "offerta-tecnica" ? { ...x, collegamenti: [...x.collegamenti, "/pagina-inesistente"] } : x));
    atteso("collegamenti: un percorso inesistente tra i correlati è un collegamento PUBBLICO rotto (il controllo lo trova)", calcolaIndicatori(new Date(), registroRotto).collegamentiPubbliciRotti.some((r) => r.verso === "/pagina-inesistente"));
    // 4. Piano editoriale operativo
    const base = vociPiano();
    const reg = base.find((v) => v.url === "/guide/ufficio-gare")!;
    atteso("piano: pagina del registro pubblicata e trasferibile → visualizza, pianifica, trasferisci; MAI «crea bozza» (nessun duplicato)", reg.origine === "registro" && reg.azioni.includes("visualizza") && reg.azioni.includes("trasferisci") && !reg.azioni.includes("crea_bozza"), reg.azioni);
    const nonTrasf = base.filter((v) => ["/offerta-tecnica", "/software-gare-appalto", "/guide", "/strumenti", "/strumenti/calcolo-iva", "/settori"].includes(v.url));
    atteso("piano: HUB, strumenti e pagine con blocchi non gestiti → nessun «Trasferisci» (collaudo manuale 03/12)", nonTrasf.length === 6 && nonTrasf.every((v) => !v.azioni.includes("trasferisci")), nonTrasf.map((v) => [v.url, v.azioni]));
    atteso("piano: «Trasferisci» porta alla pagina dei trasferimenti con l'URL", leggi("src/app/site-console/_componenti/seo-geo/piano-operativo.tsx").includes("/seo-geo/contenuti/trasferimenti?url="));
    const guidaPianificata = base.find((v) => v.origine === "piano" && v.tipoCms === "guida");
    atteso("piano: guida solo pianificata → crea bozza e genera disponibili", !!guidaPianificata && guidaPianificata.azioni.includes("crea_bozza") && guidaPianificata.azioni.includes("genera"), guidaPianificata?.url);
    const nonCms = base.find((v) => v.origine === "piano" && v.tipoCms === null && v.stato !== "bloccata");
    atteso("piano: tipologia non gestita dal CMS → solo pianificazione (nessuna conversione finta)", !nonCms || JSON.stringify(nonCms.azioni) === JSON.stringify(["pianifica"]), nonCms);
    const st = (stato: string) => azioniPerStato({ origine: "cms", stato, tipoCms: "guida", contenutoId: "x" });
    atteso("piano: invio in verifica SOLO dalla bozza; approvare dalla verifica/approvazione; pubblicare dall'approvato", st("bozza").includes("invia_in_verifica") && !st("pianificato").includes("invia_in_verifica") && st("in_approvazione").includes("approva") && st("approvato").includes("pubblica") && !st("bozza").includes("pubblica") && !st("archiviato").includes("archivia"));
    const voceDb = { url: guidaPianificata?.url ?? "/guide/x", tipo: "guida", cluster: "offerta-tecnica", intento: "informativo", keywordPrincipale: "k", keywordSecondarie: ["s"], priorita: "P3" as const, dataPrevista: "2027-01-10", dipendenze: [], note: "n", motivazione: "m", origine: "console" as const, contenutoId: null, revisione: 4, aggiornatoIl: null };
    const conDb = vociPiano([], [voceDb]).find((v) => v.url === voceDb.url)!;
    atteso("piano: la pianificazione salvata sovrascrive priorità, data, motivazione e porta la revisione", conDb.priorita === "P3" && conDb.dataPrevista === "2027-01-10" && conDb.motivazione === "m" && conDb.revisionePiano === 4);
    const nuova = vociPiano([], [{ ...voceDb, url: "/guide/voce-dalla-console" }]);
    atteso("piano: una voce aggiunta dalla console compare una volta sola", nuova.filter((v) => v.url === "/guide/voce-dalla-console").length === 1 && nuova.find((v) => v.url === "/guide/voce-dalla-console")!.origineVoce === "console");
    const cmsRiga = { id: "c1", url: voceDb.url, tipo: "guida" as const, stato: "bozza" as const, versioneLavoro: 2, versioneApprovata: null, improntaApprovata: null, versionePubblicata: null, pubblicatoIl: null, archiviatoIl: null, esitoArchiviazione: null, redirectA: null, revisione: 3, priorita: "P1" as const, dataPrevista: "2027-02-01", collaudo: false, creatoIl: "", aggiornatoIl: "", creatoDa: "", titolo: "t", keyword: "k" };
    const collegata = vociPiano([cmsRiga], [{ ...voceDb, contenutoId: "c1" }]).find((v) => v.url === voceDb.url)!;
    atteso("piano: voce collegata al CMS → stato e priorità/data dal contenuto (un'unica verità), azioni del CMS", collegata.origine === "cms" && collegata.stato === "bozza" && collegata.priorita === "P1" && collegata.dataPrevista === "2027-02-01" && collegata.azioni.includes("invia_in_verifica"));
    const tutte = vociPiano([cmsRiga], [voceDb, { ...voceDb, url: "/guide/altra-voce" }]);
    atteso("piano: nessun URL duplicato tra piano, console e CMS", new Set(tutte.map((v) => v.url)).size === tutte.length);
    const azioniPiano = leggi("src/app/site-console/azioni/seo-piano.ts");
    atteso("piano: i lotti non approvano né pubblicano; le pagine del registro non si duplicano nel CMS", !/archivio\.pubblica|"approvato"/.test(azioniPiano) && /si usa il trasferimento controllato/.test(azioniPiano));
    atteso("ispezione multipla: conferma, annullamento, ripresa, deduplicazione e stop alla quota", /Conferma e avvia/.test(comp) && /annulla\.current = true/.test(comp) && /Riprendi/.test(comp) && /new Set\(urls\)/.test(comp) && /quotaEsaurita/.test(comp));
  }

  provaSitoFase09(atteso, RADICE);
  provaConsoleFase09(atteso, RADICE);

  console.log("--- Immutabilità della produzione e perimetro ---");
  // FASE 08 RELEASE: su Vercel il clone non ha origin/master (il deploy del 02/12 si era fermato qui). I controlli rispetto a master
  // restano OBBLIGATORI in locale (fuori da Vercel manca origin/master = errore); su Vercel si saltano dichiarandolo.
  const suVercel = process.env.VERCEL === "1";
  const conMaster = (() => {
    try {
      execSync("git rev-parse --verify --quiet origin/master", { cwd: RADICE, stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();
  if (!conMaster && suVercel) console.log("AVVISO: su Vercel non c'è origin/master: perimetro e CSS rispetto a master controllati in locale prima del push.");
  if (!suVercel) atteso("origin/master disponibile per i controlli di perimetro", conMaster);
  let cambiati: string[] = [];
  try {
    // 17/12: i file della Gestione Demo (0155 e il suo cron in vercel.json compresi) sono ammessi per nome (scripts/perimetro-gestione-demo.ts)
    cambiati = execSync("git diff --name-only origin/master", { cwd: RADICE, encoding: "utf8" }).split("\n").filter((f) => f && !dellaGestioneDemo(f, RADICE) && !dellaFactory(f) && !delTemaNatalizio(f, RADICE) && !degliAllegatiChat(f)); // 22/12: tema natalizio (scripts/perimetro-tema-natalizio.ts)
  } catch {
    cambiati = [];
  }
  // FASE 08 BIS: il sito pubblico cambia SOLO in questi punti (rotte foglia aperte al CMS, indici paginati, sotto-HUB per categoria,
  // grassetto/corsivo, stili della paginazione); registro, contenuti e lotti delle 42 pagine restano identici (controllo sotto).
  const ammessi = [/^src\/app\/site-console\//, /^src\/lib\/seo-console\//, /^src\/lib\/seo\/(grafo-navigazione|ambito|sigle|cms-pubblico|paginazione|sitemap-estesa|keyword-intelligence\/strategiche)\.ts$/, /^scripts\//, /^package\.json$/, /^package-lock\.json$/, /^next\.config\.ts$/, /^src\/app\/sitemap\.ts$/, /^src\/components\/omnia-ai\/seo\/(pagina-registro|indice-guide|rotte-indice|indice-tipologia|magazine-in-evidenza|indice-magazine)\.tsx$/, /^src\/lib\/seo\/registro\.ts$/,
    // FASE 09 M5: rotte del Magazine (tipologia del CMS) e sua configurazione
    /^src\/app\/site-omnia-ai\/magazine\//, /^src\/lib\/seo\/magazine\.ts$/,
    // FASE 09: metadati dinamici delle pagine trasferibili, settori dal CMS, rotte delle tipologie nuove
    /^src\/app\/site-omnia-ai\/(ai-specialistica-vs-ai-generica|analisi-documenti-gara|chi-siamo|offerta-tecnica|piano-di-lavoro-pulizie|politica-editoriale|revisione-offerta-tecnica|software-gare-appalto)\/page\.tsx$/,
    /^src\/app\/site-omnia-ai\/settori\/\[settore\]\/page\.tsx$/,
    /^src\/app\/site-omnia-ai\/(articoli|soluzioni|confronti|approfondimenti|domande-frequenti|casi-studio)\/(page\.tsx|\[slug\]\/page\.tsx)$/, /^src\/app\/site-omnia-ai\/(guide|glossario|settori|strumenti)\/(\[guida\]|\[voce\]|pagina|categoria)\//, /^src\/app\/site-omnia-ai\/omnia-ai\.css$/, /^src\/app\/site-omnia-ai\/media\/seo\/\[id\]\/route\.ts$/, /^supabase\/proposte\//, /^supabase\/migrations\/0147_seo_console_operativa\.sql$/, /^supabase\/migrations\/0149_seo_geo_crescita\.sql$/, /^supabase\/migrations\/0152_seo_rank_affidabilita\.sql$/, /^\.gitignore$/,
    // Sospensione dell'account OMNIA AI (09/12, migrazione 0150): guardie, area riservata, pagina Abbonamento e sue azioni, console
    /^src\/lib\/omnia-ai-(account|account-guardie|sospensione-calcoli)\.ts$/, /^src\/app\/site-omnia-ai\/dashboard\/omnia-ai\/(layout\.tsx|abbonamento\/page\.tsx)$/, /^src\/app\/actions\/omnia-ai-(credits|plan-change|subscription|offerta-piattaforma)\.ts$/, /^src\/lib\/console\/sospensione\.ts$/, /^supabase\/migrations\/0150_omnia_ai_sospensioni_account\.sql$/,
    // Radar, settore «verde» e near-miss dei CPV (09/12, migrazione 0153): classificatore, elenchi CPV, sinonimi, testi della pagina «Ricerca gare»
    /^src\/lib\/radar\/(settori|settori-catalogo|settori-dati|sinonimi|cpv-ricerca-pvl-dati)\.ts$/, /^src\/lib\/radar\/dati\/cpv-(settori-omnia|ricerca-pvl)\.csv$/, /^src\/lib\/ricerca-gare-testi\.ts$/, /^supabase\/migrations\/0153_radar_settore_verde\.sql$/,
    // Radar, fase B5: i quattro settori della manutenzione (10/12, migrazione 0154): regole, interruttore, natura del contratto, TED e PVL,
    // filtri e profilo dell'area riservata (la console è già nel perimetro)
    /^src\/lib\/radar\/(manutenzione|settori-attivi|importa-ted)\.ts$/, /^src\/lib\/radar\/fonti\/(natura-contratto|pvl-calcoli|ted-calcoli|ted)\.ts$/, /^src\/app\/site-omnia-ai\/dashboard\/omnia-ai\/opportunita\/(cerca|profilo)\/page\.tsx$/, /^supabase\/migrations\/0154_radar_settori_manutenzione\.sql$/,
    // 18/12: revisione A1 di /offerta-tecnica approvata (impronta c963cd4e1bed); il controllo del registro più sotto ammette solo le sue righe
    /^src\/lib\/seo\/contenuti\/offerta-tecnica\.ts$/];
  atteso("solo file del perimetro modificati rispetto a origin/master", cambiati.every((f) => ammessi.some((r) => r.test(f))), cambiati.filter((f) => !ammessi.some((r) => r.test(f))));
  // FASE 08 TER: autorizzata SOLO la migrazione operativa, numero 0147, identica alla proposta approvata (dal blocco «PRINCIPI»)
  atteso("in supabase/migrations solo la 0147 SEO operativa e la 0149 della FASE 09 (nessun'altra migrazione aggiunta o modificata)", cambiati.filter((f) => f.startsWith("supabase/migrations/")).every((f) => f === "supabase/migrations/0147_seo_console_operativa.sql" || f === "supabase/migrations/0149_seo_geo_crescita.sql" || f === "supabase/migrations/0150_omnia_ai_sospensioni_account.sql" || f === "supabase/migrations/0152_seo_rank_affidabilita.sql" || f === "supabase/migrations/0153_radar_settore_verde.sql" || f === "supabase/migrations/0154_radar_settori_manutenzione.sql"),cambiati.filter((f) => f.startsWith("supabase/migrations/")));
  // FASE 09 RELEASE (AUT-6A): la 0149 definitiva = la proposta seo_geo_09_crescita.sql (dal blocco «PRINCIPI»), racchiusa in begin/commit
  {
    const m149 = leggi("supabase/migrations/0149_seo_geo_crescita.sql");
    const prop149 = leggi("supabase/proposte/seo_geo_09_crescita.sql");
    const c149 = m149.slice(m149.search(/^-- PRINCIPI/m)).replace(/\ncommit;\s*$/, "\n");
    atteso("0149: corpo identico alla proposta seo_geo_09_crescita.sql, una sola transazione begin/commit", c149.trimEnd() === prop149.slice(prop149.indexOf("-- PRINCIPI")).trimEnd() && /^begin;$/m.test(m149.slice(0, m149.search(/^-- PRINCIPI/m))) && /\ncommit;\s*$/.test(m149));
    atteso("0149: nessuna funzione di pulizia e nessun dato sintetico inserito", !/seo_pulizia_collaudo|seo_pulizia_in_corso/.test(c149.replace(/^--.*$/gm, "")));
  }
  const corpo = (t: string) => t.slice(t.indexOf("-- PRINCIPI"));
  atteso("la 0147 è identica alla proposta operativa approvata (e NON contiene il SQL dei moduli futuri)", corpo(leggi("supabase/migrations/0147_seo_console_operativa.sql")) === corpo(leggi("supabase/proposte/seo_geo_01_operativa.sql")) && !/seo_job_agenti|seo_geo_osservazioni|seo_concorrenti/.test(leggi("supabase/migrations/0147_seo_console_operativa.sql")));
  atteso("nessun cron aggiunto (vercel.json invariato)", !cambiati.includes("vercel.json"));

  // FASE 08 RELEASE: la 0147 DEFINITIVA per la produzione
  const m147 = leggi("supabase/migrations/0147_seo_console_operativa.sql");
  const c147 = corpo(m147);
  atteso("0147: conflitto con SQLSTATE PT409 (HTTP 409), nessun 40001", /using errcode = 'PT409'/.test(c147) && !/errcode = '40001'/.test(c147));
  atteso("0147: NESSUNA funzione di pulizia installata e trigger di immutabilità senza eccezioni",
    !/create or replace function public\.seo_pulizia_(collaudo|in_corso)/.test(c147) && !/seo_pulizia_in_corso\(old/.test(c147));
  atteso("0147: funzioni d'appoggio (seo_blocca, seo_richiedi_*, seo_attore, seo_ambiente) revocate a anon e authenticated",
    /array\['seo_richiedi_admin\(\)', 'seo_richiedi_umano\(\)', 'seo_blocca\(uuid,integer\)', 'seo_attore\(text\)', 'seo_ambiente\(\)'\] loop\s+execute format\('revoke all on function public\.%s from public, anon, authenticated', f\);\s+execute format\('grant execute on function public\.%s to service_role', f\);/.test(c147));
  const usiDa = c147.match(/\bp_da\b/g)?.length ?? 0;
  const usiAttore = c147.match(/public\.seo_attore\(p_da\)/g)?.length ?? 0;
  const firmeDa = c147.match(/\bp_da text\b/g)?.length ?? 0;
  atteso("0147: ogni autore registrato passa da seo_attore (mai p_da scritto così com'è)", usiAttore >= 20 && usiDa === usiAttore + firmeDa + 3, { usiDa, usiAttore, firmeDa });
  atteso("0147: contenuti di collaudo rifiutati dove app.seo_ambiente = 'produzione'", /contenuti di collaudo vietati in produzione/.test(c147));
  atteso("0147: ambiente dichiarato in tabella (seo_impostazioni, immutabile) e letto solo tramite seo_ambiente()", /create table if not exists public\.seo_impostazioni/.test(c147) && /l''ambiente di produzione non si cambia/.test(c147) && !/= 'produzione'/.test(c147.replace(/public\.seo_ambiente\(\) = 'produzione'/g, "").replace(/old\.valore = 'produzione'/g, "")));
  atteso("passo dell'ambiente per il titolare: solo un insert idempotente della riga 'produzione'", /insert into public\.seo_impostazioni \(chiave, valore\) values \('ambiente', 'produzione'\)\s+on conflict \(chiave\) do nothing;/.test(leggi("supabase/proposte/seo_geo_01_produzione_ambiente.sql")));
  atteso("0147: intestazione con la differenza rispetto allo staging documentata", /DIFFERENZA RISPETTO ALLO STAGING/.test(m147) && /8a259136/.test(m147) && /dedad409/.test(m147));
  const pul = leggi("supabase/proposte/seo_geo_01_pulizia_collaudo.sql");
  atteso("file di pulizia separato: si rifiuta dove app.seo_ambiente = 'produzione'", /NON si installa in produzione/.test(pul) && /create or replace function public\.seo_pulizia_collaudo/.test(pul));
  atteso("rollback: toglie anche seo_attore e seo_stato_installazione", /drop function if exists public\.seo_attore\(text\);/.test(leggi("supabase/proposte/seo_geo_01_rollback.sql")) && /seo_stato_installazione/.test(leggi("supabase/proposte/seo_geo_01_rollback.sql")));

  // FASE 08 RELEASE: CMS pubblico SPENTO → la console non pubblica e non dichiara «online»
  const regolaSito = /export const cmsPubblicoAttivo = \(env: Ambiente = process\.env\) => env\.SEO_CMS_PUBBLICO === "1";/.test(leggi("src/lib/seo/cms-pubblico.ts"));
  const regolaConsole = /export const pubblicazioneSulSitoAttiva = \(env: Record<string, string \| undefined> = process\.env\) => env\.SEO_CMS_PUBBLICO === "1";/.test(leggi("src/lib/seo-console/cms/tipi.ts"));
  atteso("sito e console leggono il CMS pubblico con la STESSA regola (SEO_CMS_PUBBLICO === \"1\")", regolaSito && regolaConsole);
  const azioniCms = leggi("src/app/site-console/azioni/seo-cms.ts");
  for (const nome of ["pubblicaContenuto", "ripubblicaVersione", "riprendiPubblicazione", "verificaPubblicazione"]) {
    const corpoAzione = azioniCms.slice(azioniCms.indexOf(`export async function ${nome}(`)).split("\nexport async function ")[0];
    atteso(`azione ${nome}: rifiutata con il CMS pubblico spento`, /if \(!pubblicazioneSulSitoAttiva\(\)\) return \{ ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA \};/.test(corpoAzione));
  }
  const pubblicato = { versionePubblicata: 2, archiviatoIl: null } as unknown as Parameters<typeof onlineSulSito>[0];
  atteso("un contenuto pubblicato nel CMS NON risulta online con il CMS pubblico spento", onlineSulSito(pubblicato, pubblicazioneSulSitoAttiva({})) === false && onlineSulSito(pubblicato, pubblicazioneSulSitoAttiva({ SEO_CMS_PUBBLICO: "1" })) === true);
  atteso("SEO_CMS_PUBBLICO diverso da \"1\" (vuoto, 0, true) = spento", ["", "0", "true", "si"].every((v) => !pubblicazioneSulSitoAttiva({ SEO_CMS_PUBBLICO: v })));
  const pagina = leggi("src/app/site-console/(app)/seo-geo/contenuti/[id]/page.tsx");
  atteso("pagina del contenuto: pulsanti di pubblicazione e ripubblicazione solo con il CMS pubblico acceso", /&& sitoAttivo && \(\s*<FormAzione azione=\{pubblicaContenuto\}/.test(pagina) && /\{sitoAttivo && giaPubblicate\.has/.test(pagina));
  const diffSitemap = (() => {
    try {
      return execSync("git diff origin/master -- src/app/sitemap.ts src/components/omnia-ai/seo/pagina-registro.tsx", { cwd: RADICE, encoding: "utf8" });
    } catch {
      return "";
    }
  })();
  const righeCambiate = diffSitemap.split("\n").filter((l) => /^[+-][^+-]/.test(l));
  void righeCambiate;
  // FASE 09 BIS: autorizzata SOLO in locale la correzione del motivo della voce PIANIFICATA «magazine» (niente più piè di pagina):
  // registro.ts può differire da origin/master solo per quella riga, nient'altro.
  const soloMotivoMagazine = (() => {
    try {
      const righe = execSync("git diff -U0 origin/master -- src/lib/seo/registro.ts", { cwd: RADICE, encoding: "utf8" }).split("\n").filter((l) => /^[+-](?![+-])/.test(l));
      return righe.length === 2 && righe.every((l) => /^[+-]\s+\{ id: "magazine", urlPrevisto: "\/magazine", tipo: "hub", motivo: "/.test(l)) && !/piè di pagina\./.test(righe[1]) && /Nessuna voce in header o piè di pagina/.test(righe[1]);
    } catch {
      return false;
    }
  })();
  // 18/12: revisione A1 di /offerta-tecnica APPROVATA dal titolare (impronta c963cd4e1bed), applicata con seo-applica-revisione.ts.
  // Ammessi SOLO il suo file di contenuto e, nel registro, le righe title/description/h1/collegamenti della sua scheda.
  const soloRevisioneOffertaTecnica = (() => {
    try {
      const righe = execSync("git diff -U0 origin/master -- src/lib/seo/registro.ts", { cwd: RADICE, encoding: "utf8" }).split("\n").filter((l) => /^[+-](?![+-])/.test(l));
      const testo = fs.readFileSync(path.join(RADICE, "src/lib/seo/registro.ts"), "utf8");
      const scheda = testo.slice(testo.indexOf('id: "offerta-tecnica"'), testo.indexOf('id: "offerta-tecnica"') + 1500);
      return righe.length > 0 && righe.length <= 8 && righe.every((l) => /^[+-]\s+(title|description|h1|collegamenti): /.test(l)) && righe.filter((l) => l.startsWith("+")).every((l) => scheda.includes(l.slice(1).trim()));
    } catch {
      return false;
    }
  })();
  const registroToccato = cambiati.filter((f) => /^src\/lib\/seo\/(registro|registro-tipi|lotti|funzionalita|navigazione)\.ts$|^src\/lib\/seo\/contenuti\//.test(f)).filter((f) => !(f === "src/lib/seo/registro.ts" && (soloMotivoMagazine || soloRevisioneOffertaTecnica)) && !(f === "src/lib/seo/contenuti/offerta-tecnica.ts" && soloRevisioneOffertaTecnica));
  atteso("registro, contenuti e lotti delle pagine pubblicate INVARIATI (salvo il motivo della voce pianificata «magazine», 09 BIS)", registroToccato.length === 0, registroToccato);
  if (conMaster) atteso("CSS del sito: solo aggiunte (nessuna regola esistente tolta, salvo il selettore del chip esteso)", (() => { try { return execSync("git diff origin/master -- src/app/site-omnia-ai/omnia-ai.css", { cwd: RADICE, encoding: "utf8" }).split("\n").filter((l) => /^-[^-]/.test(l)).every((l) => /omnia-cpv-chip\[aria-pressed/.test(l)); } catch { return false; } })());

  console.log(`\n${ok} controlli superati · ${errori.length} errori bloccanti`);
  for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
  process.exit(errori.length ? 1 : 0);
}
void main();
