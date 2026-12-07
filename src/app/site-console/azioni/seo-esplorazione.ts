"use server";

// Competitor Intelligence AUTONOMA (FASE 09 TER): l'amministratore avvia l'esplorazione di un concorrente, la fa avanzare a turni
// (checkpoint e ripresa nel database), la chiude, chiede l'analisi strategica e ne TRASFERISCE le proposte al Growth Engine.
// - Rete: solo scaricatoreSicuro (https, porta 443, domini del concorrente, nessun IP privato, DNS fissato, redirect ricontrollati,
//   dimensione e tipo limitati) e robots.txt rispettato. Le richieste REALI partono solo se l'esplorazione è autorizzata nella
//   configurazione «esplorazione» (attivo = true, scritto «ATTIVA» da una persona). Nel collaudo locale c'è il sito simulato.
// - Interruttore «bloccaElaborazioni»: il database rifiuta avvio e turni.
// - Analisi AI: stessi blocchi di spesa del motore (seo_job_crea, categoria «strategia»); validazione deterministica; nessuna proposta
//   entra nel piano senza il clic «Trasferisci al Growth Engine».
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import type { Opportunita } from "@/lib/seo-console/crescita";
import { arricchisciOpportunita } from "@/lib/seo-console/elaborazione/contesto";
import { dossierConcorrente, MAX_USCITA_ANALISI_CONCORRENTE, promptAnalisiConcorrente, SCHEMA_ANALISI_CONCORRENTE, uscitaSimulataAnalisiConcorrente, validaAnalisiConcorrente, VERSIONE_ANALISI_CONCORRENTE } from "@/lib/seo-console/concorrenti/analisi-ai";
import { AGENTE_ESPLORAZIONE, confronta, eseguiTurno, limitiDa, paginaDaRiga, riepiloga, statoIniziale, VERSIONE_ESPLORAZIONE, type Baseline, type Differenze, type LimitiEsplorazione, type PaginaConcorrente, type PaginaInCache, type RiepilogoEsplorazione, type StatoEsplorazione } from "@/lib/seo-console/concorrenti/esplorazione";
import { descriviPerimetro, leggiPerimetroForm, perimetroDi } from "@/lib/seo-console/concorrenti/perimetro";
import { dominioDa, generico } from "@/lib/seo-console/concorrenti/modello";
import { famiglia } from "@/lib/seo-console/concorrenti/rilevazione";
import { esplorazioneSimulataAmmessa, scaricatoreSimulato } from "@/lib/seo-console/concorrenti/sito-simulato";
import type { PaginaConfronto } from "@/lib/seo-console/cannibalizzazione";
import { leggiKeywordMaster, raccogliIngresso } from "@/lib/seo-console/crescita-server";
import { leggiConfigEsplorazione, leggiConfigMotore, leggiMotore, leggiPagineConcorrente, MIGRAZIONE_ASSENTE, type ConfigEsplorazione, type PaginaConcorrenteDb } from "@/lib/seo-console/intelligence-db";
import { modelloPer, motiviBloccoMotore, richiestaJson, stimaRichiesta } from "@/lib/seo-console/motore/fornitori";
import { scaricatoreSicuro } from "@/lib/seo-console/rete-sicura";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID = /^[a-z0-9-]{2,60}$/;
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Esplorazione non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Turno già registrato da un'altra scheda: ricarica la pagina." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const ricarica = (id: string) => {
  revalidatePath(`/seo-geo/concorrenti/${id}`);
  revalidatePath("/seo-geo/concorrenti");
};


/** Da dove arrivano le pagine: sito simulato (solo collaudo locale) o rete reale (solo se autorizzata). Null = fermo, con il motivo. */
function scaricatore(cfg: ConfigEsplorazione, base: string, domini: string[]): { scarica: ReturnType<typeof scaricatoreSicuro> | ReturnType<typeof scaricatoreSimulato>; simulata: boolean } | string {
  if (esplorazioneSimulataAmmessa(process.env)) return { scarica: scaricatoreSimulato(base), simulata: true };
  if (!cfg.attivo) return "le richieste reali ai siti dei concorrenti non sono autorizzate (configurazione «esplorazione»)";
  return { scarica: scaricatoreSicuro(domini, AGENTE_ESPLORAZIONE), simulata: false };
}

