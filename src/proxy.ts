import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import {
  CONSOLE_PERCORSI_CONDIVISI,
  DEV_ZONE_COOKIE,
  RESERVED_PREFIXES,
  ZONE_COOKIE,
  ZONE_HEADER,
  ZONE_PREFIX,
  ZONE_RECOGNIZED_HEADER,
  ZONE_REWRITE_EXEMPT_PATHS,
  isRecognizedHost,
  isZone,
  percorsoPubblicoDaInterno,
  zoneFromHost,
  type Zone,
} from "@/lib/zone";

const IS_DEV = process.env.NODE_ENV !== "production";

// Path garantito senza corrispondenza (prefisso "_" = cartella privata,
// esclusa dal routing di Next per convenzione): usato per forzare un 404
// reale (non un redirect) quando l'e-commerce riceve una richiesta per
// uno dei prefissi interni riservati alle altre zone.
const ZONE_GUARD_NOT_FOUND_PATH = "/__omnia-zone-guard-404__";

// "recognized" distingue l'host REALE (o, in sviluppo, un override
// scelto di proposito) da un host sconosciuto che ricade comunque sulla
// zona "ecommerce" per il ROUTING — usato solo da robots.ts, che deve
// trattarli diversamente (vedi ZONE_RECOGNIZED_HEADER in src/lib/zone.ts).
function resolveZone(request: NextRequest): { zone: Zone; recognized: boolean } {
  if (IS_DEV) {
    const override = request.nextUrl.searchParams.get("__zone");
    if (override === "reset") return { zone: "ecommerce", recognized: false };
    if (isZone(override)) return { zone: override, recognized: true };

    const cookieOverride = request.cookies.get(DEV_ZONE_COOKIE)?.value;
    if (isZone(cookieOverride)) return { zone: cookieOverride, recognized: true };
  }

  const host = request.headers.get("host");
  return { zone: zoneFromHost(host), recognized: isRecognizedHost(host) };
}

