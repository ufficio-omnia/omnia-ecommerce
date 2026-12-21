// Letture delle sezioni Competitor, Rank Tracker, Autorevolezza (FASE 09 M2) con la sessione dell'amministratore (RLS: solo admin).
// Se le tabelle non esistono (proposta 0149 non applicata) restituisce «non disponibile»: le pagine lo dicono, senza dati inventati.
// EDITORIAL FACTORY: dentro l'esecutore dei lotti il client è quello del servizio (esecuzione-servizio.ts); altrove resta la sessione.
import { dbSeo as createClient } from "./esecuzione-servizio";
import type { Concorrente, LivelloAnalisi } from "./concorrenti/modello";
import type { KeywordMonitorata, Rilevazione, RisultatoSerp } from "./rank/modello";
import { CONFIG_RANK_PREDEFINITA, type ConfigRank } from "./rank/fornitori";
import { CONFIG_MOTORE_PREDEFINITA, type ConfigMotore } from "./motore/tipi";

export const MIGRAZIONE_ASSENTE = (code?: string) => code === "42P01" || code === "PGRST205" || code === "PGRST202" || code === "42883";

type RigaConc = { id: string; nome: string; domini: string[]; url_principale: string; priorita: Concorrente["priorita"]; stato: Concorrente["stato"]; origine: Concorrente["origine"]; ecosistema_verificato: boolean; note: string | null; revisione: number; creato_da: string; creato_il: string; aggiornato_il: string | null };
const conc = (r: RigaConc): Concorrente => ({ id: r.id, nome: r.nome, domini: r.domini, urlPrincipale: r.url_principale, priorita: r.priorita, stato: r.stato, origine: r.origine, ecosistemaVerificato: r.ecosistema_verificato, note: r.note, revisione: r.revisione, creatoDa: r.creato_da, creatoIl: r.creato_il, aggiornatoIl: r.aggiornato_il });

export async function leggiConcorrenti(): Promise<{ disponibile: boolean; concorrenti: Concorrente[]; analisiPerConcorrente: Record<string, Record<LivelloAnalisi, number>>; ultimaRilevazione: Record<string, string> }> {
  const db = await createClient();
  const { data, error } = await db.from("seo_concorrenti").select("*").order("priorita").order("nome").limit(200);
  if (error) return { disponibile: false, concorrenti: [], analisiPerConcorrente: {}, ultimaRilevazione: {} };
  const { data: an } = await db.from("seo_concorrenti_analisi").select("concorrente_id, livello").eq("attiva", true).limit(5000);
  const { data: ril } = await db.from("seo_concorrenti_rilevazioni").select("concorrente_id, rilevato_il").order("rilevato_il", { ascending: false }).limit(500);
  const analisiPerConcorrente: Record<string, Record<LivelloAnalisi, number>> = {};
  for (const a of (an ?? []) as { concorrente_id: string; livello: LivelloAnalisi }[]) {
    const x = (analisiPerConcorrente[a.concorrente_id] ??= { osservato: 0, dichiarato: 0, non_disponibile: 0 });
    x[a.livello]++;
  }
  const ultimaRilevazione: Record<string, string> = {};
  for (const r of (ril ?? []) as { concorrente_id: string; rilevato_il: string }[]) ultimaRilevazione[r.concorrente_id] ??= r.rilevato_il;
  return { disponibile: true, concorrenti: ((data ?? []) as RigaConc[]).map(conc), analisiPerConcorrente, ultimaRilevazione };
}

export async function leggiConcorrente(id: string) {
  const db = await createClient();
  const { data, error } = await db.from("seo_concorrenti").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  const { data: an } = await db.from("seo_concorrenti_analisi").select("id, area, livello, testo, fonte_url, metodo, rilevato_il, attiva, importato_da, importato_il, lotto").eq("concorrente_id", id).order("id").limit(2000);
  const { data: ril } = await db.from("seo_concorrenti_rilevazioni").select("id, url, tipo, esito, dati, rilevato_il, avviata_da").eq("concorrente_id", id).order("rilevato_il", { ascending: false }).limit(60);
  return {
    concorrente: conc(data as RigaConc),
    analisi: (an ?? []) as { id: number; area: string; livello: LivelloAnalisi; testo: string; fonte_url: string | null; metodo: string; rilevato_il: string; attiva: boolean; importato_da: string; importato_il: string; lotto: string }[],
    rilevazioni: (ril ?? []) as { id: number; url: string; tipo: string; esito: string; dati: Record<string, unknown>; rilevato_il: string; avviata_da: string }[],
  };
}

