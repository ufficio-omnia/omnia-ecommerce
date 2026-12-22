// Nucleo SERVER del Visual Design (FASE 09 TER), condiviso dalla pagina Visual e dall'elaborazione orchestrata (AUT-6A BIS).
// Regole invariate: componenti con numeri o testo disegnati dal CODICE; immagini AI solo atmosfera, solo con fornitore autorizzato
// (o simulate nel collaudo locale); tutto in BOZZA e PRIVATO finché una persona approva; nessuna modifica all'architettura di Storage.
import { elementiDaSchemi, schemiValidi } from "./rappresentazioni";
import { applicaOperazioni, miglioramentoPer } from "./miglioramenti-grafici";
import { costoDaErrore } from "../motore/esecuzione-strategica";
import { bloccoIncertiEditoriali } from "../motore/porta-job-db";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ArchivioCms } from "../cms/archivio";
import type { Attore, DatiVersione, ImmagineCms } from "../cms/tipi";
import { leggiConfigMotore, leggiConfigurazione, MIGRAZIONE_ASSENTE } from "../intelligence-db";
import { composizioneDaModello, modelloPerTipo, type ModelloLayout } from "../layout/composizione";
import { motiviBloccoMotore } from "../motore/fornitori";
import { CONFIG_VISUAL_PREDEFINITA, generaOpenAI, modelloAttivabile, generaSimulata, ottimizza, stimaImmagine, varianteSvg, VERSIONE_VISUAL, type ConfigVisual, type Variante } from "./immagini";
import { numeriAmmessiDa, pianoDeterministico, validaPianoVisivo, type ElementoPiano } from "./piano";
import { dimensioniSvg, LARGHEZZA_SVG_MOBILE, svgDueFormati, svgSicuro } from "./svg";

export const erroreVisualDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Visual Design non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Modificato nel frattempo: ricarica." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

export type ConfigVisualSalvata = ConfigVisual & { attivo?: boolean };
export const leggiConfigVisual = async () => {
  const r = await leggiConfigurazione<ConfigVisualSalvata>("visual", { ...CONFIG_VISUAL_PREDEFINITA, attivo: false });
  return { ...r, valore: { ...CONFIG_VISUAL_PREDEFINITA, ...r.valore, attivo: r.valore.attivo === true } };
};
/** Immagini SIMULATE ammesse: solo nel collaudo locale (stesse regole del motore simulato). */
export const simulateAmmesse = async () => {
  const { valore } = await leggiConfigMotore();
  return motiviBloccoMotore({ ...valore, fornitore: "simulato" }, process.env, 0, 0).length === 0;
};
/** Immagini AI REALI possibili adesso (fornitore openai autorizzato, tetto e chiave dedicata). */
export const immaginiRealiAmmesse = (cfg: ConfigVisualSalvata) => cfg.fornitore === "openai" && cfg.attivo === true && cfg.tettoPerImmagineUsd > 0 && !!process.env.SEO_VISUAL_OPENAI_KEY;
/** Stima di UNA immagine AI con la configurazione attuale (0 se simulata). */
export const stimaUnaImmagine = (cfg: ConfigVisualSalvata) => (cfg.fornitore === "openai" ? stimaImmagine(cfg, "16:9", 400) : 0);

type Legami = { pipeline?: string; opportunita?: string | null };

/** AUT-3: spesa già registrata per le immagini di UNA pagina (tutte le versioni). null = non leggibile → nessuna nuova spesa. */
export async function spesaImmaginiContenuto(db: SupabaseClient, contenutoId: string): Promise<number | null> {
  const { data, error } = await db.from("seo_visual_asset").select("costo_usd").eq("contenuto_id", contenutoId);
  if (error) return null;
  return ((data ?? []) as { costo_usd: number | string }[]).reduce((s, r) => s + Number(r.costo_usd || 0), 0);
}
/** Tetto per pagina effettivo (configurazioni salvate prima di AUT-3 non lo hanno: vale il predefinito). */
export const tettoPaginaDi = (cfg: ConfigVisual) => (Number.isFinite(cfg.tettoPerPaginaUsd) && (cfg.tettoPerPaginaUsd as number) >= 0 ? (cfg.tettoPerPaginaUsd as number) : (CONFIG_VISUAL_PREDEFINITA.tettoPerPaginaUsd ?? 1));

