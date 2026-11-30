// Le tre zone di dominio del progetto: app.omniaitalia.com (e-commerce,
// invariato), omnia-ai.it (vetrina + area riservata AI, non ancora
// costruita) e console.omniaitalia.com (pannello admin futuro). Costanti
// condivise tra src/proxy.ts (risolve la zona e riscrive la richiesta) e
// src/app/robots.ts / sitemap.ts (devono ragionare sulla stessa zona per
// decidere cosa indicizzare).

export type Zone = "ecommerce" | "omnia-ai" | "console";

export const ECOMMERCE_HOST = "app.omniaitalia.com";

// Dominio base per URL assoluti generati lato server (sitemap.xml,
// robots.txt). NEXT_PUBLIC_SITE_URL segue l'ambiente corrente, ma se in
// produzione restasse dimenticata al valore di sviluppo si finirebbe per
// mandare ai crawler URL http://localhost:3000 — si usa quindi solo se
// sembra davvero un dominio pubblico (https, non "localhost"), altrimenti
// si ricade sull'host e-commerce reale.
function isPublicSiteUrl(value: string | undefined): value is string {
  return !!value && value.startsWith("https://") && !value.includes("localhost");
}

export const BASE_URL = isPublicSiteUrl(process.env.NEXT_PUBLIC_SITE_URL)
  ? process.env.NEXT_PUBLIC_SITE_URL
  : `https://${ECOMMERCE_HOST}`;

// Dominio canonico di omnia-ai.it per sitemap.xml e robots.txt: scritto
// fisso, NON letto da NEXT_PUBLIC_SITE_URL (che segue l'ambiente e punta
// all'e-commerce). Sempre https e senza www — www.omnia-ai.it e http://
// rispondono già con un 308 verso questo indirizzo, quindi in sitemap
// non deve comparire nessun'altra variante.
export const OMNIA_AI_BASE_URL = "https://omnia-ai.it";

// Dominio della console amministrativa, scritto fisso (come OMNIA_AI_BASE_URL):
// i link che escono dalla console (email di accesso) non devono mai dipendere
// dall'host della richiesta né da NEXT_PUBLIC_SITE_URL, che è quello dell'e-commerce.
export const CONSOLE_BASE_URL = "https://console.omniaitalia.com";

// Un host non in questa mappa (dominio tecnico *.vercel.app incluso)
// ricade sulla zona "ecommerce" per il ROUTING (comportamento identico a
// oggi, non deve rompersi nulla) — ma NON per l'indicizzazione: vedere
// isRecognizedHost sotto, che src/app/robots.ts usa per trattare uno
// sconosciuto in modo restrittivo anche se dal punto di vista del
// routing "funziona" come l'e-commerce.
const ZONE_HOSTS: Record<string, Zone> = {
  "omnia-ai.it": "omnia-ai",
  "www.omnia-ai.it": "omnia-ai",
  "console.omniaitalia.com": "console",
};

export const ZONE_PREFIX: Record<Exclude<Zone, "ecommerce">, string> = {
  "omnia-ai": "/site-omnia-ai",
  "console": "/site-console",
};

export const RESERVED_PREFIXES = Object.values(ZONE_PREFIX);

// robots.txt e sitemap.xml DEVONO restare raggiungibili al path canonico
// (è lì che un crawler li cerca, per specifica — un path riscritto sotto
// /site-omnia-ai non verrebbe mai trovato). src/app/robots.ts e
// src/app/sitemap.ts fanno già da soli la propria distinzione per zona
// leggendo host/cookie internamente: qui basta escluderli dal rewrite di
// zona, non dal resto (restano comunque fuori zona "ecommerce" per
// qualunque altro path).
//
// /auth/callback è nella stessa lista per un motivo diverso ma analogo:
// è la route reale a cui Supabase rimanda dopo un magic link/reset
// password (src/app/auth/callback/route.ts, unica per tutte le zone, non
// duplicata sotto site-omnia-ai). Senza l'esenzione, un'email generata
// dalla zona omnia-ai.it (registrazione, reimpostazione password)
// produrrebbe un link che rientra riscritto su /site-omnia-ai/auth/
// callback — un percorso che non esiste — invece di essere gestito qui.
//
// /api/webhooks/stripe è lo stesso caso di /auth/callback: un'unica route
// reale (src/app/api/webhooks/stripe/route.ts) che riceve chiamate da
// Stripe verso il dominio di qualunque zona (l'endpoint per l'abbonamento
// OMNIA AI punta a omnia-ai.it, quello e-commerce ad app.omniaitalia.com).
// Senza l'esenzione, ogni evento inviato all'endpoint su omnia-ai.it
// veniva riscritto su /site-omnia-ai/api/webhooks/stripe (404, mai
// raggiunto) — bug reale osservato in produzione: mai visto in locale
// perché lì l'host "localhost" risolve alla zona "ecommerce" di default,
// che non riscrive nulla.
export const ZONE_REWRITE_EXEMPT_PATHS = ["/robots.txt", "/sitemap.xml", "/auth/callback", "/api/webhooks/stripe"];

// Sulla console, dei percorsi esenti dal rewrite valgono solo questi due: sono
// quelli che ogni dominio deve esporre al canonico. /auth/callback e il webhook
// Stripe sono route reali condivise che la console non usa: lì rispondono 404
// (src/proxy.ts), così sulla console esistono solo le sue pagine.
export const CONSOLE_PERCORSI_CONDIVISI = ["/robots.txt", "/sitemap.xml"];

