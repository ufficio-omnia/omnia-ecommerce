"use server";

// Azioni del server della sezione SEO & GEO (FASE 08). OGNI azione verifica per prima cosa l'amministratore (richiediAdminAzione): il
// pulsante nascosto non basta, un'azione si può chiamare a prescindere dalla pagina. Nessuna azione pubblica sul sito, invia sitemap,
// chiama modelli AI o scrive su database reali: le scritture vanno solo negli archivi LOCALI di collaudo (CMS e coda delle keyword).
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { statoGa4, statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { contestoGoogle } from "@/lib/seo-console/google/contesto";
import { elencoSitemap, intervalloRapido, ispezionaUrl, periodoPrecedente, searchAnalytics } from "@/lib/seo-console/google/search-console";
import { report } from "@/lib/seo-console/google/ga4";
import { anteprimaImportazione, cartellaArchivio, decidi, leggiManifest, LIMITE_BYTE, mettiInAttesa, type Anteprima } from "@/lib/seo-console/keyword";
import { ArchivioFile, cartellaCms } from "@/lib/seo-console/cms/archivio";
import { controllaContenuto } from "@/lib/seo-console/cms/sanitizza";
import { REGISTRO } from "@/lib/seo/registro";
import type { Attore, ContenutoCms, StatoCms } from "@/lib/seo-console/cms/tipi";
import { STATI_CMS } from "@/lib/seo-console/cms/tipi";
import type { ContenutoPagina } from "@/lib/seo/registro-tipi";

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

// ───── CMS (archivio LOCALE di collaudo) ─────

function archivio(): ArchivioFile | null {
  const c = cartellaCms(process.env);
  return c ? new ArchivioFile(c) : null;
}

const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });

export async function creaContenuto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione & { id?: string }> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const arch = archivio();
  if (!arch) return { ok: false, messaggio: "Archivio del CMS non configurato (solo locale in questa fase)." };
  const s = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const url = s("url");
  if (!/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(url)) return { ok: false, messaggio: "URL non valido." };
  if (REGISTRO.some((x) => x.url === url) || arch.elenca().some((x) => x.url === url)) return { ok: false, messaggio: "URL già esistente: un URL ha una sola fonte di verità." };
  const tipo = s("tipo") as ContenutoCms["tipo"];
  if (!["guida", "glossario", "settore", "strumento", "soluzione"].includes(tipo)) return { ok: false, messaggio: "Tipo non ammesso." };
  const c = arch.crea(
    {
      url,
      tipo,
      cluster: s("cluster", 60) || "vari",
      keywordPrincipale: s("keyword", 120),
      keywordSecondarie: [],
      intento: "informativo",
      title: s("title", 120),
      description: s("description", 300),
      h1: s("h1", 160),
      canonical: url,
      priorita: (["P1", "P2", "P3"].includes(s("priorita")) ? s("priorita") : "P2") as ContenutoCms["priorita"],
      collegamenti: [],
      fonti: [],
      contenuto: { occhiello: "", sottotitolo: "", blocchi: [{ tipo: "cta", titolo: "Scopri OMNIA AI", testo: "La piattaforma per l'ufficio gare.", azioni: ["demo"] }] },
      dataPrevista: /^\d{4}-\d{2}-\d{2}$/.test(s("data")) ? s("data") : undefined,
      collaudo: true,
    },
    attoreDa(admin),
    new Date(),
  );
  revalidatePath("/seo-geo/contenuti");
  return { ok: true, messaggio: "Contenuto creato (pianificato).", id: c.id };
}

export async function salvaContenuto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const arch = archivio();
  if (!arch) return { ok: false, messaggio: "Archivio del CMS non configurato." };
  const id = String(form.get("id") ?? "");
  let contenuto: ContenutoPagina;
  try {
    const grezzo = String(form.get("contenuto") ?? "");
    if (grezzo.length > 200_000) return { ok: false, messaggio: "Contenuto troppo grande." };
    contenuto = JSON.parse(grezzo) as ContenutoPagina;
  } catch {
    return { ok: false, messaggio: "Il contenuto non è un JSON valido." };
  }
  // forma sbagliata, markup e codice non entrano nemmeno nelle bozze
  const problemi = controllaContenuto(contenuto, new Set(REGISTRO.map((x) => x.id))).filter((p) => /struttura non valida|markup|collegamento non ammesso|non ammesso nell'editor/.test(p.messaggio));
  if (problemi.length) return { ok: false, messaggio: `Contenuto rifiutato: ${problemi.slice(0, 3).map((p) => `${p.percorso} – ${p.messaggio}`).join("; ")}` };
  const s = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const e = arch.salva(id, { contenuto, title: s("title", 120), description: s("description", 300), h1: s("h1", 160), keywordPrincipale: s("keyword", 120) }, attoreDa(admin), new Date());
  revalidatePath(`/seo-geo/contenuti/${id}`);
  return e.ok ? { ok: true, messaggio: `Salvato (versione ${e.contenuto?.versione}).` } : { ok: false, messaggio: e.motivo };
}

export async function passaStato(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const arch = archivio();
  if (!arch) return { ok: false, messaggio: "Archivio del CMS non configurato." };
  const id = String(form.get("id") ?? "");
  const a = String(form.get("a") ?? "") as StatoCms;
  if (!(STATI_CMS as readonly string[]).includes(a)) return { ok: false, messaggio: "Stato non valido." };
  const e = arch.passa(id, a, attoreDa(admin), String(form.get("conferma") ?? ""), new Date());
  revalidatePath(`/seo-geo/contenuti/${id}`);
  if (!e.ok) return { ok: false, messaggio: `${e.motivo}${"problemi" in e && e.problemi ? ` ${e.problemi.slice(0, 5).map((p) => `${p.percorso}: ${p.messaggio}`).join("; ")}` : ""}` };
  return { ok: true, messaggio: a === "pubblicato" ? "Pubblicato SOLO nell'archivio locale di collaudo: il sito non cambia in questa fase." : `Stato: ${a}.` };
}

export async function ripristinaVersione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const arch = archivio();
  if (!arch) return { ok: false, messaggio: "Archivio del CMS non configurato." };
  const id = String(form.get("id") ?? "");
  const e = arch.ripristina(id, Number(form.get("numero")), attoreDa(admin), new Date());
  revalidatePath(`/seo-geo/contenuti/${id}`);
  return e.ok ? { ok: true, messaggio: "Versione ripristinata come nuova bozza." } : { ok: false, messaggio: e.motivo };
}
