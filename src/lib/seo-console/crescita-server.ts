// Raccolta delle fonti del Growth Engine (FASE 09 BIS). Solo server, sola lettura, usato dai due livelli (regole e analisi strategica).
//
// Per OGNI fonte si registra lo stato: «usata», «nessun dato in questo ambiente», «non configurata in questo ambiente», «errore», con
// la limitazione che ne deriva. Search Console e GA4 riusano l'integrazione esistente della console (stesse credenziali del server, stessa
// cache e stessi tetti giornalieri): nessuna modifica a Google Cloud, WIF o credenziali. In locale le variabili non ci sono e la fonte
// risulta «non configurata in questo ambiente», che è diverso da «nessun dato».
import { createClient } from "@/lib/supabase/server";
import { statoGa4, statoSearchConsole } from "./google/configurazione";
import { contestoGoogle } from "./google/contesto";
import { report, REPORT_GA4, righeGa4 } from "./google/ga4";
import { intervalloRapido, periodoPrecedente, searchAnalytics } from "./google/search-console";
import { terminiMarchio } from "./classificazione-query";
import { leggiTerminiMarchio } from "./marchio";
import { LIMITAZIONI, rankDaRilevazioni, testoVolume, type DomandaGeo, type FonteRilevazione, type IngressoCrescita, type KeywordIngresso, type LandingGa4, type PaginaPubblicata, type QueryGsc, type TemaConcorrente } from "./crescita";
import { funzionalitaVerificate } from "./funzionalita";
import { leggiAutorevolezza, leggiGeo, leggiGscAi, leggiPagineLette, leggiRank, leggiUltimeEsplorazioni } from "./intelligence-db";
import { ingressoDaEsplorazione, type EsplorazioneIngresso } from "./concorrenti/ingresso-crescita";
import { paginaDaRiga } from "./concorrenti/esplorazione";
import { archivioKeyword, attivaSicura } from "./keyword/contesto";
import { caricaPiano } from "./piano-server";
import { CATEGORIE_MAGAZINE } from "@/lib/seo/magazine";
import { REGISTRO } from "@/lib/seo/registro";
import { gruppoDi, paginaObiettivoDi } from "./rank/keyword-commerciali";
import { baselineRank, type BaselineRank } from "./strategia";

const DOMINI_OMNIA = ["omnia-ai.it"];
type RigaPubblicata = { url: string; tipo: string; stato: string; aggiornato_il: string; meta: { title?: string; h1?: string; categoria?: string } | null };

/** Solo il Keyword Master della versione attiva (nessuna richiesta a Google): per arricchire le opportunità alla registrazione. */
export async function leggiKeywordMaster(): Promise<{ keyword: KeywordIngresso[]; vociPerPagina: [string, number][]; attiva: boolean }> {
  const archivio = await archivioKeyword();
  const { attiva } = await attivaSicura(archivio);
  if (!attiva) return { keyword: [], vociPerPagina: [], attiva: false };
  // AUT-5 QUATER: anche il volume del Keyword Planner (prima omesso: il dossier strategico lo dichiarava «senza volumi»)
  const keyword = (await archivio.master(attiva.id)).map((k) => ({ keyword: k.keyword, priorita: k.priorita, intento: k.intento, cluster: k.cluster, opportunitaEditoriale: k.opportunitaEditoriale, paginaAssociata: k.paginaAssociata, punteggio: k.punteggio, volume: testoVolume(k.volumeMedioMensile) }));
  return { keyword, vociPerPagina: attiva.conteggi.vociPerPagina, attiva: true };
}

/** `baseline`: AUT-5 BIS RELEASE, baseline competitiva completa del Rank Tracker per il livello 2 (null se le tabelle non sono leggibili). */
export type Raccolta = { ingresso: IngressoCrescita; fonti: FonteRilevazione[]; keywordMaster: KeywordIngresso[]; baseline: BaselineRank | null };

