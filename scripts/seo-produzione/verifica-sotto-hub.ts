// Verifica dei 6 sotto-HUB per categoria e della sitemap (FASE 08 RELEASE). SOLA LETTURA: solo richieste GET.
//   locale:      npx tsx scripts/seo-produzione/verifica-sotto-hub.ts --base=http://localhost:3140      (Host: omnia-ai.it)
//   produzione:  npx tsx scripts/seo-produzione/verifica-sotto-hub.ts --base=https://omnia-ai.it        (dopo il deploy)
// Nessun dato inviato, nessun modulo compilato, nessun parametro di tracciamento.
import http from "node:http";
import https from "node:https";

const BASE = process.argv.find((a) => a.startsWith("--base="))?.slice(7) ?? "http://localhost:3140";
const locale = /^http:\/\/localhost:\d+$/.test(BASE);
if (!locale && BASE !== "https://omnia-ai.it") throw new Error("solo un server locale o https://omnia-ai.it");
const ATTESI = ["offerta-tecnica", "criteri-punteggi", "documenti-di-gara", "personale", "sostenibilita", "organizzazione"];
// 86-bis: 59 = pagine fisse + registro + sotto-HUB; i contenuti del CMS e gli HUB dinamici si aggiungono (in produzione 67 al 22/12)
const URL_SITEMAP_MINIMI = 59;

let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => {
  if (c) ok++;
  else errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 240)}`}`);
  console.log(`${c ? "ok    " : "ERRORE"} ${n}${!c && d !== undefined ? ` → ${JSON.stringify(d).slice(0, 240)}` : ""}`);
};

function get(percorso: string): Promise<{ stato: number; corpo: string; robots: string | null }> {
  return new Promise((risolvi, rifiuta) => {
    const u = new URL(percorso, BASE);
    const mod = u.protocol === "https:" ? https : http;
    const r = mod.request(u, { headers: locale ? { Host: "omnia-ai.it" } : { "User-Agent": "omnia-verifica-sotto-hub" } }, (res) => {
      let corpo = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (corpo += c));
      res.on("end", () => risolvi({ stato: res.statusCode ?? 0, corpo, robots: (res.headers["x-robots-tag"] as string) ?? null }));
    });
    r.on("error", rifiuta);
    r.end();
  });
}
const meta = (h: string, n: string) => h.match(new RegExp(`<meta name="${n}" content="([^"]*)"`))?.[1] ?? null;
const canonical = (h: string) => h.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null;
const titolo = (h: string) => h.match(/<title>([^<]*)<\/title>/)?.[1] ?? null;
const h1 = (h: string) => [...h.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/<!-- -->/g, "").trim());

async function main() {
  console.log(`--- Sotto-HUB per categoria (${BASE}) ---`);
  const hub = await get("/guide");
  atteso("/guide: 200", hub.stato === 200, hub.stato);
  for (const c of ATTESI) {
    const u = `/guide/categoria/${c}`;
    const p = await get(u);
    atteso(`${u}: 200`, p.stato === 200, p.stato);
    if (p.stato !== 200) continue;
    const t = titolo(p.corpo) ?? "";
    const d = meta(p.corpo, "description") ?? "";
    const titoli = h1(p.corpo);
    atteso(`${u}: title presente e non generico (${t.length} caratteri)`, t.length >= 20 && t.length <= 70, t);
    atteso(`${u}: meta description (${d.length} caratteri)`, d.length >= 70 && d.length <= 170, d);
    atteso(`${u}: un solo H1`, titoli.length === 1 && titoli[0].length > 5, titoli);
    atteso(`${u}: canonical su se stesso`, canonical(p.corpo) === `https://omnia-ai.it${u}`, canonical(p.corpo));
    atteso(`${u}: indicizzabile (niente noindex)`, !/noindex/.test(meta(p.corpo, "robots") ?? "") && !/noindex/.test(p.robots ?? ""));
    atteso(`${u}: briciole (BreadcrumbList) e dati strutturati`, p.corpo.includes("BreadcrumbList") && p.corpo.includes("application/ld+json"));
    const guide = [...new Set([...p.corpo.matchAll(/href="(\/guide\/(?!categoria|pagina)[a-z0-9-]+)"/g)].map((m) => m[1]))];
    atteso(`${u}: collegamenti HTML veri ad almeno una guida (${guide.length})`, guide.length >= 1, guide.slice(0, 5));
    atteso(`${u}: raggiungibile dall'HUB /guide (collegamento HTML)`, hub.corpo.includes(`href="${u}"`));
    atteso(`${u}: html lang="it"`, /<html[^>]*lang="it"/.test(p.corpo));
    const immagini = [...p.corpo.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    atteso(`${u}: tutte le immagini con alt`, immagini.every((i) => /\balt="/.test(i)), immagini.filter((i) => !/\balt="/.test(i)).slice(0, 2));
  }
  atteso("categoria inesistente: 404", (await get("/guide/categoria/inventata")).stato === 404);

  console.log("--- Sitemap e robots ---");
  const sm = await get("/sitemap.xml");
  const loc = [...sm.corpo.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  atteso(`sitemap: almeno ${URL_SITEMAP_MINIMI} URL (53 + 6 sotto-HUB, più i contenuti del CMS), nessun doppione`, loc.length >= URL_SITEMAP_MINIMI && new Set(loc).size === loc.length, loc.length);
  atteso("sitemap: contiene i 6 sotto-HUB", ATTESI.every((c) => loc.includes(`https://omnia-ai.it/guide/categoria/${c}`)));
  atteso("sitemap: nessuna /pagina/n, nessun contenuto CMS di collaudo", !loc.some((l) => /\/pagina\/|collaudo/.test(l)));
  atteso("sitemap: nessun URL duplicato", new Set(loc).size === loc.length);
  const rb = await get("/robots.txt");
  atteso("robots.txt: 200 e rimanda alla sitemap", rb.stato === 200 && /sitemap/i.test(rb.corpo));
  console.log(`\n${ok} controlli superati · ${errori.length} errori`);
  if (errori.length) process.exit(1);
}

main().catch((e) => {
  console.error(`ERRORE: ${(e as Error).message}`);
  process.exit(1);
});