const cacheDa = (righe: PaginaConcorrenteDb[]) => new Map<string, PaginaInCache>(righe.map((r) => [r.url, { url: r.url, lastmod: r.lastmod, impronta: r.impronta, lettaIl: r.letta_il, attiva: r.attiva }]));
const paginaDa = paginaDaRiga;

export async function salvaConfigEsplorazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per autorizzare le richieste reali ai siti dei concorrenti scrivi «ATTIVA»." };
  const n = (k: string) => Number(form.get(k));
  const limiti = limitiDa({ richiestePerTurno: n("richiestePerTurno"), maxSitemap: n("maxSitemap"), maxPagine: n("maxPagine"), maxUrl: n("maxUrl"), giorniCache: n("giorniCache") });
  const rev = String(form.get("revisione") ?? "");
  // i perimetri per concorrente (AUT-1 BIS) si conservano: questo modulo cambia solo autorizzazione e limiti
  const { valore: attuale } = await leggiConfigEsplorazione();
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "esplorazione", p_revisione: /^\d+$/.test(rev) ? Number(rev) : null, p_valore: { attivo, limiti, ...(attuale.perimetri && Object.keys(attuale.perimetri).length ? { perimetri: attuale.perimetri } : {}) } });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath("/seo-geo/impostazioni");
  return { ok: true, messaggio: `Configurazione salvata (limiti riportati entro i massimi). Richieste reali ${attivo ? "AUTORIZZATE" : "non autorizzate"}.` };
}

export async function avviaEsplorazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!ID.test(id)) return { ok: false, messaggio: "Concorrente non valido." };
  const db = await createClient();
  const { data: c, error } = await db.from("seo_concorrenti").select("id, url_principale, domini, stato").eq("id", id).maybeSingle();
  if (error) return { ok: false, messaggio: erroreDb(error) };
  if (!c || c.stato !== "attivo") return { ok: false, messaggio: "Concorrente inesistente o sospeso." };
  const { valore: cfg } = await leggiConfigEsplorazione();
  // perimetro fissato all'avvio e salvato nel checkpoint: cambiarlo dopo non altera un'esplorazione in corso
  const s = statoIniziale(c.url_principale as string, perimetroDi(c.url_principale as string, cfg.perimetri?.[id]));
  const sc = scaricatore(cfg, s.base, c.domini as string[]);
  if (typeof sc === "string") return { ok: false, messaggio: `Esplorazione ferma: ${sc}. Nessuna richiesta.` };
  const r = await db.rpc("seo_esplorazione_avvia", { p_concorrente: id, p_limiti: cfg.limiti, p_checkpoint: s, p_versione: VERSIONE_ESPLORAZIONE });
  if (r.error) return { ok: false, messaggio: erroreDb(r.error) };
  return turno(String(r.data), sc.simulata);
}

export async function continuaEsplorazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("esplorazione") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Esplorazione non valida." };
  return turno(id, null);
}

