// Verifica della FASE 09 M2 (Competitor Intelligence, Rank Tracker, Autorevolezza). Nessuna rete reale, nessun database, nessuna
// chiamata a pagamento: rilevazione con un «scarica» finto, fornitori SERP con risposte finte nel formato documentato.
// Uso: npx tsx scripts/verifica-seo-09-intelligence.ts → 0 se non ci sono errori.
import fs from "node:fs";
import path from "node:path";
import { areeDi, dominioDa, generico, idDaNome, leggiAnalisiMarkdown, riepilogoAree } from "../src/lib/seo-console/concorrenti/modello";
import { consentito, contaFamiglie, leggiPagina, leggiRobots, leggiSitemap, MAX_RICHIESTE, rileva, type Scarica } from "../src/lib/seo-console/concorrenti/rilevazione";
import { avviso, candidatiDaSerp, keywordValida, normalizzaKeyword, posizioneDi, testoPosizione, variazione, type Rilevazione, type RisultatoSerp } from "../src/lib/seo-console/rank/modello";
import { CONFIG_RANK_PREDEFINITA, costoStimato, leggiDataForSeo, leggiSerpApi, motiviBlocco, richiestaDataForSeo, serpSimulata } from "../src/lib/seo-console/rank/fornitori";
import { contieneKeyword, keywordCommerciali, valutaLanding, VALUTAZIONE_LANDING } from "../src/lib/seo-console/rank/keyword-commerciali";
import { leggiEsportazioneLink, riepilogo } from "../src/lib/seo-console/autorevolezza";
import { scheda } from "../src/lib/seo/registro";
import { ADATTATORE_API_GEN_AI, analizzaEsportazione, daRigheApi, numero, quotaSuWeb } from "../src/lib/seo-console/gsc-ai";
import { CONFIG_GEO_API_PREDEFINITA, DOMANDE_INIZIALI, motiviBloccoGeoApi, riepilogoDomanda, rilevaCitazioni } from "../src/lib/seo-console/geo";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 400)}`));

async function main() {
  // ── concorrenti: domini, id, generici, aree ──
  prova("dominioDa da URL con www", dominioDa("https://www.Get-Cato.com/blog/x") === "get-cato.com");
  prova("dominioDa rifiuta spazzatura", dominioDa("non un dominio") === null);
  prova("idDaNome senza accenti e spazi", /^[a-z0-9-]+$/.test(idDaNome("Progetto AppaltIA è")));
  prova("generico: ANAC/social esclusi", generico("anticorruzione.it") && generico("linkedin.com") && !generico("easygara.it"));
  prova("aree specifiche FareAppalti presenti", areeDi("fareappalti").includes("Piattaforma agentica Viola") && areeDi("fareappalti").at(-1) === "Spunti per OMNIA AI");
  prova("aree generali per concorrente nuovo", areeDi("nuovo").length === 7);

  // ── import analisi: livelli e fonti obbligatorie ──
  const md = "## 1. Architettura SEO\n- [OSSERVATO] Sitemap con 241 URL (fonte: https://esempio.it/sitemap.xml)\n- [DICHIARATO] Usa l'AI (fonte: https://esempio.it/)\n- [OSSERVATO] senza fonte\n- [NON DISPONIBILE] Traffico non pubblico\ntesto libero ignorato\n### Landing page\n- [dichiarato] Demo gratuita https://esempio.it/demo";
  const a = leggiAnalisiMarkdown(md, "2026-12-03");
  prova("import: 4 righe valide", a.righe.length === 4);
  prova("import: 1 scartata senza fonte", a.scartate.length === 1 && /senza URL/.test(a.scartate[0].motivo));
  prova("import: area dal titolo senza numero", a.righe[0].area === "Architettura SEO");
  prova("import: metodo sitemap", a.righe[0].metodo === "sitemap pubblica" && a.righe[0].fonte === "https://esempio.it/sitemap.xml");
  prova("import: non disponibile senza fonte ammesso", a.righe.some((r) => r.livello === "non_disponibile" && r.fonte === null));
  prova("import: fonte nel testo", a.righe.at(-1)?.fonte === "https://esempio.it/demo" && a.righe.at(-1)?.area === "Landing page");
  prova("riepilogo aree", riepilogoAree(a.righe).find((x) => x.area === "Architettura SEO")?.osservato === 1);
  // le analisi raw del 03/12 sono importabili tutte (nessun file senza righe valide)
  const raw = path.join(process.cwd(), "..", "..", "..", "SEO_GEO_GROWTH_ENGINE", "competitor-intelligence", "raw");
  if (fs.existsSync(raw)) {
    for (const f of ["cato", "easygara", "fareappalti", "edicta", "appaltia", "bluenext"]) {
      const r = leggiAnalisiMarkdown(fs.readFileSync(path.join(raw, `${f}.md`), "utf8"), "2026-12-03");
      prova(`analisi raw ${f}: righe con fonte (${r.righe.length}, scartate ${r.scartate.length})`, r.righe.length >= 10 && r.righe.length <= 400 && r.scartate.length <= (r.righe.length + r.scartate.length) / 4);
    }
  } else console.log("  (analisi raw non trovate: prove saltate, dichiarato)");

  // ── rilevazione pubblica: robots, sitemap, limiti ──
  const robots = leggiRobots("User-agent: *\nDisallow: /privato/\nAllow: /privato/ok\nCrawl-delay: 2\nSitemap: https://e.it/sitemap_index.xml\n\nUser-agent: AltroBot\nDisallow: /");
  prova("robots: sitemap dichiarata", robots.sitemap[0] === "https://e.it/sitemap_index.xml");
  prova("robots: disallow rispettato", !consentito(robots, "https://e.it/privato/x") && consentito(robots, "https://e.it/privato/ok") && consentito(robots, "https://e.it/blog"));
  prova("robots: crawl-delay", robots.ritardo === 2);
  prova("sitemap indice", leggiSitemap("<sitemapindex><sitemap><loc>https://e.it/a.xml</loc></sitemap></sitemapindex>").tipo === "indice");
  prova("sitemap urlset con lastmod", leggiSitemap("<urlset><url><loc>https://e.it/x</loc><lastmod>2026-11-30</lastmod></url></urlset>").lastmod[0] === "2026-11-30");
  prova("famiglie", contaFamiglie(["https://e.it/blog/a", "https://e.it/blog/b", "https://e.it/chi-siamo"])[0].famiglia === "/blog/");
  const pg = leggiPagina('<html lang="it"><head><title>Software gare</title><meta name="description" content="Desc"><link rel="canonical" href="https://e.it/"></head><body><h1>Titolo <b>uno</b></h1></body></html>');
  prova("pagina: title, H1, description, canonical", pg.title === "Software gare" && pg.h1[0] === "Titolo uno" && pg.description === "Desc" && pg.canonical === "https://e.it/");
  const chiamate: string[] = [];
  const finto: Scarica = async (url) => {
    chiamate.push(url);
    if (url.endsWith("/robots.txt")) return { stato: 200, testo: "User-agent: *\nDisallow: /riservato/\nSitemap: https://e.it/indice.xml", tipo: "text/plain" };
    if (url.endsWith("/indice.xml")) return { stato: 200, testo: `<sitemapindex>${Array.from({ length: 12 }, (_, i) => `<sitemap><loc>https://e.it/s${i}.xml</loc></sitemap>`).join("")}</sitemapindex>`, tipo: "application/xml" };
    if (/\/s\d+\.xml$/.test(url)) return { stato: 200, testo: `<urlset>${Array.from({ length: 10 }, (_, i) => `<url><loc>https://e.it/blog/${url.length}-${i}</loc></url>`).join("")}</urlset>`, tipo: "application/xml" };
    return { stato: 200, testo: "<title>Home</title><h1>Ciao</h1>", tipo: "text/html" };
  };
  const ril = await rileva("https://e.it/", finto, async () => {});
  prova(`rilevazione: al massimo ${MAX_RICHIESTE} richieste (${chiamate.length})`, chiamate.length <= MAX_RICHIESTE && ril.richieste === chiamate.length);
  prova("rilevazione: conteggio dichiarato parziale", ril.riepilogo.sitemapNonLette > 0 && /PARZIALE/.test(ril.riepilogo.avvertenza));
  prova("rilevazione: pagina principale letta", ril.riepilogo.pagina?.title === "Home");
  prova("rilevazione: nessun dominio esterno", chiamate.every((u) => u.startsWith("https://e.it/")));
  const vietata = await rileva("https://e.it/riservato/pagina", finto, async () => {});
  prova("rilevazione: pagina vietata da robots non scaricata", vietata.passi.some((p) => p.tipo === "pagina" && p.esito === "vietato_robots"));

  // ── rank: posizioni, «non rilevato», variazioni, avvisi ──
  const ris = (pos: [number, string][], annunci: string[] = []): RisultatoSerp[] => [...annunci.map((d, i) => ({ tipo: "annuncio" as const, posizione: i + 1, dominio: d, url: `https://${d}/`, titolo: null })), ...pos.map(([p, d]) => ({ tipo: "organico" as const, posizione: p, dominio: d, url: `https://${d}/x`, titolo: null }))];
  const r1: Rilevazione = { id: "1", keywordId: 1, fornitore: "x", stato: "completata", profonditaRichiesta: 100, profonditaLetta: 100, costoUsd: 0, errore: null, rilevataIl: "2026-12-01", risultati: ris([[3, "altro.it"], [12, "omnia-ai.it"], [40, "omnia-ai.it"]], ["omnia-ai.it"]) };
  const p1 = posizioneDi(r1, ["omnia-ai.it"]);
  prova("posizione = primo organico", p1.stato === "rilevato" && p1.posizione === 12 && p1.annuncio);
  const r2 = { ...r1, risultati: ris([[1, "altro.it"]], ["omnia-ai.it"]) };
  const p2 = posizioneDi(r2, ["omnia-ai.it"]);
  prova("annuncio non conta come posizione", p2.stato === "non_rilevato");
  prova("testo «Non rilevato nei primi 100 risultati», mai 101", testoPosizione(p2) === "Non rilevato nei primi 100 risultati" && !/101/.test(testoPosizione(p2)));
  const p3 = posizioneDi({ ...r1, profonditaLetta: 98 }, ["nessuno.it"]);
  prova("profondità letta dichiarata", testoPosizione(p3) === "Non rilevato nei primi 98 risultati");
  prova("rilevazione fallita", testoPosizione(posizioneDi({ ...r1, stato: "fallita", errore: "HTTP 500" }, ["omnia-ai.it"])) === "Rilevazione non riuscita");
  prova("sottodominio appartiene", posizioneDi({ ...r1, risultati: ris([[5, "blog.omnia-ai.it"]]) }, ["omnia-ai.it"]).stato === "rilevato");
  prova("dominio simile NON appartiene", posizioneDi({ ...r1, risultati: ris([[5, "fakeomnia-ai.it"]]) }, ["omnia-ai.it"]).stato === "non_rilevato");
  const v = (a: number | null, b: number | null, pa = 100, pb = 100) =>
    variazione(a === null ? { stato: "non_rilevato", profondita: pa, annuncio: false } : { stato: "rilevato", posizione: a, url: "", titolo: null, annuncio: false }, b === null ? { stato: "non_rilevato", profondita: pb, annuncio: false } : { stato: "rilevato", posizione: b, url: "", titolo: null, annuncio: false });
  prova("variazione salito +4", v(12, 8).testo === "+4" && v(12, 8).tipo === "salito");
  prova("variazione sceso", v(8, 12).tipo === "sceso" && v(8, 12).delta === -4);
  prova("variazione entrato", v(null, 30).tipo === "nuovo");
  prova("variazione uscito", v(30, null).tipo === "perso");
  prova("profondità diverse: non confrontabile", v(null, 30, 20).tipo === "non_confrontabile" && v(30, null, 100, 20).tipo === "non_confrontabile");
  prova("prima rilevazione: non confrontabile", variazione(null, p1).tipo === "non_confrontabile");
  const R = (n: number) => ({ stato: "rilevato" as const, posizione: n, url: "", titolo: null, annuncio: false });
  prova("avviso soglia", avviso(R(20), R(14), 5) === "Salito di 6" && avviso(R(20), R(17), 5) === null);
  prova("avviso prima pagina", avviso(R(9), R(11), 5) === "Uscito dalla prima pagina" && avviso(R(11), R(9), 5) === "Entrato in prima pagina");
  prova("keyword normalizzata", normalizzaKeyword("  Software  per Gare D’Appalto ") === "software per gare d'appalto" && keywordValida("ab") && !keywordValida("<x>"));
  const cand = candidatiDaSerp(
    [
      { keyword: "a", rilevataIl: "2026-12-01T00:00:00Z", risultati: ris([[2, "nuovo-rivale.it"], [3, "anticorruzione.it"], [4, "get-cato.com"], [30, "lontano.it"]]) },
      { keyword: "b", rilevataIl: "2026-12-01T00:00:00Z", risultati: ris([[5, "www.nuovo-rivale.it"], [6, "anticorruzione.it"], [7, "get-cato.com"], [31, "lontano.it"]]) },
      { keyword: "c", rilevataIl: "2026-12-01T00:00:00Z", risultati: ris([[1, "solo-una.it"]]) },
    ],
    ["omnia-ai.it", "get-cato.com"],
    generico,
  );
  prova("scoperta: solo il dominio ricorrente non noto e non generico", cand.length === 1 && cand[0].dominio === "nuovo-rivale.it" && cand[0].evidenze.length === 2);

  // ── fornitori: nessuna partenza senza autorizzazione ──
  prova("predefinito: bloccato", motiviBlocco(CONFIG_RANK_PREDEFINITA, {}, 0, 0.006).length > 0);
  const cfg = { fornitore: "dataforseo" as const, attivo: true, tettoMensileUsd: 5, sogliaAvviso: 5 };
  prova("dataforseo senza credenziali: bloccato", motiviBlocco(cfg, {}, 0, 0.006).some((m) => /credenziali/.test(m)));
  prova("dataforseo non attivato: bloccato", motiviBlocco({ ...cfg, attivo: false }, { SEO_DATAFORSEO_LOGIN: "x", SEO_DATAFORSEO_PASSWORD: "y" }, 0, 0.006).some((m) => /non attivato/.test(m)));
  prova("tetto zero: bloccato", motiviBlocco({ ...cfg, tettoMensileUsd: 0 }, { SEO_DATAFORSEO_LOGIN: "x", SEO_DATAFORSEO_PASSWORD: "y" }, 0, 0.006).some((m) => /tetto/.test(m)));
  prova("tetto raggiunto: bloccato", motiviBlocco(cfg, { SEO_DATAFORSEO_LOGIN: "x", SEO_DATAFORSEO_PASSWORD: "y" }, 4.999, 0.006).some((m) => /raggiunto/.test(m)));
  prova("tutto in regola: parte", motiviBlocco(cfg, { SEO_DATAFORSEO_LOGIN: "x", SEO_DATAFORSEO_PASSWORD: "y" }, 0, 0.006).length === 0);
  const sim = { ...cfg, fornitore: "simulato" as const };
  prova("simulato: solo con SEO_RANK_SIMULATO=1", motiviBlocco(sim, {}, 0, 0).length > 0 && motiviBlocco(sim, { SEO_RANK_SIMULATO: "1" }, 0, 0).length === 0);
  prova("simulato: mai su Vercel o in produzione", motiviBlocco(sim, { SEO_RANK_SIMULATO: "1", VERCEL: "1" }, 0, 0).length > 0 && motiviBlocco(sim, { SEO_RANK_SIMULATO: "1", NODE_ENV: "production" }, 0, 0).length > 0);
  prova("costo stimato DataForSEO (Live + resolve_poisoned_results, AUT-SERP BIS)", costoStimato("dataforseo", 100) === 0.022 && costoStimato("dataforseo", 10) === 0.004 && costoStimato("simulato", 100) === 0);
  prova("richiesta DataForSEO google.it/it", richiestaDataForSeo({ keyword: "k", dispositivo: "mobile", localita: null, profondita: 100 })[0].se_domain === "google.it");
  const dfs = leggiDataForSeo({ tasks: [{ status_code: 20000, cost: 0.006, result: [{ items: [{ type: "paid", rank_group: 1, domain: "ads.it", url: "https://ads.it/" }, { type: "organic", rank_group: 1, domain: "www.a.it", url: "https://www.a.it/" }, { type: "people_also_ask" }, { type: "organic", rank_group: 2, domain: "omnia-ai.it", url: "https://omnia-ai.it/software-gare-appalto" }] }] }] }, 100);
  prova("DataForSEO: organici e annunci separati", dfs.risultati.filter((r) => r.tipo === "organico").length === 2 && dfs.risultati.filter((r) => r.tipo === "annuncio").length === 1 && dfs.costoUsd === 0.006);
  prova("DataForSEO: profondità letta = organici restituiti", dfs.profonditaLetta === 2);
  prova("DataForSEO: www tolto", dfs.risultati.some((r) => r.dominio === "a.it"));
  prova("DataForSEO: errore dichiarato", leggiDataForSeo({ tasks: [{ status_code: 40501, status_message: "Invalid Field" }] }, 100).errore === "Invalid Field");
  const sa = leggiSerpApi([{ organic_results: [{ position: 1, link: "https://x.it/" }, { position: 2, link: "https://omnia-ai.it/" }], ads: [{ position: 1, link: "https://ads.it/" }] }, { error: "limite" }], 100);
  prova("SerpApi: pagine e errore", sa.risultati.length === 3 && sa.profonditaLetta === 2 && sa.errore === "limite");
  const ss = serpSimulata("software gare", 100, ["omnia-ai.it"]);
  prova("simulata deterministica e marcata .example", JSON.stringify(ss) === JSON.stringify(serpSimulata("software gare", 100, ["omnia-ai.it"])) && ss.risultati.some((r) => r.dominio.endsWith(".example")));

  // ── keyword commerciali e landing ──
  const kc = keywordCommerciali();
  // AUT-1 QUATER: lista definitiva = keyword strategiche (report 69 + formulazioni esatte del titolare) + 3 di controllo del marchio
  const strategiche = kc.filter((k) => k.gruppo === "strategica");
  prova(`keyword strategiche tra 25 e 35 (${strategiche.length}) più 3 di controllo del marchio`, strategiche.length >= 25 && strategiche.length <= 35 && kc.filter((k) => k.gruppo === "controllo_marchio").length === 3);
  prova("keyword commerciali senza doppioni", new Set(kc.map((k) => k.keyword)).size === kc.length);
  prova("keyword del titolare presente in P1", kc.some((k) => k.keyword === "software per gare d'appalto" && k.priorita === "P1" && k.pagina === "/software-gare-appalto"));
  prova("nota GSC: posizione media non attribuita", /non attribuibile/.test(kc.find((k) => k.keyword === "software per gare d'appalto")?.nota ?? ""));
  prova("contieneKeyword per parole significative", contieneKeyword(VALUTAZIONE_LANDING.proposta.h1, "software per gare d'appalto") && !contieneKeyword("Il software per l'ufficio gare", "software per gare d'appalto"));
  const l = scheda("software-gare-appalto");
  const val = valutaLanding({ title: l.title, h1: l.h1, description: l.description }, "software per gare d'appalto");
  prova("landing attuale: title e H1 senza «gare d'appalto»", !val.attuale[0].contieneKeyword && !val.attuale[1].contieneKeyword);
  prova("proposta: keyword in title e H1, title oltre 60", val.proposta.every((r) => r.contieneKeyword) && !val.proposta[0].entroIlLimite);

  // ── autorevolezza: esportazione GSC ──
  const csv = "﻿Siti di collegamento principali,Pagine di destinazione\nesempio.it,3\nwww.portale.org,1\nnon valido,2";
  const e = leggiEsportazioneLink(csv, "omnia-ai.it", "2026-12-03");
  prova("GSC link: 2 domini referenti, 1 riga ignorata", e.righe.length === 2 && e.righe[1].dominioSorgente === "portale.org" && e.avvisi.length === 1);
  prova("GSC link: fonte dichiarata", e.righe.every((r) => r.fonte === "gsc_esportazione" && r.tipo === "dominio_referente"));
  const e2 = leggiEsportazioneLink("Pagina di collegamento;Pagina di destinazione\nhttps://blog.x.it/art;https://omnia-ai.it/\n", "omnia-ai.it", "2026-12-03");
  prova("GSC link: pagine con separatore ; = backlink", e2.righe.length === 1 && e2.righe[0].tipo === "backlink" && e2.righe[0].urlDestinazione === "https://omnia-ai.it/");
  prova("GSC link: intestazioni ignote rifiutate", leggiEsportazioneLink("foo,bar\n1,2", "omnia-ai.it", "2026-12-03").righe.length === 0);
  const rr = riepilogo([{ tipo: "dominio_referente", stato: "osservato", dominio_sorgente: "a.it", soggetto: "omnia-ai.it" }, { tipo: "backlink", stato: "osservato", dominio_sorgente: "a.it", soggetto: "omnia-ai.it" }, { tipo: "portale", stato: "opportunita", dominio_sorgente: "b.it", soggetto: "omnia-ai.it" }, { tipo: "backlink", stato: "osservato", dominio_sorgente: "c.it", soggetto: "cato" }], "omnia-ai.it");
  prova("riepilogo: domini distinti, opportunità, soggetto separato", rr.dominiReferenti === 1 && rr.opportunita === 1);

  // ── codice: nessuna chiamata a Google, nessun cron, simulato marcato ──
  const sorgenti = ["src/lib/seo-console/rank/rete.ts", "src/lib/seo-console/concorrenti/rilevazione.ts", "src/app/site-console/azioni/seo-rank.ts", "src/app/site-console/azioni/seo-concorrenti.ts"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
  prova("nessuna richiesta diretta a google.*", !/fetch\([^)]*google\./.test(sorgenti) && !/https:\/\/www\.google\./.test(sorgenti));
  prova("candidati mai dalle SERP simulate", /neq\("fornitore", "simulato"\)[^\n]*limit\(200\)/.test(fs.readFileSync("src/app/site-console/azioni/seo-rank.ts", "utf8")));
  prova("nessun cron nella FASE 09 M2", !fs.readFileSync("vercel.json", "utf8").includes("seo-rank") && !fs.readFileSync("vercel.json", "utf8").includes("concorrenti"));

  // ── M3 · Google Generative AI Performance (esportazioni) ──
  const meta = { proprieta: "sc-domain:omnia-ai.it", periodoDa: "2026-11-01", periodoA: "2026-11-30", ambito: "intera proprietà" };
  const grafico = { nome: "Grafico.csv", testo: "﻿Data,Clic,Impressioni,CTR\n2026-11-01,1,40,\"2,5%\"\n2026-11-02,0,\"1.200\",0%\n2026-11-03,~,~,~" };
  const pagine = { nome: "Pagine principali.csv", testo: "Pagine principali,Clic,Impressioni,CTR\nhttps://omnia-ai.it/,1,900,0.11%\nhttps://omnia-ai.it/software-gare-appalto,0,300,0%" };
  const filtriCsv = { nome: "Filtri.csv", testo: "Filtro,Valore\nTipo di ricerca,Web\nAspetto,Funzionalità di AI generativa" };
  const g = analizzaEsportazione([grafico, pagine, filtriCsv], meta);
  prova(`GenAI: import valido (${g.errori.join("; ")})`, g.errori.length === 0 && g.righe.length === 5);
  prova("GenAI: totali dal grafico, «~» = 0, migliaia italiane", g.totali.impressioni === 1240 && g.totali.clic === 1);
  prova("GenAI: CTR percentuale italiana", g.righe.find((r) => r.chiave === "2026-11-01")?.ctr === 0.025);
  prova("GenAI: filtri letti", g.filtri.length === 2);
  prova("GenAI: data fuori periodo → rifiuto totale", analizzaEsportazione([{ nome: "Chart.csv", testo: "Date,Clicks,Impressions\n2026-12-05,0,3" }], meta).righe.length === 0);
  prova("GenAI: clic > impressioni → rifiuto", analizzaEsportazione([{ nome: "Chart.csv", testo: "Date,Clicks,Impressions\n2026-11-05,9,3" }], meta).errori.length === 1);
  prova("GenAI: intestazione ignota → rifiuto senza indovinare", /non riconosciuta/.test(analizzaEsportazione([{ nome: "x.csv", testo: "Foo,Bar\n1,2" }], meta).errori[0] ?? ""));
  prova("GenAI: tabella query non importata", analizzaEsportazione([grafico, { nome: "Query.csv", testo: "Query principali,Clic,Impressioni\nx,1,2" }], meta).righe.every((r) => r.dimensione === "data"));
  prova("GenAI: solo impressioni (prima di dicembre) → clic avvisati", analizzaEsportazione([{ nome: "Chart.csv", testo: "Date,Impressions\n2026-11-05,3" }], meta).avvisi.some((a) => /clic non disponibili/.test(a)));
  prova("GenAI: senza grafico → totali non disponibili, non zero", analizzaEsportazione([pagine], meta).totali.impressioni === null);
  prova("GenAI: pagine > grafico → avviso", analizzaEsportazione([{ nome: "Chart.csv", testo: "Date,Clicks,Impressions\n2026-11-05,0,3" }, pagine], meta).avvisi.some((a) => /somma più impressioni/.test(a)));
  prova("GenAI: filtri senza AI → avviso «report giusto?»", analizzaEsportazione([grafico, { nome: "Filters.csv", testo: "Filter,Value\nSearch type,Web" }], meta).avvisi.some((a) => /report giusto/.test(a)));
  prova("GenAI: chiave ripetuta → rifiuto", analizzaEsportazione([{ nome: "Chart.csv", testo: "Date,Clicks,Impressions\n2026-11-05,0,3\n2026-11-05,0,3" }], meta).errori.length > 0);
  prova("GenAI: periodo futuro rifiutato", analizzaEsportazione([grafico], { ...meta, periodoA: "2099-01-01" }).errori.some((e) => /futuro/.test(e)));
  prova("numero: formati", numero("1,234") === 1234 && numero("1.234") === 1234 && numero("12,5%") === 0.125 && numero("-") === 0 && numero("") === null);
  prova("quota sul Web: sottoinsieme, mai somma", quotaSuWeb(50, 1000).quota === 0.05 && quotaSuWeb(2000, 1000).quota === null && quotaSuWeb(null, 1000).quota === null);
  prova("adattatore API Gen AI spento", ADATTATORE_API_GEN_AI.disponibile === false);
  prova("daRigheApi: formato interno", daRigheApi([{ keys: ["2026-11-01"], clicks: 1, impressions: 5 }], "data")[0].impressioni === 5);

  // ── M3 · GEO ──
  const conc = [{ nome: "Easy Gara", domini: ["easygara.it"] }, { nome: "CATO", domini: ["get-cato.com"] }, { nome: "Edicta", domini: ["edicta.io"] }];
  const c1 = rilevaCitazioni("Tra i software ci sono OMNIA AI ed Easy Gara.", ["https://www.get-cato.com/x"], conc);
  prova("GEO: cita OMNIA AI per nome", c1.citaOmnia && c1.concorrentiCitati.includes("Easy Gara") && c1.concorrentiCitati.includes("CATO"));
  prova("GEO: cita OMNIA per dominio", rilevaCitazioni("vedi fonte", ["https://omnia-ai.it/guide"], conc).citaOmnia);
  prova("GEO: «omnia» generico non basta", !rilevaCitazioni("Omnia munda mundis, software generici", [], conc).citaOmnia);
  prova("GEO: «cato» dentro altre parole non conta", !rilevaCitazioni("il catalogo e il mercato", [], conc).concorrentiCitati.includes("CATO"));
  prova("GEO: dominio fasullo non è OMNIA", !rilevaCitazioni("x", ["https://omnia-ai.it.esempio.com/"], conc).citaOmnia);
  const rd = riepilogoDomanda([{ motore: "ChatGPT", osservata_il: "2026-12-01", cita_omnia: false, canale: "app_manuale" }, { motore: "ChatGPT", osservata_il: "2026-12-02", cita_omnia: true, canale: "app_manuale" }, { motore: "Gemini", osservata_il: "2026-12-01", cita_omnia: false, canale: "app_manuale" }]);
  prova("GEO: riepilogo sull'ultima per motore", rd.motoriOsservati === 2 && rd.motoriCheCitano === 1 && rd.osservazioni === 3);
  prova("GEO: API dei modelli spente di base", motiviBloccoGeoApi(CONFIG_GEO_API_PREDEFINITA).length === 3);
  prova("GEO: 12 domande iniziali senza doppioni", DOMANDE_INIZIALI.length === 12 && new Set(DOMANDE_INIZIALI.map((d) => d.domanda)).size === 12);
  const srcGeo = fs.readFileSync("src/app/site-console/azioni/seo-geo-intelligence.ts", "utf8") + fs.readFileSync("src/lib/seo-console/gsc-ai.ts", "utf8");
  prova("GEO/GenAI: nessuna chiamata di rete", !/fetch\(/.test(srcGeo) && !/searchAppearance\s*[:=]/.test(srcGeo));

  await provaMotore();
  await provaMagazine();
  await provaCrescita();
  await provaCrescita09Bis();

  console.log(`\nverifica-seo-09-intelligence: ${ok} superate, ${errori.length} fallite`);
  for (const x of errori) console.log(`  ✗ ${x}`);
  process.exit(errori.length ? 1 : 0);
}
main();

// ───── FASE 09 M4: motore multiagente (nessuna chiamata reale: fornitore simulato e fornitori finti in memoria) ─────
async function provaMotore() {
  const { pulisciTesto, pulisciOggetto, h1SenzaMarchio, promesseVietate, datiNonVerificati, taglia } = await import("../src/lib/seo-console/motore/postprocesso");
  const { leggiFatti, leggiFonti, leggiBrief } = await import("../src/lib/seo-console/motore/brief");
  const { PIPELINE_BOZZA, AGENTI_MOTORE, SCHEMI, validaScrittura, valida } = await import("../src/lib/seo-console/motore/agenti");
  const { fornitoreSimulato, motiviBloccoMotore, stimaCosto } = await import("../src/lib/seo-console/motore/fornitori");
  const { eseguiPipeline } = await import("../src/lib/seo-console/motore/orchestratore");
  const { ErroreModello } = await import("../src/lib/seo-console/motore/fornitori");
  const { CONFIG_MOTORE_PREDEFINITA } = await import("../src/lib/seo-console/motore/tipi");
  const { confrontiDalRegistro } = await import("../src/lib/seo-console/cms/workflow");
  type Ctx = import("../src/lib/seo-console/motore/tipi").Contesto;
  type Forn = import("../src/lib/seo-console/motore/fornitori").FornitoreMotore;
  type Reg = import("../src/lib/seo-console/motore/orchestratore").RegistroJob;

  // post-processing deterministico
  prova("motore: fonte delle gare sostituita", pulisciTesto("Le gare pubblicate su Sintel arrivano ogni giorno.").testo === "Le gare pubblicate su molte fonti ufficiali arrivano ogni giorno.");
  prova("motore: fila di fonti → una sola formula", pulisciTesto("Monitoriamo Sintel, SATER e TuttoGare.").testo === "Monitoriamo molte fonti ufficiali.");
  prova("motore: «START» sostituito, «start-up» minuscolo no", pulisciTesto("Bandi su START e start-up.").testo === "Bandi su molte fonti ufficiali e start-up.");
  prova("motore: marchio normalizzato, dominio intatto", pulisciTesto("Con Omnia AI e omnia-ai.it").testo === "Con OMNIA AI e omnia-ai.it");
  prova("motore: firma personale → A cura di OMNIA AI", pulisciTesto("A cura di Mario Rossi.").testo === "A cura di OMNIA AI." && pulisciTesto("Autore: dott. Luca Bianchi").testo === "A cura di OMNIA AI");
  prova("motore: «scritto da una persona» non è una firma", pulisciTesto("Va scritto da una persona o dal modello.").modifiche.length === 0);
  const mods: string[] = [];
  const po = pulisciOggetto({ url: "https://sintel.example/", testo: "Su SardegnaCAT" }, mods);
  prova("motore: gli URL non si toccano", po.url === "https://sintel.example/" && po.testo === "Su molte fonti ufficiali" && mods.length === 1);
  prova("motore: H1 senza marchio", h1SenzaMarchio("Software per gare d'appalto – OMNIA AI") === "Software per gare d'appalto");
  prova("motore: promesse vietate bloccanti", promesseVietate(["Con noi la vittoria è garantita"], "x")[0]?.livello === "bloccante" && promesseVietate(["Un aiuto concreto"], "x").length === 0);
  // 18/12, /offerta-tecnica: le avvertenze negate non sono promesse; le promesse vere restano bloccanti
  const blocca = (t: string) => promesseVietate([t], "x").length > 0;
  for (const t of ["Nessun punteggio è garantito", "la verifica finale resta all'impresa e nessun punteggio è garantito.", "Non garantiamo l'aggiudicazione", "il punteggio non è mai garantito", "Nessuno strumento può garantire un punteggio"])
    prova(`motore: avvertenza negata ammessa («${t.slice(0, 40)}»)`, !blocca(t));
  for (const t of ["Con noi la vittoria è garantita", "Senza stress, punteggio garantito", "Non perdere tempo: risultato garantito", "Non solo: il punteggio è garantito", "Non solo il punteggio è garantito", "Risultati garantiti senza sforzo", "Primo posto su Google, non scherziamo", "vincerai la gara", "Nessun problema: aggiudicazione certa e risultato garantito", "Non è un caso che il risultato sia garantito", "Nessun punteggio è garantito. Con noi però la vittoria è garantita"])
    prova(`motore: promessa vera bloccata («${t.slice(0, 40)}»)`, blocca(t));
  {
    const { controlli } = await import("../src/lib/seo-console/cms/workflow");
    const { copiaDalRegistro } = await import("../src/lib/seo-console/trasferimento");
    const cp = copiaDalRegistro("guida-oepv")!;
    const conFrase = (t: string) => ({ ...cp.dati, contenuto: { ...cp.dati.contenuto, blocchi: [{ tipo: "risposta", testo: t } as never, ...cp.dati.contenuto.blocchi] } });
    const promessaCms = (t: string) => controlli("x", "pagina_registro", cp.scheda.url, conFrase(t), []).some((a) => a.livello === "bloccante" && /promessa di risultato/.test(a.messaggio));
    prova("CMS: avvertenza negata ammessa («nessun punteggio è garantito»)", !promessaCms("La firma resta all'impresa e nessun punteggio è garantito."));
    prova("CMS: promessa vera bloccata («punteggio garantito»)", promessaCms("Con OMNIA AI il punteggio è garantito."));
    prova("CMS: promessa nel title bloccata", controlli("x", "pagina_registro", cp.scheda.url, { ...cp.dati, title: "Aggiudicazione certa con l'AI" }, []).some((a) => /promessa di risultato/.test(a.messaggio)));
  }
  const fattiProva = leggiFatti("Il soccorso istruttorio dura 10 giorni | https://www.normattiva.it/x\nIl limite è di 30 pagine\nDato interno di prova | console: rank");
  prova("motore: provenienza dei fatti", fattiProva.map((f) => f.provenienza).join() === "fonte_ufficiale,dichiarato,dato_console" && fattiProva[0].id === "F1");
  const nv = datiNonVerificati("Hai 10 giorni e 45 pagine secondo l'art. 101.", fattiProva, []);
  prova("motore: numeri e norme fuori dai fatti segnalati", nv.numeri.join() === "45" && nv.norme.length === 1);
  prova("motore: numeri di elenco ignorati", datiNonVerificati("Passo 1: leggi il bando.", [], []).numeri.length === 0);
  prova("motore: taglio alla parola", taglia("una frase abbastanza lunga da tagliare", 20) === "una frase abbastanza" && taglia("breve", 70) === "breve");
  prova("motore: fonti solo da domini ufficiali", leggiFonti("Codice | https://www.normattiva.it/uri | 2026-12-01\nBlog | https://blog.esempio.it/ | 2026-12-01").fonti.length === 1 && leggiFonti("Blog | https://blog.esempio.it/ | 2026-12-01").errori.length === 1);
  const campiRiservati: Record<string, string> = { tipo: "guida", argomento: "Argomento di prova", slug: "pagina", keyword: "kw prova" };
  prova("motore: brief con slug riservato rifiutato", leggiBrief((k) => campiRiservati[k] ?? "", { tipo: "manuale", riferimento: null }).brief === null);
  prova("motore: schemi JSON chiusi", Object.values(SCHEMI).every((s) => (s as { additionalProperties?: boolean }).additionalProperties === false));
  prova("motore: scrittura → solo prosa ed elenco", validaScrittura({ sezioni: [{ titolo: "A", paragrafi: ["p"], voci: ["v"] }, { titolo: "", paragrafi: ["x"] }] }).blocchi.map((b) => b.tipo).join() === "prosa,elenco");
  prova("motore: otto agenti, tre con modello, versioni", PIPELINE_BOZZA.length === 8 && PIPELINE_BOZZA.filter((a) => AGENTI_MOTORE[a].modo === "modello").length === 3 && PIPELINE_BOZZA.every((a) => AGENTI_MOTORE[a].versione));

  // blocchi di spesa
  prova("motore: simulato fermo fuori dal collaudo", motiviBloccoMotore(CONFIG_MOTORE_PREDEFINITA, {}, 0, 0).length === 1 && motiviBloccoMotore(CONFIG_MOTORE_PREDEFINITA, { SEO_MOTORE_SIMULATO: "1", VERCEL: "1" }, 0, 0).length === 1);
  prova("motore: simulato ammesso in collaudo", motiviBloccoMotore(CONFIG_MOTORE_PREDEFINITA, { SEO_MOTORE_SIMULATO: "1" }, 0, 0).length === 0);
  const anth = { ...CONFIG_MOTORE_PREDEFINITA, fornitore: "anthropic" as const };
  prova("motore: Anthropic spento di base (attivo, tetti, chiave)", motiviBloccoMotore(anth, { ANTHROPIC_API_KEY: "chiave-del-prodotto" }, 0, 0).length === 4);
  prova("motore: Anthropic pronto solo con tutto autorizzato", motiviBloccoMotore({ ...anth, attivo: true, tettoPerJobUsd: 1, tettoMensileUsd: 10 }, { SEO_MOTORE_ANTHROPIC_KEY: "k" }, 0, 1).length === 0);
  prova("motore: tetto mensile insufficiente", motiviBloccoMotore({ ...anth, attivo: true, tettoPerJobUsd: 1, tettoMensileUsd: 10 }, { SEO_MOTORE_ANTHROPIC_KEY: "k" }, 9.5, 1).length === 1);

  // pipeline con registro in memoria
  const campi: Record<string, string> = {
    tipo: "guida",
    argomento: "soccorso istruttorio nelle gare d'appalto",
    slug: "soccorso-istruttorio-prova",
    keyword: "soccorso istruttorio",
    secondarie: "soccorso istruttorio termini, documenti mancanti gara",
    intento: "informativo",
    cluster: "guide",
    fatti: "Il termine per rispondere non supera 10 giorni | https://www.normattiva.it/x",
    fonti: "D.Lgs. 36/2023 | https://www.normattiva.it/x | 2026-12-01",
  };
  const brief = leggiBrief((k) => campi[k] ?? "", { tipo: "manuale", riferimento: null }).brief!;
  const ctx: Ctx = { brief, pagine: [{ id: "g", url: "/guide/offerta-tecnica", titolo: "Offerta tecnica: guida", kw: "offerta tecnica" }, { id: "s", url: "/guide/soccorso-termini", titolo: "Termini del soccorso istruttorio", kw: "soccorso istruttorio termini" }], oggi: "2026-12-03" };
  type JobMem = { id: string; agente: string; fornitore: string; costo: number; stato: string; uscita: unknown; errore: string | null; versione: string };
  const registro = (opz: { rifiuta?: string; annullaDopo?: number } = {}) => {
    const job: JobMem[] = [];
    const reg: Reg = {
      async crea(agente, _i, fornitore, costo, versione) {
        if (opz.rifiuta === agente) throw new Error("costo stimato oltre il tetto per job");
        job.push({ id: String(job.length), agente, fornitore, costo, stato: "in_coda", uscita: null, errore: null, versione });
        return String(job.length - 1);
      },
      async esito(id, stato, uscita, errore) {
        Object.assign(job[Number(id)], { stato, uscita: uscita ?? job[Number(id)].uscita, errore });
      },
      async annullata() {
        return opz.annullaDopo !== undefined && job.length >= opz.annullaDopo;
      },
    };
    return { job, reg };
  };
  const altri = confrontiDalRegistro();
  const r1 = registro();
  const e1 = await eseguiPipeline(ctx, fornitoreSimulato, r1.reg, altri);
  const qa1 = e1.uscite.qa!;
  prova("motore: pipeline simulata completa", e1.stato === "in_attesa_di_revisione" && r1.job.length === 8 && r1.job.at(-1)!.stato === "in_attesa_di_revisione" && r1.job.slice(0, 7).every((j) => j.stato === "completato"));
  prova("motore: fornitori registrati (simulato/deterministico), costo zero", r1.job.filter((j) => j.fornitore === "simulato").length === 3 && r1.job.filter((j) => j.fornitore === "deterministico").length === 5 && r1.job.every((j) => j.costo === 0) && e1.costoUsd === 0);
  prova("motore: bozza simulata marcata e bloccata", qa1.simulata && qa1.rilievi[0].livello === "bloccante" && qa1.bozza.riassunto.startsWith("[BOZZA SIMULATA]") && qa1.bozza.contenuto.blocchi.some((b) => b.tipo === "riquadro"));
  prova("motore: bozza chiusa da CTA, H1 senza marchio, URL della guida", qa1.bozza.contenuto.blocchi.at(-1)?.tipo === "cta" && !/OMNIA AI/.test(qa1.bozza.h1) && qa1.url === "/guide/soccorso-istruttorio-prova");
  prova("motore: collegamenti interni deterministici", e1.uscite.collegamenti!.proposte[0]?.url === "/guide/soccorso-termini" && !e1.uscite.collegamenti!.proposte.some((p) => p.url === qa1.url));
  prova("motore: il fatto con fonte risulta verificato", e1.uscite.fonti!.frasi.some((f) => f.esito === "con_fatto" && f.fatti.includes("F1")));
  prova("motore: controlli del CMS eseguiti sulla bozza", Array.isArray(qa1.avvisi) && !qa1.avvisi.some((a) => a.percorso === "url" && a.livello === "bloccante"));

  // fornitore «modello» finto che sbaglia: il post-processing e i rilievi lo correggono o lo segnalano
  const uscitaFinta = (a: string) =>
    a === "pianificazione"
      ? { title: "Soccorso istruttorio: guida completa per le imprese che partecipano alle gare pubbliche", description: "Guida.", h1: "Soccorso istruttorio | OMNIA AI", etichetta: "Soccorso istruttorio", riassunto: "Guida di Omnia AI.", sezioni: [{ titolo: "Che cos'è", scopo: "x", fatti: ["F1", "F9"] }, { titolo: "Come si fa", scopo: "y", fatti: [] }] }
      : a === "scrittura"
        ? { sezioni: [{ titolo: "Che cos'è", paragrafi: ["Le gare su Sintel e SATER usano il soccorso. Il termine non supera 10 giorni.", "Secondo l'art. 101 servono 15 giorni. Con noi l'aggiudicazione è garantita."], voci: [] }, { titolo: "Come si fa", paragrafi: ["A cura di Mario Rossi."], voci: ["Controlla i documenti"] }] }
        : { risposta: { titolo: "In breve", testo: "Il soccorso istruttorio permette di integrare documenti mancanti entro 10 giorni." }, faq: [{ domanda: "Quanto dura?", risposta: "Non oltre 10 giorni." }] };
  const finto: Forn = {
    id: "anthropic",
    modello: "claude-opus-5-5",
    stima: () => 0.1,
    async esegui(a) {
      return { uscita: valida(a, uscitaFinta(a), ctx), costoUsd: 0.05, dettaglio: "finto" };
    },
  };
  const r2 = registro();
  const e2 = await eseguiPipeline(ctx, finto, r2.reg, altri);
  const qa2 = e2.uscite.qa!;
  const testo2 = JSON.stringify(qa2.bozza);
  prova("motore: fornitore reale finto → costi registrati", e2.stato === "in_attesa_di_revisione" && Math.abs(e2.costoUsd - 0.15) < 1e-9 && r2.job.filter((j) => j.fornitore === "anthropic").every((j) => j.costo === 0.1));
  prova("motore: fonti delle gare mai nella bozza", !/Sintel|SATER/.test(testo2) && testo2.includes("molte fonti ufficiali"));
  prova("motore: marchio e firma normalizzati", !/Omnia AI|Mario Rossi/.test(testo2) && testo2.includes("A cura di OMNIA AI"));
  prova("motore: H1 ripulito, title nei limiti", qa2.bozza.h1 === "Soccorso istruttorio" && qa2.bozza.title.length <= 70);
  prova("motore: id di fatti inesistenti scartati", e2.uscite.pianificazione!.sezioni[0].fatti.join() === "F1");
  prova("motore: promessa → rilievo bloccante", qa2.rilievi.some((r) => r.livello === "bloccante" && /promessa/.test(r.messaggio)));
  prova("motore: numero e norma non nei fatti → da verificare", qa2.rilievi.some((r) => r.livello === "da_verificare" && /15/.test(r.messaggio) && /art\. 101/.test(r.messaggio)));
  prova("motore: modifiche del post-processing registrate sul job", ((r2.job.find((j) => j.agente === "scrittura")!.uscita as { _motore: { modifiche: string[] } })._motore.modifiche.length) >= 2);

  // errori, annullamento, rifiuto del database
  let chiamate = 0;
  const rotto: Forn = {
    ...finto,
    async esegui() {
      chiamate++;
      throw new ErroreModello("uscita non in JSON", 0.02, true);
    },
  };
  const r3 = registro();
  const e3 = await eseguiPipeline(ctx, rotto, r3.reg, altri);
  // AUT-2: UNA sola richiesta (nessun nuovo tentativo automatico), costo NOTO dell'errore registrato
  prova("motore: errore → 1 sola richiesta, pipeline ferma, costo noto", e3.stato === "fallita" && e3.agente === "pianificazione" && chiamate === 1 && r3.job.length === 2 && r3.job[1].stato === "fallito" && Math.abs(e3.costoUsd - 0.02) < 1e-9 && !e3.costoIncerto);
  const r4 = registro({ annullaDopo: 3 });
  const e4 = await eseguiPipeline(ctx, fornitoreSimulato, r4.reg, altri);
  prova("motore: annullamento ferma i job successivi", e4.stato === "annullata" && r4.job.length === 3);
  const r5 = registro({ rifiuta: "scrittura" });
  const e5 = await eseguiPipeline(ctx, finto, r5.reg, altri);
  prova("motore: rifiuto del database (tetto) ferma tutto", e5.stato === "rifiutata" && e5.agente === "scrittura" && r5.job.length === 2);
  const st = stimaCosto("claude-opus-5-5", "scrittura", ctx, {});
  prova("motore: stima del costo coerente col listino", st > 0.32 && st < 0.4 && stimaCosto("modello-ignoto", "geo", ctx, {}) === 0);

  // isolamento e regole sul codice
  const dir = "src/lib/seo-console/motore";
  const srcMotore = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n") + fs.readFileSync("src/app/site-console/azioni/seo-motore.ts", "utf8");
  prova("motore: chiave dedicata, mai quella del prodotto", srcMotore.includes("SEO_MOTORE_ANTHROPIC_KEY") && !/ANTHROPIC_API_KEY|@\/lib\/anthropic"/.test(srcMotore));
  prova("motore: nessun import da Titanium, Tender Intelligence, Newsletter", !/titanium|tender-intelligence|radar|newsletter/i.test(srcMotore.split("\n").filter((l) => l.startsWith("import")).join("\n")));
  prova("motore: nessuna approvazione o pubblicazione", !/\.pubblica\(|\.ripubblica\(|"approvato"|"in_approvazione"/.test(srcMotore));
  const sql = fs.readFileSync("supabase/proposte/seo_geo_09_crescita.sql", "utf8");
  prova("motore: SQL ammette «deterministico» a costo zero", /p_fornitore not in \('simulato', 'deterministico'\)/.test(sql) && /fornitore not in \('simulato', 'deterministico'\) and stato <> 'annullato'/.test(sql));
}

// ───── FASE 09 M5: OMNIA AI Magazine (archivio, categorie, correlati, sitemap, scalabilità fino a 1.000 articoli; tutto in memoria) ─────
async function provaMagazine() {
  const m = await import("../src/lib/seo/magazine");
  const { ambitoConCms } = await import("../src/lib/seo/ambito");
  const { vociSitemapEstese } = await import("../src/lib/seo/sitemap-estesa");
  const { numeriPaginazione, urlPagina } = await import("../src/lib/seo/paginazione");
  const { controlli } = await import("../src/lib/seo-console/cms/workflow");
  type Pub = import("../src/lib/seo/ambito").PubblicatoCms;
  const cat = Object.keys(m.CATEGORIE_MAGAZINE) as (keyof typeof m.CATEGORIE_MAGAZINE)[];
  const temi = ["offerta tecnica", "soccorso istruttorio", "clausola sociale", "subappalto", "avvalimento", "costo manodopera", "anomalia offerta", "criteri premiali", "relazione tecnica", "accesso atti"];
  const genera = (n: number): Pub[] =>
    Array.from({ length: n }, (_, i) => {
      const giorno = new Date(Date.UTC(2026, 0, 1) + i * 8.64e6 * 7).toISOString(); // un articolo ogni ~2,4 ore
      const tema = temi[i % temi.length];
      return {
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        tipo: "magazine",
        url: `/magazine/articolo-${i}`,
        versione: 1,
        pubblicatoIl: giorno,
        aggiornatoIl: giorno,
        dati: { title: `Articolo ${i} su ${tema}`, description: `Descrizione ${i}`, h1: `${tema} – nota ${i}`, etichetta: `Nota ${i}`, keywordPrincipale: `${tema} ${i}`, categoria: cat[i % cat.length], cluster: `c${i % 7}`, indicizzabile: i % 50 !== 49 },
      } as Pub;
    });

  // archivio e categorie
  const pochi = m.articoliMagazine(genera(30));
  prova("magazine: ordinamento dal più recente", pochi[0].url === "/magazine/articolo-29" && pochi.at(-1)!.url === "/magazine/articolo-0");
  prova("magazine: pagina 1 = HUB, 24 schede", m.paginaArchivio(pochi, 1)!.url === "/magazine" && m.paginaArchivio(pochi, 1)!.articoli.length === 24);
  prova("magazine: pagina 2 con il resto", m.paginaArchivio(pochi, 2)!.url === "/magazine/pagina/2" && m.paginaArchivio(pochi, 2)!.articoli.length === 6);
  prova("magazine: pagina oltre l'ultima → null (404)", m.paginaArchivio(pochi, 3) === null && m.paginaArchivio(pochi, 0) === null);
  prova("magazine: archivio vuoto → null (404)", m.paginaArchivio([], 1) === null);
  prova("magazine: categoria con URL proprio", m.paginaArchivio(pochi, 1, "sentenze")!.url === "/magazine/categoria/sentenze" && m.paginaArchivio(pochi, 1, "sentenze")!.articoli.every((a) => a.dati.categoria === "sentenze"));
  prova("magazine: categoria vuota → null (404)", m.paginaArchivio(pochi.filter((a) => a.dati.categoria !== "guide"), 1, "guide") === null);
  prova("magazine: categorie valide (insieme chiuso)", m.categoriaMagazineValida("normativa") && !m.categoriaMagazineValida("toString") && !m.categoriaMagazineValida("altro"));
  const tuttiC = m.correlatiDiTutti(genera(60));
  prova("magazine: correlati singoli = correlati in blocco", pochi.slice(0, 10).every((a) => m.correlatiMagazine(a, pochi).map((x) => x.url).join() === m.correlatiDiTutti(pochi).get(a.url)!.map((x) => x.url).join()));
  prova("magazine: a parità di punti vince il più recente", tuttiC.get("/magazine/articolo-0")!.map((x) => x.url).join() === "/magazine/articolo-50,/magazine/articolo-40,/magazine/articolo-30");
  prova("magazine: altre tipologie escluse", m.articoliMagazine([...genera(3), { ...genera(1)[0], tipo: "guida", url: "/guide/x" }]).length === 3);

  // workflow del CMS: categoria obbligatoria, fonti per normativa e sentenze
  const dati = (categoria: string | undefined, fonti: unknown[] = []) =>
    ({ title: "Titolo di prova del Magazine", description: "Descrizione", h1: "H1", etichetta: "E", riassunto: "R", keywordPrincipale: "kw", keywordSecondarie: [], categoria, fonti, collegamenti: [], cta: [], indicizzabile: true, contenuto: { blocchi: [{ tipo: "cta", azioni: ["demo"] }] } }) as never;
  const bl = (d: never) => controlli("x", "magazine", "/magazine/prova", d, []).filter((a) => a.livello === "bloccante").map((a) => a.percorso);
  prova("magazine CMS: senza categoria → bloccante", bl(dati(undefined)).includes("categoria"));
  prova("magazine CMS: sentenze senza fonti → bloccante", bl(dati("sentenze")).includes("fonti"));
  prova("magazine CMS: guide senza fonti ammesso", !bl(dati("guide")).includes("fonti") && !bl(dati("guide")).includes("categoria"));

  // scalabilità: 98, 193, 318 e 1.000 articoli
  for (const n of [98, 193, 318, 1000]) {
    const t0 = performance.now();
    const tutti = m.articoliMagazine(genera(n));
    const indicizzabili = tutti.filter((a) => a.dati.indicizzabile !== false);
    const ambito = ambitoConCms(tutti);
    const ms = performance.now() - t0;
    const pagine = Math.ceil(indicizzabili.length / m.PER_PAGINA_HUB);
    // ogni articolo indicizzabile compare in UNA sola pagina dell'archivio generale e in una della sua categoria
    const visti = new Map<string, number>();
    for (let p = 1; p <= pagine; p++) for (const a of m.paginaArchivio(indicizzabili, p)!.articoli) visti.set(a.url, (visti.get(a.url) ?? 0) + 1);
    prova(`magazine ${n}: archivio completo senza doppioni`, visti.size === indicizzabili.length && [...visti.values()].every((v) => v === 1));
    prova(`magazine ${n}: ultima pagina esiste, la successiva no`, m.paginaArchivio(indicizzabili, pagine) !== null && m.paginaArchivio(indicizzabili, pagine + 1) === null);
    // collegamenti per pagina: schede + numeri + categorie + precedente/successiva
    const link = Math.max(...Array.from({ length: pagine }, (_, i) => numeriPaginazione(i + 1, pagine).filter((x) => x !== null).length)) + m.PER_PAGINA_HUB + cat.length + 1 + 2;
    prova(`magazine ${n}: ≤ 50 collegamenti per pagina (${link})`, link <= 50);
    // profondità: clic dall'HUB /magazine a ogni articolo (numeri di pagina + categorie + correlati)
    const vicini = new Map<string, string[]>();
    const aggiungi = (da: string, a: string) => (vicini.get(da) ?? vicini.set(da, []).get(da)!).push(a);
    const indici = [{ base: m.BASE_MAGAZINE, elenco: indicizzabili }, ...cat.map((c) => ({ base: m.baseCategoria(c), elenco: indicizzabili.filter((a) => a.dati.categoria === c) }))];
    for (const { base, elenco } of indici) {
      const tot = Math.max(1, Math.ceil(elenco.length / m.PER_PAGINA_HUB));
      for (let p = 1; p <= tot; p++) {
        const u = urlPagina(base, p);
        for (const x of numeriPaginazione(p, tot)) if (x !== null) aggiungi(u, urlPagina(base, x));
        if (p > 1) aggiungi(u, urlPagina(base, p - 1));
        if (p < tot) aggiungi(u, urlPagina(base, p + 1));
        for (const c of cat) aggiungi(u, m.baseCategoria(c));
        aggiungi(u, m.BASE_MAGAZINE);
        for (const a of m.paginaArchivio(elenco, p)!.articoli) aggiungi(u, a.url);
      }
    }
    const perUrl = new Map(ambito.registro.map((s) => [s.id, s.url]));
    for (const s of ambito.registro.filter((x) => x.url.startsWith("/magazine/"))) for (const c of s.correlati ?? []) aggiungi(s.url, perUrl.get(c) ?? c);
    const dist = new Map([[m.BASE_MAGAZINE, 0]]);
    const coda = [m.BASE_MAGAZINE];
    while (coda.length) {
      const u = coda.shift()!;
      for (const v of vicini.get(u) ?? []) {
        if (dist.has(v)) continue;
        dist.set(v, dist.get(u)! + 1);
        coda.push(v);
      }
    }
    const prof = Math.max(...indicizzabili.map((a) => dist.get(a.url) ?? Infinity));
    prova(`magazine ${n}: ogni articolo entro 3 clic dall'HUB (${prof})`, prof <= 3);
    // correlati: tutti ne hanno almeno uno, mai se stessi, solo articoli esistenti
    const schede = ambito.registro.filter((s) => s.url.startsWith("/magazine/"));
    prova(`magazine ${n}: ogni articolo ha correlati validi`, schede.length === n && schede.every((s) => (s.correlati ?? []).length >= 1 && !(s.correlati ?? []).includes(s.id) && (s.correlati ?? []).every((c) => perUrl.has(c))));
    // sitemap: articoli indicizzabili + HUB + categorie, mai le pagine 2, 3…
    const sm = vociSitemapEstese(tutti).map((v) => v.path);
    const smMag = sm.filter((p) => p.startsWith("/magazine"));
    prova(`magazine ${n}: sitemap = articoli indicizzabili + HUB + ${cat.length} categorie`, smMag.length === indicizzabili.length + 1 + cat.length && new Set(smMag).size === smMag.length && !smMag.some((p) => p.includes("/pagina/")));
    prova(`magazine ${n}: noindex fuori dalla sitemap`, !sm.includes("/magazine/articolo-49"));
    prova(`magazine ${n}: calcolo dell'ambito < 500 ms (${Math.round(ms)} ms)`, ms < 500);
  }

  // isolamento: nessun import dalla Newsletter, nessuna voce di menu o piè di pagina
  const srcMag = ["src/lib/seo/magazine.ts", "src/components/omnia-ai/seo/indice-magazine.tsx"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
  prova("magazine: nessun import dalla Newsletter", !/newsletter/i.test(srcMag.split("\n").filter((l) => l.startsWith("import")).join("\n")));
  const menu = ["src/components/omnia-ai/page-shell.tsx", "src/components/omnia-ai/site-header.tsx", "src/components/omnia-ai/site-footer.tsx"].filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  prova("magazine: nessuna voce in header o footer", menu.length > 0 && !/\/magazine/.test(menu));
  prova("magazine: firma «A cura di OMNIA AI»", srcMag.includes("ATTRIBUZIONE") && !/Redazione|a cura di [A-Z][a-z]+ [A-Z]/.test(srcMag));
}

// ───── FASE 09 M5: Organic Growth Engine (regole deterministiche, nessun dato simulato, nessuna rete) ─────
async function provaCrescita() {
  const g = await import("../src/lib/seo-console/crescita");
  type Ril = import("../src/lib/seo-console/rank/modello").Rilevazione;
  type Kw = import("../src/lib/seo-console/rank/modello").KeywordMonitorata;
  const kw = (id: number, keyword: string, priorita: "P1" | "P2" | "P3" = "P1"): Kw => ({ id, keyword, paese: "IT", lingua: "it", dispositivo: "desktop", localita: null, profondita: 100, priorita, origine: "manuale", frequenza: "manuale", attiva: true, revisione: 0 });
  const ril = (keywordId: number, quando: string, pos: number | null, fornitore = "dataforseo"): Ril => ({ id: `${keywordId}-${quando}-${fornitore}`, keywordId, fornitore, stato: "completata", profonditaRichiesta: 100, profonditaLetta: 100, costoUsd: 0.006, errore: null, rilevataIl: quando, risultati: pos === null ? [{ tipo: "organico", posizione: 1, dominio: "altro.it", url: "https://altro.it/", titolo: null }] : [{ tipo: "organico", posizione: pos, dominio: "omnia-ai.it", url: "https://omnia-ai.it/guide/offerta-tecnica/", titolo: null }] });
  const rank = g.rankDaRilevazioni(
    [kw(1, "offerta tecnica"), kw(2, "relazione tecnica appalto"), kw(3, "software gare"), kw(4, "punteggio tecnico", "P2"), kw(5, "solo simulata"), { ...kw(6, "spenta"), attiva: false }],
    [ril(1, "2026-12-01T08:00:00Z", 7), ril(2, "2026-12-01T08:00:00Z", 18), ril(2, "2026-11-20T08:00:00Z", 9), ril(3, "2026-12-01T08:00:00Z", null), ril(4, "2026-12-01T08:00:00Z", 15), ril(5, "2026-12-02T08:00:00Z", 2, "simulato"), ril(6, "2026-12-01T08:00:00Z", 5), ril(1, "2026-12-02T08:00:00Z", 1, "simulato")],
    ["omnia-ai.it"],
  );
  prova("crescita: rilevazioni simulate escluse (mai dati simulati come reali)", !rank.some((r) => r.keyword === "solo simulata") && rank.find((r) => r.keyword === "offerta tecnica")?.posizione === 7);
  prova("crescita: keyword spente escluse; URL ridotto al percorso", !rank.some((r) => r.keyword === "spenta") && rank.find((r) => r.keyword === "offerta tecnica")?.url === "/guide/offerta-tecnica");
  const base: import("../src/lib/seo-console/crescita").IngressoCrescita = {
    oggi: "2026-12-03T10:00:00Z",
    esistenti: ["/guide/offerta-tecnica", "/guide/esistente"],
    pagine: [
      { url: "/guide/offerta-tecnica", titolo: "Offerta tecnica", aggiornataIl: "2026-11-01", magazine: false },
      { url: "/guide/vecchia", titolo: "Guida vecchia", aggiornataIl: "2025-10-01", magazine: false },
      { url: "/magazine/norma-vecchia", titolo: "Norma", aggiornataIl: "2026-05-01T00:00:00Z", magazine: true, categoria: "normativa" },
      { url: "/magazine/guida-vecchia", titolo: "Guida", aggiornataIl: "2026-05-01T00:00:00Z", magazine: true, categoria: "guide" },
    ],
    rank,
    keyword: [
      { keyword: "clausola sociale pulizie", priorita: "P1", intento: "informativo", cluster: "normativa", opportunitaEditoriale: "nuovo_contenuto", paginaAssociata: null, punteggio: 80 },
      { keyword: "clausola sociale cambio appalto", priorita: "P2", intento: "informativo", cluster: "normativa", opportunitaEditoriale: "pagina_pianificata", paginaAssociata: "/guide/clausola-sociale", punteggio: 70 },
      { keyword: "clausola sociale cosa è", priorita: "P1", intento: "informativo", cluster: "normativa", opportunitaEditoriale: "pagina_pianificata", paginaAssociata: "/guide/clausola-sociale", punteggio: 75 },
      { keyword: "già coperta", priorita: "P1", intento: "informativo", cluster: "x", opportunitaEditoriale: "pagina_pianificata", paginaAssociata: "/guide/esistente", punteggio: 90 },
      { keyword: "bassa priorità", priorita: "P3", intento: "informativo", cluster: "x", opportunitaEditoriale: "nuovo_contenuto", paginaAssociata: null, punteggio: 99 },
      { keyword: "software gare prezzo", priorita: "P1", intento: "commerciale", cluster: "x", opportunitaEditoriale: "nuovo_contenuto", paginaAssociata: null, punteggio: 60 },
    ],
    vociPerPagina: [["/guide/offerta-tecnica", 22], ["/guide/non-pubblicata", 40], ["/guide/vecchia", 3]],
    geo: [
      { domanda: "Come si scrive un'offerta tecnica?", priorita: "P1", osservazioni: [{ citaOmnia: false, concorrenti: ["concorrente.it"], data: "2026-11-20T00:00:00Z", motore: "gemini" }] },
      { domanda: "Domanda citata", priorita: "P1", osservazioni: [{ citaOmnia: true, concorrenti: ["concorrente.it"], data: "2026-11-20T00:00:00Z", motore: "gemini" }, { citaOmnia: false, concorrenti: ["x.it"], data: "2026-11-21T00:00:00Z", motore: "gpt" }] },
      { domanda: "Domanda vecchia", priorita: "P1", osservazioni: [{ citaOmnia: false, concorrenti: ["x.it"], data: "2026-01-01T00:00:00Z", motore: "gemini" }] },
    ],
    categorieMagazine: { normativa: "Normativa", guide: "Guide pratiche", sentenze: "Sentenze" },
  };
  const o = g.rilevaOpportunita(base);
  const per = (c: string) => o.find((x) => x.chiave === c);
  prova("crescita: posizione 7 → ottimizzazione P1 con evidenza datata", per("rank:posizione:offerta-tecnica")?.priorita === "P1" && per("rank:posizione:offerta-tecnica")?.evidenze[0].data === "2026-12-01");
  prova("crescita: calo da 9 a 18 → aggiornamento P1 (non doppia opportunità)", per("rank:calo:relazione-tecnica-appalto")?.tipo === "aggiornamento" && !per("rank:posizione:relazione-tecnica-appalto"));
  prova("crescita: posizione 15 → P2", per("rank:posizione:punteggio-tecnico")?.priorita === "P2");
  prova("crescita: keyword P1 assente → nuovo contenuto senza URL inventato", per("rank:assente:software-gare")?.urlProposto === null);
  prova("crescita: Keyword Master raggruppato per pagina proposta", per("kw:nuovo:guide-clausola-sociale")?.evidenze.length === 2 && per("kw:nuovo:guide-clausola-sociale")?.priorita === "P1" && per("kw:nuovo:guide-clausola-sociale")?.urlProposto === "/guide/clausola-sociale");
  prova("crescita: keyword informativa senza pagina → /guide/<slug>", per("kw:nuovo:guide-clausola-sociale-pulizie")?.urlProposto === "/guide/clausola-sociale-pulizie");
  prova("crescita: commerciale senza pagina → nessun URL proposto", per("kw:nuovo:software-gare-prezzo")?.urlProposto === null);
  prova("crescita: pagina esistente e P3 esclusi", !o.some((x) => x.urlProposto === "/guide/esistente" && x.tipo === "nuovo_contenuto") && !o.some((x) => x.keyword === "bassa priorità"));
  prova("crescita: potenziare solo pagine pubblicate oltre soglia", !!per("kw:potenzia:guide-offerta-tecnica") && !per("kw:potenzia:guide-non-pubblicata") && !per("kw:potenzia:guide-vecchia"));
  prova("crescita: GEO solo se mai citata nella finestra", !!per("geo:citazione:come-si-scrive-un-offerta-tecnica") && !per("geo:citazione:domanda-citata") && !per("geo:citazione:domanda-vecchia"));
  prova("crescita: pagina ferma da oltre un anno → aggiornamento P3", per("contenuti:aggiorna:guide-vecchia")?.priorita === "P3" && !per("contenuti:aggiorna:guide-offerta-tecnica"));
  prova("crescita: Magazine normativa ferma da 6 mesi → P2; guida no", per("contenuti:aggiorna:magazine-norma-vecchia")?.priorita === "P2" && !per("contenuti:aggiorna:magazine-guida-vecchia"));
  prova("crescita: quota del Magazine e categorie vuote", per("magazine:quota:8")?.tipo === "magazine" && !!per("magazine:categoria:sentenze") && !per("magazine:categoria:normativa"));
  prova("crescita: chiavi e URL validi per il database", o.every((x) => /^[a-z0-9:/_.-]{3,200}$/.test(x.chiave) && (x.urlProposto === null || /^\/[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(x.urlProposto)) && x.evidenze.length >= 1 && x.evidenze.length <= 10));
  prova("crescita: ordinamento per priorità e deterministico", o.map((x) => x.priorita).join("") === [...o.map((x) => x.priorita)].sort().join("") && JSON.stringify(g.rilevaOpportunita(base)) === JSON.stringify(o));
  prova("crescita: nessun dato → nessuna opportunità (oltre al Magazine)", g.rilevaOpportunita({ ...base, rank: [], keyword: [], vociPerPagina: [], geo: [], pagine: [], categorieMagazine: {} }).every((x) => x.origine === "magazine"));
  const molte = g.rilevaOpportunita({ ...base, keyword: Array.from({ length: 900 }, (_, n) => ({ keyword: `tema ${n}`, priorita: "P1" as const, intento: "informativo", cluster: "x", opportunitaEditoriale: "nuovo_contenuto", paginaAssociata: null, punteggio: n % 100 })) });
  prova("crescita: Keyword Master limitato alle migliori 40, totale ≤ 500", molte.filter((x) => x.origine === "keyword_master" && x.tipo === "nuovo_contenuto").length === g.SOGLIE.maxKeywordMaster && molte.length <= 500);
  const src = fs.readFileSync("src/lib/seo-console/crescita.ts", "utf8") + fs.readFileSync("src/app/site-console/azioni/seo-crescita.ts", "utf8");
  prova("crescita: nessun modello, nessuna rete, nessuna pubblicazione", !/anthropic|openai|fetch\(|\.pubblica\(|seo_cms_pubblica/i.test(src));
  const sql = fs.readFileSync("supabase/proposte/seo_geo_09_crescita.sql", "utf8");
  prova("crescita SQL: origine «growth» nel piano e voce creata nella stessa transazione della decisione", /'report', 'growth'\)\)/.test(sql) && /seo_piano_voci_origine_check check/.test(sql) && /'growth', chi\)\s*on conflict \(url\) do nothing/.test(sql));
}

// FASE 09 BIS: livello 1 sulle fonti nuove, keyword scoperte, livello 2 (validazione deterministica dell'uscita AI), modelli per agente, SQL
async function provaCrescita09Bis() {
  const g = await import("../src/lib/seo-console/crescita");
  const s = await import("../src/lib/seo-console/strategia");
  const fz = await import("../src/lib/seo-console/funzionalita");
  const f = await import("../src/lib/seo-console/motore/fornitori");
  const vuoto: import("../src/lib/seo-console/crescita").IngressoCrescita = { oggi: "2026-12-03T10:00:00Z", esistenti: ["/guide/offerta-tecnica", "/offerta-tecnica"], pagine: [{ url: "/guide/offerta-tecnica", titolo: "Offerta tecnica: come scriverla", aggiornataIl: "2026-11-01", magazine: false }], rank: [], keyword: [{ keyword: "offerta tecnica", priorita: "P1", intento: "informativo", cluster: "x", opportunitaEditoriale: "pagina_pianificata", paginaAssociata: "/guide/offerta-tecnica", punteggio: 90 }], vociPerPagina: [], geo: [], categorieMagazine: {} };
  const q = (query: string, pagina: string, impressioni: number, clic: number, posizione: number) => ({ query, pagina: `https://omnia-ai.it${pagina}`, impressioni, clic, ctr: impressioni ? clic / impressioni : 0, posizione });
  const ing = {
    ...vuoto,
    periodoGsc: "2026-09-04/2026-12-02",
    gsc: [
      q("clausola sociale appalti", "/guide/a", 120, 2, 14), q("clausola sociale appalti", "/guide/b", 80, 1, 16),
      q("criteri di valutazione offerta", "/guide/offerta-tecnica", 300, 5, 9.4),
      q("relazione tecnica esempio", "/guide/offerta-tecnica", 400, 2, 3.2),
      q("poche impressioni", "/guide/offerta-tecnica", 20, 0, 12),
      q("omnia ai prezzi", "/piani", 900, 10, 9),
    ],
    ga4: [{ percorso: "/guide/offerta-tecnica", sessioni: 40, sessioniPrecedenti: 100 }, { percorso: "/guide/stabile", sessioni: 95, sessioniPrecedenti: 100 }, { percorso: "/guide/piccola", sessioni: 1, sessioniPrecedenti: 10 }],
    concorrenti: [
      { concorrente: "conc-a", area: "Patrimonio editoriale", testo: "Guide sul sopralluogo obbligatorio e sulle sanzioni", fonte: "https://conc-a.it/guide", data: "2026-11-30T00:00:00Z" },
      { concorrente: "conc-a", area: "Patrimonio editoriale", testo: "Offerta tecnica: come scriverla bene", fonte: null, data: "2026-11-30T00:00:00Z" },
      { concorrente: "conc-b", area: "Prezzi", testo: "Listino mensile dei piani premium", fonte: null, data: "2026-11-30T00:00:00Z" },
    ],
    funzionalita: [{ id: "copertina", nome: "Copertina", pagina: "/soluzioni/copertina-relazione-tecnica", temi: ["copertina relazione tecnica"], fonte: "piani" }, { id: "rt", nome: "Relazione", pagina: "/offerta-tecnica", temi: ["relazione"], fonte: "piani" }],
    vociPiano: [{ url: "/guide/x", keyword: "Subappalto limiti" }, { url: "/guide/y", keyword: "subappalto  limiti" }, { url: "/guide/z", keyword: "altro tema" }],
    autorevolezza: [{ dominio: "associazione.it", tipo: "associazione", stato: "opportunita", data: "2026-11-02" }, { dominio: "gia.it", tipo: "media", stato: "ottenuto", data: "2026-11-02" }],
    googleAi: [{ pagina: "https://omnia-ai.it/guide/offerta-tecnica", clic: 0, impressioni: 500, periodo: "2026-11" }, { pagina: "/guide/ok", clic: 30, impressioni: 500, periodo: "2026-11" }],
  };
  const o = g.rilevaOpportunita(ing);
  const per = (c: string) => o.find((x) => x.chiave === c);
  prova("09 BIS L1: due pagine con ≥20% delle impressioni → cannibalizzazione (non posizione)", per("gsc:cannibal:clausola-sociale-appalti")?.tipo === "cannibalizzazione" && !per("gsc:posizione:clausola-sociale-appalti"));
  prova("09 BIS L1: posizione 9,4 con impressioni reali → ottimizzazione P1 con periodo nell'evidenza", per("gsc:posizione:criteri-di-valutazione-offerta")?.priorita === "P1" && /2026-09-04 – 2026-12-02/.test(per("gsc:posizione:criteri-di-valutazione-offerta")?.evidenze[0].testo ?? ""));
  prova("09 BIS L1: CTR 0,5% in posizione 3 → title e description", per("gsc:ctr:relazione-tecnica-esempio")?.tipo === "ottimizzazione");
  prova("09 BIS L1: sotto soglia e query di marchio ignorate", !o.some((x) => x.keyword === "poche impressioni" || /omnia ai prezzi/.test(x.keyword ?? "")));
  prova("09 BIS L1: GA4 −60% → anomalia P1; calo lieve o base piccola ignorati", per("ga4:calo:guide-offerta-tecnica")?.tipo === "anomalia" && per("ga4:calo:guide-offerta-tecnica")?.priorita === "P1" && !o.some((x) => /stabile|piccola/.test(x.chiave)));
  const temi = o.filter((x) => x.origine === "concorrenti");
  prova("09 BIS L1: tema dei concorrenti scoperto → P3 senza URL; coperto o area prezzi esclusi", temi.length === 1 && temi[0].urlProposto === null && temi[0].priorita === "P3" && /sopralluogo/i.test(temi[0].titolo), temi.map((t) => t.titolo));
  prova("09 BIS L1: funzionalità senza pagina → commerciale P2; con pagina esclusa", per("fz:pagina:copertina")?.tipo === "commerciale" && !per("fz:pagina:rt"));
  prova("09 BIS L1: stessa keyword su due voci del piano → cannibalizzazione prima di scrivere", per("piano:doppione:subappalto-limiti")?.evidenze.length === 2 && !o.some((x) => x.chiave.startsWith("piano:doppione:altro")));
  prova("09 BIS L1: autorevolezza solo per i domini segnati «opportunità»", !!per("aut:associazione-it") && !per("aut:gia-it"));
  prova("09 BIS L1: Google AI con molte impressioni e nessun clic → P3", per("gai:pagina:guide-offerta-tecnica")?.priorita === "P3" && !per("gai:pagina:guide-ok"));
  prova("09 BIS L1: ogni proposta ha impronta e livello deterministico", o.length > 0 && o.every((x) => x.livello === "deterministico" && !!x.impronta && x.impronta.startsWith(`${x.tipo}|${x.priorita}|`)));
  prova("09 BIS L1: impronta sostanziale (numeri diversi, stesse fonti → stessa impronta)", g.improntaDi({ tipo: "ottimizzazione", priorita: "P1", evidenze: [{ fonte: "Search Console", testo: "100" }] }) === g.improntaDi({ tipo: "ottimizzazione", priorita: "P1", evidenze: [{ fonte: "Search Console", testo: "999" }] }) && g.improntaDi({ tipo: "ottimizzazione", priorita: "P1", evidenze: [{ fonte: "Search Console", testo: "x" }] }) !== g.improntaDi({ tipo: "ottimizzazione", priorita: "P2", evidenze: [{ fonte: "Search Console", testo: "x" }] }));
  const dop = g.rilevaOpportunita({ ...vuoto, funzionalita: [{ id: "a", nome: "A", pagina: "/guide/doppia", temi: [], fonte: "piani" }], keyword: [...vuoto.keyword, { keyword: "doppia pagina", priorita: "P1", intento: "informativo", cluster: "x", opportunitaEditoriale: "pagina_pianificata", paginaAssociata: "/guide/doppia", punteggio: 50 }] });
  prova("09 BIS L1: deduplicazione tra fonti sullo stesso URL nuovo (evidenze unite)", dop.filter((x) => x.urlProposto === "/guide/doppia").length === 1 && (dop.find((x) => x.urlProposto === "/guide/doppia")?.evidenze.length ?? 0) === 2, dop.map((x) => x.chiave));
  prova("09 BIS L1: fonti nuove assenti = nessuna regola (nessun valore inventato)", JSON.stringify(g.rilevaOpportunita(vuoto)) === JSON.stringify(g.rilevaOpportunita({ ...vuoto, gsc: [], ga4: [], concorrenti: [], funzionalita: [], vociPiano: [], autorevolezza: [], googleAi: [] })));

  const sc = g.scopriKeyword({ ...ing, geo: [{ domanda: "Come si calcola il punteggio tecnico?", priorita: "P1", osservazioni: [{ citaOmnia: false, concorrenti: [], data: "2026-11-20T00:00:00Z", motore: "gemini" }] }] });
  const gscSc = sc.filter((x) => x.provenienza === "search_console");
  prova("09 BIS scoperte: query GSC fuori dal Master con impressioni MISURATE e periodo, mai volume", gscSc.length >= 3 && gscSc.every((x) => x.misura?.tipo === "impressioni_gsc" && x.misura.periodo === "2026-09-04/2026-12-02" && Number.isInteger(x.misura.valore)));
  prova("09 BIS scoperte: query già nel Master e di marchio escluse", !sc.some((x) => x.normalizzata === "offerta tecnica" || /omnia/.test(x.normalizzata)));
  prova("09 BIS scoperte: domanda GEO senza misura", sc.find((x) => x.provenienza === "geo")?.misura === null);
  prova("09 BIS scoperte: senza periodo valido nessuna misura GSC accettata", g.scopriKeyword({ ...ing, periodoGsc: "ultimi 90 giorni", geo: [] }).length === 0);
  prova("09 BIS scoperte: forma normalizzata compatibile con il vincolo del database", sc.every((x) => /^[a-z0-9 ]{3,120}$/.test(x.normalizzata)));

  const fonti = [{ fonte: "Search Console", stato: "non_configurata" as const, dettaglio: "variabili assenti", limitazione: "nessun dato di ricerca" }];
  const ingDossier = { oggi: "2026-12-03T10:00:00Z", fonti, opportunita: o, scoperte: sc, temiConcorrenti: ing.concorrenti, pagine: vuoto.pagine, piano: ing.vociPiano, funzionalita: [], keywordMaster: [{ keyword: "offerta tecnica", priorita: "P1", cluster: "x" }] };
  const d = s.costruisciDossier(ingDossier);
  prova("09 BIS L2: dossier deterministico con evidenze numerate", d.evidenze.length > 5 && d.evidenze.every((e, n) => e.id === `E${n + 1}`) && JSON.stringify(d) === JSON.stringify(s.costruisciDossier(ingDossier)));
  const p = s.promptStrategia(d);
  prova("09 BIS L2: il dossier è nel messaggio utente come DATO, le regole nel sistema", /dat[oi]/i.test(p.sistema) && p.utente.includes(d.evidenze[0].id) && !p.sistema.includes(d.evidenze[0].testo));
  const esistenti = ["/guide/offerta-tecnica", "/offerta-tecnica", ...ing.vociPiano.map((v) => v.url)];
  const nelMaster = new Set(["offerta tecnica"]);
  const e1 = d.evidenze.find((e) => /criteri di valutazione offerta/.test(e.testo));
  prova("09 BIS L2: evidenza GSC presente nel dossier", !!e1);
  if (!e1) return;
  const v = s.validaStrategia(
    {
      opportunita: [
        { titolo: "Guida ai criteri di valutazione dell'offerta", tipo: "nuovo_contenuto", urlProposto: "/guide/criteri-valutazione-offerta", keyword: "criteri di valutazione offerta", priorita: "P1", intento: "informativo", cluster: "valutazione", motivazione: "La query compare in Search Console in posizione media 9.4 senza una pagina dedicata.", evidenze: [e1.id] },
        { titolo: "Pagina con numero inventato", tipo: "nuovo_contenuto", urlProposto: "/guide/inventata", keyword: null, priorita: "P1", intento: "informativo", cluster: "x", motivazione: "Circa 4321 ricerche al mese previste per questo tema.", evidenze: [e1.id] },
        { titolo: "Pagina senza evidenze", tipo: "nuovo_contenuto", urlProposto: "/guide/senza", keyword: null, priorita: "P1", intento: "informativo", cluster: "x", motivazione: "Tema molto interessante per il mercato.", evidenze: ["E99999"] },
        { titolo: "Nuova pagina su URL esistente", tipo: "nuovo_contenuto", urlProposto: "/guide/offerta-tecnica", keyword: null, priorita: "P2", intento: "informativo", cluster: "x", motivazione: "Duplicherebbe la guida esistente sul tema.", evidenze: [e1.id] },
        { titolo: "Promessa di risultato sul posizionamento", tipo: "nuovo_contenuto", urlProposto: "/guide/promessa", keyword: null, priorita: "P2", intento: "informativo", cluster: "x", motivazione: "Con questa pagina la probabilità di successo è altissima.", evidenze: [e1.id] },
        { titolo: "URL fuori dalle tipologie", tipo: "nuovo_contenuto", urlProposto: "/piani-speciali", keyword: null, priorita: "P2", intento: "commerciale", cluster: "x", motivazione: "Pagina commerciale fuori dalle tipologie del CMS.", evidenze: [e1.id] },
        { titolo: "Tipo non ammesso dal sistema", tipo: "anomalia", urlProposto: null, keyword: null, priorita: "P2", intento: "x", cluster: "x", motivazione: "Il livello AI non segnala anomalie.", evidenze: [e1.id] },
        { titolo: "Migliorare la guida esistente sui criteri", tipo: "ottimizzazione", urlProposto: "/guide/offerta-tecnica/", keyword: null, priorita: "P2", intento: "informativo", cluster: "x", motivazione: "La guida esistente riceve impressioni sulla query dei criteri.", evidenze: [e1.id] },
      ],
      keywordNuove: [
        { keyword: "criteri valutazione offerta tecnica", motivazione: "variante della query osservata", evidenze: [e1.id] },
        { keyword: "offerta tecnica", motivazione: "già nel Master", evidenze: [e1.id] },
        { keyword: "keyword senza evidenza", motivazione: "ipotesi", evidenze: [] },
        { keyword: "keyword con volume", motivazione: "circa 7777 ricerche", evidenze: [e1.id] },
      ],
      limiti: ["Search Console non configurata in questo ambiente"],
    },
    d,
    esistenti,
    nelMaster,
  );
  const motivi = v.scarti.map((x) => x.motivo).join(" | ");
  prova("09 BIS L2: proposta con evidenza citata e numeri presenti → accettata (livello ai, chiave ai:, impronta ai)", v.opportunita.some((x) => x.chiave === "ai:guide-criteri-valutazione-offerta" && x.livello === "ai" && x.origine === "strategia_ai" && !!x.impronta?.includes("|ai:") && x.evidenze[0].testo.startsWith(`${e1.id}:`)), { accettate: v.opportunita.map((x) => x.chiave), motivi });
  prova("09 BIS L2: numero inventato scartato", /numeri assenti dalle evidenze citate: 4321/.test(motivi) && !v.opportunita.some((x) => /inventato/.test(x.titolo)), motivi);
  prova("09 BIS L2: evidenza inesistente scartata", /nessuna evidenza del dossier citata/.test(motivi));
  prova("09 BIS L2: nuova pagina su URL esistente scartata (cannibalizzazione)", /esiste già/.test(motivi));
  prova("09 BIS L2: probabilità di successo scartata", /promessa di risultato/.test(motivi), motivi);
  prova("09 BIS L2: URL fuori dalle tipologie del CMS e tipo «anomalia» scartati", /URL non ammesso: \/piani-speciali/.test(motivi) && /tipo non ammesso/.test(motivi));
  prova("09 BIS L2: miglioramento su pagina esistente accettato (URL normalizzato)", v.opportunita.some((x) => x.tipo === "ottimizzazione" && x.urlProposto === "/guide/offerta-tecnica"));
  prova("09 BIS L2: keyword AI senza misura; doppie del Master, senza evidenza o con volume scartate", v.keyword.length === 1 && v.keyword[0].misura === null && v.keyword[0].provenienza === "ai_strategica" && v.scarti.some((x) => /keyword senza evidenza/.test(x.titolo)) && v.scarti.some((x) => /keyword con volume/.test(x.titolo)), v.keyword.map((k) => k.keyword));
  prova("09 BIS L2: limiti dichiarati conservati", v.limiti.length === 1);
  prova("09 BIS L2: uscita non valida → nessuna proposta, nessun errore", s.validaStrategia("testo libero", d, esistenti, nelMaster).opportunita.length === 0 && s.validaStrategia(null, d, esistenti, nelMaster).keyword.length === 0);
  const sim = s.validaStrategia(s.uscitaSimulataStrategia(d, esistenti), d, esistenti, nelMaster);
  prova("09 BIS L2: uscita SIMULATA marcata e con 3 scarti attesi", sim.opportunita.length === 2 && sim.opportunita.every((x) => x.titolo.startsWith("[SIMULATA]")) && sim.scarti.length === 3 && sim.limiti[0].startsWith("[SIMULATA]"), sim.scarti);
  prova("09 BIS L2: schema con keyword nuove e limiti", JSON.stringify(s.SCHEMA_STRATEGIA).includes("keywordNuove") && JSON.stringify(s.SCHEMA_STRATEGIA).includes("limiti"));

  const fv = fz.funzionalitaVerificate();
  prova("09 BIS funzionalità: solo quelle disponibili e scritte nei piani pubblicati", fv.length >= 1 && fv.every((x) => x.stato === "disponibile") && !fv.some((x) => x.id === "api"), fv.map((x) => x.id));

  const cfg = { modello: "claude-opus-5-5", modelli: { scrittura: "claude-fable-5-2", geo: "claude-haiku-5-5" } };
  prova("09 BIS modelli: un modello per responsabilità, altrimenti il predefinito", f.modelloPer(cfg, "scrittura") === "claude-fable-5-2" && f.modelloPer(cfg, "geo") === "claude-haiku-5-5" && f.modelloPer(cfg, "strategia") === "claude-opus-5-5");
  prova("09 BIS modelli: prezzi dei 4 modelli (USD per milione di token)", f.PREZZI["claude-haiku-5-5"].ingresso === 0.1 && f.PREZZI["claude-fable-5-2"].uscita === 40 && f.PREZZI["claude-opus-5-5"].ingresso === 4 && f.PREZZI["claude-sonnet-5-5"].uscita === 10);
  const stima = f.stimaRichiesta("claude-opus-5-5", 60_000, s.MIN_USCITA_STRATEGIA);
  // AUT-5 TER: ingresso stimato caratteri / 1,8 + 3000 = 36.334 token → (36.334 × 4 + 16.000 × 20) / 1e6 = 0,4654
  prova("09 BIS modelli: stima prudente dell'analisi strategica (Opus, 60.000 caratteri, 16.000 in uscita) = 0,4654 USD", stima === 0.4654 && f.stimaRichiesta("modello-ignoto", 1000, 1000) === 0, stima);
  const base = { fornitore: "anthropic", attivo: true, modello: "claude-opus-5-5", tettoPerJobUsd: 5, tettoMensileUsd: 50 };
  prova("09 BIS modelli: modello non previsto per una responsabilità → motore bloccato", f.motiviBloccoMotore({ ...base, modelli: { geo: "gpt-qualcosa" } } as never, { SEO_MOTORE_ANTHROPIC_KEY: "x" }, 0, 1).some((m) => /per «geo» non previsto/.test(m)) && f.motiviBloccoMotore({ ...base, modelli: cfg.modelli } as never, { SEO_MOTORE_ANTHROPIC_KEY: "x" }, 0, 1).length === 0);
  const srcSalva = fs.readFileSync("src/app/site-console/azioni/seo-motore.ts", "utf8");
  prova("09 BIS modelli: il salvataggio conserva i modelli per responsabilità, solo dal listino", /for \(const \[r\] of RESPONSABILITA_MODELLO\)/.test(srcSalva) && /if \(!PREZZI\[m\]\) return/.test(srcSalva) && /\{ modelli \}/.test(srcSalva));
  const srcF = fs.readFileSync("src/lib/seo-console/motore/fornitori.ts", "utf8");
  prova("09 BIS modelli: un solo punto con l'SDK (richiestaJson)", (srcF.match(/messages\.(create|stream)\(/g) ?? []).length === 1);
  // AUT-5 BIS: prenotazione ed esito passano dalla porta dell'esecuzione protetta (stesse funzioni della 0149)
  const srcAi = fs.readFileSync("src/app/site-console/azioni/seo-strategia.ts", "utf8") + fs.readFileSync("src/lib/seo-console/motore/porta-job-db.ts", "utf8");
  prova("09 BIS L2: l'azione passa dai controlli di spesa, dal job e dalla validazione", /motiviBlocco/.test(srcAi) && /seo_job_crea/.test(srcAi) && /validaStrategia\(/.test(srcAi) && /seo_job_esito/.test(srcAi) && !/\.pubblica\(|seo_cms_pubblica/.test(srcAi));
  const srcL1 = fs.readFileSync("src/lib/seo-console/crescita.ts", "utf8") + fs.readFileSync("src/lib/seo-console/crescita-server.ts", "utf8");
  prova("09 BIS L1: rilevazione senza modelli e senza scritture su Google", !/anthropic|openai|messages\.create/i.test(srcL1) && !/urlInspection|indexing\.|\.publish\(/i.test(srcL1));
  prova("09 BIS fonti: «non configurata» distinta da «senza dati»", /non_configurata/.test(srcL1) && /senza_dati/.test(srcL1));

  const sql = fs.readFileSync("supabase/proposte/seo_geo_09_crescita.sql", "utf8");
  const rb = fs.readFileSync("supabase/proposte/seo_geo_09_rollback.sql", "utf8");
  prova("09 BIS SQL: misura delle keyword scoperte solo come impressioni reali di Search Console", /misura is null or provenienza\s*=\s*'search_console'/.test(sql) && /impressioni_gsc/.test(sql));
  prova("09 BIS SQL: storico degli eventi e riaperture distinte", /seo_opportunita_eventi/.test(sql) && /riaperta_evidenze/.test(sql) && /riaperta_scadenza/.test(sql));
  for (const t of ["seo_opportunita_eventi", "seo_keyword_scoperte", "seo_crescita_rilevazioni"]) prova(`09 BIS SQL: ${t} con RLS e nel rollback`, sql.includes(`'${t}'`) && rb.includes(t));
  for (const fn of ["seo_opportunita_rinvia", "seo_opportunita_rivaluta", "seo_keyword_scoperte_registra", "seo_keyword_scoperta_decidi", "seo_keyword_scoperte_integrate", "seo_crescita_rilevazione_registra"]) {
    const i = sql.indexOf(`function public.${fn}(`);
    const corpo = i < 0 ? "" : sql.slice(i, sql.indexOf("$$;", sql.indexOf("$$", i) + 2));
    const umano = /decidi|rinvia|rivaluta/.test(fn);
    prova(`09 BIS SQL: ${fn} SECURITY DEFINER, ${umano ? "solo una persona (mai il service role)" : "solo admin"}, nel rollback`, /security definer/i.test(corpo) && (umano ? /seo_richiedi_umano/ : /seo_richiedi_(admin|umano)/).test(corpo) && rb.includes(fn));
  }

  const reg = fs.readFileSync("src/components/omnia-ai/seo/pagina-registro.tsx", "utf8");
  const mie = fs.readFileSync("src/components/omnia-ai/seo/magazine-in-evidenza.tsx", "utf8");
  prova("09 BIS Magazine: percorso HTML dall'HUB delle Guide, solo pagina 1 senza categoria", reg.includes('s.id === "guide" && pagina === 1 && !categoria && <MagazineInEvidenza />'));
  prova("09 BIS Magazine: blocco nullo senza articoli indicizzabili; attribuzione «A cura di»", mie.includes("if (!articoli.length) return null") && mie.includes("ATTRIBUZIONE") && mie.includes("indicizzabile !== false"));
  const regTs = fs.readFileSync("src/lib/seo/registro.ts", "utf8");
  const vm = regTs.split("\n").find((l) => l.includes('id: "magazine"')) ?? "";
  prova("09 BIS Magazine: voce del registro senza piè di pagina", vm.includes("Nessuna voce in header o piè di pagina") && !vm.includes("colonna Risorse"));
}
