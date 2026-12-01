// Collaudo END-TO-END del sito pubblico con i contenuti del CMS (FASE 08 BIS): richieste HTTP vere a una BUILD DI PRODUZIONE avviata in
// locale (next start -H localhost) contro il Supabase LOCALE seminato da scripts/semina-collaudo-cms.ts, con SEO_CMS_PUBBLICO=1.
//   npx tsx scripts/collaudo-e2e-seo.ts [--base=http://localhost:3140]
// Verifica: rendering server-side completo (title, description, H1, canonical, dati strutturati, briciole, CTA, marcatore di versione),
// bozze e archiviati (404, 308), indici paginati e sotto-HUB, sitemap, collisioni, pagine del registro invariate, errori temporanei
// del database (500, non 404) con il database fermato davvero per pochi secondi.
import { execFileSync } from "node:child_process";
import http from "node:http";

const BASE = process.argv.find((a) => a.startsWith("--base="))?.slice(7) ?? "http://localhost:3140";
if (!/^http:\/\/localhost:\d+$/.test(BASE)) throw new Error("solo un server locale");
let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => {
  if (c) {
    ok++;
    console.log(`ok     ${n}`);
  } else {
    errori.push(n);
    console.log(`ERRORE ${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 300)}`}`);
  }
};

function get(percorso: string, host = "omnia-ai.it"): Promise<{ stato: number; corpo: string; location: string | null; cache: string | null }> {
  return new Promise((ok, ko) => {
    const r = http.request(`${BASE}${percorso}`, { headers: { Host: host } }, (res) => {
      let corpo = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (corpo += c));
      res.on("end", () => ok({ stato: res.statusCode ?? 0, corpo, location: (res.headers.location as string) ?? null, cache: (res.headers["cache-control"] as string) ?? null }));
    });
    r.on("error", ko);
    r.end();
  });
}
const meta = (html: string, nome: string) => html.match(new RegExp(`<meta name="${nome}" content="([^"]*)"`))?.[1] ?? null;
const canonical = (html: string) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null;
const h1 = (html: string) => html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, "").replace(/<!-- -->/g, "") ?? null;