/** Un turno: al massimo `richiestePerTurno` richieste, poi checkpoint. Se la fase arriva a «completata», chiude e calcola differenze e riepilogo. */
async function turno(idEsplorazione: string, simulataNota: boolean | null): Promise<EsitoAzione> {
  const db = await createClient();
  const { data: e, error } = await db.from("seo_concorrenti_esplorazioni").select("id, concorrente_id, stato, checkpoint, limiti, avviata_il, seo_concorrenti(url_principale, domini)").eq("id", idEsplorazione).maybeSingle();
  if (error) return { ok: false, messaggio: erroreDb(error) };
  if (!e || e.stato !== "in_corso") return { ok: false, messaggio: "Esplorazione inesistente o già chiusa." };
  const conc = e.seo_concorrenti as unknown as { url_principale: string; domini: string[] };
  const { valore: cfg } = await leggiConfigEsplorazione();
  const s0 = e.checkpoint as StatoEsplorazione;
  const sc = scaricatore(cfg, s0.base, conc.domini);
  if (typeof sc === "string") return { ok: false, messaggio: `Esplorazione ferma: ${sc}. Il checkpoint resta salvato.` };
  const righe = await leggiPagineConcorrente(e.concorrente_id);
  const cache = cacheDa(righe);
  const limiti = limitiDa(e.limiti as LimitiEsplorazione);
  const adesso = new Date().toISOString();
  // BASELINE (AUT-1 BIS): al primo turno si fotografa lo stato della cache PRIMA dell'esplorazione e lo si salva nel checkpoint
  if (!s0.baseline) s0.baseline = await fotografaBaseline(e.concorrente_id, e.avviata_il as string, righe, adesso);
  const t = await eseguiTurno(s0, conc.url_principale, conc.domini, cache, limiti, sc.scarica, adesso, sc.simulata ? async () => {} : undefined);
  // lastmod NON si scrive durante i turni (la funzione SQL conserva quello in cache): resta il valore della baseline fino alla chiusura,
  // che registra i lastmod del nuovo censimento. Così il confronto finale non vede una cache già modificata dai turni.
  const pagineTurno = t.pagine.map((p) => ({ ...p, lastmod: null }));
  const salva = await db.rpc("seo_esplorazione_turno", { p_id: idEsplorazione, p_turno: t.stato.turni, p_fase: t.stato.fase, p_checkpoint: t.stato, p_richieste: t.stato.richieste, p_pagine: pagineTurno, p_eventi: t.eventi.slice(0, 60) });
  if (salva.error) return { ok: false, messaggio: erroreDb(salva.error) };
  const etichetta = (simulataNota ?? sc.simulata) ? " [SIMULATA: sito di prova locale, nessuna richiesta reale]" : "";
  if (t.stato.fase !== "completata") {
    ricarica(e.concorrente_id);
    return { ok: true, messaggio: `Turno ${t.stato.turni} salvato${etichetta}: fase «${t.stato.fase}», ${Object.keys(t.stato.urls).length} URL elencati, ${t.stato.pagineLette.length} pagine lette, ${t.stato.richieste} richieste in tutto. Premi «Continua» per proseguire.` };
  }
  // chiusura: differenze rispetto alla BASELINE (cache com'era prima dell'avvio), riepilogo sulle pagine lette in questa esplorazione
  const b = t.stato.baseline!;
  const diff = confronta(t.stato, baselineDa(righe, e.avviata_il as string, b), b);
  const lette = (await leggiPagineConcorrente(e.concorrente_id)).filter((r) => r.letta_il && r.letta_il >= (e.avviata_il as string) && r.dati).map(paginaDa);
  const riep = riepiloga(t.stato, lette, diff, adesso);
  const urls = Object.entries(t.stato.urls).map(([url, lastmod]) => ({ url, famiglia: famiglia(url), lastmod }));
  const fine = await db.rpc("seo_esplorazione_completa", { p_id: idEsplorazione, p_urls: urls, p_rimozioni_affidabili: diff.rimozioniAffidabili, p_riepilogo: riep });
  if (fine.error) return { ok: false, messaggio: erroreDb(fine.error) };
  ricarica(e.concorrente_id);
  return { ok: true, messaggio: `Esplorazione completata${etichetta}: ${messaggioDifferenze(riep.urlElencati, riep.pagineLette, diff)}; ${riep.pagineSegnalate} pagine con testo sospetto escluse dai modelli.` };
}

/** Testo delle differenze per l'esito: prima rilevazione = baseline; poi nuove/aggiornate/invariate/rimosse o non verificabili. */
function messaggioDifferenze(url: number, lette: number, d: Differenze): string {
  if (d.baseline) return `prima rilevazione — ${url} URL acquisiti come baseline iniziale, ${lette} pagine lette; differenze non ancora disponibili`;
  const rim = d.rimozioniAffidabili ? `${d.rimosseTotale ?? d.rimosse.length} rimosse` : `${d.nonVerificabili ?? 0} rimozioni non verificabili (censimento incompleto)`;
  return `${url} URL, ${lette} pagine lette: ${d.nuoveTotale ?? d.nuove.length} nuove, ${d.aggiornateTotale ?? d.aggiornate.length} aggiornate, ${d.invariate ?? 0} invariate, ${(d.riapparse ?? []).length} riapparse, ${rim}`;
}

