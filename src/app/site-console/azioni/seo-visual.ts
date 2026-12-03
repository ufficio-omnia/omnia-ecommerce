"use server";

// Visual Design Agent ed Editorial Layout Architect (FASE 09 TER).
// - Piano visivo DETERMINISTICO dai blocchi della bozza (un modello potrà proporlo in futuro: la validazione è la stessa).
// - Tutto ciò che contiene numeri o testo (diagrammi, schemi, tabelle, confronti, checklist, infografiche) è un componente SVG disegnato
//   dal CODICE con i dati della bozza; le immagini AI sono solo atmosfera (nessun testo, numero, marchio). Il logo VERO lo applica il
//   renderer (ottimizza), mai il modello.
// - Asset PRIVATI nel database (nessun bucket), in bozza finché una persona li approva; al pubblico va solo ciò che è approvato E
//   referenziato nella versione pubblicata (seo_visual_pubblico). Rigenerazione = nuova versione dello stesso gruppo.
// - Spesa (solo immagini AI reali): configurazione «visual» con fornitore «openai» attivato («ATTIVA»), tetto per immagine, chiave dedicata
//   SEO_VISUAL_OPENAI_KEY (separata da quella della copertina Titanium), tetti del database (seo_job_crea, categoria «immagini»).
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { ErroreCms } from "@/lib/seo-console/cms/archivio";
import type { Attore, DatiVersione, ImmagineCms } from "@/lib/seo-console/cms/tipi";
import { leggiConfigMotore, leggiConfigurazione, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { composizioneDaModello, MODELLI_LAYOUT, modelloPerTipo, validaComposizione, type ModelloLayout } from "@/lib/seo-console/layout/composizione";
import { motiviBloccoMotore } from "@/lib/seo-console/motore/fornitori";
import { CONFIG_VISUAL_PREDEFINITA, generaOpenAI, generaSimulata, ottimizza, PREZZI_IMMAGINI, stimaImmagine, varianteSvg, VERSIONE_VISUAL, type ConfigVisual, type Variante } from "@/lib/seo-console/visual/immagini";
import { numeriAmmessiDa, pianoDeterministico, RAPPORTI, validaPianoVisivo, type ElementoPiano, type Rapporto } from "@/lib/seo-console/visual/piano";
import { svgDi, svgSicuro } from "@/lib/seo-console/visual/svg";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Visual Design non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Modificato nel frattempo: ricarica." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const pagina = (id: string) => `/seo-geo/contenuti/${id}/visual`;
const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });

type ConfigVisualSalvata = ConfigVisual & { attivo?: boolean };
const leggiConfigVisual = async () => {
  const r = await leggiConfigurazione<ConfigVisualSalvata>("visual", { ...CONFIG_VISUAL_PREDEFINITA, attivo: false });
  return { ...r, valore: { ...CONFIG_VISUAL_PREDEFINITA, ...r.valore, attivo: r.valore.attivo === true } };
};
/** Immagini SIMULATE ammesse: solo nel collaudo locale (stesse regole del motore simulato). */
const simulateAmmesse = async () => {
  const { valore } = await leggiConfigMotore();
  return motiviBloccoMotore({ ...valore, fornitore: "simulato" }, process.env, 0, 0).length === 0;
};

