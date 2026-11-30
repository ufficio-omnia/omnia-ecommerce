import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { BASE_URL, OMNIA_AI_BASE_URL, ZONE_HEADER, ZONE_RECOGNIZED_HEADER, isZone } from "@/lib/zone";
import { regoleRobotsOmniaAi } from "@/lib/robots-omnia-ai";

export default async function robots(): Promise<MetadataRoute.Robots> {
  // src/proxy.ts risolve già la zona (hostname reale in produzione,
  // override di sviluppo in locale) e la inoltra su questi header per la
  // richiesta CORRENTE — niente da ricalcolare qui.
  const hdrs = await headers();
  const zoneHeader = hdrs.get(ZONE_HEADER);
  const zone = isZone(zoneHeader) ? zoneHeader : "ecommerce";
  const recognized = hdrs.get(ZONE_RECOGNIZED_HEADER) === "1";

  // "ecommerce" copre sia il vero app.omniaitalia.com SIA un host
  // sconosciuto (dominio tecnico *.vercel.app incluso), che il ROUTING
  // fa comunque funzionare come l'e-commerce per non rompere nulla — ma
  // qui, per l'indicizzazione, solo l'host RICONOSCIUTO può avere
  // "allow": altrimenti si indicizzerebbe lo stesso sito su due
  // indirizzi (contenuto duplicato).
  if (zone === "ecommerce" && recognized) {
    return {
      rules: { userAgent: "*", allow: "/" },
      sitemap: `${BASE_URL}/sitemap.xml`,
    };
  }

  if (zone === "omnia-ai") {
    // Nessun riferimento all'e-commerce: sitemap propria, sul dominio
    // canonico di omnia-ai.it.
    //
    // Bloccati: area riservata, /api e /auth (callback Supabase) e
    // /attiva-account, i cui link portano un token nella query: nessun
    // crawler deve chiederla (ha comunque anche il meta noindex).
    //
    // NON bloccati di proposito: /login, /registrati, /abbonati/*,
    // /imposta-password e /abbonamento-attivato. Sono pagine di servizio
    // senza contenuti riservati, con il meta noindex: Google deve poter
    // scaricare la pagina per leggerlo — un Disallow lo renderebbe
    // inefficace, e un URL bloccato ma linkato (/registrati da /login,
    // /abbonati/* da /piani) può finire indicizzato lo stesso, senza testo
    // («Indicizzata, ma bloccata da robots.txt»). Audit SEO 30/11/2026, T4.
    //
    // Crawler AI (policy del 30/11/2026, src/lib/robots-omnia-ai.ts): ricerca e consultazione ammesse, solo i crawler esclusivamente di
    // addestramento esclusi. Riguarda solo omnia-ai.it.
    return {
      rules: regoleRobotsOmniaAi(),
      sitemap: `${OMNIA_AI_BASE_URL}/sitemap.xml`,
    };
  }

  // Zona "console" e qualunque host non riconosciuto: mai indicizzabili
  // di default. Il default dev'essere restrittivo qui, a differenza del
  // ROUTING.
  return { rules: { userAgent: "*", disallow: "/" } };
}