export async function leggiCandidati() {
  const { data, error } = await (await createClient()).from("seo_concorrenti_candidati").select("*").order("proposto_il", { ascending: false }).limit(200);
  return error ? [] : ((data ?? []) as { dominio: string; fonte: string; evidenze: { keyword?: string; posizione?: number; il?: string; nota?: string }[]; stato: string; proposto_il: string; deciso_da: string | null; motivo: string | null }[]);
}

export type ChiaveConfigurazione = "rank_tracker" | "autorevolezza" | "motore" | "geo_api" | "ricerca" | "visual" | "interruttori" | "budget" | "esplorazione";
export async function leggiConfigurazione<T extends object>(chiave: ChiaveConfigurazione, predefinita: T): Promise<{ valore: T; revisione: number | null; aggiornatoDa: string | null; aggiornatoIl: string | null }> {
  const { data } = await (await createClient()).from("seo_configurazione").select("valore, revisione, aggiornato_da, aggiornato_il").eq("chiave", chiave).maybeSingle();
  return data ? { valore: { ...predefinita, ...(data.valore as T) }, revisione: data.revisione as number, aggiornatoDa: data.aggiornato_da as string, aggiornatoIl: data.aggiornato_il as string } : { valore: predefinita, revisione: null, aggiornatoDa: null, aggiornatoIl: null };
}
export const leggiConfigRank = () => leggiConfigurazione<ConfigRank>("rank_tracker", CONFIG_RANK_PREDEFINITA);

type RigaKw = { id: number; keyword: string; paese: string; lingua: string; dispositivo: KeywordMonitorata["dispositivo"]; localita: string | null; profondita: KeywordMonitorata["profondita"]; priorita: KeywordMonitorata["priorita"]; origine: KeywordMonitorata["origine"]; frequenza: KeywordMonitorata["frequenza"]; attiva: boolean; revisione: number };
/** Operazione riservata del Rank Tracker (migrazione 0152, AUT-SERP BIS). */
export type OperazioneRank = { id: string; ciclo: string; keywordId: number; fornitore: string; profondita: number; stato: "riservata" | "inviata" | "completata" | "incerta" | "annullata" | "riconciliata"; costoRiservato: number; costoEffettivo: number | null; taskId: string | null; rilevazioneId: string | null; nota: string | null; avviataDa: string; creataIl: string; inviataIl: string | null; chiusaIl: string | null; chiusaDa: string | null };
type RigaRil = { id: string; keyword_id: number; fornitore: string; stato: Rilevazione["stato"]; profondita_richiesta: number; profondita_letta: number; costo_usd: number; errore: string | null; rilevata_il: string; seo_rank_risultati: (RisultatoSerp & { ripristinato?: boolean })[]; qualita?: Rilevazione["qualita"]; motivi?: string[] | null; meta?: Rilevazione["meta"]; invalidata_il?: string | null; invalidata_da?: string | null; motivo_invalidazione?: string | null };
const COLONNE_RIL = "id, keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, errore, rilevata_il";
/**
 * Keyword, rilevazioni (con qualità, tracciabilità e invalidazione se la 0152 è applicata), operazioni aperte o recenti e spesa del mese.
 * `affidabilita` = la migrazione 0152 è presente: senza di essa la console mostra i dati ma NON avvia rilevazioni (nessuna riserva atomica).
 */
