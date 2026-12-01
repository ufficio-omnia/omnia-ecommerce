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
// Tre livelli di esito (FASE 02 BIS):
//   ✗ ERRORE BLOCCANTE  — difetto tecnico che danneggia indicizzazione, sicurezza o regole del sito (status, canonical, noindex sbagliato,
//                         percorsi interni, aree riservate, dati non accertati nel JSON-LD, title mancante…). Fa fallire lo script.
//   ! AVVISO            — da guardare ma non blocca (es. description assente).
//   · SUGGERIMENTO      — indicazione editoriale (lunghezza di title e description): Google non fissa un limite in caratteri e tronca
//                         in base allo spazio disponibile; il numero di parole non è mai usato come misura di qualità.
//
// Uso:
//   npx tsx scripts/verifica-seo-omnia-ai.ts
//   npx tsx scripts/verifica-seo-omnia-ai.ts --base=http://localhost:3000
// Codice di uscita 0 se non ci sono errori bloccanti (avvisi e suggerimenti vengono solo stampati).
import fs from "node:fs";
import nodeHttp from "node:http";
import nodeHttps from "node:https";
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
import { LUNGHEZZA_CONSIGLIATA_DESCRIPTION, LUNGHEZZA_CONSIGLIATA_TITLE } from "../src/lib/omnia-ai-seo";
import { DESCRIZIONE_RICERCA_GARE } from "../src/lib/ricerca-gare-testi";
import { CRAWLER_SOLO_ADDESTRAMENTO, PERCORSI_PRIVATI_OMNIA_AI, permesso, regoleRobotsOmniaAi, testoRobots } from "../src/lib/robots-omnia-ai";
import OmniaAiCookieConsent from "../src/components/omnia-ai/cookie-consent";
import { TESTO_BANNER_COOKIE } from "../src/lib/demo-consensi-calcoli";

const RADICE = path.resolve(__dirname, "..");
const leggi = (rel: string) => fs.readFileSync(path.join(RADICE, rel), "utf8");
const esiste = (rel: string) => fs.existsSync(path.join(RADICE, rel));

let ok = 0;
const falliti: string[] = [];
const avvisi: string[] = [];
const suggerimenti: string[] = [];
const testo = (nome: string, dettaglio?: unknown) => `${nome}${dettaglio === undefined ? "" : ` → ${typeof dettaglio === "string" ? dettaglio : JSON.stringify(dettaglio)}`.slice(0, 600)}`;
/** Errore bloccante se la condizione è falsa. */
function atteso(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else falliti.push(testo(nome, dettaglio));
}
/** Avviso (non blocca) se la condizione è falsa. */
function avviso(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else avvisi.push(testo(nome, dettaglio));
}
/** Suggerimento editoriale (non blocca) se la condizione è falsa. */
function suggerimento(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else suggerimenti.push(testo(nome, dettaglio));
}

