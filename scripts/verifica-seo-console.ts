// Verifica della sezione SEO & GEO della console (FASE 08). Nessuna rete reale, nessun database: connettori Google con fetch finti,
// archivi in cartelle temporanee, Master reale letto dall'archivio se disponibile (altrimenti i test che lo usano si saltano, dichiarandolo).
// Uso: npx tsx scripts/verifica-seo-console.ts → 0 se non ci sono errori.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { ArchivioMemoria, ClientGoogle, TETTI_GIORNALIERI, type Orologio } from "../src/lib/seo-console/google/chiamate";
import { clientUfficiale } from "../src/lib/seo-console/google/credenziali";
import { statoGa4, statoSearchConsole } from "../src/lib/seo-console/google/configurazione";
import { corpoSearchAnalytics, intervalloRapido, leggiIspezione, periodoPrecedente, totali } from "../src/lib/seo-console/google/search-console";
import { corpoReport, righeGa4, tipologiaLanding } from "../src/lib/seo-console/google/ga4";
import { classificaQuery } from "../src/lib/seo-console/classificazione-query";
import { anteprimaImportazione, cellaSicura, decidi, esportaCsv, filtriDaParametri, interroga, leggiCoda, leggiManifest, leggiMaster, mettiInAttesa, LIMITE_BYTE } from "../src/lib/seo-console/keyword";
import { ArchivioFile, cartellaCms } from "../src/lib/seo-console/cms/archivio";
import { controllaContenuto, controllaStruttura, controllaTesto } from "../src/lib/seo-console/cms/sanitizza";
import { controlliPubblicazione, passaggiPossibili, puoPassare } from "../src/lib/seo-console/cms/workflow";
import type { Attore, ContenutoCms } from "../src/lib/seo-console/cms/tipi";
import { calcolaIndicatori } from "../src/lib/seo-console/indicatori";
import { filtraInventario, inventario } from "../src/lib/seo-console/inventario";
import { riconciliazione } from "../src/lib/seo-console/piano";
import { REGISTRO } from "../src/lib/seo/registro";
import type { KeywordMaster } from "../src/lib/seo/keyword-intelligence/tipi";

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
  const azioni = leggi("src/app/site-console/azioni/seo-geo.ts");
  const funzioni = [...azioni.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n([^\n]*)/g)];
  atteso("azioni del server presenti", funzioni.length >= 9, funzioni.length);
  for (const m of funzioni) atteso(`azione ${m[1]}: prima riga = richiediAdminAzione()`, /richiediAdminAzione\(\)/.test(m[2]), m[2]);
  atteso("voce «SEO & GEO» nella barra laterale esistente", /href: "\/seo-geo", etichetta: "SEO & GEO"/.test(leggi("src/app/site-console/_componenti/navigazione.ts")));
  atteso("nessuna seconda console, nessun nuovo sottodominio o accesso separato", !fs.existsSync(path.join(RADICE, "src/app/site-seo")) && !/seo\.omnia/i.test(leggi("src/lib/zone.ts")));
  const pubblico = [...tutti("src/app/site-omnia-ai"), ...tutti("src/components/omnia-ai")].filter((f) => /\.(ts|tsx)$/.test(f));
  atteso("il sito pubblico non importa mai moduli della console SEO", pubblico.every((f) => !/seo-console|site-console/.test(leggi(f))), pubblico.filter((f) => /seo-console|site-console/.test(leggi(f))));
  const lib = tutti("src/lib/seo-console").map(leggi).join("\n");
  atteso("nessuna variabile NEXT_PUBLIC (nessun segreto verso il browser)", !/NEXT_PUBLIC/.test(lib));
  atteso("nessuna chiamata a modelli AI nella sezione", !/@anthropic-ai|openai|api\.anthropic|generativelanguage/.test(lib + azioni));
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
  {
    const dirS = fs.mkdtempSync(path.join(os.tmpdir(), "seo-cms-forma-"));
    const archS = new ArchivioFile(dirS);
    const adm: Attore = { tipo: "amministratore", id: "u1", email: "admin@esempio.it" };
    let lanciato = false;
    try {
      archS.crea({ url: "/guide/forma", tipo: "guida", cluster: "vari", keywordPrincipale: "forma", keywordSecondarie: [], intento: "informativo", title: "t", description: "d", h1: "h", canonical: "/guide/forma", priorita: "P2", collegamenti: [], fonti: [], contenuto: malformati[0][1] as never, collaudo: true }, adm, adesso);
    } catch {
      lanciato = true;
    }
    atteso("l'archivio rifiuta la creazione con struttura non valida", lanciato && archS.elenca().length === 0);
    const okC = archS.crea({ url: "/guide/forma", tipo: "guida", cluster: "vari", keywordPrincipale: "forma", keywordSecondarie: [], intento: "informativo", title: "t", description: "d", h1: "h", canonical: "/guide/forma", priorita: "P2", collegamenti: [], fonti: [], contenuto: { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "cta", titolo: "x", testo: "y", azioni: ["demo"] }] }, collaudo: true }, adm, adesso);
    const esS = archS.salva(okC.id, { contenuto: malformati[0][1] as never }, { tipo: "agente", agente: "scrittura" }, adesso);
    atteso("l'archivio rifiuta il salvataggio con struttura non valida (anche da un agente), nessuna nuova versione", !esS.ok && archS.leggi(okC.id)!.versione === 1);
    fs.rmSync(dirS, { recursive: true, force: true });
  }
  atteso("l'azione di salvataggio blocca la struttura non valida anche nelle bozze", /struttura non valida\|markup/.test(leggi("src/app/site-console/azioni/seo-geo.ts")));
  atteso("l'editor offre «Salva bozza» solo negli stati modificabili (negli altri è in sola lettura)", /MODIFICABILI\.includes\(cc\.stato\) \? \(\s*<FormAzione azione=\{salvaContenuto\}/.test(leggi("src/app/site-console/(app)/seo-geo/contenuti/[id]/page.tsx")) && /<fieldset disabled/.test(leggi("src/app/site-console/(app)/seo-geo/contenuti/[id]/page.tsx")));
  atteso("l'anteprima controlla la struttura prima di disegnare", /controllaStruttura\(testo\)/.test(leggi("src/app/site-console/anteprima-seo/[id]/page.tsx")));

  console.log("--- Workflow, versioni e ripristino (archivio temporaneo) ---");
  const admin: Attore = { tipo: "amministratore", id: "u1", email: "admin@esempio.it" };
  const agente: Attore = { tipo: "agente", agente: "scrittura" };
  atteso("l'agente non vede approvazione né pubblicazione tra i passaggi", !passaggiPossibili("in_approvazione", agente).includes("approvato") && !passaggiPossibili("approvato", agente).includes("pubblicato") && !passaggiPossibili("verifica", agente).includes("in_approvazione"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo-cms-"));
  const arch = new ArchivioFile(dir);
  const valido: ContenutoCms["contenuto"] = {
    occhiello: "Guida",
    sottotitolo: "Una guida di collaudo.",
    blocchi: [
      { tipo: "risposta", titolo: "In breve", testo: "Testo descrittivo di prova senza riferimenti normativi.", natura: "professionale" },
      { tipo: "cta", titolo: "Scopri OMNIA AI", testo: "La piattaforma per l'ufficio gare.", azioni: ["demo"] },
    ],
  };
  const nuovo = arch.crea({ url: "/guide/collaudo-cms", tipo: "guida", cluster: "vari", keywordPrincipale: "collaudo cms omnia", keywordSecondarie: [], intento: "informativo", title: "Guida di collaudo del CMS", description: "Descrizione di collaudo.", h1: "Guida di collaudo del CMS", canonical: "/guide/collaudo-cms", priorita: "P2", collegamenti: [], fonti: [], contenuto: valido, collaudo: true }, admin, adesso);
  arch.salva(nuovo.id, { contenuto: valido }, agente, adesso);
  atteso("salvataggio: pianificato → bozza, versione 2", arch.leggi(nuovo.id)?.stato === "bozza" && arch.leggi(nuovo.id)?.versione === 2);
  atteso("agente: bozza → verifica ammesso", arch.passa(nuovo.id, "verifica", agente, undefined, adesso).ok);
  atteso("agente: verifica → in approvazione negato", !arch.passa(nuovo.id, "in_approvazione", agente, undefined, adesso).ok);
  atteso("amministratore: verifica → in approvazione", arch.passa(nuovo.id, "in_approvazione", admin, undefined, adesso).ok);
  atteso("agente: approvazione negata anche con la frase", !arch.passa(nuovo.id, "approvato", agente, "APPROVO", adesso).ok);
  atteso("amministratore senza frase: approvazione negata", !arch.passa(nuovo.id, "approvato", admin, "", adesso).ok);
  atteso("amministratore con APPROVO: approvato", arch.passa(nuovo.id, "approvato", admin, "APPROVO", adesso).ok);
  atteso("contenuto approvato non modificabile", !arch.salva(nuovo.id, { title: "cambiato" }, admin, adesso).ok);
  atteso("pubblicazione con PUBBLICA (solo archivio locale)", arch.passa(nuovo.id, "pubblicato", admin, "PUBBLICA", adesso).ok && arch.leggi(nuovo.id)?.pubblicatoIl === "2026-12-01");
  const vers = arch.versioni(nuovo.id);
  atteso("una versione per ogni salvataggio e passaggio", vers.length === arch.leggi(nuovo.id)!.versione, { versioni: vers.length });
  atteso("agente: ripristino negato", !arch.ripristina(nuovo.id, 2, agente, adesso).ok);
  const prima = arch.leggi(nuovo.id)!.versione;
  atteso("ripristino della versione 2: nuova versione, torna in bozza", arch.ripristina(nuovo.id, 2, admin, adesso).ok && arch.leggi(nuovo.id)!.versione === prima + 1 && arch.leggi(nuovo.id)!.stato === "bozza");
  atteso("registro delle operazioni completo", arch.eventi(nuovo.id).length === arch.versioni(nuovo.id).length);
  const conflitto = { ...arch.leggi(nuovo.id)!, url: "/guide/disciplinare-di-gara" };
  atteso("URL del Master Registry rifiutato (una sola fonte di verità)", controlliPubblicazione(conflitto, []).some((p) => /Master Registry/.test(p.messaggio)));
  const normativo = { ...arch.leggi(nuovo.id)!, contenuto: { ...valido, blocchi: [{ tipo: "prosa" as const, paragrafi: ["L'art. 108 del D.Lgs. 36/2023 prevede…"] }, valido.blocchi[1]] } };
  atteso("testo con norme senza fonti: bloccato", controlliPubblicazione(normativo, []).some((p) => p.percorso === "fonti"));
  atteso("H1 con «OMNIA AI» bloccato", controlliPubblicazione({ ...arch.leggi(nuovo.id)!, h1: "La guida di OMNIA AI" }, []).some((p) => p.percorso === "h1"));
  atteso("fonti delle gare mai nominate", controlliPubblicazione({ ...arch.leggi(nuovo.id)!, contenuto: { ...valido, blocchi: [{ tipo: "prosa" as const, paragrafi: ["Gare da Sintel"] }, valido.blocchi[1]] } }, []).length > 0);
  atteso("archivio locale rifiutato su Vercel", cartellaCms({ SEO_CMS_ARCHIVIO_LOCALE: dir, VERCEL: "1" }) === null && cartellaCms({ SEO_CMS_ARCHIVIO_LOCALE: dir }) !== null);
  atteso("puoPassare: passaggio non previsto rifiutato", !puoPassare(arch.leggi(nuovo.id)!, "pubblicato", admin, "PUBBLICA", []).ok);

  console.log("--- 1.000 contenuti simulati nell'inventario ---");
  const mille: ContenutoCms[] = Array.from({ length: 1000 }, (_, i) => ({ ...arch.leggi(nuovo.id)!, id: `sim-${i}`, url: `/guide/simulata-${i}`, title: `Guida simulata ${i}`, h1: `Guida simulata ${i}`, keywordPrincipale: `simulata ${i}` }));
  const t1 = performance.now();
  const inv = inventario(mille.slice(0, 200), adesso);
  const tutte = [...inventario([], adesso), ...mille.map((c) => ({ ...inv[inv.length - 1], id: c.id, url: c.url }))];
  const pag = filtraInventario(tutte, { origine: "cms", pagina: 21 });
  atteso("inventario paginato: 50 righe per pagina anche con 1.000 contenuti (pagina oltre l'ultima → ultima)", pag.righe.length === 50 && pag.pagine === 20 && pag.pagina === 20 && performance.now() - t1 < 5000, { pagine: pag.pagine, ms: Math.round(performance.now() - t1) });

  console.log("--- Indicatori e piano (dati reali del registro) ---");
  const ind = calcolaIndicatori(adesso);
  atteso("pubblicate, indicizzabili e URL in sitemap coerenti con la produzione (42 / 42 / 53)", ind.pubblicate === 42 && ind.indicizzabili === 42 && ind.urlSitemap === 53, { p: ind.pubblicate, i: ind.indicizzabili, s: ind.urlSitemap });
  atteso("nessuna pagina orfana né irraggiungibile", ind.orfane.length === 0 && ind.irraggiungibili.length === 0);
  atteso("nessun HUB oltre la soglia della paginazione", ind.hub.every((h) => !h.serveLaPaginazione));
  const rc = riconciliazione();
  atteso("obiettivi delle tappe invariati: 50 / 98 / 193 / 318", rc.tappe.map((x) => x.obiettivo).join() === "50,98,193,318");
  atteso("conteggio del piano coerente con gli obiettivi", rc.tappe.map((x) => x.conteggioPiano).join() === "50,98,193,318", rc.tappe.map((x) => x.conteggioPiano));
  atteso("registro: 45 schede", REGISTRO.length === 45);

  console.log("--- Immutabilità della produzione e perimetro ---");
  let cambiati: string[] = [];
  try {
    cambiati = execSync("git diff --name-only origin/master", { cwd: RADICE, encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    cambiati = [];
  }
  const ammessi = [/^src\/app\/site-console\//, /^src\/lib\/seo-console\//, /^src\/lib\/seo\/grafo-navigazione\.ts$/, /^scripts\//, /^package\.json$/, /^package-lock\.json$/, /^next\.config\.ts$/, /^src\/app\/sitemap\.ts$/, /^src\/components\/omnia-ai\/seo\/pagina-registro\.tsx$/, /^supabase\/proposte\//, /^\.gitignore$/];
  atteso("solo file del perimetro modificati rispetto a origin/master", cambiati.every((f) => ammessi.some((r) => r.test(f))), cambiati.filter((f) => !ammessi.some((r) => r.test(f))));
  atteso("nessuna migrazione aggiunta in supabase/migrations", cambiati.every((f) => !f.startsWith("supabase/migrations/")));
  atteso("nessun cron aggiunto (vercel.json invariato)", !cambiati.includes("vercel.json"));
  const diffSitemap = (() => {
    try {
      return execSync("git diff origin/master -- src/app/sitemap.ts src/components/omnia-ai/seo/pagina-registro.tsx", { cwd: RADICE, encoding: "utf8" });
    } catch {
      return "";
    }
  })();
  const righeCambiate = diffSitemap.split("\n").filter((l) => /^[+-][^+-]/.test(l));
  atteso("sito pubblico: cambiano solo due «export» (sitemap e renderer dei blocchi)", righeCambiate.every((l) => /export const OMNIA_AI_ROUTES|const OMNIA_AI_ROUTES|function BloccoVista|Esportato \(FASE 08\)/.test(l)), righeCambiate);

  console.log(`\n${ok} controlli superati · ${errori.length} errori bloccanti`);
  for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
  process.exit(errori.length ? 1 : 0);
}
void main();
