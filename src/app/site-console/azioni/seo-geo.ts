"use server";

// Azioni del server della sezione SEO & GEO (FASE 08: Google; dalla FASE 08 BIS il CMS è in seo-cms.ts e le keyword in seo-keyword.ts). OGNI azione verifica per prima cosa l'amministratore (richiediAdminAzione): il
// pulsante nascosto non basta, un'azione si può chiamare a prescindere dalla pagina. Nessuna azione pubblica sul sito, invia sitemap,
// chiama modelli AI o scrive su database reali: le scritture vanno solo negli archivi LOCALI di collaudo (CMS e coda delle keyword).
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { statoGa4, statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { contestoGoogle } from "@/lib/seo-console/google/contesto";
import { chiaveIspezione, elencoSitemap, intervalloRapido, ispezionaUrl, periodoPrecedente, searchAnalytics } from "@/lib/seo-console/google/search-console";
import { classificaIspezione, ETICHETTE_STATO_INDICE, statoDaVerdetto, type StatoIndice } from "@/lib/seo-console/google/stato-indice";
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
  if (!URL_ISPEZIONABILE.test(url)) return { ok: false, messaggio: "URL non ammesso." };
  // clic esplicito su «Ispeziona»: si chiede sempre a Google (forza), il risultato in cache non basta
  const e = await ispezionaUrl(await contestoGoogle(c), url, { forza: true });
  revalidatePath("/seo-geo/indicizzazione");
  if (!e.ok) return { ok: false, messaggio: `Errore di ispezione: ${e.errore}` };
  // il successo della CHIAMATA non è il successo dell'indicizzazione: si riporta il verdetto di Google
  const stato = statoDaVerdetto(e.dati.verdetto);
  return { ok: true, messaggio: `Ispezione eseguita: ${ETICHETTE_STATO_INDICE[stato]}${e.dati.statoCopertura ? ` («${e.dati.statoCopertura}»)` : ""}.` };
}

// solo URL del sito: niente ispezioni di indirizzi arbitrari
const URL_ISPEZIONABILE = /^https:\/\/omnia-ai\.it\/[a-z0-9\-/]*$/;

export type EsitoIspezioneLotto = { ok: boolean; url: string; stato: StatoIndice | null; etichetta: string; messaggio: string; daCache: boolean; quotaEsaurita: boolean };

/**
 * Ispezione MULTIPLA (FASE 09, M1): UN URL per chiamata, guidata dalla pagina (avanzamento reale, annullamento, ripresa). Lato server:
 * amministratore, URL del sito, deduplicazione della cache (un URL ispezionato nelle ultime 24 ore non consuma quota salvo `forza`),
 * tetto interno giornaliero. Nessuna Indexing API, nessuna richiesta di indicizzazione.
 */
export async function ispezionaUrlLotto(url: string, forza: boolean): Promise<EsitoIspezioneLotto> {
  const admin = await richiediAdminAzione();
  const vuoto = { url, stato: null, etichetta: "", daCache: false, quotaEsaurita: false };
  if (!admin) return { ...vuoto, ok: false, messaggio: "Non autorizzato." };
  const c = statoSearchConsole(process.env);
  if (c.stato !== "configurata") return { ...vuoto, ok: false, messaggio: "Search Console non configurata." };
  if (typeof url !== "string" || !URL_ISPEZIONABILE.test(url)) return { ...vuoto, ok: false, messaggio: "URL non ammesso." };
  const g = await contestoGoogle(c);
  const e = await ispezionaUrl(g, url, { forza: forza === true });
  if (!e.ok) return { ...vuoto, ok: false, stato: "errore", etichetta: "Errore di ispezione", messaggio: e.errore, quotaEsaurita: /Tetto interno|429/.test(e.errore) };
  const stati = await g.client.statiMolti([chiaveIspezione(c.proprieta, url)]);
  const k = classificaIspezione(stati.get(chiaveIspezione(c.proprieta, url)) ?? null);
  return { ok: true, url, stato: k.stato, etichetta: k.etichetta, messaggio: k.copertura ?? k.etichetta, daCache: e.daCache, quotaEsaurita: false };
}

/** Fine di un lotto: aggiorna la pagina una volta sola (non a ogni URL). */
export async function chiudiLottoIspezioni(): Promise<void> {
  if (!(await richiediAdminAzione())) return;
  revalidatePath("/seo-geo/indicizzazione");
}

export async function aggiornaSitemapGsc(...parametriDelModulo: [(EsitoAzione | null)?, FormData?]): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  void parametriDelModulo; // firma dei moduli della console: lo stato precedente e i campi non servono
  const c = statoSearchConsole(process.env);
  if (c.stato !== "configurata") return { ok: false, messaggio: "Search Console non configurata." };
  const e = await elencoSitemap(await contestoGoogle(c), { forza: true });
  revalidatePath("/seo-geo/indicizzazione");
  if (!e.ok) return { ok: false, messaggio: e.errore };
  const n = e.dati.sitemap?.length ?? 0;
  return { ok: true, messaggio: n ? `Stato delle sitemap letto: ${n} sitemap note a Search Console.` : "Search Console non ha sitemap inviate per questa proprietà (risposta vuota)." };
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