export async function leggiRank(): Promise<{ disponibile: boolean; affidabilita: boolean; keyword: KeywordMonitorata[]; rilevazioni: Rilevazione[]; operazioni: OperazioneRank[]; spesoMeseUsd: number }> {
  const db = await createClient();
  const { data, error } = await db.from("seo_rank_keyword").select("*").order("priorita").order("keyword").limit(500);
  if (error) return { disponibile: false, affidabilita: false, keyword: [], rilevazioni: [], operazioni: [], spesoMeseUsd: 0 };
  let affidabilita = true;
  let ril: RigaRil[] | null = null;
  const nuove = await db
    .from("seo_rank_rilevazioni")
    .select(`${COLONNE_RIL}, qualita, motivi, meta, invalidata_il, invalidata_da, motivo_invalidazione, seo_rank_risultati(tipo, posizione, dominio, url, titolo, ripristinato)`)
    .order("rilevata_il", { ascending: false })
    .limit(400);
  if (nuove.error) {
    affidabilita = false; // 0152 non applicata: colonne assenti → lettura come prima di AUT-SERP BIS
    const vecchie = await db.from("seo_rank_rilevazioni").select(`${COLONNE_RIL}, seo_rank_risultati(tipo, posizione, dominio, url, titolo)`).order("rilevata_il", { ascending: false }).limit(400);
    ril = (vecchie.data ?? []) as RigaRil[];
  } else ril = (nuove.data ?? []) as RigaRil[];
  const inizioMese = new Date();
  inizioMese.setUTCDate(1);
  inizioMese.setUTCHours(0, 0, 0, 0);
  const rilevazioni: Rilevazione[] = ril.map((r) => ({
    id: r.id,
    keywordId: r.keyword_id,
    fornitore: r.fornitore,
    stato: r.stato,
    profonditaRichiesta: r.profondita_richiesta,
    profonditaLetta: r.profondita_letta,
    costoUsd: Number(r.costo_usd),
    errore: r.errore,
    rilevataIl: r.rilevata_il,
    risultati: r.seo_rank_risultati ?? [],
    qualita: r.qualita ?? null,
    motivi: r.motivi ?? [],
    meta: r.meta ?? null,
    invalidataIl: r.invalidata_il ?? null,
    invalidataDa: r.invalidata_da ?? null,
    motivoInvalidazione: r.motivo_invalidazione ?? null,
  }));
  let operazioni: OperazioneRank[] = [];
  let spesoMeseUsd = rilevazioni.filter((r) => r.fornitore !== "simulato" && r.rilevataIl >= inizioMese.toISOString()).reduce((s, r) => s + r.costoUsd, 0);
  if (affidabilita) {
    const { data: op } = await db.from("seo_rank_operazioni").select("*").order("creata_il", { ascending: false }).limit(200);
    operazioni = ((op ?? []) as Record<string, unknown>[]).map((o) => ({
      id: String(o.id),
      ciclo: String(o.ciclo),
      keywordId: Number(o.keyword_id),
      fornitore: String(o.fornitore),
      profondita: Number(o.profondita),
      stato: o.stato as OperazioneRank["stato"],
      costoRiservato: Number(o.costo_riservato),
      costoEffettivo: o.costo_effettivo === null ? null : Number(o.costo_effettivo),
      taskId: (o.task_id as string | null) ?? null,
      rilevazioneId: (o.rilevazione_id as string | null) ?? null,
      nota: (o.nota as string | null) ?? null,
      avviataDa: String(o.avviata_da),
      creataIl: String(o.creata_il),
      inviataIl: (o.inviata_il as string | null) ?? null,
      chiusaIl: (o.chiusa_il as string | null) ?? null,
      chiusaDa: (o.chiusa_da as string | null) ?? null,
    }));
    // spesa ufficiale dal database: costi effettivi + riserve aperte o incerte + riconciliazioni addebitate
    const { data: sp, error: e } = await db.rpc("seo_rank_spesa_mese");
    if (!e && sp !== null) spesoMeseUsd = Number(sp);
  }
  return { disponibile: true, affidabilita, keyword: (data ?? []) as RigaKw[], rilevazioni, operazioni, spesoMeseUsd };
}

export async function leggiAutorevolezza() {
  const { data, error } = await (await createClient()).from("seo_autorevolezza").select("*").order("rilevato_il", { ascending: false }).limit(2000);
  return { disponibile: !error, righe: (data ?? []) as { id: number; soggetto: string; tipo: import("./autorevolezza").TipoAutorevolezza; dominio_sorgente: string; url_sorgente: string | null; url_destinazione: string | null; fonte: string; stato: import("./autorevolezza").StatoAutorevolezza; note: string | null; rilevato_il: string; revisione: number }[] };
}

// ───── M3 · GEO Intelligence e Google Generative AI Performance ─────
export type OsservazioneGeoDb = { id: string; domanda_id: number | null; domanda: string; canale: "api_modello" | "app_manuale"; motore: string; modello: string | null; osservata_il: string; testo_risposta: string; cita_omnia: boolean; url_citati: string[]; concorrenti_citati: string[]; contesto: string | null; registrata_da: string; registrata_il: string };
export async function leggiGeo() {
  const db = await createClient();
  const { data, error } = await db.from("seo_geo_domande").select("*").order("priorita").order("id").limit(500);
  if (error) return { disponibile: false, domande: [], osservazioni: [] as OsservazioneGeoDb[] };
  const { data: oss } = await db.from("seo_geo_osservazioni").select("*").order("osservata_il", { ascending: false }).limit(1000);
  return { disponibile: true, domande: (data ?? []) as { id: number; domanda: string; cluster: string | null; priorita: "P1" | "P2" | "P3"; attiva: boolean; creato_da: string; creato_il: string }[], osservazioni: (oss ?? []) as OsservazioneGeoDb[] };
}

