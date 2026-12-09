// Esplorazione AUTONOMA e INCREMENTALE di un concorrente (FASE 09 TER). L'amministratore indica nome e dominio e preme «Avvia»; ogni
// «Continua» esegue un turno limitato e salva un PUNTO DI RIPRESA (checkpoint) nel database: nessun cron, nessun lavoro in sospeso nel
// server. Flusso: robots.txt → sitemap (indici espansi) → selezione delle pagine → lettura delle pagine → confronto con l'esplorazione
// precedente (nuove, aggiornate, rimosse) → riepilogo deterministico. Nessun motore di ricerca, nessun accesso riservato, nessun modulo.
// Regole: robots.txt rispettato (crawl-delay compreso, minimo 1 s), una richiesta alla volta, tetti per turno e per esplorazione, rete
// sicura (rete-sicura.ts: SSRF, DNS rebinding, redirect fuori dominio), pagine in cache rilette solo se cambiate (lastmod) o vecchie.
// Le funzioni sono pure rispetto alla rete (che arriva come parametro): collaudate senza Internet.
import { createHash } from "node:crypto";
import { datoEsterno, segnaliIniezione } from "../rete-sicura";
import { consentito, famiglia, leggiPagina, leggiRobots, leggiSitemap, type Robots } from "./rilevazione";
import { declassaRicorrenti, decodificaEntita, evidenzeFunzionalita, nomiNelContenuto, ORDINE_LIVELLI, piuForte, separaContenuto, testoDi, testoPulito, type EvidenzaFunzionalita, type LivelloEvidenza } from "./contenuto";
import { descriviPerimetro, nelPerimetro, perimetroDi, type Perimetro } from "./perimetro";

export const AGENTE_ESPLORAZIONE = "OMNIA-SEO-Console/1.1 (esplorazione pubblica, rispetta robots.txt)";
export const VERSIONE_ESPLORAZIONE = "aut1bis-1";

export type LimitiEsplorazione = { richiestePerTurno: number; maxSitemap: number; maxPagine: number; maxUrl: number; giorniCache: number };
export const LIMITI_PREDEFINITI: LimitiEsplorazione = { richiestePerTurno: 12, maxSitemap: 20, maxPagine: 40, maxUrl: 20_000, giorniCache: 30 };
/** Tetti invalicabili, qualunque sia la configurazione salvata. */
export const LIMITI_MASSIMI: LimitiEsplorazione = { richiestePerTurno: 25, maxSitemap: 60, maxPagine: 150, maxUrl: 50_000, giorniCache: 180 };
export function limitiDa(x: Partial<LimitiEsplorazione> | null | undefined): LimitiEsplorazione {
  const l = { ...LIMITI_PREDEFINITI, ...(x ?? {}) };
  const k = (c: keyof LimitiEsplorazione) => Math.max(1, Math.min(LIMITI_MASSIMI[c], Math.floor(Number(l[c]) || LIMITI_PREDEFINITI[c])));
  return { richiestePerTurno: k("richiestePerTurno"), maxSitemap: k("maxSitemap"), maxPagine: k("maxPagine"), maxUrl: k("maxUrl"), giorniCache: k("giorniCache") };
}

export type FaseEsplorazione = "robots" | "sitemap" | "pagine" | "completata";
/** Punto di ripresa salvato nel database dopo ogni turno (JSON). */
export type StatoEsplorazione = {
  versione: 1;
  fase: FaseEsplorazione;
  base: string;
  robots: Robots | null;
  ritardoMs: number;
  codaSitemap: string[];
  sitemapLette: string[];
  sitemapNonLette: number;
  urls: Record<string, string | null>; // URL elencati → lastmod (o null)
  urlTroncati: boolean;
  codaPagine: string[];
  pagineLette: string[];
  richieste: number;
  errori: { url: string; motivo: string }[];
  turni: number;
  /** AUT-1 BIS (facoltativi: i checkpoint precedenti non li hanno) */
  perimetro?: Perimetro;
  /** URL esclusi per motivo: fuori perimetro, robots.txt, redirect fuori perimetro */
  esclusioni?: Record<string, number>;
  /** fotografia della cache PRIMA dell'esplorazione, presa al primo turno: i turni successivi non la alterano */
  baseline?: Baseline;
};
/** Stato della cache prima dell'esplorazione (fotografato al primo turno e salvato nel checkpoint). */
export type Baseline = {
  /** nessuna esplorazione completata prima di questa: questa è la PRIMA RILEVAZIONE (baseline iniziale) */
  primaEsplorazione: boolean;
  /** l'esplorazione precedente aveva un censimento completo (tutte le sitemap lette, senza errori né troncamenti) */
  precedenteCompleta: boolean;
  /** URL già nella cache ma marcati rimossi (se ricompaiono sono «riapparsi»); al massimo 5000 */
  inattive: string[];
  inattiveTroncate: boolean;
  fotografataIl: string;
};

