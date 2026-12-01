// Lavoro DOPO la transazione di pubblicazione, ripubblicazione o archiviazione (FASE 08 BIS). Solo server, solo da azioni della console.
//
// 1. cache: updateTag dei tag del CMS (pagina, indice: HUB, correlati, sitemap). updateTag scade SUBITO (niente stale-while-revalidate:
//    per un ritiro il contenuto non deve restare visibile); le pagine e la sitemap si rigenerano alla richiesta successiva;
// 2. verifica REALE dell'URL pubblico: la pagina deve rispondere 200 con il marcatore della versione pubblicata (o 404/308 se archiviata)
//    e la sitemap deve contenerla (o non contenerla più);
// 3. esito scritto nella riga di pubblicazione: se qualcosa non torna resta «da completare» e si può ritentare dalla console.
// Nessuna pubblicazione si dichiara riuscita senza la verifica dell'URL.
import http from "node:http";
import { updateTag } from "next/cache";
import { TAG_CMS, tagUrlCms } from "@/lib/seo/cms-pubblico";
import type { ArchivioCms } from "./archivio";
import type { Attore, Pubblicazione } from "./tipi";

type Ambiente = Record<string, string | undefined>;

/** Dove si verifica: il dominio pubblico in produzione; in locale il server di sviluppo con l'host del sito (SEO_VERIFICA_BASE). */
export function baseVerifica(env: Ambiente = process.env): { base: string; host: string } {
  const base = (env.SEO_VERIFICA_BASE ?? "https://omnia-ai.it").replace(/\/$/, "");
  return { base, host: env.SEO_VERIFICA_HOST ?? "omnia-ai.it" };
}

type Risposta = { stato: number; corpo: string; location: string | null };

/** GET senza cache. In locale (http://localhost) con l'host del sito e la zona di sviluppo; altrimenti fetch normale. */
export async function scarica(url: string, env: Ambiente = process.env): Promise<Risposta> {
  const { host } = baseVerifica(env);
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) {
    return new Promise((ok, ko) => {
      const r = http.request(url, { method: "GET", headers: { Host: host, Cookie: "__omnia_dev_zone=omnia-ai", "Cache-Control": "no-cache" }, timeout: 20_000 }, (res) => {
        let corpo = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (corpo += c));
        res.on("end", () => ok({ stato: res.statusCode ?? 0, corpo, location: (res.headers.location as string | undefined) ?? null }));
      });
      r.on("timeout", () => r.destroy(new Error("timeout")));
      r.on("error", ko);
      r.end();
    });
  }
  const r = await fetch(url, { redirect: "manual", cache: "no-store", headers: { "Cache-Control": "no-cache" } });
  return { stato: r.status, corpo: r.status === 200 ? await r.text() : "", location: r.headers.get("location") };
}

export type EsitoDopo = { cache: Pubblicazione["cache"]; verifica: Pubblicazione["verifica"]; dettaglio: string };

/** Controllo dell'URL e della sitemap (puro rispetto alle risposte: usato anche nei collaudi). */
export function valuta(op: Pubblicazione["operazione"], marcatore: string, pagina: Risposta, sitemap: Risposta | null, url: string, redirectAtteso: string | null, attesaInSitemap: boolean): { ok: boolean; dettaglio: string } {
  const inSitemap = sitemap ? sitemap.corpo.includes(`${url}</loc>`) : null;
  const sitemapOk = inSitemap === attesaInSitemap;
  const testoSitemap = `sitemap ${inSitemap === null ? "non letta" : inSitemap ? "la contiene" : "non la contiene"}${sitemapOk ? "" : attesaInSitemap ? " (ATTESA)" : " (NON ATTESA)"}`;
  if (op === "archiviazione") {
    const paginaOk = redirectAtteso ? [301, 307, 308].includes(pagina.stato) && (pagina.location ?? "").endsWith(redirectAtteso) : pagina.stato === 404 || pagina.stato === 410;
    return { ok: paginaOk && sitemapOk, dettaglio: `pagina ${pagina.stato}${pagina.location ? ` → ${pagina.location}` : ""}; ${testoSitemap}` };
  }
  const versioneOk = pagina.stato === 200 && pagina.corpo.includes(`content="${marcatore}"`);
  return { ok: versioneOk && sitemapOk, dettaglio: `pagina ${pagina.stato}${pagina.stato === 200 ? (versioneOk ? ", versione pubblicata servita" : ", versione DIVERSA da quella pubblicata") : ""}; ${testoSitemap}` };
}

export async function completaPubblicazione(
  arch: ArchivioCms,
  p: { id: number; operazione: Pubblicazione["operazione"]; url: string; versione: number | null; contenutoId: string; redirect: string | null; indicizzabile: boolean },
  attore: Attore,
): Promise<EsitoDopo> {
  let cache: Pubblicazione["cache"] = "invalidata";
  let dettaglioCache = "";
  try {
    updateTag(tagUrlCms(p.url));
    updateTag(TAG_CMS);
  } catch (e) {
    cache = "errore";
    dettaglioCache = `cache: ${(e as Error).message.slice(0, 120)}; `;
  }
  let verifica: Pubblicazione["verifica"] = "errore";
  let dettaglio = "";
  try {
    const { base } = baseVerifica();
    const pagina = await scarica(`${base}${p.url}`);
    const sitemap = await scarica(`${base}/sitemap.xml`).catch(() => null);
    // in sitemap solo se online E indicizzabile
    const v = valuta(p.operazione, `${p.contenutoId}:${p.versione}`, pagina, sitemap, p.url, p.redirect, p.operazione !== "archiviazione" && p.indicizzabile);
    verifica = v.ok ? "ok" : "errore";
    dettaglio = v.dettaglio;
  } catch (e) {
    dettaglio = `verifica non eseguita: ${(e as Error).message.slice(0, 120)}`;
  }
  const esito = { cache, verifica, dettaglio: `${dettaglioCache}${dettaglio}` };
  await arch.esitoPubblicazione(p.id, esito.cache, esito.verifica, esito.dettaglio, attore);
  return esito;
}