export type ImportazioneAiDb = { id: string; impronta: string; nome_file: string; proprieta: string; periodo_da: string; periodo_a: string; ambito: string; filtri: { filtro: string; valore: string }[]; totali: { clic: number | null; impressioni: number | null; fonte: string; webImpressioni?: number | null; webClic?: number | null }; avvisi: string[]; versione: number; sostituita_da: string | null; provenienza: string; acquisita_da: string; acquisita_il: string };
export async function leggiGscAi() {
  const db = await createClient();
  const { data, error } = await db.from("seo_gsc_ai_importazioni").select("*").order("acquisita_il", { ascending: false }).limit(200);
  if (error) return { disponibile: false, importazioni: [] as ImportazioneAiDb[], righeAttuali: [] as { importazione_id: string; dimensione: string; chiave: string; clic: number; impressioni: number; ctr: number | null }[] };
  const imp = (data ?? []) as ImportazioneAiDb[];
  const attuali = imp.filter((i) => !i.sostituita_da).map((i) => i.id);
  const { data: r } = attuali.length ? await db.from("seo_gsc_ai_righe").select("importazione_id, dimensione, chiave, clic, impressioni, ctr").in("importazione_id", attuali.slice(0, 20)).neq("dimensione", "data").order("impressioni", { ascending: false }).limit(300) : { data: [] };
  return { disponibile: true, importazioni: imp, righeAttuali: (r ?? []) as { importazione_id: string; dimensione: string; chiave: string; clic: number; impressioni: number; ctr: number | null }[] };
}

// ───── Motore multiagente (FASE 09 M4) ─────
export type JobDb = { id: string; pipeline: string; agente: string; ingresso: Record<string, unknown>; uscita: Record<string, unknown> | null; stato: string; tentativi: number; errore: string | null; fornitore: string; costo_stimato_usd: number; costo_effettivo_usd: number | null; versione_agente: string; creato_da: string; creato_il: string; aggiornato_il: string | null };
export type PipelineDb = { id: string; avviataIl: string; avviataDa: string; job: JobDb[]; costoUsd: number };
/** Job che non appartengono a una pipeline di contenuto (FASE 09 BIS/TER): contano nella spesa, si vedono nelle loro sezioni. */
const AGENTI_FUORI_PIPELINE = new Set(["strategia", "concorrenti", "scoperta-concorrenti", "ricerca", "ricerca-notizie", "visual", "geo-api"]);
export const leggiConfigMotore = () => leggiConfigurazione<ConfigMotore>("motore", CONFIG_MOTORE_PREDEFINITA);
/** Pipeline del motore e spesa del mese. Le analisi strategiche (agente «strategia») contano nella spesa ma si vedono nel Growth Engine. */
export async function leggiMotore(): Promise<{ disponibile: boolean; pipeline: PipelineDb[]; spesoMeseUsd: number; strategiche: JobDb[] }> {
  const db = await createClient();
  const { data, error } = await db.from("seo_job_agenti").select("*").order("creato_il", { ascending: false }).limit(400);
  if (error) return { disponibile: false, pipeline: [], spesoMeseUsd: 0, strategiche: [] };
  const inizio = new Date();
  inizio.setUTCDate(1);
  inizio.setUTCHours(0, 0, 0, 0);
  const mappa = new Map<string, PipelineDb>();
  let spesoMeseUsd = 0;
  const strategiche: JobDb[] = [];
  for (const j of (data ?? []) as JobDb[]) {
    const costo = Number(j.costo_effettivo_usd ?? j.costo_stimato_usd ?? 0);
    if (!["simulato", "deterministico"].includes(j.fornitore) && j.stato !== "annullato" && j.creato_il >= inizio.toISOString()) spesoMeseUsd += costo;
    if (AGENTI_FUORI_PIPELINE.has(j.agente)) {
      strategiche.push(j);
      continue;
    }
    const p = mappa.get(j.pipeline) ?? { id: j.pipeline, avviataIl: j.creato_il, avviataDa: j.creato_da, job: [], costoUsd: 0 };
    p.job.unshift(j);
    p.costoUsd += Number(j.costo_effettivo_usd ?? 0);
    if (j.creato_il < p.avviataIl) p.avviataIl = j.creato_il;
    mappa.set(j.pipeline, p);
  }
  return { disponibile: true, pipeline: [...mappa.values()].sort((a, b) => b.avviataIl.localeCompare(a.avviataIl)).slice(0, 25), spesoMeseUsd, strategiche: strategiche.slice(0, 10) };
}