/** Pagina letta (riga di seo_concorrenti_pagine). */
export type PaginaConcorrente = {
  url: string;
  famiglia: string;
  lastmod: string | null;
  title: string | null;
  h1: string[];
  h2: string[];
  description: string | null;
  canonical: string | null;
  jsonLd: string[];
  lingua: string | null;
  parole: number;
  linkInterni: number;
  /** origini https ESTERNE linkate (solo protocollo e host, al massimo 30): servono alla scoperta assistita dei candidati */
  linkEsterni: string[];
  funzionalita: string[];
  /** AUT-1 BIS: evidenze delle funzionalità (livello, estratto, provenienza); assenti nelle pagine lette prima */
  evidenze?: EvidenzaFunzionalita[];
  /** AUT-1 BIS: canonical che punta fuori dal perimetro dell'esplorazione */
  canonicalFuoriPerimetro?: boolean;
  /** AUT-1 BIS: H3 del contenuto principale */
  h3?: string[];
  iniezione: string[];
  impronta: string;
  lettaIl: string;
};

/** Stato precedente in cache (dalle esplorazioni passate). */
export type PaginaInCache = { url: string; lastmod: string | null; impronta: string | null; lettaIl: string | null; attiva: boolean };

export type Scaricatore = (url: string) => Promise<{ stato: number; testo: string; tipo: string; urlFinale?: string; blocco?: string }>;

export function statoIniziale(urlPrincipale: string, perimetro: Perimetro = perimetroDi(urlPrincipale)): StatoEsplorazione {
  const base = new URL(urlPrincipale).origin;
  return { versione: 1, fase: "robots", base, robots: null, ritardoMs: 1000, codaSitemap: [], sitemapLette: [], sitemapNonLette: 0, urls: {}, urlTroncati: false, codaPagine: [], pagineLette: [], richieste: 0, errori: [], turni: 0, perimetro, esclusioni: {} };
}

// ───── funzionalità (FASE 09 TER) ─────
// Dizionario storico, conservato SOLO per documentare come sono state contate le pagine lette prima di AUT-1 BIS (testo integrale, menu
// compresi). Il riconoscimento attuale è in contenuto.ts (contenuto principale, livelli di evidenza, estratti).
export const FUNZIONALITA_NOTE: [string, RegExp][] = [
  ["Ricerca e monitoraggio gare", /\b(ricerca|monitoraggio|alert|avvisi?)\s+(delle\s+|di\s+)?(gare|bandi|appalti)\b/i],
  ["Analisi del bando e del disciplinare", /\banalisi\s+(del\s+|dei\s+)?(bando|bandi|disciplinare|documenti\s+di\s+gara|capitolato)\b/i],
  ["Relazione / offerta tecnica", /\b(relazione|offerta)\s+tecnica\b/i],
  ["Offerta economica", /\bofferta\s+economica\b/i],
  ["Documentazione amministrativa e DGUE", /\b(dgue|documentazione\s+amministrativa)\b/i],
  ["Scadenzario e calendario", /\b(scadenzario|calendario\s+(delle\s+)?scadenze)\b/i],
  ["Chat / assistente AI", /\b(chat|assistente|copilot|agente)\s+(ai|ia|virtuale|intelligente)?\b/i],
  ["Verifica requisiti e conformità", /\b(verifica|controllo)\s+(dei\s+)?(requisiti|conformit[aà])\b/i],
  ["Prova gratuita", /\b(prova\s+gratuita|free\s+trial|prova\s+gratis)\b/i],
  ["Prezzi pubblici", /\b(prezzi|listino|piani\s+e\s+prezzi|pricing)\b/i],
  ["Demo", /\b(richiedi|prenota)\s+(una\s+)?demo\b/i],
  ["Formazione e webinar", /\b(webinar|corso|formazione)\b/i],
  ["Integrazioni e API", /\b(integrazion[ei]|api)\b/i],
];