export async function proxy(request: NextRequest) {
  const { zone, recognized } = resolveZone(request);

  // Un percorso interno (/site-omnia-ai/piani) chiesto da fuori: 308 verso l'URL pubblico (/piani), prima di ogni altra logica — niente
  // pagine duplicate per i motori di ricerca. File generati, asset, API e metodi diversi da GET/HEAD passano invariati: vedi
  // percorsoPubblicoDaInterno in src/lib/zone.ts.
  const percorsoPubblico = percorsoPubblicoDaInterno(zone, request.nextUrl.pathname, request.method);
  if (percorsoPubblico !== null) {
    const destinazione = request.nextUrl.clone();
    destinazione.pathname = percorsoPubblico;
    return NextResponse.redirect(destinazione, 308);
  }

  // Inoltrati alla richiesta upstream (non alla risposta): permettono a
  // un Server Component come src/app/robots.ts di conoscere la zona già
  // risolta PER QUESTA richiesta, senza il ritardo di un giro del cookie
  // ZONE_COOKIE (che riflette solo la richiesta precedente).
  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.set(ZONE_HEADER, zone);
  forwardedHeaders.set(ZONE_RECOGNIZED_HEADER, recognized ? "1" : "0");
  const requestInit = { headers: forwardedHeaders };

  const sessionResponse = await updateSession(request, zone);

  // Un redirect (es. verso /login) vince sempre: mai sovrapporre un
  // rewrite di zona sopra un redirect.
  if (sessionResponse.headers.has("location")) {
    return sessionResponse;
  }

  // robots.txt/sitemap.xml (path canonico per i crawler) e /auth/callback
  // (route reale unica, non duplicata per zona) devono restare
  // raggiungibili senza prefisso — vedi il commento su
  // ZONE_REWRITE_EXEMPT_PATHS in src/lib/zone.ts.
  const isZoneRewriteExempt = ZONE_REWRITE_EXEMPT_PATHS.includes(request.nextUrl.pathname);

  let response: NextResponse;

  if (zone === "console" && isZoneRewriteExempt && !CONSOLE_PERCORSI_CONDIVISI.includes(request.nextUrl.pathname)) {
    // /auth/callback e il webhook Stripe sono route reali condivise, non
    // riscritte: senza questa guardia esisterebbero anche sul dominio della
    // console, che deve esporre solo le proprie pagine.
    response = NextResponse.rewrite(new URL(ZONE_GUARD_NOT_FOUND_PATH, request.url), { request: requestInit });
  } else if (
    !isZoneRewriteExempt &&
    zone === "ecommerce" &&
    RESERVED_PREFIXES.some((prefix) => request.nextUrl.pathname.startsWith(prefix))
  ) {
    // I prefissi interni (/site-omnia-ai, /site-console) sono cartelle
    // reali: senza questa guardia sarebbero raggiungibili digitandoli a
    // mano da app.omniaitalia.com.
    response = NextResponse.rewrite(new URL(ZONE_GUARD_NOT_FOUND_PATH, request.url), { request: requestInit });
  } else if (
    !isZoneRewriteExempt &&
    zone !== "ecommerce" &&
    !request.nextUrl.pathname.startsWith(ZONE_PREFIX[zone])
  ) {
    // Riscrive SOLO se il path non ha già il prefisso di zona — un file
    // generato sotto quel prefisso (es. apple-icon di next/og) porta il
    // prefisso già nel proprio URL reale, prefissarlo di nuovo darebbe
    // /site-omnia-ai/site-omnia-ai/... e un 404 (bug osservato in pratica).
    const zoneUrl = new URL(
      `${ZONE_PREFIX[zone]}${request.nextUrl.pathname}${request.nextUrl.search}`,
      request.url,
    );
    response = NextResponse.rewrite(zoneUrl, { request: requestInit });
  } else {
    // Nessun rewrite di percorso necessario, ma la richiesta upstream
    // porta comunque l'header di zona (vedi sopra) — per questo si
    // ricostruisce comunque la response invece di riusare sessionResponse
    // così com'è.
    response = NextResponse.next({ request: requestInit });
  }

  // response è sempre un oggetto NextResponse nuovo (serve comunque per
  // portare l'header di zona sulla richiesta upstream, vedi sopra): i
  // cookie di sessione impostati da updateSession vivono sull'oggetto
  // precedente e non si ereditano automaticamente, vanno ricopiati
  // esplicitamente (con l'overload a oggetto intero, non set(name,
  // value), per non perdere httpOnly/secure/sameSite/maxAge).
  for (const cookie of sessionResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }

  if (IS_DEV) {
    const override = request.nextUrl.searchParams.get("__zone");
    if (override === "reset") {
      response.cookies.delete(DEV_ZONE_COOKIE);
    } else if (isZone(override)) {
      response.cookies.set(DEV_ZONE_COOKIE, override, { path: "/" });
    }
  }

  // Il cookie di zona si scrive solo quando manca o cambia valore. Riscriverlo identico a OGNI risposta (com'era prima)
  // faceva sì che ogni azione del server risultasse «con cookie modificati»: Next allora ridisegnava tutta la pagina
  // corrente e svuotava la memoria di navigazione del browser, che a sua volta ricaricava tutti i link visibili.
  // Il valore resta lo stesso di prima per ogni richiesta (è il cookie che il browser ha già).
  if (request.cookies.get(ZONE_COOKIE)?.value !== zone) {
    response.cookies.set(ZONE_COOKIE, zone, { path: "/" });
  }

  // Host non riconosciuto (domini tecnici *.vercel.app, anteprime, staging): oltre al «Disallow: /» di robots.txt, che da solo non toglie
  // dall'indice un URL già noto, ogni pagina dichiara noindex nell'intestazione. Solo in produzione: in sviluppo localhost non è
  // «riconosciuto» ma non è esposto. I tre domini veri (omnia-ai.it, app.omniaitalia.com, console) non cambiano: la console ha già il suo
  // X-Robots-Tag da next.config.ts.
  // Si decide sull'HOST VERO della richiesta e su NODE_ENV, non su `recognized` né su IS_DEV: un'anteprima che sceglie la zona con
  // ?__zone (le anteprime di staging lo permettono sul loro ramo) risulta «riconosciuta» per il routing, ma resta un dominio tecnico.
  // Questo NON è una protezione d'accesso: impedisce l'indicizzazione, non la lettura (per quella servono autenticazione e la Deployment
  // Protection di Vercel).
  if (process.env.NODE_ENV === "production" && !isRecognizedHost(request.headers.get("host"))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?|ttf|otf|eot)$).*)",
  ],
};