// ───── FASE 09 M5: opportunità del Growth Engine ─────
export type OpportunitaDb = { id: string; chiave: string; origine: string; tipo: string; titolo: string; url_proposto: string | null; keyword: string | null; evidenze: { fonte: string; testo: string; data?: string }[]; priorita: "P1" | "P2" | "P3"; stato: "nuova" | "da_rivalutare" | "pianificata" | "scartata" | "rinviata"; rilevata_il: string; aggiornata_il: string | null; decisa_da: string | null; decisa_il: string | null; motivo: string | null; livello?: "deterministico" | "ai"; impronta?: string | null; impronta_decisione?: string | null; rinviata_al?: string | null; motivazione?: string | null; cluster?: string | null; intento?: string | null; keyword_secondarie?: string[] | null; pubblico?: string | null; concorrente_id?: string | null; rilevazione?: string | null };
export async function leggiOpportunita(): Promise<{ disponibile: boolean; righe: OpportunitaDb[] }> {
  const db = await createClient();
  const { data, error } = await db.from("seo_opportunita").select("*").order("stato").order("priorita").order("rilevata_il", { ascending: false }).limit(1000);
  if (error) return { disponibile: false, righe: [] };
  return { disponibile: true, righe: (data ?? []) as OpportunitaDb[] };
}

// ───── FASE 09 BIS: storico, keyword scoperte, rilevazioni ─────
export type EventoOpportunitaDb = { id: number; opportunita_id: string; azione: string; da: string; il: string; stato_prima: string | null; motivo: string | null; impronta: string | null };
export async function leggiOpportunitaDettaglio(id: string): Promise<{ disponibile: boolean; riga: OpportunitaDb | null; eventi: EventoOpportunitaDb[] }> {
  const db = await createClient();
  const { data, error } = await db.from("seo_opportunita").select("*").eq("id", id).maybeSingle();
  if (error) return { disponibile: false, riga: null, eventi: [] };
  const ev = await db.from("seo_opportunita_eventi").select("*").eq("opportunita_id", id).order("il", { ascending: false }).limit(100);
  return { disponibile: true, riga: (data ?? null) as OpportunitaDb | null, eventi: (ev.data ?? []) as EventoOpportunitaDb[] };
}

export type KeywordScopertaDb = { id: number; keyword: string; normalizzata: string; provenienza: string; dettaglio: string | null; misura: { tipo: "impressioni_gsc"; valore: number; periodo: string } | null; evidenze: { fonte: string; testo: string; data?: string }[]; stato: "da_validare" | "approvata" | "rifiutata" | "integrata"; scoperta_il: string; aggiornata_il: string | null; decisa_da: string | null; decisa_il: string | null; motivo: string | null };
export async function leggiKeywordScoperte(): Promise<{ disponibile: boolean; righe: KeywordScopertaDb[] }> {
  const { data, error } = await (await createClient()).from("seo_keyword_scoperte").select("*").order("stato").order("scoperta_il", { ascending: false }).limit(1000);
  if (error) return { disponibile: false, righe: [] };
  return { disponibile: true, righe: (data ?? []) as KeywordScopertaDb[] };
}

export type RilevazioneCrescitaDb = { id: number; eseguita_il: string; eseguita_da: string; livello: "deterministico" | "ai"; fonti: import("./crescita").FonteRilevazione[]; conteggi: Record<string, number> };
export async function leggiUltimeRilevazioni(): Promise<RilevazioneCrescitaDb[]> {
  const { data, error } = await (await createClient()).from("seo_crescita_rilevazioni").select("*").order("eseguita_il", { ascending: false }).limit(10);
  return error ? [] : ((data ?? []) as RilevazioneCrescitaDb[]);
}

