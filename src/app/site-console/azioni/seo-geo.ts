"use server";

// Azioni del server della sezione SEO & GEO (FASE 08; il CMS è in seo-cms.ts dalla FASE 08 BIS). OGNI azione verifica per prima cosa l'amministratore (richiediAdminAzione): il
// pulsante nascosto non basta, un'azione si può chiamare a prescindere dalla pagina. Nessuna azione pubblica sul sito, invia sitemap,
// chiama modelli AI o scrive su database reali: le scritture vanno solo negli archivi LOCALI di collaudo (CMS e coda delle keyword).
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { statoGa4, statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { contestoGoogle } from "@/lib/seo-console/google/contesto";
import { elencoSitemap, intervalloRapido, ispezionaUrl, periodoPrecedente, searchAnalytics } from "@/lib/seo-console/google/search-console";
import { report } from "@/lib/seo-console/google/ga4";
import { anteprimaImportazione, cartellaArchivio, decidi, leggiManifest, LIMITE_BYTE, mettiInAttesa, type Anteprima } from "@/lib/seo-console/keyword";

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

// ───── Keyword: importazione con anteprima e approvazione ─────

export type EsitoImportazione = EsitoAzione & { anteprima?: Anteprima };

export async function caricaEsportazione(_: EsitoImportazione | null, form: FormData): Promise<EsitoImportazione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const cartella = cartellaArchivio(process.env);
  if (!cartella) return { ok: false, messaggio: "Archivio delle keyword non configurato." };
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, messaggio: "Nessun file." };
  if (file.size > LIMITE_BYTE) return { ok: false, messaggio: "File troppo grande." };
  const buf = Buffer.from(await file.arrayBuffer());
  // file già importati: quelli del manifest e quelli già in coda
  const a = anteprimaImportazione(file.name, buf, leggiManifest(cartella));
  if (!a.ok || a.giaImportato) return { ok: false, messaggio: a.giaImportato ? "File già importato: nessuna duplicazione." : "File non valido.", anteprima: a };
  const gruppo = String(form.get("gruppo") ?? "").trim().slice(0, 120) || "Gruppo non indicato";
  mettiInAttesa(cartella, file.name, buf, { da: admin.email, gruppoRicerca: gruppo, righe: a.righe ?? 0, adesso: new Date() });
  revalidatePath("/seo-geo/keyword/importa");
  return { ok: true, messaggio: "File in attesa di approvazione: il Master non è stato modificato.", anteprima: a };
}

export async function decidiImportazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const cartella = cartellaArchivio(process.env);
  if (!cartella) return { ok: false, messaggio: "Archivio delle keyword non configurato." };
  const decisione = form.get("decisione") === "approvato" ? "approvato" : "scartato";
  const sha = String(form.get("sha256") ?? "");
  if (!/^[a-f0-9]{64}$/.test(sha)) return { ok: false, messaggio: "File non valido." };
  if (decisione === "approvato" && String(form.get("conferma") ?? "").trim() !== "APPROVO") return { ok: false, messaggio: "Per approvare scrivi «APPROVO»." };
  const oggi = new Date().toISOString().slice(0, 10);
  const v = decidi(cartella, sha, decisione, { da: admin.email, adesso: new Date(), provenienza: "Google Ads – Keyword Planner (caricato dalla console)", acquisitaIl: oggi });
  revalidatePath("/seo-geo/keyword/importa");
  return v ? { ok: true, messaggio: decisione === "approvato" ? "Fonte registrata nel manifest. Il Master si aggiorna solo con la rielaborazione esplicita." : "File scartato." } : { ok: false, messaggio: "Nessun file in attesa con questo identificativo." };
}