export async function raccogliIngresso(): Promise<Raccolta> {
  const db = await createClient();
  const fonti: FonteRilevazione[] = [];
  const segna = (fonte: string, stato: FonteRilevazione["stato"], dettaglio: string) => fonti.push({ fonte, stato, dettaglio, limitazione: stato === "usata" ? null : (LIMITAZIONI[fonte] ?? null) });
  const oggi = new Date();

  // Registro delle pagine + CMS (la stessa lettura pubblica del sito) + Magazine
  const pagine: PaginaPubblicata[] = REGISTRO.filter((s) => s.stato === "pubblicata").map((s) => ({ url: s.url, titolo: s.etichetta, aggiornataIl: s.aggiornataIl, magazine: false }));
  segna("Registro delle pagine", "usata", `${pagine.length} pagine pubblicate, ${REGISTRO.length} schede in tutto`);
  const cms = await db.rpc("seo_cms_elenco_pubblicati");
  if (cms.error) segna("CMS", "errore", "elenco dei contenuti pubblicati non leggibile");
  else {
    let n = 0;
    for (const r of (cms.data ?? []) as RigaPubblicata[]) {
      if (r.stato !== "pubblicato" || r.tipo === "pagina_registro" || !r.meta) continue;
      pagine.push({ url: r.url, titolo: r.meta.h1 || r.meta.title || r.url, aggiornataIl: r.aggiornato_il, magazine: r.tipo === "magazine", categoria: r.meta.categoria ?? null });
      n++;
    }
    segna("CMS", n ? "usata" : "senza_dati", `${n} contenuti pubblicati`);
    const mag = pagine.filter((p) => p.magazine).length;
    segna("Magazine", mag ? "usata" : "senza_dati", `${mag} articoli pubblicati`);
  }

  const { voci } = await caricaPiano();
  segna("Piano editoriale", voci.length ? "usata" : "senza_dati", `${voci.length} voci`);
  const esistenti = [...new Set([...REGISTRO.map((s) => s.url), ...voci.map((v) => v.url), ...pagine.map((p) => p.url)])];

  const fz = funzionalitaVerificate();
  segna("Funzionalità OMNIA AI", "usata", `${fz.length} funzionalità dichiarate nei piani pubblicati`);

  // Rank Tracker (solo rilevazioni REALI)
  const rank = await leggiRank();
  const righeRank = rank.disponibile ? rankDaRilevazioni(rank.keyword, rank.rilevazioni, DOMINI_OMNIA) : [];
  segna("Rank Tracker", !rank.disponibile ? "errore" : righeRank.length ? "usata" : "senza_dati", rank.disponibile ? `${righeRank.length} keyword con rilevazioni reali (le simulate sono escluse)` : "tabelle non disponibili");
  // AUT-5 BIS RELEASE: baseline completa (tutte le keyword attive, concorrenti attivi del registro) dalle STESSE righe lette sopra
  let baseline: BaselineRank | null = null;
  if (rank.disponibile && rank.keyword.length) {
    const reg = await db.from("seo_concorrenti").select("nome, domini, stato").eq("stato", "attivo").order("priorita").order("nome").limit(50);
    const concorrentiAttivi = reg.error ? [] : ((reg.data ?? []) as { nome: string; domini: string[] }[]).map((c) => ({ nome: c.nome, domini: c.domini ?? [] }));
    const b = baselineRank(rank.keyword, rank.rilevazioni, concorrentiAttivi, DOMINI_OMNIA, (k) => ({ gruppo: gruppoDi(k), pagina: paginaObiettivoDi(k) }));
    // stato della fonte SOLO nel dossier del livello 2 (le fonti registrate dal livello 1 restano invariate)
    baseline = { ...b, fonte: { fonte: "Rank Tracker · baseline competitiva", stato: b.conteggi.attendibili ? "usata" : "senza_dati", limitazione: null, dettaglio: `${b.conteggi.monitorate} keyword monitorate, ${b.conteggi.attendibili} con rilevazione attendibile, ${b.conteggi.senzaDato} senza dato attendibile; ${concorrentiAttivi.length} concorrenti${reg.error ? " (registro dei concorrenti non leggibile: posizioni dei concorrenti assenti)" : ""}` } };
  }

  // Keyword Master
  let keyword: KeywordIngresso[] = [];
  let vociPerPagina: [string, number][] = [];
  try {
    const m = await leggiKeywordMaster();
    if (m.attiva) {
      keyword = m.keyword;
      vociPerPagina = m.vociPerPagina;
      segna("Keyword Master", "usata", `${keyword.length} keyword della versione attiva`);
    } else segna("Keyword Master", "senza_dati", "nessuna versione attiva");
  } catch {
    segna("Keyword Master", "errore", "archivio non leggibile");
  }

  // Concorrenti: righe OSSERVATE e attive dell'analisi (con fonte pubblica)
  const temi: TemaConcorrente[] = [];
  const conc = await db.from("seo_concorrenti_analisi").select("concorrente_id, area, testo, fonte_url, rilevato_il").eq("attiva", true).eq("livello", "osservato").order("rilevato_il", { ascending: false }).limit(400);
  if (conc.error) segna("Concorrenti", "errore", "analisi non leggibile");
  else {
    for (const r of conc.data ?? []) temi.push({ concorrente: r.concorrente_id, area: r.area, testo: r.testo, fonte: r.fonte_url, data: r.rilevato_il });
    segna("Concorrenti", temi.length ? "usata" : "senza_dati", `${temi.length} righe osservate (content gap per temi)`);
  }

  // AUT-1 BIS: ultime esplorazioni COMPLETATE (sezioni, tipi di contenuto, temi delle pagine lette, funzionalità con livello ed estratto)
  const esplorazioni: EsplorazioneIngresso[] = [];
  try {
    for (const e of await leggiUltimeEsplorazioni()) {
      if (!e.riepilogo) continue;
      const lette = (await leggiPagineLette(e.concorrente_id)).map(paginaDaRiga);
      esplorazioni.push(ingressoDaEsplorazione({ id: e.concorrente_id, nome: e.nome }, e.completata_il ?? e.avviata_il, e.riepilogo, lette));
    }
    segna("Esplorazioni dei concorrenti", esplorazioni.length ? "usata" : "senza_dati", esplorazioni.length ? `${esplorazioni.length} esplorazioni completate (${esplorazioni.map((x) => `${x.nome}: ${x.urlElencati} URL, ${x.pagine.length} pagine lette${x.formatoAttuale ? "" : ", funzionalità da riacquisire"}`).join("; ")})` : "nessuna esplorazione completata");
  } catch {
    segna("Esplorazioni dei concorrenti", "errore", "esplorazioni non leggibili");
  }

  // GEO
  const geo = await leggiGeo();
  const domande: DomandaGeo[] = geo.domande
    .filter((d) => d.attiva)
    .map((d) => ({ domanda: d.domanda, priorita: d.priorita, osservazioni: geo.osservazioni.filter((o) => o.domanda_id === d.id).map((o) => ({ citaOmnia: o.cita_omnia, concorrenti: o.concorrenti_citati, data: o.osservata_il, motore: o.motore })) }))
    .filter((d) => d.osservazioni.length);
  segna("GEO", !geo.disponibile ? "errore" : domande.length ? "usata" : "senza_dati", `${domande.length} domande con osservazioni`);

  // Google AI (esportazioni ufficiali importate)
  const gai = await leggiGscAi();
  const googleAi = gai.righeAttuali
    .filter((r) => r.dimensione === "pagina")
    .map((r) => {
      const imp = gai.importazioni.find((x) => x.id === r.importazione_id);
      return { pagina: r.chiave, clic: r.clic, impressioni: r.impressioni, periodo: imp ? `${imp.periodo_da} – ${imp.periodo_a}` : "n.d." };
    });
  segna("Google AI (esportazioni)", !gai.disponibile ? "errore" : googleAi.length ? "usata" : "senza_dati", `${googleAi.length} righe per pagina`);

  // Autorevolezza
  const aut = await leggiAutorevolezza();
  const autorevolezza = aut.righe.map((r) => ({ dominio: r.dominio_sorgente, tipo: r.tipo, stato: r.stato, data: String((r as { rilevato_il?: string }).rilevato_il ?? "") }));
  segna("Autorevolezza", !aut.disponibile ? "errore" : autorevolezza.length ? "usata" : "senza_dati", `${autorevolezza.length} righe`);

  // Search Console (integrazione esistente, sola lettura, cache e tetti della console)
  let gsc: QueryGsc[] = [];
  let periodoGsc: string | undefined;
  const sc = statoSearchConsole(process.env);
  if (sc.stato !== "configurata") segna("Search Console", "non_configurata", `variabili del server assenti in questo ambiente (${sc.mancanti.slice(0, 2).join(", ")}): in produzione l'integrazione usa le proprie`);
  else {
    const intervallo = intervalloRapido(90, oggi);
    const e = await searchAnalytics(await contestoGoogle(sc), intervallo, ["query", "page"]);
    if (!e.ok) segna("Search Console", "errore", e.errore.slice(0, 200));
    else {
      gsc = (e.dati.rows ?? []).map((r) => ({ query: r.keys?.[0] ?? "", pagina: r.keys?.[1] ?? "", clic: r.clicks, impressioni: r.impressions, ctr: r.ctr, posizione: r.position }));
      periodoGsc = `${intervallo.da}/${intervallo.a}`;
      segna("Search Console", gsc.length ? "usata" : "senza_dati", `${gsc.length} righe query × pagina (${intervallo.da} – ${intervallo.a})${e.daCache ? ", dalla cache della console" : ""}`);
    }
  }

  // GA4 (integrazione esistente): landing organiche, periodo corrente e precedente
  let ga4: LandingGa4[] = [];
  let periodoGa4: string | undefined;
  const ga = statoGa4(process.env);
  if (ga.stato !== "configurata") segna("Google Analytics 4", "non_configurata", `variabili del server assenti in questo ambiente (${ga.mancanti.slice(0, 2).join(", ")}): in produzione l'integrazione usa le proprie`);
  else {
    const intervallo = intervalloRapido(28, oggi);
    const g = await contestoGoogle(ga);
    const [ora, prima] = [await report(g, intervallo, REPORT_GA4.landing), await report(g, periodoPrecedente(intervallo), REPORT_GA4.landing)];
    if (!ora.ok || !prima.ok) segna("Google Analytics 4", "errore", (!ora.ok ? ora.errore : !prima.ok ? prima.errore : "").slice(0, 200));
    else {
      const precedenti = new Map(righeGa4(prima.dati).map((r) => [String(r.landingPagePlusQueryString ?? ""), Number(r.sessions ?? 0)]));
      ga4 = righeGa4(ora.dati).map((r) => ({ percorso: String(r.landingPagePlusQueryString ?? ""), sessioni: Number(r.sessions ?? 0), sessioniPrecedenti: precedenti.get(String(r.landingPagePlusQueryString ?? "")) ?? 0 }));
      periodoGa4 = `${intervallo.da}/${intervallo.a}`;
      segna("Google Analytics 4", ga4.length ? "usata" : "senza_dati", `${ga4.length} landing organiche (${intervallo.da} – ${intervallo.a}, confronto con il periodo precedente)`);
    }
  }

  const { termini } = await leggiTerminiMarchio().catch(() => ({ termini: [] }));
  return {
    keywordMaster: keyword,
    fonti,
    baseline,
    ingresso: {
      oggi: oggi.toISOString(),
      esistenti,
      pagine,
      rank: righeRank,
      keyword,
      vociPerPagina,
      geo: domande,
      categorieMagazine: CATEGORIE_MAGAZINE,
      gsc,
      periodoGsc,
      ga4,
      periodoGa4,
      concorrenti: temi,
      funzionalita: fz.map((f) => ({ id: f.id, nome: f.nome, pagina: f.pagina, temi: f.temi, fonte: f.fonte })),
      vociPiano: voci.map((v) => ({ url: v.url, keyword: v.keywordPrincipale ?? null })),
      marchio: terminiMarchio(termini),
      autorevolezza,
      googleAi,
      esplorazioni,
    },
  };
}