// Comportamento dei gruppi user-agent di robots.txt (RFC 9309): chi può leggere cosa. Usato sul testo generato dal codice e su quello
// servito dal server (locale o produzione).
function controllaComportamentoRobots(testo: string, dove: string): void {
  const pubbliche = ["/", "/piani", "/come-funziona", "/ricerca-gare", "/newsletter"];
  const private_ = ["/dashboard/omnia-ai", "/api/presenza", "/auth/callback", "/attiva-account?token_hash=x"];
  // ricerca e consultazione su richiesta: tutto il pubblico, niente aree riservate
  for (const agente of ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Applebot", "DuckAssistBot", "MistralAI-Index", "MistralAI-User", "Google-Extended", "Amazonbot", "meta-externalagent", "CCBot", "Qualunque-Altro"]) {
    atteso(`robots (${dove}): ${agente} legge le pagine pubbliche`, pubbliche.every((p) => permesso(testo, agente, p)));
    atteso(`robots (${dove}): ${agente} non entra nelle aree riservate`, private_.every((p) => !permesso(testo, agente, p)));
  }
  // solo addestramento: nessuna pagina
  for (const agente of CRAWLER_SOLO_ADDESTRAMENTO) atteso(`robots (${dove}): ${agente} escluso da tutto`, [...pubbliche, ...private_].every((p) => !permesso(testo, agente, p)));
  atteso(`robots (${dove}): il nome del crawler si confronta senza maiuscole`, !permesso(testo, "gptbot", "/") && permesso(testo, "oai-searchbot", "/piani"));
  atteso(`robots (${dove}): sitemap dichiarata`, /Sitemap: https:\/\/omnia-ai\.it\/sitemap\.xml/.test(testo));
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
  atteso(
    "host non riconosciuti (anteprime, *.vercel.app, staging): X-Robots-Tag noindex oltre a robots.txt, deciso sull'host VERO (non sull'override di zona né su IS_DEV), solo con NODE_ENV=production",
    /if \(process\.env\.NODE_ENV === "production" && !isRecognizedHost\(request\.headers\.get\("host"\)\)\) \{\s*response\.headers\.set\("X-Robots-Tag", "noindex, nofollow"\);/.test(proxy),
  );
  atteso("prefissi di zona invariati", ZONE_PREFIX["omnia-ai"] === "/site-omnia-ai" && ZONE_PREFIX.console === "/site-console");

  console.log("--- 2. robots.txt e sitemap ---");
  const robots = leggi("src/app/robots.ts");
  atteso("omnia-ai.it: vietati solo area riservata, API, callback e attivazione account (token nella query)", JSON.stringify(PERCORSI_PRIVATI_OMNIA_AI) === JSON.stringify(["/dashboard/", "/api/", "/auth/", "/attiva-account"]));
  atteso("omnia-ai.it: le regole vengono dal modulo della policy, solo nel ramo della zona omnia-ai", /if \(zone === "omnia-ai"\) \{[\s\S]*?rules: regoleRobotsOmniaAi\(\),/.test(robots) && (robots.match(/regoleRobotsOmniaAi\(\)/g) ?? []).length === 1);
  atteso("console e host sconosciuti: tutto vietato (invariato)", /rules: \{ userAgent: "\*", disallow: "\/" \}/.test(robots));
  atteso("e-commerce: tutto permesso (invariato)", /rules: \{ userAgent: "\*", allow: "\/" \},\s*sitemap: `\$\{BASE_URL\}\/sitemap\.xml`/.test(robots));
  atteso("crawler esclusi: solo i quattro dichiarati di addestramento dai fornitori", JSON.stringify(CRAWLER_SOLO_ADDESTRAMENTO) === JSON.stringify(["GPTBot", "ClaudeBot", "Applebot-Extended", "MistralAI-Training"]));
  atteso("nessuna direttiva sperimentale (__usage_ai-training) né regole che tocchino Google-Extended, Amazonbot, meta-externalagent o CCBot", !/__usage_ai-training|Google-Extended|Amazonbot|meta-externalagent|CCBot/.test(JSON.stringify(regoleRobotsOmniaAi())));
  controllaComportamentoRobots(testoRobots(regoleRobotsOmniaAi(), "https://omnia-ai.it/sitemap.xml"), "statico");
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
  atteso("«Condizioni» punta alla pagina canonica /condizioni-abbonamento, non alla versione numerata", /<Link href="\/condizioni-abbonamento">Condizioni<\/Link>/.test(piede) && !/getCurrentOmniaAiCondizioniAbbonamentoUrl|documenti-legali/.test(piede.replace(/^\s*\/\/.*$/gm, "")));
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
    nodoArticolo({ percorso: "/guide/x", titolo: "x", descrizione: "x", pubblicatoIl: "oggi" });
  } catch {
    dataRifiutata = true;
  }
  atteso("articolo (Magazine): date solo AAAA-MM-GG", dataRifiutata);
  const art = nodoArticolo({ percorso: "/guide/x", titolo: "x", descrizione: "x", pubblicatoIl: "2026-12-01" }) as { author: { "@id": string } };
  atteso("articolo: autore = l'organizzazione OMNIA AI (FASE 07), mai una persona", art.author["@id"].endsWith("#organization") && !leggi("src/lib/omnia-ai-dati-strutturati.ts").includes('"Person"'));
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
  suggerimento("description di Ricerca gare entro la lunghezza consigliata", DESCRIZIONE_RICERCA_GARE.length <= LUNGHEZZA_CONSIGLIATA_DESCRIPTION, DESCRIZIONE_RICERCA_GARE.length);

  console.log("--- 6. Banner dei cookie, immagini, contrasto ---");
  const banner = leggi("src/components/omnia-ai/cookie-consent.tsx");
  const html = renderToStaticMarkup(createElement(OmniaAiCookieConsent));
  const testo = html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  atteso("il banner resta nell'HTML del server con lo stesso testo e i due pulsanti", testo.includes(TESTO_BANNER_COOKIE) && html.includes("Rifiuta") && html.includes("Accetta"));
  // Il banner NON va mai nascosto in attesa dei caratteri: misurato in produzione il 30/11/2026, diventava l'elemento LCP disegnato in
  // ritardo. Lo spostamento si evita con i caratteri precaricati e la riserva con le stesse metriche.
  atteso("il banner è visibile da subito (nessun visibility/opacity che ne ritardi la comparsa)", !/visibility|opacity/.test(html) && !/visibility|opacity|useCaratteriPronti/.test(banner.replace(/^\s*\/\/.*$/gm, "")));
  const cssRiserva = leggi("src/app/site-omnia-ai/omnia-ai.css");
  atteso(
    "riserva di Space Grotesk con le stesse metriche (caratteri di sistema, nessun file esterno) e usata nel corpo del testo",
    /@font-face \{\s*font-family: "Space Grotesk Riserva";\s*src: local\("Arial"\), local\("ArialMT"\), local\("Arimo"\), local\("Liberation Sans"\);\s*size-adjust: 109\.69%;\s*ascent-override: 89\.71%;\s*descent-override: 26\.62%;\s*line-gap-override: 0%;\s*\}/.test(cssRiserva) &&
      /body \{[^}]*font-family: "Space Grotesk", "Space Grotesk Riserva", system-ui, sans-serif;/.test(cssRiserva),
  );
  const layout = leggi("src/app/site-omnia-ai/layout.tsx");
  const cssFont = leggi("src/app/site-omnia-ai/omnia-ai.css");
  atteso("i due caratteri del banner sono precaricati con gli stessi URL delle @font-face", ["400", "500"].every((p) => layout.includes(`<link rel="preload" href="/fonts/space-grotesk-${p}-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />`) && cssFont.includes(`url("/fonts/space-grotesk-${p}-latin.woff2")`)));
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

// Modalità produzione (--produzione): ogni zona sul suo dominio vero in https; l'host sconosciuto è l'URL tecnico passato con --ignoto=.
// Solo GET/HEAD: i POST ai webhook si provano soltanto in locale.
const HOST_SCONOSCIUTO = "omnia-ecommerce-prova.vercel.app";
let PRODUZIONE: { ignoto: string } | null = null;

// node:http e non fetch: fetch ignora l'intestazione Host, che in locale sceglie la zona esattamente come in produzione. Nessun redirect seguito.
function chiedi(base: string, host: string, percorso: string, metodo: "GET" | "HEAD" = "GET"): Promise<Risposta> {
  const u = PRODUZIONE ? new URL(host === HOST_SCONOSCIUTO ? PRODUZIONE.ignoto : `https://${host}`) : new URL(base);
  const modulo = u.protocol === "https:" ? nodeHttps : nodeHttp;
  const intestazioneHost = PRODUZIONE ? u.hostname : host;
  return new Promise((risolvi, rifiuta) => {
    const req = modulo.request(
      { hostname: u.hostname, port: u.port || undefined, path: percorso, method: metodo, headers: { host: intestazioneHost, "user-agent": "Mozilla/5.0 (compatible; verifica-seo-omnia-ai)" } },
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

// Description oltre la lunghezza consigliata lasciate di proposito, con il motivo (resta un suggerimento, mai un errore).
const DESCRIPTION_LUNGHE_NOTE: Record<string, string> = {
  "/newsletter": "testo del modulo Newsletter, non toccato nella SEO Foundation per non interferire con quel lavoro",
  "/riservatezza": "testo di riferimento della pagina Riservatezza (verificato dal suo controllo), da valutare in una revisione dei testi",
};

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
    atteso(`${percorso}: title presente`, titolo.trim().length > 0);
    suggerimento(`${percorso}: title entro circa ${LUNGHEZZA_CONSIGLIATA_TITLE} caratteri (indicazione editoriale)`, titolo.length <= LUNGHEZZA_CONSIGLIATA_TITLE, `${titolo.length}: ${titolo}`);
    avviso(`${percorso}: description presente`, descrizione.trim().length > 0);
    const nota = DESCRIPTION_LUNGHE_NOTE[percorso];
    suggerimento(`${percorso}: description entro circa ${LUNGHEZZA_CONSIGLIATA_DESCRIPTION} caratteri (indicazione editoriale)`, descrizione.length <= LUNGHEZZA_CONSIGLIATA_DESCRIPTION, `${descrizione.length}${nota ? ` — lasciata di proposito: ${nota}` : `: ${descrizione}`}`);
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
  atteso("robots.txt servito = robots.txt generato dalla policy (stesse righe, stesso ordine)", rob.replace(/\r/g, "").trim() === testoRobots(regoleRobotsOmniaAi(), "https://omnia-ai.it/sitemap.xml").trim(), rob);
  controllaComportamentoRobots(rob, "servito");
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
  const ignoto = HOST_SCONOSCIUTO;
  const robIgn = await chiedi(base, ignoto, "/robots.txt");
  const homeIgn = await chiedi(base, ignoto, "/");
  // Protetto = 401/403, oppure il 302 della Deployment Protection di Vercel («Protected by Vercel Authentication»), visto in produzione.
  const protetto = (s: number, corpo = "") => s === 401 || s === 403 || (s === 302 && /Vercel Authentication/i.test(corpo));
  atteso(
    "host sconosciuto (anteprime, staging): accesso protetto (401/403 o autenticazione Vercel), oppure robots.txt che vieta tutto e X-Robots-Tag noindex su ogni pagina",
    (protetto(robIgn.status, robIgn.corpo) && protetto(homeIgn.status, homeIgn.corpo)) || (/Disallow: \//.test(robIgn.corpo) && (homeIgn.xrt ?? "").includes("noindex")),
    { statoRobots: robIgn.status, statoHome: homeIgn.status, robots: robIgn.corpo.slice(0, 120), xrt: homeIgn.xrt },
  );
  atteso("omnia-ai.it: nessun X-Robots-Tag sulle pagine pubbliche", (await chiedi(base, OMNIA, "/piani")).xrt === null);

  // Non regressione dei percorsi critici, SENZA dati reali: si caricano le pagine (GET) e si mandano ai webhook solo richieste NON firmate,
  // che le route rifiutano prima di qualsiasi lettura o scrittura (Stripe: 400 senza firma valida; Resend: 401 senza firma Svix).
  // Nessun modulo inviato, nessun acquisto, nessuna email, nessuna registrazione.
  console.log("--- 12. Percorsi critici (sola lettura) ---");
  for (const [p, cosa] of [
    ["/login", "modulo di accesso"],
    ["/registrati", "modulo di registrazione"],
    ["/abbonati/starter", "modulo d'acquisto (checkout Stripe)"],
    ["/newsletter", "modulo d'iscrizione a Tender Weekly"],
    ["/demo", "modulo della demo"],
  ] as const) {
    const r = await chiedi(base, OMNIA, p);
    atteso(`${p}: ${cosa} presente`, r.status === 200 && /<form[\s>]/.test(r.corpo), r.status);
  }
  const attivazione = await chiedi(base, OMNIA, "/attiva-account");
  atteso("/attiva-account: la pagina-ponte dell'attivazione risponde", attivazione.status === 200);
  const homeTag = (await chiedi(base, OMNIA, "/")).corpo;
  atteso("consenso: nell'HTML iniziale i quattro consensi partono «denied» PRIMA della libreria gtag.js", homeTag.indexOf("gtag('consent','default'") > 0 && homeTag.indexOf("gtag('consent','default'") < homeTag.indexOf("googletagmanager.com/gtag/js") && /"ad_storage":"denied","analytics_storage":"denied","ad_user_data":"denied","ad_personalization":"denied"/.test(homeTag));
  atteso("banner: nell'HTML iniziale c'è, con il testo del consenso, visibile da subito", homeTag.includes("Rifiuta") && homeTag.includes("Accetta") && /style="position:fixed[^"]*bottom:0/.test(homeTag) && !/visibility:hidden;position:fixed/.test(homeTag));
  atteso("i due caratteri del banner e del testo sono precaricati nell'HTML", /<link rel="preload" href="\/fonts\/space-grotesk-400-latin\.woff2" as="font"/.test(homeTag) && /<link rel="preload" href="\/fonts\/space-grotesk-500-latin\.woff2" as="font"/.test(homeTag));
  if (!PRODUZIONE) for (const [host, percorso] of [[OMNIA, "/api/webhooks/stripe"], [app, "/api/webhooks/stripe"]] as const) {
    const r = await chiediPost(base, host, percorso, "{}", { "content-type": "application/json" });
    const r2 = await chiediPost(base, host, percorso, "{}", { "content-type": "application/json", "stripe-signature": "t=1,v1=firma-finta" });
    atteso(`webhook Stripe su ${host}: senza firma 400, con firma finta 400`, r.status === 400 && r2.status === 400, { senza: r.status, finta: r2.status });
  }
  if (!PRODUZIONE) {
    const resend = await chiediPost(base, OMNIA, "/api/webhooks/resend", "{}", { "content-type": "application/json" });
    atteso("webhook Resend su omnia-ai.it: senza firma Svix 401 (nessun redirect del prefisso, nessuna elaborazione)", resend.status === 401, resend.status);
  }
  const nav = (await chiedi(base, OMNIA, "/come-funziona")).corpo;
  atteso("navigazione: menu e piè di pagina portano alle pagine pubbliche e all'accesso", ["/ricerca-gare", "/piani", "/demo", "/contatti", "/login", "/newsletter"].every((h) => nav.includes(`href="${h}"`)) && nav.includes('href="https://omniaitalia.com"'));
}

function chiediPost(base: string, host: string, percorso: string, corpo: string, intestazioni: Record<string, string>): Promise<Risposta> {
  const u = new URL(base);
  return new Promise((risolvi, rifiuta) => {
    const req = nodeHttp.request({ hostname: u.hostname, port: u.port, path: percorso, method: "POST", headers: { host, ...intestazioni, "content-length": Buffer.byteLength(corpo) } }, (res) => {
      const pezzi: Buffer[] = [];
      res.on("data", (c: Buffer) => pezzi.push(c));
      res.on("end", () => risolvi({ status: res.statusCode ?? 0, location: (res.headers.location as string) ?? null, tipo: String(res.headers["content-type"] ?? ""), xrt: null, corpo: Buffer.concat(pezzi).toString("utf8") }));
    });
    req.on("error", rifiuta);
    req.end(corpo);
  });
}

async function main(): Promise<void> {
  statico();
  const base = process.argv.find((a) => a.startsWith("--base="))?.slice("--base=".length);
  const ignotoProduzione = process.argv.find((a) => a.startsWith("--ignoto="))?.slice("--ignoto=".length);
  if (process.argv.includes("--produzione")) {
    if (!ignotoProduzione) throw new Error("--produzione richiede --ignoto=https://<deploy>.vercel.app");
    PRODUZIONE = { ignoto: ignotoProduzione };
    await http("https://omnia-ai.it");
  } else if (base) await http(base.replace(/\/$/, ""));
  else console.log("(livello HTTP saltato: passare --base=http://localhost:3000 con un server `next start` avviato)");

  console.log(`\n${ok} controlli superati · ${falliti.length} errori bloccanti · ${avvisi.length} avvisi · ${suggerimenti.length} suggerimenti editoriali`);
  for (const f of falliti) console.log(`  ✗ ERRORE: ${f}`);
  for (const a of avvisi) console.log(`  ! avviso: ${a}`);
  for (const s of suggerimenti) console.log(`  · suggerimento: ${s}`);
  process.exit(falliti.length === 0 ? 0 : 1);
}

void main();
