// EDITORIAL FACTORY (report 85, L4; segnalazione del report 83 §3.8): ogni collegamento interno «/…» di un contenuto del CMS deve
// portare a una pagina che ESISTE (Master Registry, rotte fisse del sito, indici del CMS, altri contenuti del CMS). Modulo puro.
// Due livelli:
//  * controlli() del workflow (approvazione, pubblicazione): la destinazione deve esistere nel registro o nel CMS (anche in bozza);
//  * pubblicazione multipla del lotto: la destinazione deve essere ONLINE o pubblicata nello stesso gruppo (niente link a bozze).
import { REGISTRO } from "@/lib/seo/registro";
import { TIPI_CMS, type DatiVersione } from "./tipi";

/** Rotte applicative pubbliche di omnia-ai.it (le stesse di OMNIA_AI_ROUTES in src/app/sitemap.ts; la batteria verifica che coincidano). */
export const ROTTE_FISSE = ["/", "/come-funziona", "/ricerca-gare", "/piani", "/demo", "/contatti", "/newsletter", "/privacy", "/riservatezza", "/cookie-policy", "/condizioni-abbonamento"] as const;

/** Toglie ancora e parametri: «/guide/dgue#sezione» → «/guide/dgue». */
export const percorsoBase = (p: string): string => {
  const x = p.split("#")[0].split("?")[0];
  return x.length > 1 ? x.replace(/\/+$/, "") : x;
};

/** Tutti i percorsi interni citati: testo [testo](/percorso), blocchi «collegamenti», collegamenti scelti a mano. */
export function percorsiInterni(d: Pick<DatiVersione, "contenuto" | "collegamenti">): string[] {
  const out = new Set<string>();
  const testo = JSON.stringify(d.contenuto ?? {});
  for (const m of testo.matchAll(/\]\((\/[^)\s"\\]*)\)/g)) out.add(percorsoBase(m[1]));
  for (const b of (d.contenuto?.blocchi ?? []) as { tipo: string; voci?: { rif?: string }[] }[]) {
    if (b.tipo === "collegamenti") for (const v of b.voci ?? []) if (typeof v.rif === "string" && v.rif.startsWith("/")) out.add(percorsoBase(v.rif));
  }
  for (const r of d.collegamenti ?? []) if (r.startsWith("/")) out.add(percorsoBase(r));
  return [...out].filter((p) => p.length > 0);
}

/** Destinazioni ammesse: registro, rotte fisse, indici delle tipologie del CMS e sotto-archivi per categoria, URL dei contenuti dati. */
export function percorsiEsistenti(urlCms: Iterable<string>): Set<string> {
  const s = new Set<string>([...ROTTE_FISSE, ...REGISTRO.map((r) => r.url)]);
  for (const t of Object.values(TIPI_CMS)) s.add(t.prefisso.replace(/\/$/, ""));
  for (const u of urlCms) s.add(percorsoBase(u));
  return s;
}

const SOTTOARCHIVIO = /^\/(guide|magazine)\/categoria\/[a-z0-9-]+$/;

/** Percorsi citati che NON esistono tra quelli ammessi. */
export function percorsiInesistenti(d: Pick<DatiVersione, "contenuto" | "collegamenti">, esistenti: Set<string>): string[] {
  return percorsiInterni(d).filter((p) => !esistenti.has(p) && !SOTTOARCHIVIO.test(p));
}

/**
 * Pubblicazione (singola, multipla o programmata): i collegamenti devono portare a pagine ONLINE. «online» = URL del CMS pubblicati e
 * non archiviati, più quelli pubblicati nello STESSO gruppo. Un collegamento a una bozza blocca la pubblicazione di quella pagina.
 */
export function collegamentiNonOnline(d: Pick<DatiVersione, "contenuto" | "collegamenti">, online: Iterable<string>): string[] {
  const s = percorsiEsistenti(online);
  for (const r of REGISTRO) if (r.stato !== "pubblicata") s.delete(r.url); // pagine del registro ancora in revisione: non sono online
  return percorsiInesistenti(d, s);
}
