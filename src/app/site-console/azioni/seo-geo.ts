"use server";

// Azioni del server della sezione SEO & GEO (FASE 08: Google; dalla FASE 08 BIS il CMS è in seo-cms.ts e le keyword in seo-keyword.ts). OGNI azione verifica per prima cosa l'amministratore (richiediAdminAzione): il
// pulsante nascosto non basta, un'azione si può chiamare a prescindere dalla pagina. Nessuna azione pubblica sul sito, invia sitemap,
// chiama modelli AI o scrive su database reali: le scritture vanno solo negli archivi LOCALI di collaudo (CMS e coda delle keyword).
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { statoGa4, statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { contestoGoogle } from "@/lib/seo-console/google/contesto";
import { elencoSitemap, intervalloRapido, ispezionaUrl, periodoPrecedente, searchAnalytics } from "@/lib/seo-console/google/search-console";
import { report } from "@/lib/seo-console/google/ga4";

export type EsitoAzione = { ok: boolean; messaggio: string };
const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const GIORNI = [7, 28, 90, 180, 365] as const;

// ───── Google: aggiornamento manuale (mai automatico) ─────

export async function aggiornaSearchConsole(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const c = statoSearchConsole(process.env);
  if (c.stato !== "configurata") return { ok: false, messaggio: "Search Console non configurata." };
  const giorni = GIORNI.find((g) => String(g) === form.get("periodo")) ?? 28;
  const intervallo = intervalloRapido(giorni, new Date());
  const g = await contestoGoogle(c);
  // periodo corrente (5 dimensioni) + periodo precedente per il confronto: sequenziali, per non superare i limiti al minuto
  const esiti = [];
  for (const d of ["query", "page", "date", "device", "country"] as const) esiti.push(await searchAnalytics(g, intervallo, [d], { forza: true }));
  esiti.push(await searchAnalytics(g, periodoPrecedente(intervallo), ["date"], { forza: true }));
  revalidatePath("/seo-geo/search-console");
  const errore = esiti.find((e) => !e.ok);
  return errore && !errore.ok ? { ok: false, messaggio: errore.errore } : { ok: true, messaggio: "Dati di Search Console aggiornati." };
}

export async function ispezionaUrlAzione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const c = statoSearchConsole(process.env);
  if (c.stato !== "configurata") return { ok: false, messaggio: "Search Console non configurata." };
  const url = String(form.get("url") ?? "");
  // solo URL del sito: niente ispezioni di indirizzi arbitrari
  if (!/^https:\/\/omnia-ai\.it\/[a-z0-9\-/]*$/.test(url)) return { ok: false, messaggio: "URL non ammesso." };
  const e = await ispezionaUrl(await contestoGoogle(c), url);
  revalidatePath("/seo-geo/indicizzazione");
  return e.ok ? { ok: true, messaggio: `Ispezione registrata: ${e.dati.statoCopertura ?? "stato non restituito"}.` } : { ok: false, messaggio: e.errore };
}

export async function aggiornaSitemapGsc(): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const c = statoSearchConsole(process.env);
  if (c.stato !== "configurata") return { ok: false, messaggio: "Search Console non configurata." };
  const e = await elencoSitemap(await contestoGoogle(c), { forza: true });
  revalidatePath("/seo-geo/indicizzazione");
  return e.ok ? { ok: true, messaggio: "Stato delle sitemap letto." } : { ok: false, messaggio: e.errore };
}

export async function aggiornaGa4(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const c = statoGa4(process.env);
  if (c.stato !== "configurata") return { ok: false, messaggio: "GA4 non configurato." };
  const giorni = GIORNI.find((g) => String(g) === form.get("periodo")) ?? 28;
  const intervallo = intervalloRapido(giorni, new Date());
  const g = await contestoGoogle(c);
  const esiti = [];
  for (const o of [{}, { soloOrganico: true }, { soloOrganico: true, dimensioni: ["landingPagePlusQueryString"] }, { dimensioni: ["sessionDefaultChannelGroup"] }]) esiti.push(await report(g, intervallo, { ...o, forza: true }));
  revalidatePath("/seo-geo/analytics");
  const errore = esiti.find((e) => !e.ok);
  return errore && !errore.ok ? { ok: false, messaggio: errore.errore } : { ok: true, messaggio: "Dati di GA4 aggiornati." };
}