/** Genera UN elemento del piano e ne registra la versione (gruppo nuovo o esistente). */
export async function generaElemento(db: SupabaseClient, contenutoId: string, e: ElementoPiano, titolo: string, gruppo: string, cfg: ConfigVisualSalvata, simulate: boolean, legami: Legami = {}): Promise<{ ok: true; costo: number; simulata: boolean } | { ok: false; motivo: string }> {
  let varianti: Variante[];
  let larghezza: number;
  let altezza: number;
  let generatore: "deterministico" | "openai" | "simulato";
  let costo = 0;
  let jobId: string | null = null;
  if (e.generatore === "deterministico") {
    // AUT-3: due disposizioni dello stesso componente (desktop 1200, mobile verticale 640), servite con <picture>
    const due = svgDueFormati(e.tipo, e.specifica, e.didascalia ?? titolo);
    if (!due || !svgSicuro(due.desktop) || !svgSicuro(due.mobile)) return { ok: false, motivo: `${e.id}: componente non disegnabile o non sicuro` };
    varianti = [varianteSvg(due.mobile), varianteSvg(due.desktop)];
    larghezza = dimensioniSvg(due.desktop)?.larghezza ?? 1200;
    altezza = dimensioniSvg(due.desktop)?.altezza ?? 675;
    generatore = "deterministico";
  } else {
    const reale = cfg.fornitore === "openai" && !simulate;
    if (reale) {
      const stima = stimaImmagine(cfg, e.rapporto, (e.descrizione ?? "").length);
      if (!cfg.attivo) return { ok: false, motivo: `${e.id}: generazione a pagamento non autorizzata` };
      if (!(cfg.tettoPerImmagineUsd > 0) || stima > cfg.tettoPerImmagineUsd) return { ok: false, motivo: `${e.id}: stima ${stima.toFixed(4)} USD oltre il tetto per immagine` };
      if (!process.env.SEO_VISUAL_OPENAI_KEY) return { ok: false, motivo: `${e.id}: chiave SEO_VISUAL_OPENAI_KEY assente` };
      if (!modelloAttivabile(cfg.modello)) return { ok: false, motivo: `${e.id}: modello ${cfg.modello} deprecato o non previsto` };
      // AUT-3: tetto PER PAGINA (spesa già registrata + stima di questa immagine)
      const spesa = await spesaImmaginiContenuto(db, contenutoId);
      if (spesa === null) return { ok: false, motivo: `${e.id}: spesa della pagina non leggibile, nessuna nuova generazione` };
      if (spesa + stima > tettoPaginaDi(cfg)) return { ok: false, motivo: `${e.id}: spesa della pagina ${spesa.toFixed(4)} + stima ${stima.toFixed(4)} USD oltre il tetto per pagina di ${tettoPaginaDi(cfg).toFixed(2)} USD` };
      const blocco = await bloccoIncertiEditoriali(db);
      if (blocco) return { ok: false, motivo: `${e.id}: ${blocco}` };
      const job = await db.rpc("seo_job_crea", { p_pipeline: legami.pipeline ?? randomUUID(), p_agente: "visual", p_opportunita: legami.opportunita ?? null, p_contenuto: contenutoId, p_ingresso: { elemento: e.id, tipo: e.tipo, rapporto: e.rapporto, modello: cfg.modello, qualita: cfg.qualita }, p_fornitore: "openai", p_costo_stimato: stima, p_versione: VERSIONE_VISUAL });
      if (job.error) return { ok: false, motivo: `${e.id}: ${erroreVisualDb(job.error)}` };
      jobId = job.data as string;
      // AUT-2: costo NOTO solo dopo la risposta; un errore prima della risposta resta INCERTO (prenotazione mantenuta), mai zero per difetto
      let noto: number | null = null;
      try {
        const g = await generaOpenAI(process.env.SEO_VISUAL_OPENAI_KEY, cfg, e.descrizione ?? "", e.rapporto);
        costo = g.costoUsd;
        noto = costo;
        const o = await ottimizza(g.png, e.rapporto, e.logo);
        ({ varianti, larghezza, altezza } = o);
        await db.rpc("seo_job_esito", { p_id: jobId, p_stato: "completato", p_uscita: { dettaglio: g.dettaglio }, p_errore: null, p_costo: costo });
      } catch (err) {
        const c = noto ?? costoDaErrore(err);
        await db.rpc("seo_job_esito", { p_id: jobId, p_stato: "fallito", p_uscita: null, p_errore: String((err as Error).message ?? err).slice(0, 300), p_costo: c });
        return { ok: false, motivo: `${e.id}: generazione non riuscita${c === null ? " (costo INCERTO: prenotazione mantenuta, nessun nuovo tentativo)" : ""}` };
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
  if (r.error) return { ok: false, motivo: `${e.id}: ${erroreVisualDb(r.error)}` };
  return { ok: true, costo, simulata: generatore === "simulato" };
}

export type EsitoPianoVisual = { elementi: number; generati: number; costo: number; esiti: string[]; scarti: { id: string; motivo: string }[]; nota: string };

/** Piano visivo DETERMINISTICO sulla versione di lavoro e generazione di ogni elemento in BOZZA. «conHero» = immagine AI di copertina. */
export async function pianificaEGenera(db: SupabaseClient, archivio: ArchivioCms, id: string, conHero: boolean, legami: Legami = {}): Promise<EsitoPianoVisual | null> {
  const x = await archivio.leggi(id);
  if (!x) return null;
  const blocchi = x.lavoro.contenuto?.blocchi ?? [];
  // AUT-3: idempotenza. Un secondo clic su «Pianifica» non crea un secondo gruppo di figure (né una seconda spesa): se la pagina ha già
  // figure in bozza o approvate, si lavora sulla singola figura (rigenera, approva, ritira).
  const gia = await db.from("seo_visual_asset").select("id", { count: "exact", head: true }).eq("contenuto_id", id).in("stato", ["bozza", "approvato"]);
  if (gia.error) return { elementi: 0, generati: 0, costo: 0, esiti: [erroreVisualDb(gia.error)], scarti: [], nota: "Figure esistenti non leggibili: nessuna generazione." };
  if ((gia.count ?? 0) > 0) return { elementi: 0, generati: 0, costo: 0, esiti: [], scarti: [], nota: `La pagina ha già ${gia.count} figure in bozza o approvate: nessun nuovo piano. Usa «Rigenera» sulla singola figura, oppure ritira le figure prima di ripianificare.` };
  const { valore: cfg } = await leggiConfigVisual();
  const simulate = await simulateAmmesse();
  // EDITORIAL FACTORY (report 84 §6): il soggetto dell'immagine di apertura deriva dal tema della pagina (keyword e URL), senza chiamate in più
  const grezzo = pianoDeterministico(x.contenuto.tipo, x.lavoro.h1, blocchi, conHero && cfg.maxImmaginiPerPagina > 0, { keyword: x.lavoro.keywordPrincipale, url: x.contenuto.url }) as { elementi: Record<string, unknown>[]; nota: string };
  // 86-bis: alberi decisionali e timeline scritti dallo scrittore → figure SVG deterministiche (costo zero), dopo la loro sezione
  const daSchemi = elementiDaSchemi(schemiValidi(x.lavoro.schemi), blocchi);
  if (daSchemi.length) grezzo.elementi.push(...daSchemi);
  // numeri ammessi: anche quelli degli schemi (già verificati con i fatti dall'agente «fonti» del motore)
  const piano = validaPianoVisivo(grezzo, blocchi.length, numeriAmmessiDa([JSON.stringify(x.lavoro.contenuto ?? {}), x.lavoro.h1, x.lavoro.riassunto, JSON.stringify(x.lavoro.schemi ?? [])]));
  let ai = 0;
  let costo = 0;
  let generati = 0;
  const esiti: string[] = [];
  for (const e of piano.elementi) {
    if (e.generatore === "ai" && ++ai > cfg.maxImmaginiPerPagina) {
      esiti.push(`${e.id}: oltre il massimo di immagini AI per pagina`);
      continue;
    }
    const r = await generaElemento(db, id, e, x.lavoro.h1, randomUUID(), cfg, simulate, legami);
    if (r.ok) {
      costo += r.costo;
      generati++;
    } else esiti.push(r.motivo);
  }
  return { elementi: piano.elementi.length, generati, costo, esiti, scarti: piano.scarti, nota: piano.nota ?? "" };
}

/**
 * 86-bis: applica il miglioramento GRAFICO preparato (miglioramenti-grafici.ts) a una pagina pubblicata: nuova versione di lavoro in BOZZA
 * con tabelle e checklist ricavate dal testo approvato, rappresentazioni previste e schemi; poi le figure SVG degli schemi (albero
 * decisionale, timeline) generate in bozza, a costo zero. La pagina online non cambia finché la nuova versione non è approvata e
 * pubblicata. Rifiuta se la pagina è cambiata rispetto al testo da cui il miglioramento è stato scritto, o se è già stato applicato.
 */
export async function applicaMiglioramentoGrafico(db: SupabaseClient, archivio: ArchivioCms, id: string, revisione: number, attore: Attore): Promise<{ ok: true; versione: number; aggiunti: number; figure: number; esiti: string[] } | { ok: false; messaggio: string }> {
  const x = await archivio.leggi(id);
  if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
  const m = miglioramentoPer(x.contenuto.url);
  if (!m) return { ok: false, messaggio: "Per questa pagina non c'è un miglioramento grafico preparato." };
  if (x.contenuto.versionePubblicata !== m.versioneBase || x.contenuto.versioneLavoro !== m.versioneBase)
    return { ok: false, messaggio: `La pagina è cambiata (pubblicata ${x.contenuto.versionePubblicata ?? "nessuna"}, di lavoro ${x.contenuto.versioneLavoro}; il miglioramento è scritto sulla versione ${m.versioneBase}): va riscritto sul testo nuovo.` };
  if (x.lavoro.rappresentazioni?.length) return { ok: false, messaggio: "Miglioramento già applicato a questa versione." };
  const blocchi = x.lavoro.contenuto?.blocchi ?? [];
  const r = applicaOperazioni(blocchi, m.operazioni);
  if (!r.ok) return { ok: false, messaggio: `Miglioramento non applicabile: ${r.errore}.` };
  // figure già nella pagina (l'apertura): stesse figure, posizioni «dopo:N» riportate sui nuovi indici; la composizione si ricalcola con
  // «Inserisci nella versione di lavoro» (dopo l'approvazione delle figure nuove)
  const immagini = (x.lavoro.immagini ?? []).map((f) => {
    const p = (f as { posizione?: string }).posizione;
    const n = p && /^dopo:(\d+)$/.exec(p);
    return n ? { ...f, posizione: `dopo:${r.nuovoIndice(Number(n[1]))}` } : f;
  });
  const { composizione: _vecchia, ...resto } = x.lavoro;
  void _vecchia;
  const dati: DatiVersione = { ...resto, contenuto: { ...(x.lavoro.contenuto ?? { blocchi: [] }), blocchi: r.blocchi }, immagini, rappresentazioni: m.rappresentazioni, ...(m.schemi.length ? { schemi: m.schemi } : {}) };
  const salvato = await archivio.salva(id, revisione, dati, attore);
  // figure SVG degli schemi: deterministiche, costo zero, in BOZZA (si approvano una per una o dal centro di revisione)
  const esiti: string[] = [];
  let figure = 0;
  if (m.schemi.length) {
    const piano = validaPianoVisivo({ elementi: elementiDaSchemi(m.schemi, r.blocchi), nota: "" }, r.blocchi.length, numeriAmmessiDa([JSON.stringify(dati.contenuto), dati.h1, dati.riassunto, JSON.stringify(m.schemi)]));
    for (const s of piano.scarti) esiti.push(`${s.id}: ${s.motivo}`);
    const { valore: cfg } = await leggiConfigVisual();
    for (const e of piano.elementi) {
      const g = await generaElemento(db, id, e, dati.h1, randomUUID(), cfg, false);
      if (g.ok) figure++;
      else esiti.push(g.motivo);
    }
  }
  return { ok: true, versione: salvato.versioneLavoro, aggiunti: r.blocchi.length - blocchi.length, figure, esiti };
}

/**
 * Inserisce nella VERSIONE DI LAVORO le ultime versioni APPROVATE di ogni gruppo e la composizione del modello (della tipologia o
 * indicato). Nuova versione del CMS in bozza: approvazione e pubblicazione restano quelle del workflow.
 */
export async function inserisciApprovati(db: SupabaseClient, archivio: ArchivioCms, id: string, revisione: number, attore: Attore, modelloScelto: ModelloLayout | null): Promise<{ ok: true; versione: number; figure: number; modello: ModelloLayout } | { ok: false; messaggio: string }> {
  const { data, error } = await db.from("seo_visual_asset").select("id, gruppo, versione, tipo, stato, testo_alternativo, didascalia, provenienza, diritti, posizione, larghezza, altezza, seo_visual_file(larghezza, mime)").eq("contenuto_id", id).order("versione", { ascending: false }).limit(200);
  if (error) return { ok: false, messaggio: erroreVisualDb(error) };
  type Riga = { id: string; gruppo: string; versione: number; tipo: ImmagineCms["tipo"]; stato: string; testo_alternativo: string; didascalia: string | null; provenienza: string; diritti: ImmagineCms["diritti"]; posizione: string | null; larghezza: number | null; altezza: number | null; seo_visual_file: { larghezza: number; mime: string }[] };
  const scelte = new Map<string, Riga>();
  for (const r of (data ?? []) as Riga[]) if (r.stato === "approvato" && !scelte.has(r.gruppo)) scelte.set(r.gruppo, r);
  // AUT-3: dimensioni ESATTE della variante mobile dei componenti SVG (lette dal file stesso: pochi KB, solo SVG a 640)
  const conMobile = [...scelte.values()].filter((r) => r.seo_visual_file.some((f) => f.mime === "image/svg+xml" && f.larghezza === LARGHEZZA_SVG_MOBILE)).map((r) => r.id);
  const dimMobile = new Map<string, { larghezza: number; altezza: number }>();
  if (conMobile.length) {
    const m = await db.from("seo_visual_file").select("asset_id, dati").in("asset_id", conMobile).eq("mime", "image/svg+xml").eq("larghezza", LARGHEZZA_SVG_MOBILE);
    if (m.error) return { ok: false, messaggio: erroreVisualDb(m.error) };
    for (const f of (m.data ?? []) as { asset_id: string; dati: string }[]) {
      const testo = Buffer.from(f.dati.startsWith("\\x") ? f.dati.slice(2) : f.dati, f.dati.startsWith("\\x") ? "hex" : "base64").toString("utf8");
      const d = dimensioniSvg(testo);
      if (d) dimMobile.set(f.asset_id, d);
    }
  }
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
      varianti: r.seo_visual_file.map((f) => f.larghezza).sort((a, b) => a - b),
      ...(svg && dimMobile.has(r.id) ? { mobile: dimMobile.get(r.id) } : {}),
      provenienza: r.provenienza,
      diritti: r.diritti,
      posizione: r.posizione ?? undefined,
    };
  });
  const x = await archivio.leggi(id);
  if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
  const blocchi = x.lavoro.contenuto?.blocchi ?? [];
  const modello = modelloScelto ?? modelloPerTipo(x.contenuto.tipo);
  const composizione = composizioneDaModello(modello, blocchi, immagini);
  const dati: DatiVersione = { ...x.lavoro, immagini: immagini.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== "posizione")) as ImmagineCms), composizione };
  const c = await archivio.salva(id, revisione, dati, attore);
  return { ok: true, versione: c.versioneLavoro, figure: immagini.length, modello };
}