export async function salvaConfigVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const fornitore = form.get("fornitore") === "openai" ? "openai" : "simulato";
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per autorizzare la generazione a pagamento scrivi «ATTIVA»." };
  const modello = String(form.get("modello") ?? "");
  if (!PREZZI_IMMAGINI[modello]) return { ok: false, messaggio: "Modello di immagini non previsto." };
  const qualita = (["low", "medium", "high"] as const).find((q) => q === form.get("qualita")) ?? "medium";
  const tetto = Number(String(form.get("tetto") ?? "0").replace(",", "."));
  const max = Number(form.get("max"));
  if (!Number.isFinite(tetto) || tetto < 0 || tetto > 5 || !Number.isInteger(max) || max < 0 || max > 6) return { ok: false, messaggio: "Tetto per immagine 0–5 USD, immagini AI per pagina 0–6." };
  const valore: ConfigVisualSalvata = { fornitore, modello, qualita, tettoPerImmagineUsd: tetto, maxImmaginiPerPagina: max, attivo };
  const rev = String(form.get("revisione") ?? "");
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "visual", p_revisione: /^\d+$/.test(rev) ? Number(rev) : null, p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath("/seo-geo/impostazioni");
  return { ok: true, messaggio: `Configurazione salvata: ${fornitore}, ${modello} (${qualita}), tetto ${tetto} USD per immagine. Prezzi NON verificati: riconfermali prima del collaudo reale.` };
}

/** Genera UN elemento del piano e ne registra la versione (gruppo nuovo o esistente). */
async function generaElemento(contenutoId: string, e: ElementoPiano, titolo: string, gruppo: string, cfg: ConfigVisualSalvata, simulate: boolean): Promise<{ ok: true; costo: number; simulata: boolean } | { ok: false; motivo: string }> {
  const db = await createClient();
  let varianti: Variante[];
  let larghezza: number;
  let altezza: number;
  let generatore: "deterministico" | "openai" | "simulato";
  let costo = 0;
  let jobId: string | null = null;
  if (e.generatore === "deterministico") {
    const svg = svgDi(e.tipo, e.specifica, e.didascalia ?? titolo);
    if (!svg || !svgSicuro(svg)) return { ok: false, motivo: `${e.id}: componente non disegnabile o non sicuro` };
    varianti = [varianteSvg(svg)];
    larghezza = 1200;
    altezza = Number(/viewBox="0 0 \d+ (\d+)"/.exec(svg)?.[1] ?? 675);
    generatore = "deterministico";
  } else {
    const reale = cfg.fornitore === "openai" && !simulate;
    if (reale) {
      const stima = stimaImmagine(cfg, e.rapporto, (e.descrizione ?? "").length);
      if (!cfg.attivo) return { ok: false, motivo: `${e.id}: generazione a pagamento non autorizzata` };
      if (!(cfg.tettoPerImmagineUsd > 0) || stima > cfg.tettoPerImmagineUsd) return { ok: false, motivo: `${e.id}: stima ${stima.toFixed(4)} USD oltre il tetto per immagine` };
      if (!process.env.SEO_VISUAL_OPENAI_KEY) return { ok: false, motivo: `${e.id}: chiave SEO_VISUAL_OPENAI_KEY assente` };
      const job = await db.rpc("seo_job_crea", { p_pipeline: randomUUID(), p_agente: "visual", p_opportunita: null, p_contenuto: contenutoId, p_ingresso: { elemento: e.id, tipo: e.tipo, rapporto: e.rapporto, modello: cfg.modello, qualita: cfg.qualita }, p_fornitore: "openai", p_costo_stimato: stima, p_versione: VERSIONE_VISUAL });
      if (job.error) return { ok: false, motivo: `${e.id}: ${erroreDb(job.error)}` };
      jobId = job.data as string;
      try {
        const g = await generaOpenAI(process.env.SEO_VISUAL_OPENAI_KEY, cfg, e.descrizione ?? "", e.rapporto);
        costo = g.costoUsd;
        const o = await ottimizza(g.png, e.rapporto, e.logo);
        ({ varianti, larghezza, altezza } = o);
        await db.rpc("seo_job_esito", { p_id: jobId, p_stato: "completato", p_uscita: { dettaglio: g.dettaglio }, p_errore: null, p_costo: costo });
      } catch (err) {
        await db.rpc("seo_job_esito", { p_id: jobId, p_stato: "fallito", p_uscita: null, p_errore: String((err as Error).message ?? err).slice(0, 300), p_costo: 0 });
        return { ok: false, motivo: `${e.id}: generazione non riuscita` };
      }
      generatore = "openai";
    } else {
      if (!simulate) return { ok: false, motivo: `${e.id}: immagini AI disponibili solo con il fornitore autorizzato (o simulate nel collaudo locale)` };
      const g = await generaSimulata(e.rapporto);
      ({ varianti, larghezza, altezza } = await ottimizza(g.png, e.rapporto, e.logo));
      generatore = "simulato";
    }
  }
  const meta = {
    contenutoId,
    tipo: e.tipo,
    generatore,
    testoAlternativo: e.testoAlternativo,
    didascalia: e.didascalia,
    provenienza: generatore === "deterministico" ? `Componente disegnato dal codice (${VERSIONE_VISUAL}) con i dati della bozza` : generatore === "openai" ? `Generata con ${cfg.modello} (${cfg.qualita}); logo ufficiale applicato dal codice` : "[SIMULATA] segnaposto del collaudo locale",
    diritti: "proprieta",
    posizione: e.posizione,
    rapporto: e.rapporto,
    descrizione: e.descrizione,
    specifica: e.specifica,
    larghezza,
    altezza,
    logo: e.logo && generatore !== "deterministico",
    costoUsd: costo,
    jobId,
  };
  const r = await db.rpc("seo_visual_crea", { p_gruppo: gruppo, p_meta: meta, p_file: varianti.map((v) => ({ larghezza: v.larghezza, mime: v.mime, base64: v.base64, impronta: v.impronta })) });
  if (r.error) return { ok: false, motivo: `${e.id}: ${erroreDb(r.error)}` };
  return { ok: true, costo, simulata: generatore === "simulato" };
}