/** Fotografia della cache prima dell'esplorazione: prima esplorazione? censimento precedente completo? URL già rimossi. */
async function fotografaBaseline(concorrente: string, avviataIl: string, righe: PaginaConcorrenteDb[], adesso: string): Promise<Baseline> {
  const db = await createClient();
  const { data: prec } = await db.from("seo_concorrenti_esplorazioni").select("riepilogo").eq("concorrente_id", concorrente).eq("stato", "completata").lt("avviata_il", avviataIl).order("completata_il", { ascending: false }).limit(1).maybeSingle();
  const r = prec?.riepilogo as RiepilogoEsplorazione | null | undefined;
  const prima = (d: string) => Date.parse(d) < Date.parse(avviataIl);
  const inattive = righe.filter((x) => !x.attiva && prima(x.prima_vista_il)).map((x) => x.url);
  return {
    primaEsplorazione: !prec,
    // completo solo se lo dice il riepilogo AUT-1 BIS, o (riepiloghi precedenti) se nessuna sitemap è rimasta non letta e non ci sono errori
    precedenteCompleta: !!r && (r.differenze?.censimentoCompleto ?? (r.sitemapNonLette === 0 && !r.urlTroncati && r.errori === 0)),
    inattive: inattive.slice(0, 5000),
    inattiveTroncate: inattive.length > 5000,
    fotografataIl: adesso,
  };
}
/** Righe della cache che esistevano PRIMA dell'avvio (le righe create dai turni non sono baseline); le rimosse secondo la fotografia. */
function baselineDa(righe: PaginaConcorrenteDb[], avviataIl: string, b: Baseline): Map<string, PaginaInCache> {
  const inattive = new Set(b.inattive);
  return new Map(righe.filter((r) => Date.parse(r.prima_vista_il) < Date.parse(avviataIl)).map((r) => [r.url, { url: r.url, lastmod: r.lastmod, impronta: r.impronta, lettaIl: r.letta_il, attiva: inattive.has(r.url) ? false : b.inattiveTroncate ? r.attiva : true }]));
}

export async function annullaEsplorazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("esplorazione") ?? "");
  const conc = String(form.get("id") ?? "");
  if (!UUID.test(id) || !ID.test(conc)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_esplorazione_annulla", { p_id: id });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  ricarica(conc);
  return { ok: true, messaggio: "Esplorazione annullata: le pagine già lette restano nella cache." };
}

async function pagineOmnia(): Promise<{ confronto: PaginaConfronto[]; oggi: string }> {
  const { ingresso } = await raccogliIngresso();
  const confronto: PaginaConfronto[] = [
    ...ingresso.pagine.map((p) => ({ url: p.url, titolo: p.titolo, fonte: (p.magazine ? "magazine" : "registro") as PaginaConfronto["fonte"] })),
    ...(ingresso.vociPiano ?? []).map((v) => ({ url: v.url, titolo: v.keyword ?? v.url, keyword: v.keyword, fonte: "piano" as const })),
  ];
  return { confronto, oggi: ingresso.oggi };
}

