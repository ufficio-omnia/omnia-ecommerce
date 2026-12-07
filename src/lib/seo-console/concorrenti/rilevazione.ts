// Rilevazione PUBBLICA di un concorrente (FASE 09 M2), avviata a mano dalla console: robots.txt → sitemap (al massimo 6 file) →
// pagina principale (title, H1, meta description, canonical). Regole: si legge robots.txt per primo e si rispetta (percorso vietato =
// non letto); al massimo 9 richieste per avvio, una alla volta, con pausa; nessun motore di ricerca, nessun accesso riservato, nessun
// modulo inviato. I numeri sono URL ELENCATI nelle sitemap (≠ articoli, ≠ pagine indicizzate, che non si misurano).
// Le funzioni di analisi del testo sono pure (collaudate senza rete); la rete passa da `scarica`, sostituibile nelle prove.

import { decodificaEntita } from "./contenuto";

export const AGENTE = "OMNIA-SEO-Console/1.0 (rilevazione pubblica, rispetta robots.txt)";
export const MAX_RICHIESTE = 9;
export const MAX_SITEMAP = 6;

export type Scarica = (url: string) => Promise<{ stato: number; testo: string; tipo: string }>;
// AUT-1 BIS: eliminato lo scaricatore con fetch semplice (redirect seguiti senza controlli, nessuna difesa SSRF). La rete passa SOLO
// da rete-sicura.ts (scaricatoreSicuro), scelta dal chiamante insieme all'autorizzazione della configurazione «esplorazione».

// ───── robots.txt ─────
export type Robots = { regole: { consenti: boolean; percorso: string }[]; sitemap: string[]; ritardo: number | null };
/** Regole per «*» (o per il nostro agente, se nominato). Parser essenziale secondo RFC 9309: vince la regola più lunga, a parità Allow. */
export function leggiRobots(testo: string): Robots {
  const gruppi: { agenti: string[]; regole: { consenti: boolean; percorso: string }[]; ritardo: number | null }[] = [];
  const sitemap: string[] = [];
  let corrente: (typeof gruppi)[number] | null = null;
  let ultimaEraAgente = false;
  for (const grezza of testo.split(/\r?\n/)) {
    const l = grezza.replace(/#.*$/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(l);
    if (!m) continue;
    const chiave = m[1].toLowerCase();
    const val = m[2].trim();
    if (chiave === "sitemap") {
      if (/^https?:\/\//.test(val)) sitemap.push(val);
      continue;
    }
    if (chiave === "user-agent") {
      if (!corrente || !ultimaEraAgente) {
        corrente = { agenti: [], regole: [], ritardo: null };
        gruppi.push(corrente);
      }
      corrente.agenti.push(val.toLowerCase());
      ultimaEraAgente = true;
      continue;
    }
    ultimaEraAgente = false;
    if (!corrente) continue;
    if (chiave === "allow" || chiave === "disallow") {
      if (val === "" && chiave === "disallow") continue;
      corrente.regole.push({ consenti: chiave === "allow", percorso: val });
    } else if (chiave === "crawl-delay") {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 0) corrente.ritardo = Math.min(n, 30);
    }
  }
  const nostro = gruppi.filter((g) => g.agenti.some((a) => a !== "*" && "omnia-seo-console".startsWith(a)));
  const scelti = nostro.length ? nostro : gruppi.filter((g) => g.agenti.includes("*"));
  return { regole: scelti.flatMap((g) => g.regole), sitemap, ritardo: scelti.map((g) => g.ritardo).find((x) => x !== null) ?? null };
}
const corrisponde = (percorso: string, regola: string) => {
  const re = new RegExp(`^${regola.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$")}`);
  return re.test(percorso);
};
export function consentito(r: Robots, url: string): boolean {
  let p: string;
  try {
    const u = new URL(url);
    p = u.pathname + u.search;
  } catch {
    return false;
  }
  let migliore: { consenti: boolean; lunghezza: number } | null = null;
  for (const x of r.regole) {
    if (!corrisponde(p, x.percorso)) continue;
    const lunghezza = x.percorso.length;
    if (!migliore || lunghezza > migliore.lunghezza || (lunghezza === migliore.lunghezza && x.consenti)) migliore = { consenti: x.consenti, lunghezza };
  }
  return migliore ? migliore.consenti : true;
}

// ───── sitemap ─────
export function leggiSitemap(xml: string): { tipo: "indice" | "urlset" | "sconosciuto"; loc: string[]; lastmod: string[] } {
  const loc = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decodificaEntita(m[1]).trim());
  const lastmod = [...xml.matchAll(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/gi)].map((m) => m[1]);
  const tipo = /<sitemapindex[\s>]/i.test(xml) ? "indice" : /<urlset[\s>]/i.test(xml) ? "urlset" : "sconosciuto";
  return { tipo, loc, lastmod };
}
/** Famiglia di un URL = primo segmento del percorso («/» per la home, «/blog/» ecc.). Lingue a due lettere: «/es/blog/». */
export function famiglia(url: string): string {
  try {
    const seg = new URL(url).pathname.split("/").filter(Boolean);
    if (!seg.length) return "/";
    if (/^[a-z]{2}$/.test(seg[0]) && seg.length > 1) return `/${seg[0]}/${seg[1]}/`;
    return seg.length === 1 ? `/${seg[0]}` : `/${seg[0]}/`;
  } catch {
    return "?";
  }
}
export function contaFamiglie(urls: string[]): { famiglia: string; url: number }[] {
  const m = new Map<string, number>();
  for (const u of urls) m.set(famiglia(u), (m.get(famiglia(u)) ?? 0) + 1);
  return [...m.entries()].map(([f, n]) => ({ famiglia: f, url: n })).sort((a, b) => b.url - a.url || a.famiglia.localeCompare(b.famiglia));
}