/** Piano visivo e generazione di tutti gli elementi per la versione di lavoro di un contenuto. Tutto in BOZZA. */
export async function pianificaVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Contenuto non valido." };
  const { archivio } = await archivioCms();
  const x = await archivio.leggi(id);
  if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
  const blocchi = x.lavoro.contenuto?.blocchi ?? [];
  const { valore: cfg } = await leggiConfigVisual();
  const simulate = await simulateAmmesse();
  const conHero = form.get("hero") === "on" && cfg.maxImmaginiPerPagina > 0;
  const grezzo = pianoDeterministico(x.contenuto.tipo, x.lavoro.h1, blocchi, conHero);
  const piano = validaPianoVisivo(grezzo, blocchi.length, numeriAmmessiDa([JSON.stringify(x.lavoro.contenuto ?? {}), x.lavoro.h1, x.lavoro.riassunto]));
  if (!piano.elementi.length) return { ok: true, messaggio: `${piano.nota || "Nessun elemento visivo necessario."}${piano.scarti.length ? ` Scartati: ${piano.scarti.map((s) => `${s.id} (${s.motivo})`).join("; ")}.` : ""}` };
  let ai = 0;
  const esiti: string[] = [];
  let costo = 0;
  for (const e of piano.elementi) {
    if (e.generatore === "ai" && ++ai > cfg.maxImmaginiPerPagina) {
      esiti.push(`${e.id}: oltre il massimo di immagini AI per pagina`);
      continue;
    }
    const r = await generaElemento(id, e, x.lavoro.h1, randomUUID(), cfg, simulate);
    if (r.ok) costo += r.costo;
    else esiti.push(r.motivo);
  }
  revalidatePath(pagina(id));
  return { ok: true, messaggio: `Piano: ${piano.elementi.length} elementi, ${piano.elementi.length - esiti.length} generati in BOZZA${costo ? `, costo ${costo.toFixed(4)} USD` : ""}.${esiti.length ? ` Non generati: ${esiti.join("; ")}.` : ""}${piano.scarti.length ? ` Scartati dalla validazione: ${piano.scarti.map((s) => s.motivo).join("; ")}.` : ""} Rivedi e approva uno per uno.` };
}

