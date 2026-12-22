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
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { ErroreCms } from "@/lib/seo-console/cms/archivio";
import type { Attore } from "@/lib/seo-console/cms/tipi";
import { MODELLI_LAYOUT, validaComposizione, type ModelloLayout } from "@/lib/seo-console/layout/composizione";
import { modelloAttivabile, PREZZI_IMMAGINI, stimaImmagine } from "@/lib/seo-console/visual/immagini";
import { RAPPORTI, type ElementoPiano, type Rapporto } from "@/lib/seo-console/visual/piano";
import { applicaMiglioramentoGrafico, erroreVisualDb as erroreDb, generaElemento, inserisciApprovati, leggiConfigVisual, pianificaEGenera, riprendiDopoFigure, simulateAmmesse, type ConfigVisualSalvata } from "@/lib/seo-console/visual/server";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const pagina = (id: string) => `/seo-geo/contenuti/${id}/visual`;
const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });

export async function salvaConfigVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const fornitore = form.get("fornitore") === "openai" ? "openai" : "simulato";
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per autorizzare la generazione a pagamento scrivi «ATTIVA»." };
  const modello = String(form.get("modello") ?? "");
  if (!PREZZI_IMMAGINI[modello]) return { ok: false, messaggio: "Modello di immagini non previsto." };
  if (attivo && !modelloAttivabile(modello)) return { ok: false, messaggio: `Il modello ${modello} è deprecato: scegli un modello attivo prima di autorizzare la generazione.` };
  const qualita = (["low", "medium", "high"] as const).find((q) => q === form.get("qualita")) ?? "medium";
  const tetto = Number(String(form.get("tetto") ?? "0").replace(",", "."));
  const max = Number(form.get("max"));
  const tettoPagina = Number(String(form.get("tettoPagina") ?? "1").replace(",", "."));
  if (!Number.isFinite(tetto) || tetto < 0 || tetto > 5 || !Number.isInteger(max) || max < 0 || max > 6) return { ok: false, messaggio: "Tetto per immagine 0–5 USD, immagini AI per pagina 0–6." };
  if (!Number.isFinite(tettoPagina) || tettoPagina < 0 || tettoPagina > 10) return { ok: false, messaggio: "Tetto per pagina 0–10 USD." };
  const valore: ConfigVisualSalvata = { fornitore, modello, qualita, tettoPerImmagineUsd: tetto, maxImmaginiPerPagina: max, tettoPerPaginaUsd: tettoPagina, attivo };
  const rev = String(form.get("revisione") ?? "");
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "visual", p_revisione: /^\d+$/.test(rev) ? Number(rev) : null, p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath("/seo-geo/impostazioni");
  return { ok: true, messaggio: `Configurazione salvata: ${fornitore}, ${modello} (${qualita}), tetto ${tetto} USD per immagine e ${tettoPagina} USD per pagina. Prezzi NON verificati: riconfermali prima del collaudo reale.` };
}

