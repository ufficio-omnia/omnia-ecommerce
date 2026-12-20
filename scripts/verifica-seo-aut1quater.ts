// Verifica di AUT-1 QUATER (affidabilità delle evidenze competitive e priorità commerciale). Nessuna rete, nessun database, nessuna
// chiamata a pagamento. Fixture: le pagine REALMENTE lette il 09/12/2026 (AUT-1 TER), estratte dalle esportazioni CSV della console
// (scripts/fixture/aut1quater-pagine-lette-2026-12-09.json: URL, title, H1, H2, lingua, dati strutturati, livelli delle funzionalità; gli
// estratti testuali non sono nel CSV e sono sostituiti da un segnaposto dichiarato). Le keyword sono classificate dal classificatore
// trasparente del Keyword Master (stesso codice). Uso: npx tsx scripts/verifica-seo-aut1quater.ts → 0 se non ci sono errori.
import crypto from "node:crypto";
import fs from "node:fs";
import { attendibilitaDi, linguaItaliana, tipoPagina, VERSIONE_TIPO_PAGINA, type TipoPagina } from "../src/lib/seo-console/concorrenti/tipo-pagina";
import { funzionalitaClassificate, ingressoDaEsplorazione, type EsplorazioneIngresso } from "../src/lib/seo-console/concorrenti/ingresso-crescita";
import { coperturaCensimento, type PaginaConcorrente, type RiepilogoEsplorazione } from "../src/lib/seo-console/concorrenti/esplorazione";
import { ORDINE_LIVELLI, type EvidenzaFunzionalita, type LivelloEvidenza } from "../src/lib/seo-console/concorrenti/contenuto";
import { leggiPerimetroForm, nelPerimetro, perimetroDi } from "../src/lib/seo-console/concorrenti/perimetro";
import { paroleDi, pertinenzaCluster, rilevaOpportunita, specificheDi, type IngressoCrescita, type KeywordIngresso } from "../src/lib/seo-console/crescita";
import { classifica } from "../src/lib/seo/keyword-intelligence/classifica";
import { evidenzeEsplorazioni } from "../src/lib/seo-console/evidenze-09ter";
import { violaVincoliStrategici } from "../src/lib/seo-console/vincoli-strategici";
import { posizioneDi, posizionePagina, testoPosizione, type Rilevazione } from "../src/lib/seo-console/rank/modello";
import { gruppoDi, keywordCommerciali, paginaObiettivoDi } from "../src/lib/seo-console/rank/keyword-commerciali";
import { costoStimato } from "../src/lib/seo-console/rank/fornitori";
import { chiaveUrlEquivalente } from "../src/lib/seo-console/concorrenti/url-equivalenti";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
const leggi = (f: string) => fs.readFileSync(f, "utf8");
const ADESSO = "2026-12-09T09:00:00Z";

// ───────────────────────── fixture reale (09/12/2026) ─────────────────────────
type PaginaFixture = { url: string; title: string | null; h1: string | null; h2: string[]; lingua: string | null; jsonLd: string[]; lettaIl: string; funzionalita: [string, string][] };
const FIX = JSON.parse(leggi("scripts/fixture/aut1quater-pagine-lette-2026-12-09.json")) as { concorrenti: { concorrente: string; nome: string; pagine: PaginaFixture[] }[] };
const LIVELLO: Record<string, LivelloEvidenza> = { descritta: "descritta", dichiarata: "dichiarata", verificabile: "verificabile", "solo nel menu": "menu", menu: "menu" };
const SEGNAPOSTO = "(estratto non presente nel CSV di esportazione)";

function pagineDi(c: (typeof FIX.concorrenti)[number]): PaginaConcorrente[] {
  return c.pagine.map((p) => ({
    url: p.url,
    famiglia: "/",
    lastmod: null,
    title: p.title,
    h1: p.h1 ? [p.h1] : [],
    h2: p.h2,
    description: null,
    canonical: null,
    jsonLd: p.jsonLd,
    lingua: p.lingua,
    parole: 100,
    linkInterni: 0,
    linkEsterni: [],
    funzionalita: p.funzionalita.map(([n]) => n),
    evidenze: p.funzionalita.map(([nome, l]): EvidenzaFunzionalita => ({ nome, livello: LIVELLO[l] ?? "dichiarata", url: p.url, estratto: SEGNAPOSTO, data: p.lettaIl.slice(0, 10), provenienza: "contenuto principale" })),
    iniezione: [],
    impronta: "",
    lettaIl: p.lettaIl,
  }));
}
/** Riepilogo con la stessa forma di quello salvato: per funzionalità le tre evidenze più forti (come riepiloga). */
function riepilogoDi(pagine: PaginaConcorrente[]): RiepilogoEsplorazione {
  const per = new Map<string, EvidenzaFunzionalita[]>();
  for (const p of pagine) for (const e of p.evidenze ?? []) per.set(e.nome, [...(per.get(e.nome) ?? []), e]);
  const funzionalita = [...per.entries()].map(([nome, ev]) => {
    const top = [...ev].sort((a, b) => ORDINE_LIVELLI.indexOf(b.livello) - ORDINE_LIVELLI.indexOf(a.livello) || a.url.localeCompare(b.url)).slice(0, 3);
    return { nome, pagine: ev.filter((e) => e.livello !== "menu").length, esempio: top[0]?.url ?? "", livello: top[0]?.livello ?? "menu", perLivello: {}, evidenze: top };
  });
  return {
    versione: "aut1bis-1",
    urlElencati: pagine.length,
    urlTroncati: false,
    sitemapLette: 1,
    sitemapNonLette: 0,
    pagineLette: pagine.length,
    richieste: 0,
    famiglie: [],
    frequenza: { ultimi30: 0, ultimi90: 0, senzaLastmod: 0, nota: "" },
    differenze: { baseline: false, nuove: [], aggiornate: [], rimosse: [], rimozioniAffidabili: true, censimentoCompleto: true },
    funzionalita,
    pagineSegnalate: 0,
    errori: 0,
    avvertenze: [],
    perimetro: "dominio intero",
  };
}
const REALI = FIX.concorrenti.map((c) => {
  const pagine = pagineDi(c);
  const r = riepilogoDi(pagine);
  return { c, pagine, r, ingresso: ingressoDaEsplorazione({ id: c.concorrente, nome: c.nome }, ADESSO, r, pagine) };
});
const reale = (slug: string) => REALI.find((x) => x.c.concorrente === slug)!;

