// Verifica SEO di omnia-ai.it (SEO Foundation, 30/11/2026), riutilizzabile per ogni pagina pubblica futura (landing, settori, Magazine).
//
// Due livelli:
//   1. STATICO (sempre, nessuna rete né database): regole del proxy per i percorsi interni, robots.txt, sitemap, noindex delle pagine di
//      servizio, piè di pagina, dati strutturati (solo dati accertati), banner dei cookie, immagini adattive, contrasto.
//   2. HTTP (solo con --base=http://localhost:3000, server avviato con `next start`): ogni URL della sitemap con status, canonical,
//      noindex, H1, title, description, Open Graph, Twitter card e JSON-LD; percorsi interni e asset; redirect senza cicli; collegamenti
//      interni; aree riservate; le tre zone (omnia-ai.it, app.omniaitalia.com, console) e un host sconosciuto. La zona si sceglie con
//      l'intestazione Host, come in produzione (mai ?__zone). Solo richieste GET/HEAD: nessun modulo inviato, nessuna scrittura.
//
// Uso:
//   npx tsx scripts/verifica-seo-omnia-ai.ts
//   npx tsx scripts/verifica-seo-omnia-ai.ts --base=http://localhost:3000
// Codice di uscita 0 se tutto passa.
import fs from "node:fs";
import nodeHttp from "node:http";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { percorsoPubblicoDaInterno, ZONE_PREFIX } from "../src/lib/zone";
import {
  DATI_SOCIETARI,
  FUNZIONI_SOFTWARE,
  grafoHome,
  grafoPaginaPubblica,
  nodoArticolo,
  nodoBriciole,
  serializzaJsonLd,
  urlAssoluto,
} from "../src/lib/omnia-ai-dati-strutturati";
import { LUNGHEZZA_MASSIMA_DESCRIPTION, LUNGHEZZA_MASSIMA_TITLE } from "../src/lib/omnia-ai-seo";
import { DESCRIZIONE_RICERCA_GARE } from "../src/lib/ricerca-gare-testi";
import OmniaAiCookieConsent from "../src/components/omnia-ai/cookie-consent";
import { TESTO_BANNER_COOKIE } from "../src/lib/demo-consensi-calcoli";

const RADICE = path.resolve(__dirname, "..");
const leggi = (rel: string) => fs.readFileSync(path.join(RADICE, rel), "utf8");
const esiste = (rel: string) => fs.existsSync(path.join(RADICE, rel));

let ok = 0;
const falliti: string[] = [];
function atteso(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else falliti.push(`${nome}${dettaglio === undefined ? "" : ` → ${typeof dettaglio === "string" ? dettaglio : JSON.stringify(dettaglio)}`.slice(0, 600)}`);
}