/** Piano visivo e generazione di tutti gli elementi per la versione di lavoro di un contenuto. Tutto in BOZZA. */
export async function pianificaVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Contenuto non valido." };
  const { archivio } = await archivioCms();
  const p = await pianificaEGenera(await createClient(), archivio, id, form.get("hero") === "on");
  if (!p) return { ok: false, messaggio: "Contenuto inesistente." };
  if (!p.elementi) return { ok: true, messaggio: `${p.nota || "Nessun elemento visivo necessario."}${p.scarti.length ? ` Scartati: ${p.scarti.map((s) => `${s.id} (${s.motivo})`).join("; ")}.` : ""}` };
  revalidatePath(pagina(id));
  return { ok: true, messaggio: `Piano: ${p.elementi} elementi, ${p.generati} generati in BOZZA${p.costo ? `, costo ${p.costo.toFixed(4)} USD` : ""}.${p.esiti.length ? ` Non generati: ${p.esiti.join("; ")}.` : ""}${p.scarti.length ? ` Scartati dalla validazione: ${p.scarti.map((s) => s.motivo).join("; ")}.` : ""} Rivedi e approva uno per uno.` };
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
  // AUT-3: una rigenerazione che può costare (immagine AI con fornitore reale) richiede la conferma «RIGENERA» accanto alla stima mostrata
  if (e.generatore === "ai" && cfg.fornitore === "openai" && String(form.get("conferma") ?? "").trim() !== "RIGENERA")
    return { ok: false, messaggio: `Rigenerazione a pagamento: stima ${stimaImmagine(cfg, e.rapporto, (e.descrizione ?? "").length).toFixed(4)} USD. Per procedere scrivi «RIGENERA».` };
  const r = await generaElemento(db, a.contenuto_id, e, x?.lavoro.h1 ?? "", a.gruppo, cfg, await simulateAmmesse());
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
  // primo lotto reale (21/12): decisa l'ultima figura in bozza, l'elaborazione in attesa delle immagini riparte da sola (come dal centro di revisione)
  const ripartita = stato !== "bozza" && (await riprendiDopoFigure(db, { contenuto })) > 0;
  revalidatePath(pagina(contenuto));
  revalidatePath("/seo-geo/elaborazioni", "layout");
  revalidatePath("/seo-geo/factory", "layout");
  const coda = ripartita ? " L'elaborazione in attesa delle immagini è ripartita: impaginazione e anteprima seguono da sole." : "";
  return { ok: true, messaggio: (stato === "approvato" ? "Approvato: entrerà nella pagina solo con «Inserisci nella versione di lavoro» e la pubblicazione approvata." : stato === "ritirato" ? "Ritirato: non sarà più servito, anche se referenziato." : "Riportato in bozza.") + coda };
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
  try {
    const { archivio } = await archivioCms();
    const scelto = (Object.keys(MODELLI_LAYOUT) as ModelloLayout[]).find((m) => m === form.get("modello")) ?? null;
    const r = await inserisciApprovati(await createClient(), archivio, id, revisione, attoreDa(admin), scelto);
    if (!r.ok) return { ok: false, messaggio: r.messaggio };
    revalidatePath(pagina(id));
    revalidatePath(`/seo-geo/contenuti/${id}`);
    return { ok: true, messaggio: `Versione ${r.versione} (bozza): ${r.figure} figure approvate, composizione «${MODELLI_LAYOUT[r.modello].etichetta}». Va riapprovata prima della pubblicazione.` };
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

/**
 * 86-bis: applica il miglioramento grafico PREPARATO (tabelle, checklist e albero decisionale ricavati dal testo già approvato) come
 * nuova versione di lavoro in bozza, con conferma «MIGLIORA». Nessuna spesa, nessuna chiamata AI; la pagina online non cambia finché la
 * nuova versione non è approvata e pubblicata.
 */
export async function miglioraGraficaVisual(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = Number(form.get("revisione"));
  if (!UUID.test(id) || !Number.isInteger(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  if (String(form.get("conferma") ?? "").trim() !== "MIGLIORA") return { ok: false, messaggio: "Per applicare il miglioramento grafico preparato scrivi «MIGLIORA»." };
  try {
    const { archivio } = await archivioCms();
    const r = await applicaMiglioramentoGrafico(await createClient(), archivio, id, revisione, attoreDa(admin));
    if (!r.ok) return { ok: false, messaggio: r.messaggio };
    revalidatePath(pagina(id));
    revalidatePath(`/seo-geo/contenuti/${id}`);
    return { ok: true, messaggio: `Versione ${r.versione} (bozza): ${r.aggiunti >= 0 ? `${r.aggiunti} componenti in più` : "componenti sostituiti"}, tabelle e checklist dal testo approvato${r.figure ? `, ${r.figure} figura SVG in bozza da approvare` : ""}.${r.esiti.length ? ` Note: ${r.esiti.join("; ")}.` : ""} Nessuna spesa. La pagina online non cambia finché non approvi e pubblichi.` };
  } catch (e) {
    return { ok: false, messaggio: e instanceof ErroreCms ? e.message : "Salvataggio non riuscito." };
  }
}