// keyword del Master: cluster e intento dal classificatore trasparente (stesso codice dell'importazione), nessun volume
const kw = (keyword: string, priorita: KeywordIngresso["priorita"] = "P2", paginaAssociata: string | null = null): KeywordIngresso => {
  const c = classifica(keyword);
  return { keyword, priorita, intento: c.intento, cluster: c.cluster, opportunitaEditoriale: "", paginaAssociata, punteggio: null };
};
// controprove #14 e #15 del report 69: keyword dei cluster «ai-generica» e «fuori-tema»
const AI_GENERICHE = ["intelligenza artificiale gratis", "agente intelligenza artificiale", "software intelligenza artificiale", "migliori intelligenza artificiale"].map((k) => kw(k, "P4"));
const FUORI_TEMA = ["gioco intelligenza artificiale", "chatbot intelligenza artificiale"].map((k) => kw(k, "P4"));
const PERTINENTI = [kw("gare appalto sanita", "P2"), kw("esiti gare appalto", "P3"), kw("analisi bando di gara", "P2"), kw("dgue compilazione", "P3")];

function ingressoBase(esplorazioni: EsplorazioneIngresso[], keyword: KeywordIngresso[]): IngressoCrescita {
  return {
    oggi: ADESSO,
    esistenti: ["/offerta-tecnica", "/analisi-documenti-gara", "/software-gare-appalto", "/guide", "/glossario", "/settori", "/strumenti"],
    pagine: [
      { url: "/offerta-tecnica", titolo: "Offerta tecnica con l'intelligenza artificiale", aggiornataIl: "2026-11-01", magazine: false },
      { url: "/analisi-documenti-gara", titolo: "Analisi dei documenti di gara", aggiornataIl: "2026-11-01", magazine: false },
      { url: "/software-gare-appalto", titolo: "Software per gare d'appalto", aggiornataIl: "2026-11-01", magazine: false },
    ],
    rank: [],
    keyword,
    vociPerPagina: [],
    geo: [],
    categorieMagazine: {},
    funzionalita: [
      { id: "relazione-tecnica", nome: "Generazione della relazione tecnica in Word", pagina: "/offerta-tecnica", temi: ["relazione tecnica"], fonte: "piani" },
      { id: "criteri-valutazione", nome: "Estrazione automatica dei criteri di valutazione", pagina: "/analisi-documenti-gara", temi: ["criteri di valutazione"], fonte: "piani" },
    ],
    esplorazioni,
  };
}