// ───── FASE 09 TER: esplorazioni, ricerca, Visual Design, spesa per categoria ─────
export type EsplorazioneDb = { id: string; concorrente_id: string; stato: "in_corso" | "completata" | "annullata"; fase: string; checkpoint: import("./concorrenti/esplorazione").StatoEsplorazione; limiti: import("./concorrenti/esplorazione").LimitiEsplorazione; riepilogo: import("./concorrenti/esplorazione").RiepilogoEsplorazione | null; eventi: { url: string; tipo: string; esito: string }[]; richieste: number; versione: string; avviata_da: string; avviata_il: string; aggiornata_il: string | null; completata_il: string | null };
export type PaginaConcorrenteDb = { url: string; famiglia: string; lastmod: string | null; dati: Record<string, unknown> | null; iniezione: string[]; impronta: string | null; prima_vista_il: string; ultima_vista_il: string; letta_il: string | null; rimossa_il: string | null; attiva: boolean };
export async function leggiEsplorazioni(concorrente: string): Promise<{ disponibile: boolean; esplorazioni: EsplorazioneDb[] }> {
  const { data, error } = await (await createClient()).from("seo_concorrenti_esplorazioni").select("*").eq("concorrente_id", concorrente).order("avviata_il", { ascending: false }).limit(10);
  return error ? { disponibile: false, esplorazioni: [] } : { disponibile: true, esplorazioni: (data ?? []) as EsplorazioneDb[] };
}
export type ConfigEsplorazione = {
  attivo: boolean;
  limiti: import("./concorrenti/esplorazione").LimitiEsplorazione;
  /** AUT-1 BIS: perimetro personalizzato per concorrente (assente = predefinito dall'URL principale) */
  perimetri?: Record<string, import("./concorrenti/perimetro").PerimetroSalvato>;
};
/** Configurazione «esplorazione» normalizzata: richieste reali autorizzate (attivo), limiti entro i massimi, perimetri validi. */
export async function leggiConfigEsplorazione() {
  const { limitiDa } = await import("./concorrenti/esplorazione");
  const r = await leggiConfigurazione<ConfigEsplorazione>("esplorazione", { attivo: false, limiti: limitiDa(null) });
  const perimetri: Record<string, import("./concorrenti/perimetro").PerimetroSalvato> = {};
  const grezzi = r.valore.perimetri;
  if (grezzi && typeof grezzi === "object")
    for (const [id, p] of Object.entries(grezzi)) if (/^[a-z0-9-]{2,60}$/.test(id) && p && typeof p === "object" && ["dominio", "sezione", "percorsi"].includes(String(p.modo))) perimetri[id] = { modo: p.modo, inclusi: Array.isArray(p.inclusi) ? p.inclusi.map(String) : [], esclusi: Array.isArray(p.esclusi) ? p.esclusi.map(String) : [] };
  return { ...r, valore: { attivo: r.valore.attivo === true, limiti: limitiDa(r.valore.limiti), perimetri } as ConfigEsplorazione };
}
/** Cache delle pagine di un concorrente (attive e rimosse), al massimo `limite` righe. */
export async function leggiPagineConcorrente(concorrente: string, limite = 50_000): Promise<PaginaConcorrenteDb[]> {
  const db = await createClient();
  const righe: PaginaConcorrenteDb[] = [];
  for (let da = 0; da < limite; da += 1000) {
    const { data, error } = await db.from("seo_concorrenti_pagine").select("url, famiglia, lastmod, dati, iniezione, impronta, prima_vista_il, ultima_vista_il, letta_il, rimossa_il, attiva").eq("concorrente_id", concorrente).order("url").range(da, Math.min(da + 999, limite - 1));
    if (error || !data?.length) break;
    righe.push(...(data as PaginaConcorrenteDb[]));
    if (data.length < 1000) break;
  }
  return righe;
}
/** Solo le pagine LETTE (con dati) e attive di un concorrente, al massimo `limite` (per il livello 1 del Growth Engine). */
export async function leggiPagineLette(concorrente: string, limite = 300): Promise<PaginaConcorrenteDb[]> {
  const { data, error } = await (await createClient()).from("seo_concorrenti_pagine").select("url, famiglia, lastmod, dati, iniezione, impronta, prima_vista_il, ultima_vista_il, letta_il, rimossa_il, attiva").eq("concorrente_id", concorrente).eq("attiva", true).not("dati", "is", null).order("letta_il", { ascending: false }).limit(limite);
  return error ? [] : ((data ?? []) as PaginaConcorrenteDb[]);
}
/** Pagine della cache di un concorrente per la console: ricerca, filtri e paginazione SUL SERVER (count esatto). */
export type FiltroPagine = { q?: string; famiglia?: string; stato?: "tutte" | "lette" | "da_leggere" | "rimosse"; pagina?: number; perPagina?: number };
export async function cercaPagineConcorrente(concorrente: string, f: FiltroPagine): Promise<{ righe: PaginaConcorrenteDb[]; totale: number; disponibile: boolean }> {
  const perPagina = Math.max(10, Math.min(200, f.perPagina ?? 50));
  const pagina = Math.max(1, Math.min(10_000, Math.floor(f.pagina ?? 1)));
  let q = (await createClient()).from("seo_concorrenti_pagine").select("url, famiglia, lastmod, dati, iniezione, impronta, prima_vista_il, ultima_vista_il, letta_il, rimossa_il, attiva", { count: "exact" }).eq("concorrente_id", concorrente);
  if (f.stato === "lette") q = q.eq("attiva", true).not("dati", "is", null);
  else if (f.stato === "da_leggere") q = q.eq("attiva", true).is("dati", null);
  else if (f.stato === "rimosse") q = q.eq("attiva", false);
  if (f.famiglia) q = q.eq("famiglia", f.famiglia.slice(0, 200));
  // ricerca nel solo URL: i caratteri jolly dell'utente si neutralizzano (nessun filtro costruito come stringa)
  if (f.q) q = q.ilike("url", `%${f.q.slice(0, 120).replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  const { data, error, count } = await q.order("url").range((pagina - 1) * perPagina, pagina * perPagina - 1);
  return error ? { righe: [], totale: 0, disponibile: false } : { righe: (data ?? []) as PaginaConcorrenteDb[], totale: count ?? 0, disponibile: true };
}
/** Una sola pagina della cache (dettaglio in console). */
export async function leggiPaginaConcorrente(concorrente: string, url: string): Promise<PaginaConcorrenteDb | null> {
  const { data } = await (await createClient()).from("seo_concorrenti_pagine").select("url, famiglia, lastmod, dati, iniezione, impronta, prima_vista_il, ultima_vista_il, letta_il, rimossa_il, attiva").eq("concorrente_id", concorrente).eq("url", url.slice(0, 600)).maybeSingle();
  return (data as PaginaConcorrenteDb | null) ?? null;
}
/** Conteggi della cache di un concorrente (URL acquisiti, pagine lette, rimosse) senza leggere le righe. */
export async function contaPagineConcorrente(concorrente: string): Promise<{ attive: number; lette: number; rimosse: number }> {
  const db = await createClient();
  const base = () => db.from("seo_concorrenti_pagine").select("url", { count: "exact", head: true }).eq("concorrente_id", concorrente);
  const [a, l, r] = await Promise.all([base().eq("attiva", true), base().eq("attiva", true).not("dati", "is", null), base().eq("attiva", false)]);
  return { attive: a.count ?? 0, lette: l.count ?? 0, rimosse: r.count ?? 0 };
}
/** Ultima esplorazione completata di ogni concorrente (per il dossier strategico). */
export async function leggiUltimeEsplorazioni(): Promise<(Omit<EsplorazioneDb, "checkpoint" | "limiti" | "eventi"> & { nome: string })[]> {
  const db = await createClient();
  const { data, error } = await db.from("seo_concorrenti_esplorazioni").select("id, concorrente_id, stato, fase, riepilogo, richieste, versione, avviata_da, avviata_il, aggiornata_il, completata_il, seo_concorrenti(nome)").eq("stato", "completata").order("completata_il", { ascending: false }).limit(60);
  if (error) return [];
  const visti = new Set<string>();
  type Riga = Omit<EsplorazioneDb, "checkpoint" | "limiti" | "eventi"> & { seo_concorrenti: { nome: string } | null };
  return ((data ?? []) as unknown as Riga[])
    .filter((e) => {
      if (visti.has(e.concorrente_id)) return false;
      visti.add(e.concorrente_id);
      return true;
    })
    .map(({ seo_concorrenti, ...e }) => ({ ...e, nome: seo_concorrenti?.nome ?? e.concorrente_id }));
}

export type RicercaDb = { id: string; modalita: "contenuto" | "notizie"; domanda: string; fornitore: string; job_id: string | null; fonti_consultate: { url: string; titolo?: string }[]; proposte: { tema: string; perche: string; fonti: string[] }[]; ricerche_web: number; letture_web: number; costo_usd: number; simulata: boolean; creata_da: string; creata_il: string };
export type FattoRicercaDb = { id: number; ricerca_id: string; testo: string; citazione: string; url: string; titolo_fonte: string | null; data_fonte: string | null; riferimenti: string[]; verifica: "da_verificare" | "verificato" | "non_corrispondente" | "non_raggiungibile" | "fonte_non_ammessa"; dettaglio_verifica: string | null; verificato_il: string | null; revisione: "da_rivedere" | "approvato" | "respinto"; rivisto_da: string | null; rivisto_il: string | null };
export async function leggiRicerche(): Promise<{ disponibile: boolean; ricerche: RicercaDb[]; fatti: FattoRicercaDb[] }> {
  const db = await createClient();
  const { data, error } = await db.from("seo_ricerche").select("*").order("creata_il", { ascending: false }).limit(40);
  if (error) return { disponibile: false, ricerche: [], fatti: [] };
  const ids = ((data ?? []) as RicercaDb[]).map((r) => r.id);
  const { data: f } = ids.length ? await db.from("seo_ricerca_fatti").select("*").in("ricerca_id", ids).order("id").limit(2000) : { data: [] };
  return { disponibile: true, ricerche: (data ?? []) as RicercaDb[], fatti: (f ?? []) as FattoRicercaDb[] };
}
/** Fatti verificati E approvati da una persona: gli unici che gli agenti possono usare. */
export async function leggiFattiApprovati(limite = 60): Promise<FattoRicercaDb[]> {
  const { data, error } = await (await createClient()).from("seo_ricerca_fatti").select("*").eq("verifica", "verificato").eq("revisione", "approvato").order("rivisto_il", { ascending: false }).limit(limite);
  return error ? [] : ((data ?? []) as FattoRicercaDb[]);
}

export type VisualDb = { id: string; gruppo: string; versione: number; contenuto_id: string | null; tipo: string; generatore: "deterministico" | "openai" | "simulato"; stato: "bozza" | "approvato" | "ritirato"; testo_alternativo: string; didascalia: string | null; provenienza: string; diritti: string; posizione: string | null; rapporto: string; descrizione: string | null; specifica: Record<string, unknown> | null; larghezza: number | null; altezza: number | null; logo: boolean; costo_usd: number; creato_da: string; creato_il: string; approvato_da: string | null; approvato_il: string | null; seo_visual_file?: { larghezza: number; mime: string; impronta: string }[] };
export async function leggiVisual(contenutoId: string | null): Promise<{ disponibile: boolean; elementi: VisualDb[] }> {
  const base = (await createClient()).from("seo_visual_asset").select("id, gruppo, versione, contenuto_id, tipo, generatore, stato, testo_alternativo, didascalia, provenienza, diritti, posizione, rapporto, descrizione, specifica, larghezza, altezza, logo, costo_usd, creato_da, creato_il, approvato_da, approvato_il, seo_visual_file(larghezza, mime, impronta)");
  const { data, error } = await (contenutoId ? base.eq("contenuto_id", contenutoId) : base).order("creato_il", { ascending: false }).limit(200);
  return error ? { disponibile: false, elementi: [] } : { disponibile: true, elementi: (data ?? []) as VisualDb[] };
}

/** Spesa del mese per categoria (stima finché manca il costo effettivo), per la pagina del budget. */
export async function leggiSpesaCategorie(): Promise<Record<string, number>> {
  const inizio = new Date();
  inizio.setUTCDate(1);
  inizio.setUTCHours(0, 0, 0, 0);
  const { data, error } = await (await createClient()).from("seo_job_agenti").select("agente, categoria, fornitore, stato, costo_stimato_usd, costo_effettivo_usd").gte("creato_il", inizio.toISOString()).limit(5000);
  const out: Record<string, number> = {};
  if (error) return out;
  for (const j of (data ?? []) as { agente: string; categoria: string | null; fornitore: string; stato: string; costo_stimato_usd: number; costo_effettivo_usd: number | null }[]) {
    if (["simulato", "deterministico"].includes(j.fornitore) || j.stato === "annullato") continue;
    const c = j.categoria ?? "contenuti";
    out[c] = (out[c] ?? 0) + Number(j.costo_effettivo_usd ?? j.costo_stimato_usd ?? 0);
  }
  return out;
}

/** Analisi AI di un concorrente (job «concorrenti» completati), dalla più recente. */
export async function leggiAnalisiConcorrente(concorrente: string): Promise<JobDb[]> {
  const { data, error } = await (await createClient()).from("seo_job_agenti").select("*").eq("agente", "concorrenti").eq("ingresso->>concorrente", concorrente).order("creato_il", { ascending: false }).limit(5);
  return error ? [] : ((data ?? []) as JobDb[]);
}

/** «fornitore:agente» dei job REALI completati con costo effettivo > 0 (per lo stato «realmente collaudato» dei fornitori). */
export async function leggiJobReali(): Promise<Set<string>> {
  const { data, error } = await (await createClient()).from("seo_job_agenti").select("fornitore, agente").eq("stato", "completato").gt("costo_effettivo_usd", 0).not("fornitore", "in", "(simulato,deterministico)").limit(2000);
  return new Set(error ? [] : ((data ?? []) as { fornitore: string; agente: string }[]).map((j) => `${j.fornitore}:${j.agente}`));
}