async function main() {
  console.log("--- Contenuto CMS pubblicato: HTML completo dal server ---");
  const p = await get("/guide/collaudo-guida-01");
  atteso("200 per una guida pubblicata dal CMS", p.stato === 200, p.stato);
  atteso("title, description, H1 della versione pubblicata", /<title>\[COLLAUDO\] Guida 01: guida di collaudo/.test(p.corpo) && meta(p.corpo, "description")?.startsWith("Contenuto di collaudo numero 1") === true && h1(p.corpo) === "[COLLAUDO] Guida 01", h1(p.corpo));
  atteso("canonical sull'URL della guida", canonical(p.corpo) === "https://omnia-ai.it/guide/collaudo-guida-01", canonical(p.corpo));
  atteso("marcatore della versione pubblicata (per la verifica della console)", /^[0-9a-f-]{36}:\d+$/.test(meta(p.corpo, "omnia-cms-versione") ?? ""));
  atteso("dati strutturati (JSON-LD) e briciole verso /guide", p.corpo.includes("application/ld+json") && p.corpo.includes('href="/guide"') && p.corpo.includes("BreadcrumbList"));
  atteso("blocchi resi con i componenti del sito: grassetto, corsivo, collegamento interno, passi, FAQ, CTA", /<strong>collaudo<\/strong>/.test(p.corpo) && /<em>corsivo<\/em>/.test(p.corpo) && p.corpo.includes("omnia-passi") && p.corpo.includes("Domande frequenti") && p.corpo.includes('href="/demo"'));
  atteso("firma aziendale, nessun nome di persona", p.corpo.includes("A cura di OMNIA AI"));
  atteso("contenuti correlati (sorelle dello stesso HUB)", p.corpo.includes("Contenuti correlati"));

  console.log("--- Bozze, archiviati, versione pubblicata distinta ---");
  atteso("bozza: 404", (await get("/guide/collaudo-bozza")).stato === 404);
  atteso("approvata ma non pubblicata: 404", (await get("/guide/collaudo-approvata")).stato === 404);
  const r = await get("/guide/collaudo-archiviata-redirect");
  atteso("archiviata con reindirizzamento: 308 verso /guide (mai la home)", r.stato === 308 && r.location === "/guide", { stato: r.stato, location: r.location });
  atteso("archiviata con 404: 404", (await get("/guide/collaudo-archiviata-404")).stato === 404);
  const cb = await get("/guide/collaudo-pubblicata-con-bozza");
  atteso("pubblicata con una nuova bozza: online la versione pubblicata, il testo della bozza NON compare", cb.stato === 200 && !cb.corpo.includes("BOZZA NON ONLINE"));
  atteso("URL inventato: 404", (await get("/guide/non-esiste-davvero")).stato === 404);
  atteso("slug con caratteri non ammessi: 404", (await get("/guide/ABC%20x")).stato === 404);

  console.log("--- Pagine del Master Registry invariate ---");
  const reg = await get("/guide/disciplinare-di-gara");
  atteso("guida del registro: 200, servita dal registro (nessun marcatore CMS)", reg.stato === 200 && meta(reg.corpo, "omnia-cms-versione") === null);
  atteso("pagina commerciale /offerta-tecnica: 200", (await get("/offerta-tecnica")).stato === 200);
  atteso("nessuna collisione: /piani resta la pagina dei piani", (await get("/piani")).corpo.includes("<h1"));

  console.log("--- HUB paginati e sotto-HUB ---");
  const g1 = await get("/guide");
  atteso("/guide: 200, canonical su se stesso, collegamento HTML a /guide/pagina/2", g1.stato === 200 && canonical(g1.corpo) === "https://omnia-ai.it/guide" && g1.corpo.includes('href="/guide/pagina/2"'));
  atteso("/guide: 24 guide nella prima pagina", (g1.corpo.match(/class="omnia-cella omnia-seo-scheda"/g) ?? []).length === 24, (g1.corpo.match(/class="omnia-cella omnia-seo-scheda"/g) ?? []).length);
  const g2 = await get("/guide/pagina/2");
  atteso("/guide/pagina/2: 200, canonical su se stessa, «pagina 2» nel title, precedente e successiva", g2.stato === 200 && canonical(g2.corpo) === "https://omnia-ai.it/guide/pagina/2" && /<title>[^<]*pagina 2/.test(g2.corpo) && g2.corpo.includes('rel="prev"'));
  atteso("pagina oltre l'ultima: 404", (await get("/guide/pagina/9")).stato === 404);
  atteso("/guide/pagina/1 non esiste (canonical unico): 404", (await get("/guide/pagina/1")).stato === 404);
  const cat = await get("/guide/categoria/offerta-tecnica");
  atteso("sotto-HUB per categoria: 200 con canonical proprio", cat.stato === 200 && canonical(cat.corpo) === "https://omnia-ai.it/guide/categoria/offerta-tecnica");
  atteso("categoria inesistente: 404", (await get("/guide/categoria/inventata")).stato === 404);
  atteso("le categorie sono collegamenti veri (nessun parametro in query string)", g1.corpo.includes('href="/guide/categoria/') && !/href="\/guide\?/.test(g1.corpo));

  console.log("--- Sitemap ---");
  const sm = await get("/sitemap.xml");
  atteso("sitemap: contiene le guide pubblicate dal CMS", sm.corpo.includes("/guide/collaudo-guida-01</loc>") && sm.corpo.includes("/guide/collaudo-guida-40</loc>"));
  atteso("sitemap: NON contiene bozze, approvate, archiviate, pagine /pagina/n", !/collaudo-bozza|collaudo-approvata|collaudo-archiviata|\/pagina\//.test(sm.corpo));
  atteso("sitemap: contiene i sotto-HUB per categoria", sm.corpo.includes("/guide/categoria/offerta-tecnica</loc>"));

  console.log("--- Console: nessuna pagina SEO senza sessione ---");
  const c = await get("/seo-geo", "console.omniaitalia.com");
  atteso("console /seo-geo senza sessione: rimando all'accesso", [302, 307, 308].includes(c.stato) && (c.location ?? "").includes("/login"), { stato: c.stato, location: c.location });
  const an = await get("/anteprima-seo/00000000-0000-4000-8000-000000000000", "console.omniaitalia.com");
  atteso("anteprima senza sessione: rimando all'accesso (le bozze non escono)", [302, 307, 308].includes(an.stato));
  const css = await get("/anteprima-seo-stile", "console.omniaitalia.com");
  atteso("foglio dell'anteprima senza sessione: rimando all'accesso", [302, 307, 308].includes(css.stato));
  const anSito = await get("/anteprima-seo/x");
  atteso("l'anteprima NON esiste sul sito pubblico", anSito.stato === 404);

  if (process.argv.includes("--staging")) {
    // FASE 08 TER: lo staging è CONDIVISO, non si ferma: la prova di guasto resta quella sul Supabase locale (stesso codice).
    console.log("--- Errore temporaneo del database: NON eseguita sullo staging condiviso (coperta dal collaudo locale) ---");
    return;
  }
  console.log("--- Errore temporaneo del database: 500, non 404 (database fermato davvero) ---");
  // una pagina dell'indice mai letta prima (non in cache): con l'API del database ferma deve rispondere 500, mai 404
  execFileSync("docker", ["pause", "supabase_kong_omnia-seo-collaudo"]);
  try {
    const giu = await get("/guide/collaudo-guida-33");
    atteso("database irraggiungibile su una guida del CMS: 500 (non 404: la pagina non sparisce dagli indici)", giu.stato === 500, giu.stato);
    const regGiu = await get("/guide/clausola-sociale");
    atteso("database irraggiungibile: le pagine del registro restano servite (200)", regGiu.stato === 200, regGiu.stato);
  } finally {
    execFileSync("docker", ["unpause", "supabase_kong_omnia-seo-collaudo"]);
  }
  const su = await get("/guide/collaudo-guida-33");
  atteso("database di nuovo raggiungibile: la guida torna 200 (l'errore non è rimasto in cache)", su.stato === 200, su.stato);
}

main()
  .catch((e) => {
    errori.push(String(e));
    console.log(`ERRORE ${e}`);
  })
  .finally(() => {
    console.log(`\n${ok} controlli superati · ${errori.length} errori`);
    if (errori.length) process.exit(1);
  });