// ───────────────────────── 1. tipologia della pagina (C5) ─────────────────────────
function tipologie() {
  const casi: [string, Parameters<typeof tipoPagina>[0], TipoPagina][] = [
    ["termini e condizioni AppaltIA (controprova C5)", { url: "https://progettoappaltia.it/terms-and-conditions", title: "Termini e condizioni Progetto AppaltIA", h1: "Termini e condizioni" }, "legale"],
    ["profilo d'autore FareAppalti.it (controprova C5)", { url: "https://www.fareappalti.it/author/ric-giurano/", title: "Avv. Riccardo Giurano, Autore presso FareAppalti", h1: "Autore: Avv. Riccardo Giurano", jsonLd: ["ProfilePage", "Person"] }, "autore"],
    ["privacy", { url: "https://x.example/privacy-policy", title: "Privacy" }, "legale"],
    ["articolo con «privacy» nel titolo resta articolo", { url: "https://x.example/news/privacy-e-appalti", title: "Privacy e appalti: cosa cambia" }, "articolo"],
    ["articolo con dati strutturati", { url: "https://x.example/x/y-z", jsonLd: ["BlogPosting"] }, "articolo"],
    ["notizia FareAppalti", { url: "https://www.fareappalti.it/news-appalti-pubblici/art-102-soccorso-istruttorio/" }, "articolo"],
    ["guida", { url: "https://www.easygara.it/risorse/offerta-tecnica-gara-appalto/" }, "guida"],
    ["glossario", { url: "https://www.get-cato.com/glossario/dgue" }, "guida"],
    ["navigazione: categorie", { url: "https://www.get-cato.com/categorie/pulizie" }, "navigazione"],
    ["documentazione", { url: "https://x.example/docs/api" }, "documentazione"],
    ["funzionalità", { url: "https://x.example/funzionalita/relazione-tecnica" }, "funzionalita"],
    ["commerciale: prezzi", { url: "https://www.edicta.io/pricing" }, "commerciale"],
    ["commerciale: confronto", { url: "https://www.get-cato.com/confronta/cato-vs-chatgpt" }, "commerciale"],
    ["prodotto con prefisso di lingua", { url: "https://www.bluenext.it/it/software/bluenext-gare-ai/" }, "prodotto"],
    ["landing di primo livello", { url: "https://www.fareappalti.ai/preparazione-offerta.html" }, "commerciale"],
    ["home", { url: "https://www.edicta.io/" }, "commerciale"],
    ["scheda di gara: non classificabile", { url: "https://www.get-cato.com/gara/1406051" }, "non_classificabile"],
  ];
  for (const [nome, p, atteso] of casi) prova(`tipologia: ${nome}`, tipoPagina(p).tipo === atteso, { atteso, ottenuto: tipoPagina(p) });
  prova("attendibilità: prodotto/funzionalità/commerciale/documentazione → commerciale", (["prodotto", "funzionalita", "commerciale", "documentazione"] as TipoPagina[]).every((t) => attendibilitaDi(t) === "commerciale"));
  prova("attendibilità: guida/articolo → editoriale", attendibilitaDi("guida") === "editoriale" && attendibilitaDi("articolo") === "editoriale");
  prova("attendibilità: legale/autore/navigazione/non classificabile → non attendibile", (["legale", "autore", "navigazione", "non_classificabile"] as TipoPagina[]).every((t) => attendibilitaDi(t) === "non_attendibile"));
  prova("lingua: it, it-IT e non dichiarata ammesse; pt-BR, en, es no", linguaItaliana("it") && linguaItaliana("it-IT") && linguaItaliana(null) && !linguaItaliana("pt-BR") && !linguaItaliana("en") && !linguaItaliana("es"));
  prova("classificazione versionata", VERSIONE_TIPO_PAGINA === "aut1quater-1" && reale("cato").ingresso.classificazione === VERSIONE_TIPO_PAGINA);
  // tutte le pagine reali hanno una tipologia (nessuna eccezione) e la classificazione è deterministica
  const tutte = REALI.flatMap((x) => x.pagine.map((p) => tipoPagina({ url: p.url, title: p.title, h1: p.h1, jsonLd: p.jsonLd }).tipo));
  prova(`pagine reali classificate (${tutte.length})`, tutte.length === REALI.reduce((n, x) => n + x.pagine.length, 0) && tutte.every(Boolean));
  prova("deterministica", JSON.stringify(REALI.map((x) => ingressoDaEsplorazione({ id: x.c.concorrente, nome: x.c.nome }, ADESSO, x.r, x.pagine))) === JSON.stringify(REALI.map((x) => x.ingresso)));
}