/** Analisi strategica di UN concorrente sull'ultima esplorazione completata. Il risultato resta nel job finché una persona lo trasferisce. */
export async function analizzaConcorrente(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!ID.test(id)) return { ok: false, messaggio: "Concorrente non valido." };
  const db = await createClient();
  const { data: c } = await db.from("seo_concorrenti").select("id, nome, domini").eq("id", id).maybeSingle();
  const { data: e } = await db.from("seo_concorrenti_esplorazioni").select("id, riepilogo, avviata_il").eq("concorrente_id", id).eq("stato", "completata").order("completata_il", { ascending: false }).limit(1).maybeSingle();
  if (!c || !e?.riepilogo) return { ok: false, messaggio: "Serve prima un'esplorazione completata. Nessun costo." };
  const lette = (await leggiPagineConcorrente(id)).filter((r) => r.attiva && r.dati).map(paginaDa);
  const { confronto, oggi } = await pagineOmnia();
  const dossier = dossierConcorrente(c as { id: string; nome: string; domini: string[] }, e.riepilogo as RiepilogoEsplorazione, lette, confronto, oggi);
  const { valore: cfg } = await leggiConfigMotore();
  const { spesoMeseUsd } = await leggiMotore();
  const simulato = cfg.fornitore === "simulato";
  const { sistema, utente } = promptAnalisiConcorrente(dossier);
  const modello = simulato ? "simulato" : modelloPer(cfg, "strategia");
  const stima = simulato ? 0 : stimaRichiesta(modello, sistema.length + utente.length, MAX_USCITA_ANALISI_CONCORRENTE);
  const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stima);
  if (motivi.length) return { ok: false, messaggio: `Analisi ferma: ${motivi.join("; ")}. Stima ${stima.toFixed(4)} USD. Nessuna chiamata.` };
  const job = await db.rpc("seo_job_crea", { p_pipeline: randomUUID(), p_agente: "concorrenti", p_opportunita: null, p_contenuto: null, p_ingresso: { concorrente: id, esplorazione: e.id, evidenze: dossier.evidenze.length, modello }, p_fornitore: simulato ? "simulato" : "anthropic", p_costo_stimato: stima, p_versione: VERSIONE_ANALISI_CONCORRENTE });
  if (job.error) return { ok: false, messaggio: `Analisi rifiutata dal database: ${erroreDb(job.error)}. Nessuna chiamata.` };
  let grezza: unknown;
  let costo = 0;
  try {
    if (simulato) grezza = uscitaSimulataAnalisiConcorrente(dossier);
    else {
      const r = await richiestaJson(modello, process.env.SEO_MOTORE_ANTHROPIC_KEY ?? "", sistema, utente, SCHEMA_ANALISI_CONCORRENTE, MAX_USCITA_ANALISI_CONCORRENTE);
      grezza = r.uscita;
      costo = r.costoUsd;
    }
  } catch (err) {
    const speso = Number((err as { costoUsd?: number }).costoUsd ?? 0);
    await db.rpc("seo_job_esito", { p_id: job.data, p_stato: "fallito", p_uscita: null, p_errore: String((err as Error).message ?? err).slice(0, 300), p_costo: speso });
    return { ok: false, messaggio: `Analisi non riuscita.${speso ? ` Costo: ${speso.toFixed(4)} USD.` : ""}` };
  }
  const esito = validaAnalisiConcorrente(grezza, dossier, confronto);
  await db.rpc("seo_job_esito", { p_id: job.data, p_stato: "completato", p_uscita: { ...esito, concorrente: id, simulata: simulato, trasferita: false }, p_errore: null, p_costo: costo });
  ricarica(id);
  return { ok: true, messaggio: `Analisi ${simulato ? "SIMULATA" : `con ${modello}`}: ${esito.opportunita.length} proposte valide, ${esito.scarti.length} scartate dal controllo, ${esito.modifiche.length} convertite in aggiornamento di pagine esistenti.${costo ? ` Costo ${costo.toFixed(4)} USD.` : ""} Rivedi e trasferisci al Growth Engine.` };
}