/** Rigenera UN solo elemento: nuova versione dello stesso gruppo con la stessa specifica (le precedenti restano). */
export async function rigeneraVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const asset = String(form.get("asset") ?? "");
  if (!UUID.test(asset)) return { ok: false, messaggio: "Elemento non valido." };
  const db = await createClient();
  const { data: a, error } = await db.from("seo_visual_asset").select("gruppo, contenuto_id, tipo, generatore, testo_alternativo, didascalia, posizione, rapporto, descrizione, specifica, logo").eq("id", asset).maybeSingle();
  if (error || !a?.contenuto_id) return { ok: false, messaggio: error ? erroreDb(error) : "Elemento inesistente." };
  const alt = String(form.get("alt") ?? "").trim();
  const e: ElementoPiano = {
    id: a.tipo,
    tipo: a.tipo,
    posizione: a.posizione ?? "dopo:0",
    rapporto: (RAPPORTI.includes(a.rapporto) ? a.rapporto : "16:9") as Rapporto,
    testoAlternativo: alt.length >= 5 ? alt.slice(0, 300) : a.testo_alternativo,
    didascalia: a.didascalia,
    generatore: a.generatore === "deterministico" ? "deterministico" : "ai",
    descrizione: a.descrizione,
    specifica: a.specifica,
    logo: a.logo,
    motivo: "rigenerazione",
  };
  const { archivio } = await archivioCms();
  const x = await archivio.leggi(a.contenuto_id);
  const { valore: cfg } = await leggiConfigVisual();
  const r = await generaElemento(a.contenuto_id, e, x?.lavoro.h1 ?? "", a.gruppo, cfg, await simulateAmmesse());
  revalidatePath(pagina(a.contenuto_id));
  return r.ok ? { ok: true, messaggio: `Nuova versione in BOZZA${r.costo ? `, costo ${r.costo.toFixed(4)} USD` : ""}${r.simulata ? " (SIMULATA)" : ""}.` } : { ok: false, messaggio: r.motivo };
}

export async function statoVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const asset = String(form.get("asset") ?? "");
  const stato = String(form.get("stato") ?? "");
  const contenuto = String(form.get("id") ?? "");
  if (!UUID.test(asset) || !UUID.test(contenuto) || !["approvato", "ritirato", "bozza"].includes(stato)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  if (stato === "approvato") {
    const { data: a } = await db.from("seo_visual_asset").select("generatore").eq("id", asset).maybeSingle();
    if (a?.generatore === "simulato" && process.env.VERCEL) return { ok: false, messaggio: "Un'immagine SIMULATA non si approva fuori dal collaudo locale." };
  }
  const { error } = await db.rpc("seo_visual_stato", { p_id: asset, p_stato: stato });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(pagina(contenuto));
  return { ok: true, messaggio: stato === "approvato" ? "Approvato: entrerà nella pagina solo con «Inserisci nella versione di lavoro» e la pubblicazione approvata." : stato === "ritirato" ? "Ritirato: non sarà più servito, anche se referenziato." : "Riportato in bozza." };
}

/**
 * Inserisce nella VERSIONE DI LAVORO le ultime versioni APPROVATE di ogni gruppo e la composizione del modello della tipologia (o quella
 * indicata dall'editor). Crea una nuova versione del CMS in bozza: approvazione e pubblicazione restano quelle del workflow.
 */