// ───────────────────────── 2. C5 sulle evidenze reali, regola 15 e dossier ─────────────────────────
function c5() {
  const appaltia = reale("appaltia").ingresso.funzionalita;
  const tc = appaltia.filter((f) => /terms-and-conditions/.test(f.url));
  prova("AppaltIA: le tre funzionalità dei Termini e condizioni sono classificate «pagina legale», non attendibili", tc.length === 3 && tc.every((f) => f.tipoPagina === "legale" && f.attendibilita === "non_attendibile"), tc);
  const fa = reale("fareappalti").ingresso.funzionalita.filter((f) => /\/author\//.test(f.url));
  prova("FareAppalti.it: l'evidenza del profilo d'autore è non attendibile", fa.length >= 1 && fa.every((f) => f.tipoPagina === "autore" && f.attendibilita === "non_attendibile"), fa);
  const prodotto = REALI.flatMap((x) => x.ingresso.funzionalita).filter((f) => f.attendibilita === "commerciale");
  prova("funzionalità descritte in pagine prodotto/commerciali dei concorrenti restano valide", prodotto.length >= 10 && prodotto.some((f) => f.nome === "Relazione / offerta tecnica") && prodotto.some((f) => f.nome === "Analisi del bando e del disciplinare"), prodotto.length);
  prova("CATO: le pagine /pt-BR non producono evidenze commerciali", !reale("cato").ingresso.funzionalita.some((f) => /\/pt-br\//i.test(f.url) && f.attendibilita !== "non_attendibile"));

  const ingresso = ingressoBase(REALI.map((x) => x.ingresso), []);
  const o = rilevaOpportunita(ingresso);
  const r15 = o.filter((x) => x.chiave.startsWith("conc:funzionalita:"));
  const testi = r15.flatMap((x) => x.evidenze.map((e) => e.testo)).join("\n");
  prova("regola 15: #18 (criteri) e #19 (relazione tecnica) restano con evidenze da pagine prodotto/commerciali", r15.some((x) => x.chiave === "conc:funzionalita:relazione-tecnica") && r15.some((x) => x.chiave === "conc:funzionalita:criteri-valutazione"), r15.map((x) => x.chiave));
  prova("regola 15: nessuna evidenza da termini e condizioni o profili d'autore", !/terms-and-conditions|\/author\//.test(testi), testi.slice(0, 400));
  prova("regola 15: ogni evidenza dichiara tipologia e «non collaudata»", r15.every((x) => x.evidenze.filter((e) => e.fonte.startsWith("Esplorazione")).every((e) => /in una (pagina prodotto|pagina funzionalità|pagina commerciale|documentazione prodotto)/.test(e.testo) && /non collaudata/.test(e.testo))));
  prova("regola 15: una sola opportunità per funzionalità di OMNIA AI (nessun doppione)", new Set(r15.map((x) => x.chiave)).size === r15.length && r15.length === 2);
  // AUT-SERP BIS (R19): le stesse evidenze reali raddoppiate con varianti www/non-www e barra finale non cambiano la selezione di #19
  const variante = (u: string) => {
    const x = new URL(u);
    x.hostname = x.hostname.startsWith("www.") ? x.hostname.slice(4) : `www.${x.hostname}`;
    x.pathname = x.pathname.endsWith("/") ? x.pathname.replace(/\/+$/, "") || "/" : `${x.pathname}/`;
    return x.toString();
  };
  const raddoppiate = REALI.map((x) => ({ ...x.ingresso, funzionalita: [...x.ingresso.funzionalita, ...x.ingresso.funzionalita.map((f) => ({ ...f, url: variante(f.url) }))] }));
  const e19 = (lista: ReturnType<typeof rilevaOpportunita>) => (lista.find((x) => x.chiave === "conc:funzionalita:relazione-tecnica")?.evidenze ?? []).filter((e) => e.fonte.startsWith("Esplorazione"));
  const base19 = e19(r15);
  const dop19 = e19(rilevaOpportunita(ingressoBase(raddoppiate, [])));
  const urlEv = (t: string) => t.match(/\((https?:\/\/[^)\s]+)\)/)?.[1] ?? t;
  const chiavi19 = dop19.map((e) => chiaveUrlEquivalente(urlEv(e.testo)));
  prova("R19: #19 con varianti www/barra finale → nessun URL equivalente ripetuto, tetto 6", base19.length >= 2 && dop19.length <= 6 && new Set(chiavi19).size === chiavi19.length, chiavi19);
  prova("R19: le varianti non cambiano la selezione (restano gli originali)", JSON.stringify(dop19) === JSON.stringify(base19), { base: base19.map((e) => e.fonte), dop: dop19.map((e) => e.fonte) });
  const concDisp = new Set(REALI.flatMap((x) => x.ingresso.funzionalita.filter((f) => f.attendibilita === "commerciale" && f.nome === "Relazione / offerta tecnica").map(() => x.c.nome)));
  prova("R19: rappresentatività — #19 copre tanti concorrenti quanti ne sono disponibili (fino a 6)", new Set(base19.map((e) => e.fonte)).size >= Math.min(6, concDisp.size), { fonti: base19.map((e) => e.fonte), disponibili: [...concDisp] });

  // dossier del livello 2: stessa classificazione
  const classificate = new Map(REALI.map((x) => [x.c.nome, x.ingresso.funzionalita]));
  const riass = REALI.map((x) => ({ nome: x.c.nome, completata_il: ADESSO, riepilogo: x.r }));
  const dossier = evidenzeEsplorazioni(riass, classificate);
  const dTesti = dossier.map((e) => `${e.testo} ${e.url ?? ""}`).join("\n");
  prova("dossier: nessuna funzionalità da termini e condizioni o profili d'autore", !dossier.some((e) => /funzionalità «/.test(e.testo) && /terms-and-conditions|\/author\//.test(e.url ?? "")), dTesti.slice(0, 500));
  prova("dossier: funzionalità presentate come affermazioni commerciali non collaudate", dossier.filter((e) => /^funzionalità «/.test(e.testo)).every((e) => /affermazione commerciale del concorrente, non collaudata/.test(e.testo)) && dossier.some((e) => /^funzionalità «/.test(e.testo)));
  prova("dossier: le evidenze escluse sono contate e dichiarate", dossier.some((e) => e.concorrente === "Progetto AppaltIA" && /evidenze di funzionalità escluse perché non sufficientemente attendibili/.test(e.testo)));
  prova("dossier: temi editoriali marcati come NON prova del prodotto", dossier.filter((e) => /^tema editoriale/.test(e.testo)).every((e) => /NON prova/.test(e.testo)));
  // coerenza livello 1 ↔ dossier: ogni coppia (concorrente, URL) di funzionalità nel dossier è commerciale anche per la regola 15
  const ammesse = new Set(REALI.flatMap((x) => x.ingresso.funzionalita.filter((f) => f.attendibilita === "commerciale").map((f) => `${x.c.nome}|${f.nome}|${f.url}`)));
  const nelDossier = dossier.filter((e) => /^funzionalità «/.test(e.testo)).map((e) => `${e.concorrente}|${/«([^»]+)»/.exec(e.testo)![1]}|${e.url}`);
  prova("coerenza: le funzionalità del dossier sono tutte ammesse anche dal livello 1", nelDossier.every((k) => ammesse.has(k)), nelDossier.filter((k) => !ammesse.has(k)));
  // evidenze storiche: senza classificazione nessuna funzionalità entra nel dossier
  const senza = evidenzeEsplorazioni(riass);
  prova("storiche: senza classificazione nessuna funzionalità nel dossier (escluse e contate)", !senza.some((e) => /^funzionalità «|^tema editoriale/.test(e.testo)) && senza.some((e) => /escluse perché non sufficientemente attendibili/.test(e.testo)));
  // pagina non più in cache: classificata dal solo URL, dichiarato
  const r = reale("appaltia").r;
  const soloUrl = funzionalitaClassificate(r, []);
  prova("storiche: pagina assente dalla cache → classificata dal solo URL e dichiarato", soloUrl.length > 0 && soloUrl.every((f) => /dal solo URL/.test(f.motivo ?? "")) && soloUrl.filter((f) => /terms-and-conditions/.test(f.url)).every((f) => f.attendibilita === "non_attendibile"));
  // riepilogo precedente ad AUT-1 BIS (senza evidenze): nessuna funzionalità
  prova("storiche: riepilogo senza evidenze AUT-1 BIS → nessuna funzionalità", funzionalitaClassificate({ ...r, funzionalita: r.funzionalita.map((f) => ({ ...f, evidenze: undefined })) }, reale("appaltia").pagine).length === 0);
  // osservazioni originali intatte
  const prima = JSON.stringify(reale("appaltia").r);
  funzionalitaClassificate(reale("appaltia").r, reale("appaltia").pagine);
  prova("storiche: la riclassificazione non modifica il riepilogo conservato", JSON.stringify(reale("appaltia").r) === prima);
}

// ───────────────────────── 3. C1: pertinenza della regola 14 ─────────────────────────
function c1() {
  prova("classificatore: le controprove sono davvero «ai-generica» e «fuori-tema»", AI_GENERICHE.every((k) => k.cluster === "ai-generica") && FUORI_TEMA.every((k) => k.cluster === "fuori-tema"), [...AI_GENERICHE, ...FUORI_TEMA].map((k) => [k.keyword, k.cluster]));
  // la regola PRECEDENTE (corrispondenza ≥ 2 parole significative) avrebbe accettato le pagine reali dei concorrenti: la fixture riproduce #14 e #15
  const legacy = (k: KeywordIngresso) =>
    REALI.flatMap((x) => x.ingresso.pagine).filter((p) => {
      const temi = paroleDi([p.h1, p.titolo, ...p.h2].filter(Boolean).join(" "));
      return [...paroleDi(k.keyword)].filter((w) => temi.has(w)).length >= Math.min(2, paroleDi(k.keyword).size);
    }).length;
  prova("controprova: con la regola precedente i cluster generici trovavano ≥ 2 pagine reali", AI_GENERICHE.some((k) => legacy(k) >= 2) && FUORI_TEMA.some((k) => legacy(k) >= 2), [...AI_GENERICHE, ...FUORI_TEMA].map((k) => [k.keyword, legacy(k)]));
  const o = rilevaOpportunita(ingressoBase(REALI.map((x) => x.ingresso), [...AI_GENERICHE, ...FUORI_TEMA, ...PERTINENTI]));
  const cl = o.filter((x) => x.chiave.startsWith("conc:cluster:"));
  prova("#14 eliminata: nessuna opportunità «conc:cluster:ai-generica»", !cl.some((x) => x.chiave === "conc:cluster:ai-generica"), cl.map((x) => x.chiave));
  prova("#15 eliminata: nessuna opportunità «conc:cluster:fuori-tema»", !cl.some((x) => x.chiave === "conc:cluster:fuori-tema"), cl.map((x) => x.chiave));
  prova("opportunità pertinenti conservate (cluster di gara senza pagina OMNIA)", cl.length >= 1 && cl.every((x) => ["ricerca-bandi", "glossario"].some((c) => x.chiave === `conc:cluster:${c}`)), cl.map((x) => x.chiave));
  prova("keyword pertinente SENZA volume conservata (punteggio assente)", cl.some((x) => PERTINENTI.some((k) => k.keyword === x.keyword && k.punteggio === null)));
  prova("regola 14: evidenze con la tipologia della pagina e motivazione delle verifiche", cl.every((x) => x.evidenze.some((e) => / letta: «/.test(e.testo)) && /pertinenza settoriale/.test(x.motivazione ?? "")));
  prova("regola 14: nessuna evidenza da pagine legali, d'autore, di navigazione o in altre lingue", !cl.some((x) => x.evidenze.some((e) => /terms-and-conditions|\/author\/|\/categorie\/|\/pt-br\/|\/en\b|\/es\b/i.test(e.testo))));
  // le singole verifiche
  const temi = paroleDi("Bluenext Gare AI: dalla ricerca delle gare d'appalto alla preparazione dell'offerta, con l'Intelligenza Artificiale.");
  const testo = "Bluenext Gare AI: dalla ricerca delle gare d'appalto alla preparazione dell'offerta, con l'Intelligenza Artificiale.";
  prova("verifica: cluster escluso dal piano", /escluso dal piano/.test(pertinenzaCluster(kw("intelligenza artificiale gratis"), temi, testo).motivo));
  prova("verifica: solo parole generiche non bastano", specificheDi("software intelligenza artificiale agente").size === 0);
  prova("verifica: intento navigazionale escluso", !pertinenzaCluster({ keyword: "analisi bando di gara", cluster: "ricerca-bandi", intento: "navigazionale" }, paroleDi("analisi del bando di gara"), "analisi del bando di gara").ok);
  prova("verifica: senza contesto di gara escluso", pertinenzaCluster({ keyword: "codici cpv", cluster: "strumenti", intento: "informativo" }, paroleDi("elenco codici cpv"), "elenco codici cpv").motivo === "nessun contesto di gara");
  prova("verifica: pertinente con contesto di gara", pertinenzaCluster(kw("analisi bando di gara"), paroleDi("Analisi automatica del bando di gara"), "Analisi automatica del bando di gara").ok);
  // nessuna riproposta senza nuove evidenze pertinenti: rilevazioni ripetute identiche, mai le chiavi dei falsi positivi
  const o2 = rilevaOpportunita(ingressoBase(REALI.map((x) => x.ingresso), [...AI_GENERICHE, ...FUORI_TEMA, ...PERTINENTI]));
  prova("rilevazione ripetuta: stesse chiavi e stesse impronte (nessun duplicato, nessuna riapertura)", JSON.stringify(o.map((x) => [x.chiave, x.impronta])) === JSON.stringify(o2.map((x) => [x.chiave, x.impronta])) && new Set(o.map((x) => x.chiave)).size === o.length);
  // impronta delle regole 15: invariata rispetto al report 69 (tipo|priorità|fonti) → un'opportunità scartata non si riapre da sola
  const r15 = o.find((x) => x.chiave === "conc:funzionalita:relazione-tecnica");
  prova("impronta regola 15 invariata nella forma (tipo|priorità|fonti)", r15?.impronta === "ottimizzazione|P3|Esplorazione concorrenti,Funzionalità OMNIA AI", r15?.impronta);
}

// ───────────────────────── 4. V1 e diciture ─────────────────────────
function v1EDiciture() {
  const o = rilevaOpportunita(ingressoBase(REALI.map((x) => x.ingresso), [...AI_GENERICHE, ...FUORI_TEMA, ...PERTINENTI]));
  prova("V1: nessuna opportunità viola il vincolo sulle singole gare", o.every((x) => !violaVincoliStrategici(x)), o.filter((x) => violaVincoliStrategici(x)).map((x) => x.chiave));
  prova("V1: nessuna proposta di URL di gara o archivio di bandi", !o.some((x) => /\/(gara|gare|bandi|bando)\//.test(x.urlProposto ?? "")));
  prova("V1: le schede /gara/ di CATO non entrano come temi né come funzionalità", !o.some((x) => x.evidenze.some((e) => /get-cato\.com\/gara\//.test(e.testo))));
  const regole = leggi("src/app/site-console/(app)/seo-geo/piano/opportunita/page.tsx");
  prova("«Regole e soglie» descrive le regole 13–15, la pertinenza e la tipologia delle pagine", /\(13\)/.test(regole) && /\(14\)/.test(regole) && /\(15\)/.test(regole) && /il volume non è richiesto/.test(regole) && /Pagine legali, profili d’autore/.test(regole) && /mai funzionalità collaudate/.test(regole));
  const cens = leggi("src/app/site-console/_componenti/seo-geo/censimento.tsx");
  prova("dettaglio pagina storica: etichetta del conteggio storico delle parole", /conteggio storico sul testo integrale della pagina, precedente ad AUT-1 BIS/.test(cens));
  prova("censimento: quattro grandezze distinte", ["Archivio storico complessivo", "URL nel perimetro corrente", "Pagine lette nell'esplorazione corrente", "Pagine con evidenze aggiornate"].every((t) => cens.includes(t)) && !/degli URL acquisiti/.test(cens));
  prova("differenze: «invariate» = già nella baseline, contenuto non verificato", /già presenti nella baseline con lastmod invariato \(contenuto non riletto né verificato\)/.test(leggi("src/app/site-console/_componenti/seo-geo/esplorazione.tsx")));
  // copertura CATO (AUT-1 TER): 40 pagine lette su 486 URL nel perimetro, non 48 su 5.000
  const cop = coperturaCensimento({ urlElencati: 486, pagineLette: 40, versione: "aut1bis-1", pagineSenzaEvidenze: 0 }, { attive: 5438, lette: 48 });
  prova("copertura CATO: 40 su 486 (8,2%), archivio storico separato", cop.lette === 40 && cop.perimetro === 486 && cop.percentuale === 8.2 && cop.archivio === 5438 && cop.archivioLette === 48 && cop.conEvidenze === 40, cop);
  prova("copertura: esplorazione precedente ad AUT-1 BIS → evidenze aggiornate non disponibili", coperturaCensimento({ urlElencati: 10, pagineLette: 5 }, { attive: 10, lette: 5 }).conEvidenze === null);
  // /pt-BR/ predisposta per la prossima esplorazione di CATO (nessuna esplorazione avviata)
  const form = leggiPerimetroForm("dominio", "", "/gara/\n/pt-BR/\n/en/");
  prova("perimetro: «/pt-BR/» accettato tra gli esclusi", typeof form !== "string" && form.esclusi!.some((e) => e.toLowerCase().startsWith("/pt-br")), form);
  if (typeof form !== "string") {
    const p = perimetroDi("https://www.get-cato.com", form);
    const esito = nelPerimetro(p, "https://www.get-cato.com/pt-BR/ai-gare-appalto");
    prova("perimetro: /pt-BR/ escluso, pagine italiane dentro", !esito.dentro && nelPerimetro(p, "https://www.get-cato.com/ai-gare-appalto").dentro, esito);
  }
  // AUT-1 QUATER non aggiunge migrazioni: le successive alla 0149 (es. 0150 sospensione account, altra sessione) non toccano il SEO
  const migr = fs.readdirSync("supabase/migrations");
  const f0149 = migr.find((f) => f.startsWith("0149"));
  const hash0149 = f0149 ? crypto.createHash("sha256").update(fs.readFileSync(`supabase/migrations/${f0149}`)).digest("hex") : "";
  const successiveSeo = migr.filter((f) => f > "0149~" && f !== "0152_seo_rank_affidabilita.sql" /* AUT-SERP BIS, sole aggiunte al Rank Tracker */ && f !== "0156_seo_lotti.sql" /* EDITORIAL FACTORY (20/12): lotti; verificata da verifica-seo-factory e collaudo-0156-pglite */ && /seo_/i.test(fs.readFileSync(`supabase/migrations/${f}`, "utf8")));
  prova("0149 intatta e nessuna migrazione successiva sulle tabelle SEO", hash0149 === "6bb2396749a22f32e1e33648c24cf77a88ee78c1218294a3897b5e23e01dfa11" && successiveSeo.length === 0, { hash0149, successiveSeo });
}

// ───────────────────────── 5. Rank Tracker: lista, pagine, posizioni ─────────────────────────
function rank() {
  const kc = keywordCommerciali();
  const strategiche = kc.filter((k) => k.gruppo === "strategica");
  const marchio = kc.filter((k) => k.gruppo === "controllo_marchio");
  prova(`lista: ${strategiche.length} strategiche + ${marchio.length} di controllo del marchio`, strategiche.length === 32 && marchio.length === 3, kc.length);
  const esatte = ["intelligenza artificiale per gare d'appalto", "ai per gare d'appalto", "software per gare d'appalto", "ai per appalti pubblici", "software gare d'appalto pulizie", "intelligenza artificiale offerta tecnica", "redazione offerta tecnica con ai"];
  prova("lista: le sette formulazioni esatte del titolare ci sono", esatte.every((e) => strategiche.some((k) => k.keyword === e)), esatte.filter((e) => !strategiche.some((k) => k.keyword === e)));
  prova("lista: marchio separato", ["omnia ai", "omnia intelligenza artificiale", "omnia ai gare d'appalto"].every((m) => marchio.some((k) => k.keyword === m)) && gruppoDi("Omnia AI") === "controllo_marchio" && gruppoDi("software ufficio gare") === "strategica");
  prova("lista: nessun doppione, una pagina obiettivo per keyword", new Set(kc.map((k) => k.keyword)).size === kc.length && kc.every((k) => k.pagina.startsWith("/")));
  prova("lista: le 25 keyword del report 69 incluse", 25 === strategiche.filter((k) => k.origine === "report 69 (AUT-1 TER)").length);
  prova("lista: nessun volume attribuito", !kc.some((k) => /volume\s*\d|\d+\s*\/\s*mese/i.test(`${k.nota ?? ""}`)));
  const gen = kc.find((k) => k.keyword === "generatore relazione tecnica");
  prova("«generatore relazione tecnica» NON sul catalogo degli strumenti gratuiti", gen?.pagina === "/offerta-tecnica" && /strumenti/.test(gen?.nota ?? ""), gen);
  const rev = kc.find((k) => k.keyword === "consulenza gare d appalto");
  prova("pagina non pubblicata dichiarata tale (/revisione-offerta-tecnica)", rev?.paginaPubblicata === false, rev);
  prova("pagine prioritarie pubblicate", ["/", "/software-gare-appalto", "/offerta-tecnica", "/settori/pulizie-sanificazione", "/guide/ufficio-gare"].every((u) => kc.filter((k) => k.pagina === u).every((k) => k.paginaPubblicata)));
  prova("anti-cannibalizzazione: famiglia AI sulla home, famiglia software su /software-gare-appalto", kc.filter((k) => /^(ai|intelligenza artificiale) (per )?(gare|appalti)/.test(k.keyword)).every((k) => k.pagina === "/") && kc.filter((k) => /^software (per )?(gare|appalti)/.test(k.keyword) && !/pulizie/.test(k.keyword)).every((k) => k.pagina === "/software-gare-appalto"));
  prova("pagina obiettivo dalla lista", paginaObiettivoDi("AI per gare d'appalto") === "/" && paginaObiettivoDi("keyword fuori lista") === null);
  // posizione del dominio ≠ posizione della pagina obiettivo; oltre la profondità «non rilevata», mai zero
  const ril: Rilevazione = {
    id: "x", keywordId: 1, fornitore: "simulato", stato: "completata", profonditaRichiesta: 20, profonditaLetta: 20, costoUsd: 0, errore: null, rilevataIl: ADESSO,
    risultati: [
      { tipo: "annuncio", posizione: 1, dominio: "omnia-ai.it", url: "https://omnia-ai.it/piani", titolo: null },
      { tipo: "organico", posizione: 6, dominio: "omnia-ai.it", url: "https://omnia-ai.it/guide/ufficio-gare", titolo: null },
      { tipo: "organico", posizione: 14, dominio: "www.omnia-ai.it", url: "https://www.omnia-ai.it/software-gare-appalto/", titolo: null },
      { tipo: "organico", posizione: 31, dominio: "omnia-ai.it", url: "https://omnia-ai.it/offerta-tecnica", titolo: null },
    ],
  };
  const dom = posizioneDi(ril, ["omnia-ai.it"]);
  const pag = posizionePagina(ril, ["omnia-ai.it"], "/software-gare-appalto");
  const fuori = posizionePagina(ril, ["omnia-ai.it"], "/offerta-tecnica");
  prova("posizione del dominio = migliore risultato organico (6)", dom.stato === "rilevato" && dom.posizione === 6);
  prova("posizione della pagina obiettivo distinta (14)", pag.stato === "rilevato" && pag.posizione === 14);
  prova("pagina oltre la profondità letta → «non rilevata nei primi 20», mai zero", fuori.stato === "non_rilevato" && testoPosizione(fuori) === "Non rilevato nei primi 20 risultati");
  prova("rilevazione fallita → nessuna posizione", posizionePagina({ ...ril, stato: "fallita", errore: "x" }, ["omnia-ai.it"], "/").stato === "rilevazione_fallita");
  // listino coerente con l'endpoint chiamato: il codice usa il metodo Live (0,002 USD per blocco da 10 risultati)
  prova("costo stimato = listino del metodo Live effettivamente chiamato", /organic\/live\/advanced/.test(leggi("src/lib/seo-console/rank/rete.ts")) && costoStimato("dataforseo", 100) === 0.022 && Math.round(35 * costoStimato("dataforseo", 100) * 1000) / 1000 === 0.77);
  const azione = leggi("src/app/site-console/azioni/seo-rank.ts");
  prova("configurazione: dispositivo e profondità scelti, Google Italia, nessuna rilevazione avviata", /scelta === "entrambi"/.test(azione) && /PROF\.includes\(profondita\)/.test(azione) && /Nessuna rilevazione avviata/.test(azione));
  prova("nessun volume richiesto per monitorare (nessun controllo sul volume nell'azione)", !/volume/i.test(azione.slice(azione.indexOf("export async function aggiungiCommerciali"), azione.indexOf("export async function modificaKeyword"))));
}

tipologie();
c5();
c1();
v1EDiciture();
rank();
// ── Fixture: pagine uniche, letture storiche e varianti dello stesso URL ──
{
  const norm = (u: string) => { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "") || "/"}`; };
  const righe = REALI.reduce((n, x) => n + x.pagine.length, 0);
  const nuove = FIX.concorrenti.reduce((n, c) => n + c.pagine.filter((p) => p.lettaIl >= "2026-12-09").length, 0);
  const uniche = new Set(REALI.flatMap((x) => x.pagine.map((p) => norm(p.url)))).size;
  prova(`fixture: ${righe} righe = ${nuove} letture del 09/12 + ${righe - nuove} storiche di CATO (report 69: 121 + 8)`, righe === 129 && nuove === 121 && righe - nuove === 8, { righe, nuove, uniche });
  prova(`fixture: ${uniche} pagine uniche (3 home presenti due volte, con e senza «/» o «www»)`, uniche === 126, uniche);
  // stessa rilevazione con le sole pagine uniche: chiavi, impronte e concorrenti per opportunità identici
  const UNICI = FIX.concorrenti.map((c) => {
    const visti = new Set<string>();
    const pagine = pagineDi(c).filter((p) => !visti.has(norm(p.url)) && !!visti.add(norm(p.url)));
    const r = riepilogoDi(pagine);
    return ingressoDaEsplorazione({ id: c.concorrente, nome: c.nome }, ADESSO, r, pagine);
  });
  const tutte = [...AI_GENERICHE, ...FUORI_TEMA, ...PERTINENTI];
  const firma = (ing: EsplorazioneIngresso[]) =>
    rilevaOpportunita(ingressoBase(ing, tutte)).map((x) => [x.chiave, x.impronta, x.evidenze.filter((e) => e.fonte.startsWith("Esplorazione")).map((e) => e.fonte).sort().join("|")]);
  const a = firma(REALI.map((x) => x.ingresso)), b = firma(UNICI);
  prova("fixture: le varianti duplicate non alterano chiavi, impronte né concorrenti delle opportunità", JSON.stringify(a) === JSON.stringify(b), { con: a, senza: b });
}

// ── Ristorazione collettiva: settore di interesse, esclusa solo la ricerca non di gara ──
{
  const temi = new Set(["gara", "gare", "appalto", "mensa", "scolastica", "ristorazione", "collettiva", "catering", "menu", "ristorante"]);
  const pag = "Software per le gare d'appalto di ristorazione collettiva e mense";
  for (const kw of ["gara mensa scolastica", "appalto ristorazione collettiva", "offerta tecnica ristorazione collettiva"])
    prova(`ristorazione: «${kw}» resta pertinente`, pertinenzaCluster({ keyword: kw, cluster: "ristorazione", intento: "commerciale" }, temi, pag).ok, pertinenzaCluster({ keyword: kw, cluster: "ristorazione", intento: "commerciale" }, temi, pag));
  for (const kw of ["menu ristorante", "mensa aziendale menu"])
    prova(`ristorazione: «${kw}» esclusa (nessun contesto di gara nella ricerca)`, !pertinenzaCluster({ keyword: kw, cluster: "ristorazione", intento: "informazionale" }, temi, pag).ok);
  prova("ristorazione: gli altri cluster esclusi restano esclusi", !pertinenzaCluster({ keyword: "gara intelligenza artificiale", cluster: "ai-generica", intento: "commerciale" }, new Set(["gara", "intelligenza", "artificiale"]), pag).ok);
}

console.log(`verifica-seo-aut1quater: ${ok} superate, ${errori.length} fallite`);
for (const e of errori) console.log(`  ✗ ${e}`);
process.exit(errori.length ? 1 : 0);
