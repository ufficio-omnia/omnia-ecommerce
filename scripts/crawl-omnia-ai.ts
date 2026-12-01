// Crawler locale di omnia-ai.it (FASE 07): parte dalla home e segue SOLO i collegamenti HTML (<a href>), come un motore di ricerca.
// Controlla su un server `next start` locale: pagine orfane (in sitemap ma non raggiungibili), collegamenti interni rotti, canonical,
// robots, dati strutturati (JSON-LD valido, nessun nodo Person), collegamenti verso pagine in revisione.
// Uso: npx tsx scripts/crawl-omnia-ai.ts --base=http://localhost:3120 [--anteprima]   oppure   --base=https://omnia-ai.it (dal vivo)
//   senza --anteprima (build normale): le pagine in revisione devono rispondere 404 e non essere collegate da nessuna parte;
//   con --anteprima (OMNIA_SEO_ANTEPRIMA_BOZZE=1): simula il dopo-rilascio, tutte le schede devono essere raggiungibili.
import nodeHttp from "node:http";
import nodeHttps from "node:https";
import { REGISTRO } from "../src/lib/seo/registro";

const base = new URL(process.argv.find((a) => a.startsWith("--base="))?.slice(7) ?? "http://localhost:3120");
const anteprima = process.argv.includes("--anteprima");
let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 300)}`}`));

function chiedi(percorso: string): Promise<{ status: number; corpo: string; tipo: string }> {
  return new Promise((risolvi, rifiuta) => {
    // In https (dominio vero) si usa l'host reale; in locale l'Host omnia-ai.it seleziona la zona.
    const modulo = base.protocol === "https:" ? nodeHttps : nodeHttp;
    const req = modulo.request({ hostname: base.hostname, port: base.port || undefined, path: percorso, method: "GET", headers: { host: base.protocol === "https:" ? base.hostname : "omnia-ai.it", "user-agent": "Mozilla/5.0 (collaudo OMNIA AI)" } }, (res) => {
      const pezzi: Buffer[] = [];
      res.on("data", (c: Buffer) => pezzi.push(c));
      res.on("end", () => risolvi({ status: res.statusCode ?? 0, corpo: Buffer.concat(pezzi).toString("utf8"), tipo: String(res.headers["content-type"] ?? "") }));
    });
    req.on("error", rifiuta);
    req.end();
  });
}

const ESCLUSI = /^\/(_next|api|dashboard|auth|site-omnia-ai)\b|\.[a-z0-9]{2,5}$/i;

