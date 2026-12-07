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

export const AGENTE_ESPLORAZIONE = "OMNIA-SEO-Console/1.1 (esplorazione pubblica, rispetta robots.txt)";
export const VERSIONE_ESPLORAZIONE = "09ter-1";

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
  iniezione: string[];
  impronta: string;
  lettaIl: string;
};

/** Stato precedente in cache (dalle esplorazioni passate). */
export type PaginaInCache = { url: string; lastmod: string | null; impronta: string | null; lettaIl: string | null; attiva: boolean };

export type Scaricatore = (url: string) => Promise<{ stato: number; testo: string; tipo: string; urlFinale?: string; blocco?: string }>;

export function statoIniziale(urlPrincipale: string): StatoEsplorazione {
  const base = new URL(urlPrincipale).origin;
  return { versione: 1, fase: "robots", base, robots: null, ritardoMs: 1000, codaSitemap: [], sitemapLette: [], sitemapNonLette: 0, urls: {}, urlTroncati: false, codaPagine: [], pagineLette: [], richieste: 0, errori: [], turni: 0 };
}

// ───── funzionalità dichiarate (dizionario chiuso: il codice le riconosce, non il modello) ─────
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
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lettura estesa di una pagina: metadati, H2, link interni, parole, funzionalità dichiarate, segnali di iniezione. */
export function leggiPaginaEstesa(html: string, url: string, domini: string[], lastmod: string | null, adesso: string): PaginaConcorrente {
  const base = leggiPagina(html);
  const h2 = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => datoEsterno(m[1], 140)).filter(Boolean).slice(0, 24);
  const visibile = testoVisibile(html);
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
  const title = base.title ? datoEsterno(base.title, 200) : null;
  const description = base.description ? datoEsterno(base.description, 320) : null;
  const h1 = base.h1.map((x) => datoEsterno(x, 160));
  const funzionalita = FUNZIONALITA_NOTE.filter(([, re]) => re.test(visibile)).map(([n]) => n);
  // i segnali si cercano anche nel markup nascosto (commenti, attributi alt/aria): è lì che si nascondono le istruzioni
  const iniezione = [...new Set([...segnaliIniezione(visibile), ...segnaliIniezione(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " "))])].slice(0, 5);
  const impronta = createHash("sha256").update(JSON.stringify([title, h1, h2, description, funzionalita])).digest("hex");
  return {
    url,
    famiglia: famiglia(url),
    lastmod,
    title,
    h1,
    h2,
    description,
    canonical: base.canonical,
    jsonLd: base.jsonLd,
    lingua: base.lingua,
    parole: visibile ? visibile.split(" ").length : 0,
    linkInterni: interni.size,
    linkEsterni: [...esterni],
    funzionalita,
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
        s.codaPagine = scegliPagine(s.urls, urlPrincipale, cache, limiti, adesso).filter((u) => consentito(s.robots!, u));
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
      if (r.stato === 200 && /html/i.test(r.tipo)) {
        pagine.push(leggiPaginaEstesa(r.testo, r.urlFinale ?? u, domini, s.urls[u] ?? null, adesso));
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
export type Differenze = { nuove: string[]; aggiornate: string[]; rimosse: string[]; rimozioniAffidabili: boolean };
/**
 * Differenze rispetto all'esplorazione precedente. Le RIMOZIONI si dichiarano solo se tutte le sitemap sono state lette e l'elenco non
 * è troncato (altrimenti un URL «mancante» potrebbe solo non essere stato letto).
 */
export function confronta(s: StatoEsplorazione, cache: Map<string, PaginaInCache>, primaEsplorazione: boolean): Differenze {
  const attuali = new Set(Object.keys(s.urls));
  const precedenti = [...cache.values()].filter((c) => c.attiva);
  const rimozioniAffidabili = !primaEsplorazione && s.sitemapNonLette === 0 && !s.urlTroncati && s.sitemapLette.length > 0 && attuali.size > 0;
  return {
    nuove: primaEsplorazione ? [] : [...attuali].filter((u) => !cache.has(u) || !cache.get(u)!.attiva),
    aggiornate: precedenti.filter((c) => attuali.has(c.url) && s.urls[c.url] && c.lastmod && s.urls[c.url] !== c.lastmod).map((c) => c.url),
    rimosse: rimozioniAffidabili ? precedenti.filter((c) => !attuali.has(c.url)).map((c) => c.url) : [],
    rimozioniAffidabili,
  };
}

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
  funzionalita: { nome: string; pagine: number; esempio: string }[];
  pagineSegnalate: number;
  errori: number;
  avvertenze: string[];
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
  const funz = new Map<string, { pagine: number; esempio: string }>();
  for (const p of pagine) for (const f of p.funzionalita) funz.set(f, { pagine: (funz.get(f)?.pagine ?? 0) + 1, esempio: funz.get(f)?.esempio ?? p.url });
  const avvertenze = [
    "Gli URL elencati nelle sitemap non sono pagine indicizzate né articoli: Google non è interrogato.",
    "La frequenza editoriale si ricava dalle date «lastmod» dichiarate dal sito: possono essere imprecise o assenti.",
  ];
  if (s.sitemapNonLette) avvertenze.push(`Conteggio PARZIALE: ${s.sitemapNonLette} sitemap non lette per il limite.`);
  if (s.urlTroncati) avvertenze.push("Elenco degli URL troncato al limite configurato.");
  if (!diff.rimozioniAffidabili) avvertenze.push("Rimozioni non dichiarate: prima esplorazione o lettura incompleta delle sitemap.");
  const segnalate = pagine.filter((p) => p.iniezione.length).length;
  if (segnalate) avvertenze.push(`${segnalate} pagine contengono testo rivolto a modelli AI: escluse dal dossier dell'analisi.`);
  return {
    urlElencati: Object.keys(s.urls).length,
    urlTroncati: s.urlTroncati,
    sitemapLette: s.sitemapLette.length,
    sitemapNonLette: s.sitemapNonLette,
    pagineLette: pagine.length,
    richieste: s.richieste,
    famiglie: [...fam.entries()].map(([famiglia, x]) => ({ famiglia, ...x })).sort((a, b) => b.url - a.url || a.famiglia.localeCompare(b.famiglia)).slice(0, 30),
    frequenza: {
      ultimi30: date.filter((d) => entro(d, 30)).length,
      ultimi90: date.filter((d) => entro(d, 90)).length,
      senzaLastmod: date.filter((d) => !d).length,
      nota: "URL con lastmod negli ultimi 30/90 giorni (data dichiarata dal sito).",
    },
    differenze: { ...diff, nuove: diff.nuove.slice(0, 200), aggiornate: diff.aggiornate.slice(0, 200), rimosse: diff.rimosse.slice(0, 200) },
    funzionalita: [...funz.entries()].map(([nome, x]) => ({ nome, ...x })).sort((a, b) => b.pagine - a.pagine),
    pagineSegnalate: segnalate,
    errori: s.errori.length,
    avvertenze,
  };
}