// Percorsi della console raggiungibili senza sessione: tutto il resto richiede
// un admin (src/lib/supabase/middleware.ts, e di nuovo in ogni pagina e azione).
export const CONSOLE_PERCORSI_PUBBLICI = ["/login", "/auth/conferma", ...CONSOLE_PERCORSI_CONDIVISI];

// Cookie di override SOLO sviluppo (mai letto/scritto in produzione):
// permette di provare le tre zone da localhost, dove l'hostname reale
// non aiuta. Vedi src/proxy.ts.
export const DEV_ZONE_COOKIE = "__omnia_dev_zone";

// Cookie leggero, leggibile da JS, che riflette la zona risolta per la
// richiesta corrente — sia in produzione (hostname reale) sia in
// sviluppo (segue l'override). Serve a componenti client come
// CookieConsent per sapere in che zona si trovano SENZA che il root
// layout condiviso debba leggere headers() (che lo renderebbe dinamico
// ovunque, e-commerce incluso).
export const ZONE_COOKIE = "omnia_zone";

// Header di richiesta (non risposta) che src/proxy.ts imposta SEMPRE con
// la zona appena risolta, prima che la pagina/route venga renderizzata:
// a differenza del cookie sopra (che riflette la richiesta PRECEDENTE,
// perché un Set-Cookie si applica solo alle richieste successive), un
// Server Component nella stessa richiesta — es. src/app/robots.ts,
// sitemap.ts — può leggere la zona corretta e corrente via
// headers().get(ZONE_HEADER), senza il ritardo di un giro del cookie.
export const ZONE_HEADER = "x-omnia-zone";

// Header gemello di ZONE_HEADER: "1" solo se l'host è uno dei tre
// previsti (o, in sviluppo, se è attivo un override esplicito — un dev
// che sceglie deliberatamente una zona la sta simulando, va trattata
// come riconosciuta). Un host sconosciuto risolve comunque zona
// "ecommerce" per il ROUTING (fallback sicuro, non deve rompere nulla),
// ma qui risulta "0": src/app/robots.ts lo usa per non indicizzare un
// dominio tecnico *.vercel.app solo perché instrada come l'e-commerce.
export const ZONE_RECOGNIZED_HEADER = "x-omnia-host-recognized";

// Percorsi interni raggiunti DA FUORI (es. https://omnia-ai.it/site-omnia-ai/piani): sono cartelle reali di app/, quindi rispondevano 200 con la
// stessa pagina dell'URL pubblico (/piani) — un duplicato visibile ai motori di ricerca (audit SEO del 30/11/2026, T2). Restituisce il percorso
// pubblico verso cui fare un 308, oppure null quando la richiesta va lasciata passare così com'è.
//
// Il proxy vede solo le richieste che arrivano dall'esterno: le riscritture che fa lui stesso (/piani → /site-omnia-ai/piani) non lo
// rieseguono, quindi questo redirect non può creare cicli (il 308 porta a /piani, che viene riscritto internamente e non torna qui).
//
// Restano fuori, e quindi rispondono come oggi:
//   - i file generati da Next con il prefisso nel proprio URL (opengraph-image, twitter-image, icon, apple-icon, manifest, sitemap, robots):
//     l'HTML li dichiara proprio con il prefisso (og:image, apple-touch-icon) e un redirect li romperebbe;
//   - ogni percorso il cui ultimo segmento ha un'estensione (logo.png, favicon.ico, screen-*.webp: file di public/site-…);
//   - le API (/site-omnia-ai/api/…): webhook e chiamate di servizio non devono mai ricevere un redirect;
//   - i metodi diversi da GET e HEAD (azioni del server, webhook, moduli).
const FILE_GENERATI_CON_PREFISSO = /^(opengraph-image|twitter-image|apple-icon|icon|manifest|sitemap|robots)(?:[-.].*)?$/;

export function percorsoPubblicoDaInterno(zone: Zone, pathname: string, method: string): string | null {
  if (zone === "ecommerce") return null; // sull'e-commerce i prefissi delle altre zone rispondono già 404 (src/proxy.ts)
  if (method !== "GET" && method !== "HEAD") return null;
  const prefisso = ZONE_PREFIX[zone];
  if (pathname !== prefisso && !pathname.startsWith(`${prefisso}/`)) return null;

  const resto = pathname.slice(prefisso.length); // "" oppure "/piani", "/documenti-legali/…"
  const segmenti = resto.split("/").filter(Boolean);
  const primo = segmenti[0] ?? "";
  const ultimo = segmenti[segmenti.length - 1] ?? "";
  if (primo === "api") return null;
  if (FILE_GENERATI_CON_PREFISSO.test(primo)) return null;
  if (/\.[a-z0-9]{1,8}$/i.test(ultimo)) return null;

  return resto === "" ? "/" : resto;
}

export function isZone(value: string | null | undefined): value is Zone {
  return value === "ecommerce" || value === "omnia-ai" || value === "console";
}

export function zoneFromHost(host: string | null | undefined): Zone {
  return ZONE_HOSTS[normalizeHost(host)] ?? "ecommerce";
}

export function isRecognizedHost(host: string | null | undefined): boolean {
  const normalized = normalizeHost(host);
  return normalized === ECOMMERCE_HOST || normalized in ZONE_HOSTS;
}

function normalizeHost(host: string | null | undefined): string {
  return host?.split(":")[0]?.toLowerCase() ?? "";
}