/**
 * Primo lotto reale (21/12): dopo una decisione sulle figure (approvazione o ritiro, dalla scheda della figura o dal centro di revisione)
 * riprende le elaborazioni in attesa delle immagini che non hanno più figure in BOZZA. Gira con il client della PERSONA:
 * seo_elaborazione_riprendi richiede un umano, l'esecutore non riprende nulla da solo. Restituisce quante elaborazioni sono ripartite.
 */
export async function riprendiDopoFigure(db: SupabaseClient, filtro: { contenuto: string } | { elaborazioni: string[] }): Promise<number> {
  let q = db.from("seo_elaborazioni").select("id, revisione, contenuto_id").eq("stato", "in_attesa_approvazione_visual");
  if ("contenuto" in filtro) q = q.eq("contenuto_id", filtro.contenuto);
  else if (filtro.elaborazioni.length) q = q.in("id", filtro.elaborazioni);
  else return 0;
  const { data: el } = await q;
  let n = 0;
  for (const e of (el ?? []) as { id: string; revisione: number; contenuto_id: string | null }[]) {
    if (!e.contenuto_id) continue;
    const { count, error } = await db.from("seo_visual_asset").select("id", { count: "exact", head: true }).eq("contenuto_id", e.contenuto_id).eq("stato", "bozza");
    if (error || (count ?? 0) > 0) continue; // restano figure da decidere (o conteggio non riuscito: nessuna ripresa presunta)
    const r = await db.rpc("seo_elaborazione_riprendi", { p_id: e.id, p_revisione: e.revisione });
    if (!r.error) n++;
  }
  return n;
}