// ───── pagina ─────
// AUT-1 BIS: prima si tolgono i tag, POI si decodificano le entità in un solo passaggio (decimali, esadecimali, nominate: «&#x27;»,
// «&rsquo;», «&egrave;»…). Il risultato è testo: chi lo mostra o lo passa a un modello lo ripulisce (datoEsterno) e React ne fa l'escape.
const decodifica = (s: string) =>
  decodificaEntita(s.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
/** Valore di un attributo rispettando le virgolette che lo aprono: un apostrofo dentro "…" non tronca il testo (L'analisi…). */
const attributo = (tag: string, nome: string) => {
  const m = new RegExp(`\\b${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
};
export function leggiPagina(html: string): { title: string | null; h1: string[]; description: string | null; canonical: string | null; jsonLd: string[]; lingua: string | null } {
  const meta = (nome: string) => {
    for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
      const t = m[0];
      if ((attributo(t, "name") ?? attributo(t, "property") ?? "").toLowerCase() === nome) return decodifica(attributo(t, "content") ?? "") || null;
    }
    return null;
  };
  const canonical = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).find((t) => (attributo(t, "rel") ?? "").toLowerCase().split(/\s+/).includes("canonical"));
  return {
    title: decodifica(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "") || null,
    h1: [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => decodifica(m[1])).filter(Boolean).slice(0, 5),
    description: meta("description"),
    canonical: canonical ? decodificaEntita(attributo(canonical, "href") ?? "").trim() || null : null,
    jsonLd: [...new Set([...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((m) => [...m[1].matchAll(/"@type"\s*:\s*"([A-Za-z]+)"/g)].map((x) => x[1])))].slice(0, 12),
    lingua: /<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i.exec(html)?.[1] ?? null,
  };
}

// ───── esecuzione ─────
export type PassoRilevazione = { url: string; tipo: "robots" | "sitemap" | "pagina"; esito: "ok" | "vietato_robots" | "non_trovato" | "errore" | "limite"; dati: Record<string, unknown> };

/** Esegue la rilevazione: restituisce i passi (da salvare così come sono) e il riepilogo. Mai più di MAX_RICHIESTE richieste. */
export async function rileva(urlPrincipale: string, scarica: Scarica, pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))) {
  const passi: PassoRilevazione[] = [];
  const base = new URL(urlPrincipale);
  let richieste = 0;
  let ritardoMs = 1000;
  const prendi = async (url: string) => {
    if (richieste >= MAX_RICHIESTE) return null;
    if (richieste > 0) await pausa(ritardoMs);
    richieste++;
    try {
      return await scarica(url);
    } catch (e) {
      return { stato: 0, testo: "", tipo: "", errore: (e as Error).name };
    }
  };
  const robotsUrl = `${base.origin}/robots.txt`;
  const r = await prendi(robotsUrl);
  const robots = r && r.stato === 200 ? leggiRobots(r.testo) : { regole: [], sitemap: [], ritardo: null };
  if (robots.ritardo !== null) ritardoMs = Math.max(1000, robots.ritardo * 1000);
  passi.push({ url: robotsUrl, tipo: "robots", esito: !r ? "limite" : r.stato === 200 ? "ok" : r.stato === 404 ? "non_trovato" : "errore", dati: { stato: r?.stato ?? null, regole: robots.regole.length, sitemapDichiarate: robots.sitemap.slice(0, 20), ritardoSecondi: robots.ritardo } });

  // sitemap: quelle dichiarate in robots.txt, altrimenti /sitemap.xml; un indice si espande fino a MAX_SITEMAP file in tutto
  const coda = robots.sitemap.length ? [...robots.sitemap] : [`${base.origin}/sitemap.xml`];
  const lette: string[] = [];
  const nonLette: string[] = [];
  const urls: string[] = [];
  const lastmod: string[] = [];
  while (coda.length) {
    const s = coda.shift()!;
    if (lette.length >= MAX_SITEMAP || richieste >= MAX_RICHIESTE - 1) {
      nonLette.push(s);
      continue;
    }
    if (!consentito(robots, s)) {
      passi.push({ url: s, tipo: "sitemap", esito: "vietato_robots", dati: {} });
      continue;
    }
    const x = await prendi(s);
    lette.push(s);
    if (!x || x.stato !== 200) {
      passi.push({ url: s, tipo: "sitemap", esito: !x ? "limite" : x.stato === 404 ? "non_trovato" : "errore", dati: { stato: x?.stato ?? null } });
      continue;
    }
    const sm = leggiSitemap(x.testo);
    if (sm.tipo === "indice") coda.push(...sm.loc);
    else {
      urls.push(...sm.loc);
      lastmod.push(...sm.lastmod);
    }
    passi.push({ url: s, tipo: "sitemap", esito: "ok", dati: { tipo: sm.tipo, voci: sm.loc.length } });
  }
  const recenti = [...lastmod].sort().reverse().slice(0, 5);

  // pagina principale
  let pagina: ReturnType<typeof leggiPagina> | null = null;
  if (!consentito(robots, urlPrincipale)) passi.push({ url: urlPrincipale, tipo: "pagina", esito: "vietato_robots", dati: {} });
  else {
    const p = await prendi(urlPrincipale);
    if (p && p.stato === 200 && /html/i.test(p.tipo)) {
      pagina = leggiPagina(p.testo);
      passi.push({ url: urlPrincipale, tipo: "pagina", esito: "ok", dati: pagina });
    } else passi.push({ url: urlPrincipale, tipo: "pagina", esito: !p ? "limite" : p.stato === 404 ? "non_trovato" : "errore", dati: { stato: p?.stato ?? null } });
  }
  const famiglie = contaFamiglie(urls);
  return {
    passi,
    richieste,
    riepilogo: {
      urlInSitemapLette: urls.length,
      sitemapLette: lette.length,
      sitemapNonLette: nonLette.length,
      famiglie: famiglie.slice(0, 25),
      lastmodPiuRecenti: recenti,
      pagina,
      avvertenza: nonLette.length
        ? `Conteggio PARZIALE: lette ${lette.length} sitemap, ${nonLette.length} non lette (limite di ${MAX_SITEMAP}). URL in sitemap ≠ articoli ≠ pagine indicizzate.`
        : "URL elencati nelle sitemap lette: non sono articoli né pagine indicizzate (non misurabili senza Google).",
    },
  };
}