/** Testo visibile (senza script, stili, template, commenti) per contare parole e riconoscere funzionalità. */
export function testoVisibile(html: string): string {
  return decodificaEntita(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

const TITOLI_RE: Record<2 | 3, RegExp> = { 2: /<h2>([\s\S]*?)<\/h2>/g, 3: /<h3>([\s\S]*?)<\/h3>/g };

/** Lettura estesa di una pagina: metadati, H2/H3 del contenuto principale, link interni, parole, funzionalità con evidenze, iniezione. */
export function leggiPaginaEstesa(html: string, url: string, domini: string[], lastmod: string | null, adesso: string, perimetro?: Perimetro): PaginaConcorrente {
  const base = leggiPagina(html);
  const { principale } = separaContenuto(html);
  // H2/H3 del CONTENUTO PRINCIPALE: i titoli del menu e del piè di pagina non descrivono la pagina
  const titoli = (n: 2 | 3) => [...principale.matchAll(TITOLI_RE[n])].map((m) => testoPulito(m[1], 140)).filter(Boolean).slice(0, 24);
  const h2 = titoli(2);
  const h3 = titoli(3);
  const visibile = testoVisibile(html);
  const testoPrincipale = testoDi(principale);
  const interni = new Set<string>();
  const esterni = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(m[1], url);
      if (u.protocol !== "https:") continue;
      if (domini.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`))) interni.add(u.origin + u.pathname);
      else if (esterni.size < 30 && /^[a-z0-9.-]+$/.test(u.hostname)) esterni.add(u.origin);
    } catch {
      /* link non valido: ignorato */
    }
  }
  // leggiPagina ha già decodificato le entità (una volta sola): qui resta la ripulitura
  const title = base.title ? datoEsterno(base.title, 200) || null : null;
  const description = base.description ? datoEsterno(base.description, 320) || null : null;
  const h1 = base.h1.map((x) => datoEsterno(x, 160)).filter(Boolean);
  const evidenze = evidenzeFunzionalita(html, url, adesso);
  const funzionalita = nomiNelContenuto(evidenze);
  let canonicalFuoriPerimetro = false;
  if (base.canonical && perimetro) {
    try {
      canonicalFuoriPerimetro = !nelPerimetro(perimetro, new URL(base.canonical, url).toString()).dentro;
    } catch {
      canonicalFuoriPerimetro = true;
    }
  }
  // i segnali si cercano anche nel markup nascosto (commenti, attributi alt/aria): è lì che si nascondono le istruzioni
  const iniezione = [...new Set([...segnaliIniezione(visibile), ...segnaliIniezione(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " "))])].slice(0, 5);
  const impronta = createHash("sha256").update(JSON.stringify([title, h1, h2, description, evidenze.map((e) => [e.nome, e.livello])])).digest("hex");
  return {
    url,
    famiglia: famiglia(url),
    lastmod,
    title,
    h1,
    h2,
    description,
    canonical: base.canonical ? datoEsterno(base.canonical, 300) || null : null,
    jsonLd: base.jsonLd,
    lingua: base.lingua ? datoEsterno(base.lingua, 20) || null : null,
    // parole del contenuto principale (senza menu, header, footer, banner): è la misura che descrive la pagina
    parole: testoPrincipale ? testoPrincipale.split(" ").length : visibile ? visibile.split(" ").length : 0,
    linkInterni: interni.size,
    linkEsterni: [...esterni],
    funzionalita,
    evidenze,
    canonicalFuoriPerimetro,
    h3,
    iniezione,
    impronta,
    lettaIl: adesso,
  };
}

/**
 * Scelta delle pagine da leggere: la principale, poi a rotazione tra le famiglie (le più recenti per lastmod prima), saltando le pagine
 * in cache non cambiate e lette da meno di `giorniCache` giorni. Le famiglie con più URL non monopolizzano la lettura.
 */
export function scegliPagine(urls: Record<string, string | null>, principale: string, cache: Map<string, PaginaInCache>, limiti: LimitiEsplorazione, adesso: string): string[] {
  const daRileggere = (u: string) => {
    const c = cache.get(u);
    if (!c || !c.lettaIl) return true;
    if ((urls[u] ?? null) !== (c.lastmod ?? null) && urls[u]) return true;
    return (Date.parse(adesso) - Date.parse(c.lettaIl)) / 86_400_000 > limiti.giorniCache;
  };
  const perFamiglia = new Map<string, string[]>();
  for (const u of Object.keys(urls)) {
    if (u === principale || !daRileggere(u)) continue;
    const f = famiglia(u);
    perFamiglia.set(f, [...(perFamiglia.get(f) ?? []), u]);
  }
  for (const l of perFamiglia.values()) l.sort((a, b) => (urls[b] ?? "").localeCompare(urls[a] ?? "") || a.localeCompare(b));
  const famiglie = [...perFamiglia.keys()].sort((a, b) => perFamiglia.get(b)!.length - perFamiglia.get(a)!.length || a.localeCompare(b));
  const scelte = daRileggere(principale) ? [principale] : [];
  for (let giro = 0; scelte.length < limiti.maxPagine; giro++) {
    let aggiunte = 0;
    for (const f of famiglie) {
      const u = perFamiglia.get(f)![giro];
      if (u && scelte.length < limiti.maxPagine) {
        scelte.push(u);
        aggiunte++;
      }
    }
    if (!aggiunte) break;
  }
  return scelte;
}

export type EsitoTurno = { stato: StatoEsplorazione; pagine: PaginaConcorrente[]; eventi: { url: string; tipo: "robots" | "sitemap" | "pagina"; esito: string }[] };

/**
 * UN turno: al massimo `richiestePerTurno` richieste, poi si ferma e restituisce il nuovo punto di ripresa. Idempotente rispetto al
 * checkpoint: riprendendo dallo stesso stato si rifà lo stesso lavoro, mai di più.
 */
export async function eseguiTurno(
  s0: StatoEsplorazione,
  urlPrincipale: string,
  domini: string[],
  cache: Map<string, PaginaInCache>,
  limiti: LimitiEsplorazione,
  scarica: Scaricatore,
  adesso: string,
  pausa: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<EsitoTurno> {
  const s: StatoEsplorazione = structuredClone(s0);
  s.turni++;
  const pagine: PaginaConcorrente[] = [];
  const eventi: EsitoTurno["eventi"] = [];
  let fatte = 0;
  const prendi = async (url: string) => {
    if (fatte > 0) await pausa(s.ritardoMs);
    fatte++;
    s.richieste++;
    try {
      return await scarica(url);
    } catch {
      return { stato: 0, testo: "", tipo: "", blocco: "rete" };
    }
  };
  const errore = (url: string, motivo: string) => {
    if (s.errori.length < 200) s.errori.push({ url: url.slice(0, 300), motivo: motivo.slice(0, 80) });
  };
  // perimetro: quello del checkpoint (fissato all'avvio); i checkpoint precedenti ad AUT-1 BIS esplorano il dominio intero come allora
  const perimetro = s.perimetro ?? perimetroDi(s.base);
  s.esclusioni ??= {};
  const escludi = (motivo: string) => {
    s.esclusioni![motivo] = (s.esclusioni![motivo] ?? 0) + 1;
  };

  while (fatte < limiti.richiestePerTurno && s.fase !== "completata") {
    if (s.fase === "robots") {
      const url = `${s.base}/robots.txt`;
      const r = await prendi(url);
      s.robots = r.stato === 200 ? leggiRobots(r.testo) : { regole: [], sitemap: [], ritardo: null };
      if (s.robots.ritardo !== null) s.ritardoMs = Math.max(1000, Math.min(30_000, s.robots.ritardo * 1000));
      s.codaSitemap = s.robots.sitemap.filter((x) => x.startsWith("https://")).slice(0, limiti.maxSitemap * 2);
      if (!s.codaSitemap.length) s.codaSitemap = [`${s.base}/sitemap.xml`];
      eventi.push({ url, tipo: "robots", esito: r.blocco ? `bloccato:${r.blocco}` : r.stato === 200 ? "ok" : r.stato === 404 ? "non_trovato" : `http_${r.stato}` });
      s.fase = "sitemap";
      continue;
    }
    if (s.fase === "sitemap") {
      const sm = s.codaSitemap.shift();
      if (!sm || s.sitemapLette.length >= limiti.maxSitemap) {
        s.sitemapNonLette += s.codaSitemap.length + (sm ? 1 : 0);
        s.codaSitemap = [];
        const candidate = scegliPagine(s.urls, urlPrincipale, cache, limiti, adesso).filter((u) => nelPerimetro(perimetro, u).dentro);
        s.codaPagine = candidate.filter((u) => consentito(s.robots!, u));
        for (let k = candidate.length - s.codaPagine.length; k > 0; k--) escludi("vietato_robots");
        s.fase = "pagine";
        continue;
      }
      if (!consentito(s.robots!, sm)) {
        eventi.push({ url: sm, tipo: "sitemap", esito: "vietato_robots" });
        continue;
      }
      const r = await prendi(sm);
      s.sitemapLette.push(sm);
      if (r.stato !== 200) {
        errore(sm, r.blocco ?? `http_${r.stato}`);
        eventi.push({ url: sm, tipo: "sitemap", esito: r.blocco ? `bloccato:${r.blocco}` : `http_${r.stato}` });
        continue;
      }
      const x = leggiSitemap(r.testo);
      if (x.tipo === "indice") s.codaSitemap.push(...x.loc.filter((u) => u.startsWith("https://") && !s.sitemapLette.includes(u)));
      else
        x.loc.forEach((u, i) => {
          if (!u.startsWith("https://")) return;
          const dentro = nelPerimetro(perimetro, u.split("#")[0]);
          if (!dentro.dentro) {
            escludi(dentro.motivo);
            return;
          }
          if (Object.keys(s.urls).length >= limiti.maxUrl) {
            s.urlTroncati = true;
            return;
          }
          // lastmod allineato solo se la sitemap ne ha uno per ogni loc (altrimenti l'abbinamento non è affidabile)
          s.urls[u.split("#")[0]] = x.lastmod.length === x.loc.length ? (/^\d{4}-\d{2}-\d{2}/.exec(x.lastmod[i])?.[0] ?? null) : null;
        });
      eventi.push({ url: sm, tipo: "sitemap", esito: `ok:${x.tipo}:${x.loc.length}` });
      continue;
    }
    if (s.fase === "pagine") {
      const u = s.codaPagine.shift();
      if (!u) {
        s.fase = "completata";
        break;
      }
      const r = await prendi(u);
      s.pagineLette.push(u);
      // redirect: la destinazione deve restare nel perimetro (i domini e la rete sono già ricontrollati da rete-sicura)
      const finale = r.urlFinale ?? u;
      const fuori = finale !== u ? nelPerimetro(perimetro, finale) : ({ dentro: true } as const);
      if (r.stato === 200 && /html/i.test(r.tipo) && !fuori.dentro) {
        escludi("redirect_fuori_perimetro");
        eventi.push({ url: u, tipo: "pagina", esito: "redirect_fuori_perimetro" });
      } else if (r.stato === 200 && /html/i.test(r.tipo)) {
        pagine.push(leggiPaginaEstesa(r.testo, finale, domini, s.urls[u] ?? null, adesso, perimetro));
        eventi.push({ url: u, tipo: "pagina", esito: "ok" });
      } else {
        errore(u, r.blocco ?? `http_${r.stato}`);
        eventi.push({ url: u, tipo: "pagina", esito: r.blocco ? `bloccato:${r.blocco}` : `http_${r.stato}` });
      }
    }
  }
  return { stato: s, pagine, eventi };
}

// ───── confronto e riepilogo ─────
/**
 * Differenze rispetto alla BASELINE (lo stato della cache prima di questa esplorazione, mai quello alterato dai turni in corso).
 * - Prima rilevazione: nessuna differenza, gli URL acquisiti SONO la baseline iniziale («differenze non ancora disponibili»).
 * - Rilevazioni successive: nuove, aggiornate (lastmod cambiato), invariate, riapparse (erano rimosse), rimosse.
 * - Le RIMOZIONI si dichiarano solo se il censimento attuale è completo (tutte le sitemap lette, nessun errore di sitemap, elenco non
 *   troncato); altrimenti gli URL mancanti sono «rimozioni non verificabili».
 * - Se il censimento PRECEDENTE era incompleto, le «nuove» possono essere solo URL non censiti allora: lo si dichiara.
 */
export type Differenze = {
  /** true = prima rilevazione: gli URL acquisiti costituiscono la baseline iniziale */
  baseline?: boolean;
  nuove: string[];
  aggiornate: string[];
  rimosse: string[];
  rimozioniAffidabili: boolean;
  /** AUT-1 BIS (assenti nei riepiloghi precedenti) */
  nuoveTotale?: number;
  aggiornateTotale?: number;
  invariate?: number;
  riapparse?: string[];
  rimosseTotale?: number;
  nonVerificabili?: number;
  censimentoCompleto?: boolean;
  motiviIncompleto?: string[];
  precedenteCompleta?: boolean;
};

/** Il censimento di questa esplorazione è completo? Con i motivi, se no. */
export function censimento(s: StatoEsplorazione): { completo: boolean; motivi: string[] } {
  const motivi: string[] = [];
  const errSitemap = s.errori.filter((e) => s.sitemapLette.includes(e.url));
  if (s.sitemapNonLette) motivi.push(`${s.sitemapNonLette} sitemap non lette per il limite`);
  if (errSitemap.length) motivi.push(`${errSitemap.length} sitemap con errore (${[...new Set(errSitemap.map((e) => e.motivo))].slice(0, 3).join(", ")})`);
  if (s.urlTroncati) motivi.push("elenco degli URL troncato al limite configurato");
  if (!s.sitemapLette.length) motivi.push("nessuna sitemap letta");
  if (!Object.keys(s.urls).length) motivi.push("nessun URL elencato");
  return { completo: !motivi.length, motivi };
}

export function confronta(s: StatoEsplorazione, baseline: Map<string, PaginaInCache>, b: Pick<Baseline, "primaEsplorazione" | "precedenteCompleta">): Differenze {
  const attuali = new Set(Object.keys(s.urls));
  const cens = censimento(s);
  if (b.primaEsplorazione)
    return { baseline: true, nuove: [], aggiornate: [], rimosse: [], rimozioniAffidabili: false, nuoveTotale: 0, aggiornateTotale: 0, invariate: 0, riapparse: [], rimosseTotale: 0, nonVerificabili: 0, censimentoCompleto: cens.completo, motiviIncompleto: cens.motivi, precedenteCompleta: false };
  // solo la baseline NEL PERIMETRO attuale: un URL fuori perimetro non è «rimosso», è fuori dall'analisi
  const perimetro = s.perimetro ?? perimetroDi(s.base);
  const prec = [...baseline.values()].filter((c) => nelPerimetro(perimetro, c.url).dentro);
  const attivi = prec.filter((c) => c.attiva);
  const noti = new Map(prec.map((c) => [c.url, c]));
  const nuove = [...attuali].filter((u) => !noti.has(u)).sort();
  const riapparse = [...attuali].filter((u) => noti.has(u) && !noti.get(u)!.attiva).sort();
  const aggiornate = attivi.filter((c) => attuali.has(c.url) && s.urls[c.url] && c.lastmod && s.urls[c.url] !== c.lastmod).map((c) => c.url).sort();
  const presenti = attivi.filter((c) => attuali.has(c.url)).length;
  const mancanti = attivi.filter((c) => !attuali.has(c.url)).map((c) => c.url).sort();
  const rimozioniAffidabili = cens.completo;
  return {
    baseline: false,
    nuove,
    aggiornate,
    rimosse: rimozioniAffidabili ? mancanti : [],
    rimozioniAffidabili,
    nuoveTotale: nuove.length,
    aggiornateTotale: aggiornate.length,
    invariate: presenti - aggiornate.length,
    riapparse,
    rimosseTotale: rimozioniAffidabili ? mancanti.length : 0,
    nonVerificabili: rimozioniAffidabili ? 0 : mancanti.length,
    censimentoCompleto: cens.completo,
    motiviIncompleto: cens.motivi,
    precedenteCompleta: b.precedenteCompleta,
  };
}

export type FunzionalitaRiepilogo = {
  nome: string;
  /** pagine con la funzionalità NEL CONTENUTO (livello ≥ dichiarata) */
  pagine: number;
  esempio: string;
  /** AUT-1 BIS: livello più forte osservato, pagine per livello, evidenze di esempio (URL, estratto, data, provenienza) */
  livello?: LivelloEvidenza;
  perLivello?: Partial<Record<LivelloEvidenza, number>>;
  evidenze?: EvidenzaFunzionalita[];
};

export type RiepilogoEsplorazione = {
  urlElencati: number;
  urlTroncati: boolean;
  sitemapLette: number;
  sitemapNonLette: number;
  pagineLette: number;
  richieste: number;
  famiglie: { famiglia: string; url: number; ultimi90: number }[];
  frequenza: { ultimi30: number; ultimi90: number; senzaLastmod: number; nota: string };
  differenze: Differenze;
  funzionalita: FunzionalitaRiepilogo[];
  pagineSegnalate: number;
  errori: number;
  avvertenze: string[];
  /** AUT-1 BIS (assenti nei riepiloghi precedenti) */
  versione?: string;
  perimetro?: string;
  esclusioni?: Record<string, number>;
  sitemapErrate?: number;
  /** pagine lette prima di AUT-1 BIS (funzionalità non classificabili senza una nuova acquisizione) */
  pagineSenzaEvidenze?: number;
  contenutiRicorrenti?: number;
};

/** Riepilogo deterministico: numeri CONTATI su dati pubblici letti, con le loro avvertenze (mai stime di traffico o di indicizzazione). */
export function riepiloga(s: StatoEsplorazione, pagine: PaginaConcorrente[], diff: Differenze, adesso: string): RiepilogoEsplorazione {
  const t = Date.parse(adesso);
  const entro = (d: string | null, giorni: number) => !!d && t - Date.parse(d) <= giorni * 86_400_000 && Date.parse(d) <= t + 86_400_000;
  const fam = new Map<string, { url: number; ultimi90: number }>();
  for (const [u, d] of Object.entries(s.urls)) {
    const f = famiglia(u);
    const x = fam.get(f) ?? { url: 0, ultimi90: 0 };
    x.url++;
    if (entro(d, 90)) x.ultimi90++;
    fam.set(f, x);
  }
  const date = Object.values(s.urls);
  // funzionalità: solo pagine con evidenze AUT-1 BIS; i blocchi ripetuti su molte pagine (modello di pagina) declassati a «menu»
  const conEvidenze = pagine.filter((p) => Array.isArray(p.evidenze));
  const senzaEvidenze = pagine.length - conEvidenze.length;
  const { pagine: declassate, ricorrenti } = declassaRicorrenti(conEvidenze);
  const funz = new Map<string, FunzionalitaRiepilogo>();
  for (const p of declassate)
    for (const e of p.evidenze ?? []) {
      const x = funz.get(e.nome) ?? { nome: e.nome, pagine: 0, esempio: "", livello: "menu" as LivelloEvidenza, perLivello: {}, evidenze: [] };
      x.perLivello![e.livello] = (x.perLivello![e.livello] ?? 0) + 1;
      x.livello = piuForte(x.livello!, e.livello);
      if (e.livello !== "menu") {
        x.pagine++;
        if (!x.esempio) x.esempio = p.url;
      }
      // tre evidenze di esempio, le più forti
      x.evidenze = [...x.evidenze!, e].sort((a, b) => ORDINE_LIVELLI.indexOf(b.livello) - ORDINE_LIVELLI.indexOf(a.livello) || a.url.localeCompare(b.url)).slice(0, 3);
      funz.set(e.nome, x);
    }
  const cens = censimento(s);
  const avvertenze = [
    "Gli URL elencati nelle sitemap non sono pagine indicizzate né articoli: Google non è interrogato.",
    "La frequenza editoriale si ricava dalle date «lastmod» dichiarate dal sito: possono essere imprecise o assenti.",
    "Funzionalità: «menu» = solo nella navigazione; «dichiarata» = citata nel contenuto; «descritta» = titolo o frase dedicati; «verificabile» = con un dettaglio pubblico controllabile. Nessuna è verificata con l'uso del prodotto.",
  ];
  if (diff.baseline) avvertenze.push("Prima rilevazione: gli URL acquisiti costituiscono la baseline iniziale; le differenze saranno disponibili dalla prossima esplorazione.");
  if (!cens.completo) avvertenze.push(`Censimento INCOMPLETO: ${cens.motivi.join("; ")}.`);
  if (!diff.baseline && !diff.rimozioniAffidabili) avvertenze.push(`Rimozioni non verificabili (${diff.nonVerificabili ?? 0} URL della baseline assenti): il censimento attuale è incompleto.`);
  if (!diff.baseline && diff.precedenteCompleta === false && (diff.nuoveTotale ?? diff.nuove.length)) avvertenze.push("Il censimento precedente era incompleto: una parte delle «nuove» può essere solo URL non censiti allora.");
  if (s.perimetro && s.perimetro.modo !== "dominio") avvertenze.push(`Perimetro: ${descriviPerimetro(s.perimetro)}. Gli URL fuori perimetro non sono contati né letti.`);
  if (senzaEvidenze) avvertenze.push(`${senzaEvidenze} pagine lette prima di AUT-1 BIS: funzionalità non classificabili senza una nuova acquisizione autorizzata.`);
  if (ricorrenti.length) avvertenze.push(`${ricorrenti.length} blocchi di testo ripetuti su molte pagine (modello di pagina) declassati a «menu».`);
  const segnalate = pagine.filter((p) => p.iniezione.length).length;
  if (segnalate) avvertenze.push(`${segnalate} pagine contengono testo rivolto a modelli AI: escluse dal dossier dell'analisi.`);
  const tronca = (l: string[] | undefined) => (l ?? []).slice(0, 200);
  return {
    versione: VERSIONE_ESPLORAZIONE,
    urlElencati: Object.keys(s.urls).length,
    urlTroncati: s.urlTroncati,
    sitemapLette: s.sitemapLette.length,
    sitemapNonLette: s.sitemapNonLette,
    sitemapErrate: s.errori.filter((e) => s.sitemapLette.includes(e.url)).length,
    pagineLette: pagine.length,
    richieste: s.richieste,
    famiglie: [...fam.entries()].map(([famiglia, x]) => ({ famiglia, ...x })).sort((a, b) => b.url - a.url || a.famiglia.localeCompare(b.famiglia)).slice(0, 30),
    frequenza: {
      ultimi30: date.filter((d) => entro(d, 30)).length,
      ultimi90: date.filter((d) => entro(d, 90)).length,
      senzaLastmod: date.filter((d) => !d).length,
      nota: "URL con lastmod negli ultimi 30/90 giorni (data dichiarata dal sito).",
    },
    differenze: { ...diff, nuove: tronca(diff.nuove), aggiornate: tronca(diff.aggiornate), rimosse: tronca(diff.rimosse), riapparse: tronca(diff.riapparse) },
    funzionalita: [...funz.values()].sort((a, b) => b.pagine - a.pagine || a.nome.localeCompare(b.nome)),
    pagineSegnalate: segnalate,
    errori: s.errori.length,
    avvertenze,
    perimetro: s.perimetro ? descriviPerimetro(s.perimetro) : "dominio intero",
    esclusioni: s.esclusioni ?? {},
    pagineSenzaEvidenze: senzaEvidenze,
    contenutiRicorrenti: ricorrenti.length,
  };
}

/**
 * Lettura CORRETTA di un riepilogo salvato (anche precedente ad AUT-1 BIS), senza riscrivere il dato autentico: se l'esplorazione è
 * la prima completata del concorrente, le «nuove» salvate allora (errore di calcolo noto) si mostrano come baseline iniziale.
 */
export function differenzeLette(r: RiepilogoEsplorazione, primaCompletata: boolean): Differenze & { corretta: boolean } {
  const d = r.differenze;
  if (primaCompletata && !d.baseline) return { ...d, baseline: true, nuove: [], aggiornate: [], rimosse: [], nuoveTotale: 0, aggiornateTotale: 0, corretta: true };
  return { ...d, corretta: false };
}

/**
 * Normalizzazione IN LETTURA di una pagina salvata (anche prima di AUT-1 BIS): le entità HTML rimaste nel testo (es. «&#x27;»,
 * «&rsquo;») si decodificano e il testo si ripulisce di nuovo. Il dato autentico nel database NON si riscrive.
 */
export function normalizzaPaginaLetta(p: PaginaConcorrente): PaginaConcorrente {
  const t = (s: string | null | undefined, max: number) => (s ? testoPulito(s, max) || null : null);
  return {
    ...p,
    title: t(p.title, 200),
    description: t(p.description, 320),
    h1: (p.h1 ?? []).map((x) => testoPulito(x, 160)).filter(Boolean),
    h2: (p.h2 ?? []).map((x) => testoPulito(x, 140)).filter(Boolean),
    h3: p.h3?.map((x) => testoPulito(x, 140)).filter(Boolean),
    jsonLd: p.jsonLd ?? [],
    funzionalita: p.funzionalita ?? [],
    linkEsterni: p.linkEsterni ?? [],
  };
}

/** Riga della cache (seo_concorrenti_pagine) → pagina letta, normalizzata in lettura. */
export const paginaDaRiga = (r: { url: string; famiglia: string; lastmod: string | null; dati: Record<string, unknown> | null; iniezione: string[]; impronta: string | null; letta_il: string | null }): PaginaConcorrente =>
  normalizzaPaginaLetta({ ...(r.dati as Omit<PaginaConcorrente, "url" | "famiglia" | "lastmod" | "iniezione" | "impronta" | "lettaIl">), url: r.url, famiglia: r.famiglia, lastmod: r.lastmod, iniezione: r.iniezione ?? [], impronta: r.impronta ?? "", lettaIl: r.letta_il ?? "" });

// ───── baseline (pure: collaudate senza database) ─────
type RigaCache = { url: string; lastmod: string | null; impronta: string | null; letta_il: string | null; prima_vista_il: string; attiva: boolean };
/** Fotografia della cache prima dell'esplorazione, dato il riepilogo dell'esplorazione completata precedente (se c'è). */
export function fotografia(esistePrecedente: boolean, r: RiepilogoEsplorazione | null, righe: RigaCache[], avviataIl: string, adesso: string): Baseline {
  const inattive = righe.filter((x) => !x.attiva && Date.parse(x.prima_vista_il) < Date.parse(avviataIl)).map((x) => x.url);
  return {
    primaEsplorazione: !esistePrecedente,
    // completo solo se lo dice il riepilogo AUT-1 BIS o, per i riepiloghi precedenti, senza sitemap non lette, troncamenti né errori
    precedenteCompleta: !!r && (r.differenze?.censimentoCompleto ?? (r.sitemapNonLette === 0 && !r.urlTroncati && r.errori === 0)),
    inattive: inattive.slice(0, 5000),
    inattiveTroncate: inattive.length > 5000,
    fotografataIl: adesso,
  };
}
/** Righe della cache che esistevano PRIMA dell'avvio (quelle create dai turni non sono baseline); le rimosse secondo la fotografia. */
export function baselineDa(righe: RigaCache[], avviataIl: string, b: Baseline): Map<string, PaginaInCache> {
  const inattive = new Set(b.inattive);
  return new Map(
    righe
      .filter((r) => Date.parse(r.prima_vista_il) < Date.parse(avviataIl))
      .map((r) => [r.url, { url: r.url, lastmod: r.lastmod, impronta: r.impronta, lettaIl: r.letta_il, attiva: inattive.has(r.url) ? false : b.inattiveTroncate ? r.attiva : true }]),
  );
}

/**
 * AUT-1 QUATER — copertura distinta in quattro grandezze: archivio storico complessivo (cache, anche fuori dal perimetro attuale),
 * URL nel perimetro corrente (ultima esplorazione), pagine lette nell'esplorazione corrente (con la copertura sul perimetro) e pagine
 * con evidenze aggiornate (formato AUT-1 BIS). Mai il rapporto tra letture di oggi e archivio storico.
 */
export function coperturaCensimento(r: Pick<RiepilogoEsplorazione, "urlElencati" | "pagineLette" | "versione" | "pagineSenzaEvidenze"> | null, conteggi: { attive: number; lette: number }) {
  const lette = r?.pagineLette ?? 0;
  const perimetro = r?.urlElencati ?? 0;
  return {
    archivio: conteggi.attive,
    archivioLette: conteggi.lette,
    perimetro,
    lette,
    percentuale: perimetro ? Math.round((lette / perimetro) * 1000) / 10 : 0,
    conEvidenze: r?.versione ? Math.max(0, lette - (r.pagineSenzaEvidenze ?? 0)) : null,
  };
}