// Pagine pubbliche indicizzabili della sitemap di omnia-ai.it, lette dal sorgente (stesso elenco che la sitemap serve).
function rotteSitemap(): string[] {
  const s = leggi("src/app/sitemap.ts");
  const blocco = s.slice(s.indexOf("const OMNIA_AI_ROUTES"), s.indexOf("];", s.indexOf("const OMNIA_AI_ROUTES")));
  return [...blocco.matchAll(/\{ path: "([^"]+)", lastModified: "(\d{4}-\d{2}-\d{2})" \}/g)].map((m) => m[1]);
}

// Pagine di servizio: mai nella sitemap, sempre con il meta noindex.
const PAGINE_SERVIZIO: { percorso: string; file: string }[] = [
  { percorso: "/login", file: "src/app/site-omnia-ai/login/page.tsx" },
  { percorso: "/registrati", file: "src/app/site-omnia-ai/registrati/page.tsx" },
  { percorso: "/attiva-account", file: "src/app/site-omnia-ai/attiva-account/page.tsx" },
  { percorso: "/imposta-password", file: "src/app/site-omnia-ai/imposta-password/page.tsx" },
  { percorso: "/abbonamento-attivato", file: "src/app/site-omnia-ai/abbonamento-attivato/page.tsx" },
  { percorso: "/abbonati/starter", file: "src/app/site-omnia-ai/abbonati/[piano]/page.tsx" },
  { percorso: "/condizioni-piano-lavoro", file: "src/app/site-omnia-ai/condizioni-piano-lavoro/page.tsx" },
  { percorso: "/newsletter/conferma", file: "src/app/site-omnia-ai/newsletter/conferma/page.tsx" },
  { percorso: "/newsletter/disiscrizione", file: "src/app/site-omnia-ai/newsletter/disiscrizione/page.tsx" },
];

function statico(): void {
  console.log("--- 1. Percorsi interni (/site-omnia-ai/*): 308 verso l'URL pubblico, asset e API invariati ---");
  const casi: [string, string, string, string | null][] = [
    ["omnia-ai", "/site-omnia-ai", "GET", "/"],
    ["omnia-ai", "/site-omnia-ai/piani", "GET", "/piani"],
    ["omnia-ai", "/site-omnia-ai/come-funziona", "HEAD", "/come-funziona"],
    ["omnia-ai", "/site-omnia-ai/documenti-legali/condizioni-abbonamento/3", "GET", "/documenti-legali/condizioni-abbonamento/3"],
    ["omnia-ai", "/site-omnia-ai/documenti-legali/allegato-a/1/pdf", "GET", "/documenti-legali/allegato-a/1/pdf"],
    ["omnia-ai", "/site-omnia-ai/piani", "POST", null],
    ["omnia-ai", "/site-omnia-ai/opengraph-image", "GET", null],
    ["omnia-ai", "/site-omnia-ai/opengraph-image-abc123", "GET", null],
    ["omnia-ai", "/site-omnia-ai/apple-icon", "GET", null],
    ["omnia-ai", "/site-omnia-ai/icon.svg", "GET", null],
    ["omnia-ai", "/site-omnia-ai/logo.png", "GET", null],
    ["omnia-ai", "/site-omnia-ai/favicon.ico", "GET", null],
    ["omnia-ai", "/site-omnia-ai/screen-dashboard-800w.webp", "GET", null],
    ["omnia-ai", "/site-omnia-ai/api/presenza", "GET", null],
    ["omnia-ai", "/site-omnia-ai/api/webhooks/resend", "POST", null],
    ["omnia-ai", "/site-omnia-ainonprefisso", "GET", null],
    ["omnia-ai", "/piani", "GET", null],
    ["omnia-ai", "/", "GET", null],
    ["console", "/site-console/utenti", "GET", "/utenti"],
    ["console", "/site-console/icon.svg", "GET", null],
    ["ecommerce", "/site-omnia-ai/piani", "GET", null],
  ];
  for (const [zona, percorso, metodo, previsto] of casi) {
    const ottenuto = percorsoPubblicoDaInterno(zona as "omnia-ai" | "console" | "ecommerce", percorso, metodo);
    atteso(`${zona} ${metodo} ${percorso} → ${previsto ?? "invariato"}`, ottenuto === previsto, ottenuto);
  }
  // un redirect non deve mai portare a un altro percorso interno (nessun ciclo)
  for (const [zona, percorso] of casi) {
    const d = percorsoPubblicoDaInterno(zona as "omnia-ai", percorso, "GET");
    if (d !== null) atteso(`la destinazione di ${percorso} non è a sua volta da reindirizzare`, percorsoPubblicoDaInterno(zona as "omnia-ai", d, "GET") === null, d);
  }
  const proxy = leggi("src/proxy.ts");
  atteso(
    "il proxy fa il 308 dei percorsi interni PRIMA della sessione e della riscrittura di zona",
    proxy.indexOf("percorsoPubblicoDaInterno(zone") > 0 && proxy.indexOf("percorsoPubblicoDaInterno(zone") < proxy.indexOf("await updateSession(") && /NextResponse\.redirect\(destinazione, 308\)/.test(proxy),
  );
  atteso("host non riconosciuti (anteprime, *.vercel.app, staging): X-Robots-Tag noindex oltre a robots.txt, solo fuori dallo sviluppo", /if \(!IS_DEV && !recognized\) \{\s*response\.headers\.set\("X-Robots-Tag", "noindex, nofollow"\);/.test(proxy));
  atteso("prefissi di zona invariati", ZONE_PREFIX["omnia-ai"] === "/site-omnia-ai" && ZONE_PREFIX.console === "/site-console");

  console.log("--- 2. robots.txt e sitemap ---");
  const robots = leggi("src/app/robots.ts");
  atteso("omnia-ai.it: vietati solo area riservata, API, callback e attivazione account (token nella query)", /disallow: \["\/dashboard\/", "\/api\/", "\/auth\/", "\/attiva-account"\]/.test(robots));
  atteso("omnia-ai.it: /registrati e /abbonati/ NON sono più vietati (il loro noindex dev'essere leggibile)", !/"\/registrati"|"\/abbonati\/"/.test(robots));
  atteso("console e host sconosciuti: tutto vietato", /rules: \{ userAgent: "\*", disallow: "\/" \}/.test(robots));
  atteso("nessuna regola per singoli crawler AI senza una decisione registrata (la policy è una proposta separata)", !/GPTBot|ClaudeBot|Google-Extended|CCBot|PerplexityBot/.test(robots));
  const rotte = rotteSitemap();
  atteso("la sitemap elenca le pagine pubbliche attese (nessuna in meno)", ["/", "/come-funziona", "/ricerca-gare", "/piani", "/demo", "/contatti", "/newsletter", "/privacy", "/riservatezza", "/cookie-policy", "/condizioni-abbonamento"].every((p) => rotte.includes(p)), rotte);
  atteso("nessun doppione nella sitemap", new Set(rotte).size === rotte.length, rotte);
  atteso("la sitemap non contiene pagine di servizio, area riservata, percorsi interni o versioni numerate", rotte.every((r) => !PAGINE_SERVIZIO.some((p) => r === p.percorso || r.startsWith("/abbonati")) && !/^\/(dashboard|api|auth|site-|documenti-legali)/.test(r)), rotte);
  const sitemap = leggi("src/app/sitemap.ts");
  atteso("lastmod: date fisse e plausibili per omnia-ai.it (mai new Date() nell'elenco)", [...sitemap.slice(sitemap.indexOf("const OMNIA_AI_ROUTES"), sitemap.indexOf("];", sitemap.indexOf("const OMNIA_AI_ROUTES"))).matchAll(/lastModified: "(\d{4}-\d{2}-\d{2})"/g)].every((m) => !Number.isNaN(Date.parse(m[1])) && m[1] >= "2026-01-01" && m[1] <= new Date().toISOString().slice(0, 10)));
  for (const r of rotte) {
    const file = r === "/" ? "src/app/site-omnia-ai/page.tsx" : `src/app/site-omnia-ai${r}/page.tsx`;
    atteso(`sitemap ${r}: la pagina esiste`, esiste(file), file);
    if (esiste(file)) atteso(`sitemap ${r}: nessun noindex nella pagina`, !/robots: \{ index: false/.test(leggi(file)));
  }

  console.log("--- 3. Pagine di servizio: noindex ---");
  for (const p of PAGINE_SERVIZIO) atteso(`${p.percorso}: meta noindex`, /robots: \{ index: false, follow: (true|false) \}/.test(leggi(p.file)));

  console.log("--- 4. Collegamenti canonici nel piè di pagina ---");
  const piede = leggi("src/components/omnia-ai/site-footer.tsx");
  atteso("«Condizioni» punta alla pagina canonica /condizioni-abbonamento, non alla versione numerata", /const condizioniUrl = "\/condizioni-abbonamento";/.test(piede) && !/getCurrentOmniaAiCondizioniAbbonamentoUrl|documenti-legali/.test(piede.replace(/^\s*\/\/.*$/gm, "")));
  atteso("i consensi del checkout restano sulle versioni numerate (validità contrattuale)", /\/documenti-legali\/condizioni-abbonamento\/\$\{condizioniVersion\}/.test(leggi("src/components/omnia-ai/consensi-abbonamento.tsx")));

  console.log("--- 5. Dati strutturati ---");
  const home = grafoHome() as { "@graph": Record<string, unknown>[] };
  const tipi = home["@graph"].map((n) => n["@type"]);
  atteso("home: Organization, SoftwareApplication, WebSite", JSON.stringify(tipi) === JSON.stringify(["Organization", "SoftwareApplication", "WebSite"]), tipi);
  const json = serializzaJsonLd(grafoHome());
  atteso("niente recensioni, valutazioni, indirizzi o prezzi inventati", !/aggregateRating|"review"|"address"|"offers"|"price"/.test(json));
  atteso("dati societari = quelli pubblicati nel piè di pagina", piede.includes(`${DATI_SOCIETARI.ragioneSociale} · P.IVA ${DATI_SOCIETARI.partitaIva}`));
  atteso("email = quella della pagina Contatti", leggi("src/app/site-omnia-ai/contatti/page.tsx").includes(`mailto:${DATI_SOCIETARI.email}`));
  atteso("sameAs: solo profili verificati (oggi il sito della società)", /"sameAs":\["https:\/\/omniaitalia\.com"\]/.test(json));
  atteso("le funzioni elencate sono quelle «comprese» descritte in home", FUNZIONI_SOFTWARE.length === 4 && !/ricerca gare|API|piano di lavoro/i.test(FUNZIONI_SOFTWARE.join(" ")));
  atteso("la serializzazione non permette di chiudere il tag script", !serializzaJsonLd({ x: "</script>" }).includes("</script>"));
  const pagina = grafoPaginaPubblica({ percorso: "/piani", titolo: "T", descrizione: "D", nomeBriciola: "Piani" }) as { "@graph": Record<string, unknown>[] };
  const briciole = pagina["@graph"][1] as { itemListElement: { position: number; item: string }[] };
  atteso("briciole: Home → pagina, posizioni 1 e 2, URL assoluti", briciole.itemListElement.length === 2 && briciole.itemListElement[0].item === "https://omnia-ai.it/" && briciole.itemListElement[1].item === "https://omnia-ai.it/piani" && briciole.itemListElement[1].position === 2);
  atteso("briciole a più livelli pronte per settori e Magazine", (nodoBriciole([{ nome: "Settori", percorso: "/settori" }, { nome: "Pulizie", percorso: "/settori/pulizie" }], "/settori/pulizie") as { itemListElement: unknown[] }).itemListElement.length === 3);
  let dataRifiutata = false;
  try {
    nodoArticolo({ percorso: "/guide/x", titolo: "x", descrizione: "x", autore: { nome: "x" }, pubblicatoIl: "oggi" });
  } catch {
    dataRifiutata = true;
  }
  atteso("articolo (Magazine): date solo AAAA-MM-GG", dataRifiutata);
  let percorsoRifiutato = false;
  try {
    urlAssoluto("piani");
  } catch {
    percorsoRifiutato = true;
  }
  atteso("URL assoluti solo da percorsi pubblici", percorsoRifiutato && urlAssoluto("/") === "https://omnia-ai.it/");
  for (const [file, briciola] of [
    ["src/app/site-omnia-ai/come-funziona/page.tsx", "Come funziona"],
    ["src/app/site-omnia-ai/ricerca-gare/page.tsx", "Ricerca gare"],
    ["src/app/site-omnia-ai/piani/page.tsx", "Piani e prezzi"],
    ["src/app/site-omnia-ai/demo/page.tsx", "Demo"],
    ["src/app/site-omnia-ai/contatti/page.tsx", "Contatti"],
  ]) {
    const s = leggi(file);
    atteso(`${file}: dati strutturati con lo STESSO title dei metadata`, ((/grafoPaginaPubblica\(\{[\s\S]*titolo: TITOLO,/.test(s) && /title: TITOLO,/.test(s)) || /titolo: String\(metadata\.title\),/.test(s)) && s.includes(`nomeBriciola: "${briciola}"`) && /<DatiStrutturati dati=\{DATI_STRUTTURATI\} \/>/.test(s));
  }
  atteso("la home usa i costruttori (nessun JSON-LD scritto a mano)", /<DatiStrutturati dati=\{grafoHome\(\)\} \/>/.test(leggi("src/app/site-omnia-ai/page.tsx")) && !/"@type": "Organization"/.test(leggi("src/app/site-omnia-ai/page.tsx")));
  atteso("description di Ricerca gare entro il limite", DESCRIZIONE_RICERCA_GARE.length <= LUNGHEZZA_MASSIMA_DESCRIPTION, DESCRIZIONE_RICERCA_GARE.length);

  console.log("--- 6. Banner dei cookie, immagini, contrasto ---");
  const banner = leggi("src/components/omnia-ai/cookie-consent.tsx");
  const html = renderToStaticMarkup(createElement(OmniaAiCookieConsent));
  const testo = html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  atteso("il banner resta nell'HTML del server con lo stesso testo e i due pulsanti", testo.includes(TESTO_BANNER_COOKIE) && html.includes("Rifiuta") && html.includes("Accetta"));
  atteso("dal server il banner parte invisibile (nessuno spostamento quando arrivano i caratteri)", /visibility:hidden/.test(html));
  atteso("compare quando i caratteri sono pronti o al più dopo 2,5 secondi", /document\.fonts\?\.ready/.test(banner) && /ATTESA_MASSIMA_CARATTERI_MS = 2500/.test(banner) && /visibility: caratteriPronti \? "visible" : "hidden"/.test(banner));
  atteso("la logica del consenso non è cambiata (chiave, evento, sincronizzazione con Google)", /const CONSENT_KEY = "omnia-ai-cookie-consent";/.test(banner) && /\{status === "pending" && \(/.test(banner) && /sincronizzaConsensoGoogle\(getSnapshot\(\)\);/.test(banner));
  const schermata = leggi("src/components/omnia-ai/schermata-piattaforma.tsx");
  for (const f of ["screen-dashboard-800w.webp", "screen-dati-gara-800w.webp"]) atteso(`variante ridotta ${f} presente`, esiste(`public/site-omnia-ai/${f}`));
  atteso("le schermate in pagina usano le varianti con sizes; l'ingrandimento resta sull'originale", /loader=\{caricatoreSchermata\}/.test(schermata) && /sizes=\{SIZES_SCHERMATA\}/.test(schermata) && /src=\{aperta\.src\}[\s\S]{0,300}unoptimized/.test(schermata));
  const css = leggi("src/app/site-omnia-ai/omnia-ai.css");
  atteso("riga legale del piè di pagina senza opacità ridotta", !/\.omnia-footer \.omnia-footer-basso \{[^}]*opacity/.test(css));
  atteso("etichette di stato con contrasto rinforzato dai colori del tema", /\.omnia-scheda-stato \{[^}]*color: color-mix\(in srgb, var\(--verde\) 85%, var\(--testo\)\);/.test(css));
}

// ───────────────────────────── livello HTTP ─────────────────────────────
type Risposta = { status: number; location: string | null; tipo: string; xrt: string | null; corpo: string };

// node:http e non fetch: fetch ignora l'intestazione Host, che qui sceglie la zona esattamente come in produzione. Nessun redirect seguito.
function chiedi(base: string, host: string, percorso: string, metodo: "GET" | "HEAD" = "GET"): Promise<Risposta> {
  const u = new URL(base);
  return new Promise((risolvi, rifiuta) => {
    const req = nodeHttp.request(
      { hostname: u.hostname, port: u.port, path: percorso, method: metodo, headers: { host, "user-agent": "Mozilla/5.0 (compatible; verifica-seo-omnia-ai)" } },
      (res) => {
        const pezzi: Buffer[] = [];
        res.on("data", (c: Buffer) => pezzi.push(c));
        res.on("end", () => {
          const h = (n: string) => {
            const v = res.headers[n];
            return Array.isArray(v) ? v.join(", ") : (v ?? null);
          };
          risolvi({ status: res.statusCode ?? 0, location: h("location"), tipo: h("content-type") ?? "", xrt: h("x-robots-tag"), corpo: Buffer.concat(pezzi).toString("utf8") });
        });
      },
    );
    req.on("error", rifiuta);
    req.end();
  });
}

// Description più lunghe del limite, lasciate di proposito: compaiono come AVVISI, non come errori. Ogni pagina nuova deve restare nel limite.
const DESCRIPTION_LUNGHE_NOTE: Record<string, string> = {
  "/newsletter": "testo del modulo Newsletter, non toccato nella SEO Foundation per non interferire con quel lavoro",
  "/riservatezza": "testo di riferimento della pagina Riservatezza (verificato dal suo controllo), da accorciare in una revisione dei testi legali",
};
const avvisi: string[] = [];

const meta = (html: string, attr: string, nome: string) => new RegExp(`<meta ${attr}="${nome}" content="([^"]*)"`).exec(html)?.[1] ?? null;
const decodifica = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function http(base: string): Promise<void> {
  const OMNIA = "omnia-ai.it";
  console.log(`--- 7. HTTP su ${base} (Host: ${OMNIA}) ---`);
  const sm = await chiedi(base, OMNIA, "/sitemap.xml");
  const locs = [...sm.corpo.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  atteso("sitemap.xml: 200, XML, almeno 10 URL tutti su https://omnia-ai.it", sm.status === 200 && /xml/.test(sm.tipo) && locs.length >= 10 && locs.every((l) => l.startsWith("https://omnia-ai.it/")), { status: sm.status, locs });
  const titoli = new Map<string, string>();
  const collegamenti = new Set<string>();
  for (const loc of locs) {
    const percorso = loc.replace("https://omnia-ai.it", "") || "/";
    const r = await chiedi(base, OMNIA, percorso);
    const h = r.corpo;
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(h)?.[1] ?? null;
    const titolo = decodifica(/<title>([^<]*)<\/title>/.exec(h)?.[1] ?? "");
    const descrizione = decodifica(meta(h, "name", "description") ?? "");
    const h1 = (h.match(/<h1[\s>]/g) ?? []).length;
    atteso(`${percorso}: 200 senza redirect`, r.status === 200, r.status);
    atteso(`${percorso}: canonical = URL della sitemap`, canonical !== null && canonical.replace(/\/$/, "") === loc.replace(/\/$/, ""), canonical);
    atteso(`${percorso}: indicizzabile (nessun noindex nel meta né nell'intestazione)`, !/<meta name="robots" content="[^"]*noindex/.test(h) && !(r.xrt ?? "").includes("noindex"), r.xrt);
    atteso(`${percorso}: un solo H1`, h1 === 1, h1);
    atteso(`${percorso}: title presente ed entro ${LUNGHEZZA_MASSIMA_TITLE} caratteri`, titolo.length > 10 && titolo.length <= LUNGHEZZA_MASSIMA_TITLE, `${titolo.length}: ${titolo}`);
    const eccezione = DESCRIPTION_LUNGHE_NOTE[percorso];
    if (eccezione && descrizione.length > LUNGHEZZA_MASSIMA_DESCRIPTION) avvisi.push(`${percorso}: description di ${descrizione.length} caratteri — ${eccezione}`);
    else atteso(`${percorso}: description presente ed entro ${LUNGHEZZA_MASSIMA_DESCRIPTION} caratteri`, descrizione.length > 50 && descrizione.length <= LUNGHEZZA_MASSIMA_DESCRIPTION, `${descrizione.length}: ${descrizione}`);
    atteso(`${percorso}: og:title e og:url = URL della sitemap`, meta(h, "property", "og:title") !== null && (meta(h, "property", "og:url") ?? "").replace(/\/$/, "") === loc.replace(/\/$/, ""), meta(h, "property", "og:url"));
    atteso(`${percorso}: og:image e twitter:card`, (meta(h, "property", "og:image") ?? "").startsWith("https://omnia-ai.it/site-omnia-ai/opengraph-image") && meta(h, "name", "twitter:card") === "summary_large_image");
    for (const blocco of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      let valido = false;
      try {
        const j = JSON.parse(blocco[1]);
        valido = j["@context"] === "https://schema.org" && Array.isArray(j["@graph"]) && j["@graph"].every((n: Record<string, unknown>) => typeof n["@type"] === "string");
      } catch {
        valido = false;
      }
      atteso(`${percorso}: JSON-LD valido (schema.org, @graph tipizzato)`, valido, blocco[1].slice(0, 200));
    }
    if (titoli.has(titolo)) atteso(`${percorso}: title unico`, false, `uguale a ${titoli.get(titolo)}`);
    titoli.set(titolo, percorso);
    for (const m of h.matchAll(/href="(\/[^"#?]*)/g)) collegamenti.add(m[1]);
  }

  console.log("--- 8. Collegamenti interni ---");
  const daProvare = [...collegamenti].filter((c) => !c.startsWith("/_next/") && !/\.[a-z0-9]{2,5}$/i.test(c) && !c.startsWith("/site-omnia-ai/"));
  // Il piè di pagina (uguale su ogni pagina) non linka più la versione numerata: lo si guarda su una pagina che non ha altri rimandi legali.
  // Le pagine legali (Riservatezza, condizioni del piano di lavoro) e il percorso d'acquisto citano di proposito la versione in vigore.
  const comeFunziona = (await chiedi(base, OMNIA, "/come-funziona")).corpo;
  atteso("piè di pagina: «Condizioni» verso /condizioni-abbonamento, nessuna versione numerata", /href="\/condizioni-abbonamento"/.test(comeFunziona) && !/href="\/documenti-legali\/condizioni-abbonamento\/\d+"/.test(comeFunziona));
  for (const c of daProvare) {
    const r = await chiedi(base, OMNIA, c);
    atteso(`collegamento ${c}: risponde (200, o redirect verso l'accesso)`, r.status === 200 || ((r.status === 307 || r.status === 308) && r.location !== null), r.status);
  }

  console.log("--- 9. Percorsi interni, asset, redirect ---");
  for (const [p, dest] of [["/site-omnia-ai/piani", "/piani"], ["/site-omnia-ai/come-funziona", "/come-funziona"], ["/site-omnia-ai", "/"]] as const) {
    const r = await chiedi(base, OMNIA, p);
    atteso(`${p} → 308 ${dest}`, r.status === 308 && r.location !== null && new URL(r.location, "https://omnia-ai.it").pathname === dest, { status: r.status, location: r.location });
  }
  for (const [p, tipo] of [
    ["/site-omnia-ai/opengraph-image", "image/png"],
    ["/site-omnia-ai/apple-icon", "image/png"],
    ["/site-omnia-ai/icon.svg", "image/svg"],
    ["/site-omnia-ai/logo.png", "image/png"],
    ["/site-omnia-ai/screen-dashboard.webp", "image/webp"],
    ["/site-omnia-ai/screen-dashboard-800w.webp", "image/webp"],
    ["/site-omnia-ai/screen-dati-gara-800w.webp", "image/webp"],
    ["/favicon.ico", "image/"],
    ["/robots.txt", "text/plain"],
  ] as const) {
    const r = await chiedi(base, OMNIA, p);
    atteso(`asset ${p}: 200 ${tipo}`, r.status === 200 && r.tipo.startsWith(tipo), { status: r.status, tipo: r.tipo });
  }
  const css = await chiedi(base, OMNIA, "/");
  const fogli = [...css.corpo.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1]);
  for (const f of fogli.slice(0, 3)) atteso(`foglio di stile ${f}: 200`, (await chiedi(base, OMNIA, f, "HEAD")).status === 200);
  const fontCss = fogli.length ? (await chiedi(base, OMNIA, fogli[0])).corpo : "";
  const font = [...fontCss.matchAll(/url\((\/fonts\/[^)]+\.woff2)\)/g)].map((m) => m[1]).slice(0, 2);
  for (const f of font) atteso(`carattere ${f}: 200`, (await chiedi(base, OMNIA, f, "HEAD")).status === 200);
  // nessun ciclo: ogni redirect noto si chiude in al massimo 3 passi su una pagina 200 (o sull'accesso)
  for (const inizio of ["/site-omnia-ai/piani", "/piani/", "/dashboard", "/site-omnia-ai/dashboard"]) {
    let p = inizio;
    let passi = 0;
    let r = await chiedi(base, OMNIA, p);
    while ((r.status === 307 || r.status === 308) && r.location && passi < 5) {
      p = new URL(r.location, "https://omnia-ai.it").pathname;
      r = await chiedi(base, OMNIA, p);
      passi++;
    }
    atteso(`redirect da ${inizio}: si chiude in ≤ 3 passi su una pagina che risponde`, passi <= 3 && r.status === 200, { passi, finale: p, status: r.status });
  }

  console.log("--- 10. Pagine di servizio e aree riservate ---");
  for (const p of ["/login", "/registrati", "/abbonati/starter", "/abbonamento-attivato", "/condizioni-piano-lavoro"]) {
    const r = await chiedi(base, OMNIA, p);
    atteso(`${p}: noindex leggibile`, r.status === 200 && /<meta name="robots" content="noindex/.test(r.corpo), r.status);
  }
  const imp = await chiedi(base, OMNIA, "/imposta-password");
  atteso("/imposta-password senza sessione: redirect (pagina di servizio, noindex verificato nel sorgente)", imp.status === 307 || /<meta name="robots" content="noindex/.test(imp.corpo), imp.status);
  const att = await chiedi(base, OMNIA, "/attiva-account");
  atteso("/attiva-account: noindex (e vietata in robots.txt)", /<meta name="robots" content="noindex/.test(att.corpo));
  const rob = (await chiedi(base, OMNIA, "/robots.txt")).corpo;
  atteso("robots.txt di omnia-ai.it: sitemap propria, area riservata vietata, servizio leggibile", /Sitemap: https:\/\/omnia-ai\.it\/sitemap\.xml/.test(rob) && /Disallow: \/dashboard\//.test(rob) && /Disallow: \/attiva-account/.test(rob) && !/Disallow: \/registrati/.test(rob) && !/Disallow: \/abbonati/.test(rob), rob);
  for (const p of ["/dashboard", "/dashboard/omnia-ai", "/dashboard/omnia-ai/opportunita"]) {
    const r = await chiedi(base, OMNIA, p);
    atteso(`${p} senza sessione: redirect all'accesso, nessun contenuto`, r.status === 307 && /\/login$/.test(r.location ?? ""), { status: r.status, location: r.location });
  }
  const api = await chiedi(base, OMNIA, "/site-omnia-ai/api/presenza");
  atteso("API con il prefisso: nessun redirect (webhook e chiamate di servizio invariati)", api.status !== 308, api.status);

  console.log("--- 11. Le altre zone ---");
  const app = "app.omniaitalia.com";
  atteso("e-commerce: home 200", (await chiedi(base, app, "/")).status === 200);
  atteso("e-commerce: i prefissi delle altre zone restano 404", (await chiedi(base, app, "/site-omnia-ai/piani")).status === 404);
  const robApp = (await chiedi(base, app, "/robots.txt")).corpo;
  atteso("e-commerce: robots.txt invariato (tutto permesso, sitemap propria)", /Allow: \//.test(robApp) && /Sitemap: https:\/\/app\.omniaitalia\.com\/sitemap\.xml/.test(robApp), robApp);
  atteso("e-commerce: nessun X-Robots-Tag", (await chiedi(base, app, "/")).xrt === null);
  const con = "console.omniaitalia.com";
  const robCon = await chiedi(base, con, "/robots.txt");
  atteso("console: robots.txt vieta tutto e X-Robots-Tag noindex", /Disallow: \//.test(robCon.corpo) && (robCon.xrt ?? "").includes("noindex"), { corpo: robCon.corpo, xrt: robCon.xrt });
  const conLogin = await chiedi(base, con, "/login");
  atteso("console: /login risponde con X-Robots-Tag noindex", conLogin.status === 200 && (conLogin.xrt ?? "").includes("noindex"), { status: conLogin.status, xrt: conLogin.xrt });
  const conUtenti = await chiedi(base, con, "/utenti");
  atteso("console: pagine interne senza sessione → accesso", conUtenti.status === 307 && /\/login$/.test(conUtenti.location ?? ""), { status: conUtenti.status, location: conUtenti.location });
  const ignoto = "omnia-ecommerce-prova.vercel.app";
  const robIgn = await chiedi(base, ignoto, "/robots.txt");
  const homeIgn = await chiedi(base, ignoto, "/");
  atteso("host sconosciuto (anteprime, staging): robots.txt vieta tutto e ogni pagina ha X-Robots-Tag noindex", /Disallow: \//.test(robIgn.corpo) && (homeIgn.xrt ?? "").includes("noindex"), { robots: robIgn.corpo, xrt: homeIgn.xrt });
  atteso("omnia-ai.it: nessun X-Robots-Tag sulle pagine pubbliche", (await chiedi(base, OMNIA, "/piani")).xrt === null);
}

async function main(): Promise<void> {
  statico();
  const base = process.argv.find((a) => a.startsWith("--base="))?.slice("--base=".length);
  if (base) await http(base.replace(/\/$/, ""));
  else console.log("(livello HTTP saltato: passare --base=http://localhost:3000 con un server `next start` avviato)");

  for (const a of avvisi) console.log(`  ! avviso: ${a}`);
  console.log(`\n${ok} controlli superati, ${falliti.length} falliti, ${avvisi.length} avvisi`);
  for (const f of falliti) console.log(`  ✗ ${f}`);
  process.exit(falliti.length === 0 ? 0 : 1);
}

void main();