export async function inserisciVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = Number(form.get("revisione"));
  if (!UUID.test(id) || !Number.isInteger(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const { data, error } = await db.from("seo_visual_asset").select("id, gruppo, versione, tipo, stato, testo_alternativo, didascalia, provenienza, diritti, posizione, larghezza, altezza, seo_visual_file(larghezza, mime)").eq("contenuto_id", id).order("versione", { ascending: false }).limit(200);
  if (error) return { ok: false, messaggio: erroreDb(error) };
  type Riga = { id: string; gruppo: string; versione: number; tipo: ImmagineCms["tipo"]; stato: string; testo_alternativo: string; didascalia: string | null; provenienza: string; diritti: ImmagineCms["diritti"]; posizione: string | null; larghezza: number | null; altezza: number | null; seo_visual_file: { larghezza: number; mime: string }[] };
  const scelte = new Map<string, Riga>();
  for (const r of (data ?? []) as Riga[]) if (r.stato === "approvato" && !scelte.has(r.gruppo)) scelte.set(r.gruppo, r);
  const immagini: (ImmagineCms & { posizione?: string })[] = [...scelte.values()].slice(0, 8).map((r) => {
    const svg = r.seo_visual_file.some((f) => f.mime === "image/svg+xml");
    return {
      id: r.id,
      tipo: r.tipo,
      testoAlternativo: r.testo_alternativo,
      ...(r.didascalia ? { didascalia: r.didascalia } : {}),
      ...(r.larghezza ? { larghezza: r.larghezza } : {}),
      ...(r.altezza ? { altezza: r.altezza } : {}),
      mime: svg ? "image/svg+xml" : "image/webp",
      varianti: svg ? [1200] : r.seo_visual_file.map((f) => f.larghezza).sort((a, b) => a - b),
      provenienza: r.provenienza,
      diritti: r.diritti,
      posizione: r.posizione ?? undefined,
    };
  });
  try {
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
    const blocchi = x.lavoro.contenuto?.blocchi ?? [];
    const modello = (Object.keys(MODELLI_LAYOUT) as ModelloLayout[]).find((m) => m === form.get("modello")) ?? modelloPerTipo(x.contenuto.tipo);
    const composizione = composizioneDaModello(modello, blocchi, immagini);
    const dati: DatiVersione = { ...x.lavoro, immagini: immagini.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== "posizione")) as ImmagineCms), composizione };
    const c = await archivio.salva(id, revisione, dati, attoreDa(admin));
    revalidatePath(pagina(id));
    revalidatePath(`/seo-geo/contenuti/${id}`);
    return { ok: true, messaggio: `Versione ${c.versioneLavoro} (bozza): ${immagini.length} figure approvate, composizione «${MODELLI_LAYOUT[modello].etichetta}». Va riapprovata prima della pubblicazione.` };
  } catch (e) {
    return { ok: false, messaggio: e instanceof ErroreCms ? e.message : "Salvataggio non riuscito." };
  }
}

/** Editor della composizione: ordine dei blocchi, coppie in colonna, hero e posizione delle figure. Validato dal codice. */
export async function salvaComposizione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = Number(form.get("revisione"));
  if (!UUID.test(id) || !Number.isInteger(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  const lista = (k: string) => String(form.get(k) ?? "").split(/[\s,;]+/).filter(Boolean);
  try {
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
    const blocchi = x.lavoro.contenuto?.blocchi ?? [];
    const figure = x.lavoro.immagini ?? [];
    // numeri a partire da 1 nell'editor, indici da 0 nella composizione
    const proposta = {
      modello: String(form.get("modello") ?? ""),
      ordine: lista("ordine").map((n) => Number(n) - 1),
      colonne: lista("colonne").map((p) => p.split("+").map((n) => Number(n) - 1)).filter((p) => p.length === 2),
      hero: figure.some((f) => f.id === form.get("hero")) ? String(form.get("hero")) : null,
      figure: figure.map((f) => ({ id: f.id, dopo: Number(form.get(`dopo_${f.id}`)) - 1 })).filter((f) => Number.isInteger(f.dopo) && f.dopo >= 0),
    };
    const { composizione, problemi } = validaComposizione(proposta, blocchi, figure);
    if (problemi.length) return { ok: false, messaggio: `Composizione non valida: ${problemi.join("; ")}. Nulla è stato salvato.` };
    const c = await archivio.salva(id, revisione, { ...x.lavoro, composizione }, attoreDa(admin));
    revalidatePath(pagina(id));
    return { ok: true, messaggio: `Composizione salvata nella versione ${c.versioneLavoro} (bozza).` };
  } catch (e) {
    return { ok: false, messaggio: e instanceof ErroreCms ? e.message : "Salvataggio non riuscito." };
  }
}