async function main() {
  const sitemapXml = (await chiedi("/sitemap.xml")).corpo;
  const sitemap = [...sitemapXml.matchAll(/<loc>https:\/\/omnia-ai\.it([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
  const robots = (await chiedi("/robots.txt")).corpo;
  atteso("robots.txt indica la sitemap", /Sitemap: https:\/\/omnia-ai\.it\/sitemap\.xml/i.test(robots));

  const visitate = new Map<string, { status: number; da: string }>();
  const entranti = new Map<string, Set<string>>();
  const coda: { url: string; da: string }[] = [{ url: "/", da: "(inizio)" }];
  while (coda.length && visitate.size < 600) {
    const { url, da } = coda.shift()!;
    if (visitate.has(url)) continue;
    const r = await chiedi(url);
    visitate.set(url, { status: r.status, da });
    if (r.status !== 200 || !r.tipo.includes("text/html")) continue;
    const h = r.corpo;
    // controlli di pagina
    const canonical = h.match(/<link rel="canonical" href="https:\/\/omnia-ai\.it([^"]*)"/)?.[1];
    const s = REGISTRO.find((x) => x.url === url);
    if (s) {
      atteso(`${url}: canonical sul suo indirizzo`, canonical === url, canonical);
      atteso(`${url}: robots coerente (noindex finché non pubblicata)`, s.stato === "pubblicata" ? !/noindex/.test(h) : /<meta name="robots" content="noindex, nofollow"/.test(h));
      atteso(`${url}: attribuzione «A cura di OMNIA AI»`, h.includes("A cura di OMNIA AI"));
    }
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      let valido = false;
      try {
        valido = Boolean(JSON.parse(m[1]));
      } catch {
        valido = false;
      }
      atteso(`${url}: JSON-LD valido`, valido);
      atteso(`${url}: nessun nodo Person nei dati strutturati`, !/"@type":"Person"/.test(m[1]));
    }
    // collegamenti HTML veri (niente ricerca JavaScript): solo <a href="/...">
    for (const l of new Set([...h.matchAll(/<a\b[^>]*\bhref="(\/[^"#]*)"/g)].map((x) => x[1].replace(/&amp;/g, "&")))) {
      const pulito = l.split("?")[0] || "/";
      if (ESCLUSI.test(pulito)) continue;
      if (!entranti.has(pulito)) entranti.set(pulito, new Set());
      if (pulito !== url) entranti.get(pulito)!.add(url);
      if (!visitate.has(pulito)) coda.push({ url: pulito, da: url });
    }
  }

  const rotti = [...visitate].filter(([, v]) => v.status >= 400);
  atteso("nessun collegamento interno rotto (4xx/5xx)", rotti.length === 0, rotti.map(([u, v]) => `${u} ${v.status} da ${v.da}`));
  atteso("ogni URL della sitemap è raggiungibile da collegamenti HTML (nessuna pagina orfana)", sitemap.every((u) => visitate.get(u)?.status === 200), sitemap.filter((u) => visitate.get(u)?.status !== 200));
  atteso("nessun URL con parametri nella sitemap", sitemap.every((u) => !u.includes("?")));
  const nonPubblicate = REGISTRO.filter((s) => s.stato !== "pubblicata");
  if (anteprima) {
    atteso("anteprima: tutte le schede del registro raggiungibili dalla home con collegamenti HTML", REGISTRO.every((s) => visitate.get(s.url)?.status === 200), REGISTRO.filter((s) => visitate.get(s.url)?.status !== 200).map((s) => s.url));
    atteso("anteprima: nessuna scheda del registro senza collegamenti in entrata", REGISTRO.every((s) => (entranti.get(s.url)?.size ?? 0) > 0), REGISTRO.filter((s) => !(entranti.get(s.url)?.size)).map((s) => s.url));
  } else {
    atteso("produzione: nessun collegamento verso pagine in revisione", nonPubblicate.every((s) => !entranti.has(s.url)), nonPubblicate.filter((s) => entranti.has(s.url)).map((s) => `${s.url} da ${[...(entranti.get(s.url) ?? [])].slice(0, 2)}`));
    for (const s of nonPubblicate) atteso(`produzione: ${s.url} risponde 404`, (await chiedi(s.url)).status === 404);
    const cpvPubblico = REGISTRO.find((x) => x.id === "strumento-codici-cpv")?.stato === "pubblicata";
    atteso(cpvPubblico ? "produzione: dati del CPV disponibili (strumento pubblicato)" : "produzione: dati del CPV non esposti finché lo strumento è in revisione", (await chiedi("/strumenti/codici-cpv/dati")).status === (cpvPubblico ? 200 : 404));
    atteso("produzione: le 4 pagine del lotto A raggiungibili", ["/software-gare-appalto", "/offerta-tecnica", "/analisi-documenti-gara", "/ai-specialistica-vs-ai-generica"].every((u) => visitate.get(u)?.status === 200));
  }
  const html = [...visitate].filter(([, v]) => v.status === 200).length;
  console.log(`${visitate.size} indirizzi visitati (${html} pagine 200) · sitemap ${sitemap.length} URL · ${ok} controlli superati · ${errori.length} errori`);
  for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
  process.exit(errori.length ? 1 : 0);
}
void main();