/** Trasferimento esplicito delle proposte validate al Growth Engine (entrano «nuove»; quelle già pianificate aggiornano solo le evidenze). */
export async function trasferisciAnalisi(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const job = String(form.get("job") ?? "");
  const conc = String(form.get("id") ?? "");
  if (!UUID.test(job) || !ID.test(conc)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const { data: j } = await db.from("seo_job_agenti").select("id, agente, stato, uscita").eq("id", job).maybeSingle();
  const u = j?.uscita as { opportunita?: unknown[]; concorrente?: string; trasferita?: boolean } | null;
  if (!j || j.agente !== "concorrenti" || j.stato !== "completato" || u?.concorrente !== conc) return { ok: false, messaggio: "Analisi non trovata." };
  if (!u.opportunita?.length) return { ok: false, messaggio: "Nessuna proposta valida da trasferire." };
  const { keyword: master } = await leggiKeywordMaster().catch(() => ({ keyword: [] }));
  const r = await db.rpc("seo_opportunita_registra", { p_righe: arricchisciOpportunita(u.opportunita as Opportunita[], { rilevazione: `analisi:${job}`, concorrente: conc, master }) });
  if (r.error) return { ok: false, messaggio: erroreDb(r.error) };
  revalidatePath("/seo-geo/piano/opportunita");
  ricarica(conc);
  return { ok: true, messaggio: `${Number(r.data)} proposte registrate nel Growth Engine (le opportunità già pianificate non vengono riaperte: ne vengono aggiornate solo le evidenze).` };
}

/**
 * Scoperta ASSISTITA di nuovi concorrenti (FASE 09 TER), senza richieste esterne: domini citati nelle osservazioni GEO registrate e domini
 * linkati dalle pagine dei concorrenti già esplorate (es. partner, piattaforme sorelle) che non sono nel registro né generici. Entrano
 * come CANDIDATI: decide sempre una persona (accetta o scarta).
 */
export async function scopriCandidati(): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const db = await createClient();
  const [{ data: conc }, { data: oss }, { data: pag }] = await Promise.all([
    db.from("seo_concorrenti").select("id, domini"),
    db.from("seo_geo_osservazioni").select("url_citati, motore, osservata_il").order("osservata_il", { ascending: false }).limit(500),
    db.from("seo_concorrenti_pagine").select("concorrente_id, url, dati").eq("attiva", true).not("dati", "is", null).limit(2000),
  ]);
  const noti = new Set(((conc ?? []) as { domini: string[] }[]).flatMap((c) => c.domini));
  const proprio = (d: string) => ["omnia-ai.it", "omniaitalia.com"].some((x) => d === x || d.endsWith(`.${x}`));
  const trovati = new Map<string, { fonte: "geo" | "menzione"; evidenza: string[] }>();
  const aggiungi = (url: string, fonte: "geo" | "menzione", ev: string) => {
    const d = dominioDa(url)?.replace(/^www\./, "");
    if (!d || noti.has(d) || generico(d) || proprio(d)) return;
    const x = trovati.get(d) ?? { fonte, evidenza: [] };
    if (x.evidenza.length < 5) x.evidenza.push(ev.slice(0, 200));
    trovati.set(d, x);
  };
  for (const o of (oss ?? []) as { url_citati: string[]; motore: string; osservata_il: string }[]) for (const u of o.url_citati ?? []) aggiungi(u, "geo", `citato da ${o.motore} il ${o.osservata_il.slice(0, 10)}: ${u}`);
  for (const p of (pag ?? []) as { concorrente_id: string; url: string; dati: { linkEsterni?: string[] } | null }[]) for (const u of p.dati?.linkEsterni ?? []) aggiungi(u, "menzione", `linkato da ${p.url}`);
  const scelti = [...trovati.entries()].sort((a, b) => b[1].evidenza.length - a[1].evidenza.length).slice(0, 20);
  for (const [d, x] of scelti) {
    const { error } = await db.rpc("seo_concorrente_candidato_proponi", { p_dominio: d, p_fonte: x.fonte, p_evidenza: { esempi: x.evidenza, il: new Date().toISOString().slice(0, 10), metodo: "scoperta assistita 09 TER" } });
    if (error) return { ok: false, messaggio: erroreDb(error) };
  }
  revalidatePath("/seo-geo/concorrenti");
  return { ok: true, messaggio: scelti.length ? `${scelti.length} domini proposti come candidati (dalle citazioni GEO e dai collegamenti dei concorrenti). Decidi tu quali accettare.` : "Nessun nuovo dominio candidato nei dati registrati." };
}

/**
 * Analisi COORDINATA di un concorrente (AUT-6A BIS, gap 9): un passo alla volta, deciso dallo stato nel database, senza passaggi manuali
 * di informazioni. Ordine: esplorazione a turni (checkpoint, robots.txt, limiti di rete) → analisi strategica (blocchi di spesa del
 * motore) → registrazione delle proposte nel Growth Engine come «nuove» con concorrente e rilevazione. Nessuna proposta viene approvata:
 * l'approvazione resta a una persona. Il client richiama il passo finché `continua` (anche per tutti i concorrenti attivi, in sequenza).
 */
type EsitoCoordinato = EsitoAzione & { continua: boolean };
export async function passoAnalisiCoordinata(id: string, inizio: boolean): Promise<EsitoCoordinato> {
  if (!(await richiediAdminAzione())) return { ...NON_AUTORIZZATO, continua: false };
  if (!ID.test(id)) return { ok: false, messaggio: "Concorrente non valido.", continua: false };
  const db = await createClient();
  const fd = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };
  const conTesto = (r: EsitoAzione, continua: boolean) => ({ ...r, messaggio: `[${id}] ${r.messaggio}`, continua: r.ok && continua });
  const { data: inCorso } = await db.from("seo_concorrenti_esplorazioni").select("id").eq("concorrente_id", id).eq("stato", "in_corso").limit(1).maybeSingle();
  if (inCorso) return conTesto(await turno(String(inCorso.id), null), true);
  if (inizio) return conTesto(await avviaEsplorazione(null, fd({ id })), true);
  const { data: e } = await db.from("seo_concorrenti_esplorazioni").select("id").eq("concorrente_id", id).eq("stato", "completata").order("completata_il", { ascending: false }).limit(1).maybeSingle();
  if (!e) return { ok: false, messaggio: `[${id}] Nessuna esplorazione completata.`, continua: false };
  const { data: j } = await db.from("seo_job_agenti").select("id, stato, uscita").eq("agente", "concorrenti").eq("ingresso->>esplorazione", String(e.id)).order("creato_il", { ascending: false }).limit(1).maybeSingle();
  if (!j) return conTesto(await analizzaConcorrente(null, fd({ id })), true);
  if (j.stato !== "completato") return { ok: false, messaggio: `[${id}] Analisi dell'ultima esplorazione in stato «${j.stato}»: nessun nuovo tentativo automatico.`, continua: false };
  const proposte = ((j.uscita as { opportunita?: unknown[] } | null)?.opportunita ?? []).length;
  const { count } = await db.from("seo_opportunita").select("id", { count: "exact", head: true }).eq("rilevazione", `analisi:${j.id}`);
  if (proposte > 0 && !count) return conTesto(await trasferisciAnalisi(null, fd({ job: String(j.id), id })), false);
  return { ok: true, messaggio: `[${id}] Analisi coordinata conclusa: ${proposte ? `${count ?? 0} proposte nel Growth Engine come «nuove», da approvare da una persona` : "nessuna proposta valida"}.`, continua: false };
}

/**
 * AUT-1 BIS — perimetro dell'esplorazione di UN concorrente (dominio intero, sezione dell'URL principale, percorsi inclusi; percorsi
 * esclusi). Si salva nella configurazione «esplorazione» SENZA toccare l'autorizzazione né i limiti; vale dalla prossima esplorazione
 * (quella in corso conserva il perimetro del proprio checkpoint). Il perimetro restringe soltanto: domini, rete sicura e robots.txt
 * restano applicati comunque.
 */
export async function salvaPerimetro(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!ID.test(id)) return { ok: false, messaggio: "Concorrente non valido." };
  const db = await createClient();
  const { data: c } = await db.from("seo_concorrenti").select("url_principale").eq("id", id).maybeSingle();
  if (!c) return { ok: false, messaggio: "Concorrente inesistente." };
  const p = leggiPerimetroForm(String(form.get("modo") ?? ""), String(form.get("inclusi") ?? ""), String(form.get("esclusi") ?? ""));
  if (typeof p === "string") return { ok: false, messaggio: p };
  const { valore: cfg, revisione } = await leggiConfigEsplorazione();
  const perimetri = { ...(cfg.perimetri ?? {}), [id]: p };
  const valore = { attivo: cfg.attivo, limiti: cfg.limiti, perimetri };
  if (JSON.stringify(valore).length > 7000) return { ok: false, messaggio: "Configurazione troppo grande: riduci i percorsi." };
  const { error } = await db.rpc("seo_configurazione_salva", { p_chiave: "esplorazione", p_revisione: revisione ?? null, p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath("/seo-geo/impostazioni");
  ricarica(id);
  return { ok: true, messaggio: `Perimetro salvato: ${descriviPerimetro(perimetroDi(c.url_principale as string, p))}. Vale dalla prossima esplorazione; l'autorizzazione delle richieste reali non cambia.` };
}
