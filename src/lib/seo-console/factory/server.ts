// EDITORIAL FACTORY (report 85): parte SERVER dei lotti (letture per la console, avvio delle pagine di un lotto, pubblicazione multipla e
// programmata). Solo dentro azioni e pagine che hanno già superato richiediAdmin*, oppure nella rotta cron dentro conServizio().
import type { SupabaseClient } from "@supabase/supabase-js";
import { REGISTRO } from "@/lib/seo/registro";
import { archivioCms } from "../cms/contesto";
import { collegamentiNonOnline } from "../cms/collegamenti";
import { invalidaCache, verificaUrl } from "../cms/pubblicazione";
import { impronta, pubblicazioneSulSitoAttiva, type Attore, type DatiVersione } from "../cms/tipi";
import { bloccanti, confrontiDalRegistro, controlli } from "../cms/workflow";
import { costruisciContesto, improntaContesto } from "../elaborazione/server";
import { MIGRAZIONE_ASSENTE } from "../intelligence-db";
import { briefRevisione } from "../revisione-server";
import { autorizzatoPagina, GENERI_CON_IMMAGINE, type Genere } from "./regole";
import { rappresentazioniDellaProposta } from "./primo-lotto";

export type Lotto = {
  id: string; titolo: string; obiettivo: string; composizione: string; stato: "preparato" | "in_corso" | "fermato" | "concluso" | "annullato";
  stima_usd: number; tetto_usd: number; margine_pagina: number; concorrenza: number; errori_consecutivi: number; motivo_stato: string | null;
  esecutore_fino: string | null; ultimo_giro_il: string | null; autorizzato_da: string | null; autorizzato_il: string | null; revisione: number;
  creato_da: string; creato_il: string; concluso_il: string | null;
};
export type VoceLotto = {
  id: number; lotto_id: string; ordine: number; genere: Genere; url: string; opportunita_id: string | null; voce_url: string | null; titolo: string;
  keyword: string; priorita: number; stima_usd: number; elaborazione_id: string | null; pipeline: string | null; stato: "in_attesa" | "avviata" | "bloccata" | "esclusa" | "conclusa";
  motivo: string | null; revisione: number;
};
export type EventoLotto = { id: number; voce_id: number | null; azione: string; da: string; dettaglio: Record<string, unknown> | null; il: string };

export const erroreFactoryDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "EDITORIAL FACTORY non disponibile: la migrazione 0156 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" || e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo: /, "") : "Errore del database.";

const num = <T extends Record<string, unknown>>(r: T, k: (keyof T)[]) => {
  for (const x of k) (r as Record<string, unknown>)[x as string] = Number(r[x]);
  return r;
};

export async function elencoLotti(db: SupabaseClient): Promise<{ disponibile: boolean; lotti: (Lotto & { voci: number; concluse: number; speso: number })[] }> {
  const { data, error } = await db.from("seo_lotti").select("*").order("creato_il", { ascending: false }).limit(100);
  if (error) return { disponibile: !MIGRAZIONE_ASSENTE(error.code), lotti: [] };
  const lotti = (data ?? []).map((l) => num(l as Lotto, ["stima_usd", "tetto_usd", "margine_pagina"]));
  const ids = lotti.map((l) => l.id);
  const voci = ids.length ? (((await db.from("seo_lotti_voci").select("lotto_id, stato").in("lotto_id", ids)).data ?? []) as { lotto_id: string; stato: string }[]) : [];
  const out = [];
  for (const l of lotti) {
    const { data: s } = await db.rpc("seo_lotto_speso", { p_lotto: l.id });
    out.push({ ...l, voci: voci.filter((v) => v.lotto_id === l.id).length, concluse: voci.filter((v) => v.lotto_id === l.id && v.stato === "conclusa").length, speso: Number(s ?? 0) });
  }
  return { disponibile: true, lotti: out };
}

export type DettaglioLotto = {
  lotto: Lotto; voci: (VoceLotto & { lavoro: { stato: string; passo: string | null; errore: string | null; contenutoId: string | null } | null })[]; eventi: EventoLotto[];
  speso: number; incerti: number;
  fatti: { id: number; testo: string; citazione: string; url: string; titolo_fonte: string | null; data_fonte: string | null; verifica: string; revisione: string; voce: number; pagina: string }[];
  figure: { id: string; tipo: string; testo_alternativo: string; didascalia: string | null; descrizione: string | null; stato: string; generatore: string; voce: number; pagina: string; contenuto_id: string | null }[];
  contenuti: { id: string; url: string; stato: string; versione_approvata: number | null; impronta_approvata: string | null; versione_pubblicata: number | null; voce: number }[];
  programmate: { id: number; contenuto_id: string; pubblica_il: string; stato: string; motivo: string | null; programmata_da: string }[];
};

export async function dettaglioLotto(db: SupabaseClient, id: string): Promise<DettaglioLotto | null> {
  const { data: l, error } = await db.from("seo_lotti").select("*").eq("id", id).maybeSingle();
  if (error || !l) return null;
  const lotto = num(l as Lotto, ["stima_usd", "tetto_usd", "margine_pagina"]);
  const voci = (((await db.from("seo_lotti_voci").select("*").eq("lotto_id", id).order("ordine")).data ?? []) as VoceLotto[]).map((v) => num(v, ["stima_usd"]));
  const elabIds = voci.map((v) => v.elaborazione_id).filter((x): x is string => !!x);
  const elab = elabIds.length ? ((await db.from("seo_elaborazioni").select("id, stato, passo, errore, contenuto_id, ricerche, opportunita_id").in("id", elabIds)).data ?? []) as { id: string; stato: string; passo: string | null; errore: string | null; contenuto_id: string | null; ricerche: string[]; opportunita_id: string | null }[] : [];
  const perElab = new Map(elab.map((e) => [e.id, e]));
  const pipeline = voci.map((v) => v.pipeline).filter((x): x is string => !!x);
  const jobRev = pipeline.length ? (((await db.from("seo_job_agenti").select("pipeline, agente, stato, errore").in("pipeline", pipeline).order("creato_il")).data ?? []) as { pipeline: string; agente: string; stato: string; errore: string | null }[]) : [];
  const righe = voci.map((v) => {
    if (v.elaborazione_id) {
      const e = perElab.get(v.elaborazione_id);
      return { ...v, lavoro: e ? { stato: e.stato, passo: e.passo, errore: e.errore, contenutoId: e.contenuto_id } : null };
    }
    if (v.pipeline) {
      const j = jobRev.filter((x) => x.pipeline === v.pipeline);
      const pronta = j.some((x) => x.agente === "qa" && x.stato === "in_attesa_di_revisione");
      const ult = j[j.length - 1];
      return { ...v, lavoro: { stato: pronta ? "proposta_pronta" : ult?.stato ?? "da_avviare", passo: ult?.agente ?? null, errore: ult?.errore ?? null, contenutoId: null } };
    }
    return { ...v, lavoro: null };
  });
  // centro di revisione: fatti delle ricerche delle elaborazioni (e delle loro opportunità), figure dei contenuti, contenuti del lotto
  const ricerche = [...new Set(elab.flatMap((e) => e.ricerche ?? []))];
  const voceDiRicerca = new Map<string, VoceLotto>();
  for (const v of voci) for (const r of perElab.get(v.elaborazione_id ?? "")?.ricerche ?? []) voceDiRicerca.set(r, v);
  const fattiRighe = ricerche.length ? (((await db.from("seo_ricerca_fatti").select("id, ricerca_id, testo, citazione, url, titolo_fonte, data_fonte, verifica, revisione").in("ricerca_id", ricerche).order("id")).data ?? []) as (DettaglioLotto["fatti"][number] & { ricerca_id: string })[]) : [];
  const fatti = fattiRighe.map((f) => ({ ...f, voce: voceDiRicerca.get(f.ricerca_id)?.id ?? 0, pagina: voceDiRicerca.get(f.ricerca_id)?.url ?? "" }));
  const contIds = elab.map((e) => e.contenuto_id).filter((x): x is string => !!x);
  const voceDiContenuto = new Map<string, VoceLotto>();
  for (const v of voci) {
    const c = perElab.get(v.elaborazione_id ?? "")?.contenuto_id;
    if (c) voceDiContenuto.set(c, v);
  }
  const figure = contIds.length
    ? ((((await db.from("seo_visual_asset").select("id, tipo, testo_alternativo, didascalia, descrizione, stato, generatore, contenuto_id").in("contenuto_id", contIds).neq("stato", "ritirato").order("creato_il")).data ?? []) as DettaglioLotto["figure"]).map((f) => ({ ...f, voce: voceDiContenuto.get(f.contenuto_id ?? "")?.id ?? 0, pagina: voceDiContenuto.get(f.contenuto_id ?? "")?.url ?? "" })))
    : [];
  const contenuti = contIds.length ? (((await db.from("seo_contenuti").select("id, url, stato, versione_approvata, impronta_approvata, versione_pubblicata").in("id", contIds)).data ?? []) as Omit<DettaglioLotto["contenuti"][number], "voce">[]).map((c) => ({ ...c, voce: voceDiContenuto.get(c.id)?.id ?? 0 })) : [];
  const programmate = contIds.length ? ((await db.from("seo_pubblicazioni_programmate").select("id, contenuto_id, pubblica_il, stato, motivo, programmata_da").in("contenuto_id", contIds).order("pubblica_il", { ascending: false }).limit(200)).data ?? []) as DettaglioLotto["programmate"] : [];
  const eventi = ((await db.from("seo_lotti_eventi").select("id, voce_id, azione, da, dettaglio, il").eq("lotto_id", id).order("il", { ascending: false }).limit(80)).data ?? []) as EventoLotto[];
  const { data: s } = await db.rpc("seo_lotto_speso", { p_lotto: id });
  const { data: inc } = await db.rpc("seo_lotto_incerti", { p_lotto: id });
  return { lotto, voci: righe, eventi, speso: Number(s ?? 0), incerti: Number(inc ?? 0), fatti, figure, contenuti, programmate };
}

// ───── Avvio delle pagine di un lotto (PERSONA, dopo l'autorizzazione della spesa) ─────
/**
 * Per ogni voce «in attesa»: prepara e avvia l'elaborazione 0149 (stesse funzioni di «ELABORA PAGINA COMPLETA») con l'importo autorizzato
 * = stima della voce × (1 + margine), oppure fotografa il brief della revisione A1 (pagine del registro). Una voce che non si può avviare
 * resta «in attesa» con il motivo: le altre proseguono. Nessuna chiamata a pagamento qui: i passi li esegue l'esecutore.
 */
export async function avviaVoci(db: SupabaseClient, lotto: Lotto, voci: VoceLotto[]): Promise<{ avviate: number; problemi: string[] }> {
  let avviate = 0;
  const problemi: string[] = [];
  for (const v of voci.filter((x) => x.stato === "in_attesa")) {
    try {
      if (v.genere === "revisione_registro") {
        const pagina = REGISTRO.find((r) => r.url === v.url);
        if (!pagina) throw new Error("pagina non trovata nel registro");
        const b = await briefRevisione(db, pagina.id, v.opportunita_id ? [v.opportunita_id] : []);
        if (!b.ok) throw new Error(b.errori.slice(0, 2).join("; "));
        const { error } = await db.rpc("seo_lotto_voce_collega_revisione", { p_voce: v.id, p_pipeline: crypto.randomUUID(), p_brief: b.brief });
        if (error) throw new Error(erroreFactoryDb(error));
        avviate++;
        continue;
      }
      const sorgente = v.opportunita_id ? { opportunita: v.opportunita_id } : v.voce_url ? { voce: v.voce_url } : v.genere === "aggiornamento_cms" ? { migliora: v.url } : null;
      if (!sorgente) throw new Error("serve un'opportunità approvata, una voce del piano o una pagina del CMS da migliorare");
      // immagine di apertura solo dove il preventivo la conta (modello di impaginazione: quello del tipo, come senza preferenza)
      // 86-bis: le rappresentazioni grafiche previste dal piano della pagina arrivano allo scrittore e al controllo qualità
      const c = await costruisciContesto(db, sorgente, { url: v.url, visual: { immaginiAi: GENERI_CON_IMMAGINE.has(v.genere), rappresentazioni: rappresentazioniDellaProposta(v.url) } });
      if (!c.ok) throw new Error(c.errori.slice(0, 2).join("; "));
      const aut = autorizzatoPagina(v.stima_usd, lotto.margine_pagina, c.p.stima);
      if (!aut.ok) throw new Error(aut.motivo);
      const p = await db.rpc("seo_elaborazione_prepara", {
        p_origine: c.p.origine, p_url: c.p.contesto.url, p_tipo: c.p.contesto.tipo, p_opportunita: c.p.contesto.ids.opportunita, p_voce: c.p.contesto.ids.voce,
        p_contenuto: c.p.contesto.ids.contenuto, p_concorrente: c.p.contesto.ids.concorrente, p_rilevazione: c.p.contesto.ids.rilevazione, p_contesto: c.p.contesto,
        p_impronta: improntaContesto(c.p.contesto), p_ricerca: c.p.contesto.ricercaNecessaria, p_stima: c.p.stima,
      });
      if (p.error) throw new Error(erroreFactoryDb(p.error));
      const elab = String(p.data);
      const { data: e } = await db.from("seo_elaborazioni").select("revisione, stato, url").eq("id", elab).maybeSingle();
      if (!e || e.url !== v.url) throw new Error(`l'elaborazione preparata riguarda ${e?.url ?? "un altro URL"}`);
      if (e.stato === "pronta") {
        const a = await db.rpc("seo_elaborazione_avvia", { p_id: elab, p_revisione: e.revisione, p_autorizzato: aut.usd });
        if (a.error) throw new Error(erroreFactoryDb(a.error));
      }
      const k = await db.rpc("seo_lotto_voce_collega", { p_voce: v.id, p_elaborazione: elab });
      if (k.error) throw new Error(erroreFactoryDb(k.error));
      avviate++;
    } catch (x) {
      problemi.push(`${v.url}: ${(x instanceof Error ? x.message : String(x)).slice(0, 200)}`);
    }
  }
  return { avviate, problemi };
}

// ───── Pubblicazione: controlli per un GRUPPO (multipla o programmata) ─────
export async function urlOnline(db: SupabaseClient): Promise<Set<string>> {
  const { data } = await db.from("seo_contenuti").select("url").not("versione_pubblicata", "is", null).is("archiviato_il", null).limit(5000);
  return new Set(((data ?? []) as { url: string }[]).map((r) => r.url));
}

/** Controlli bloccanti della versione approvata + collegamenti verso pagine online (o pubblicate nello stesso gruppo). */
export async function controlliPubblicazione(id: string, gruppo: Set<string>, online: Set<string>): Promise<{ ok: true; url: string; versione: number; impronta: string; revisione: number; dati: DatiVersione } | { ok: false; motivo: string }> {
  const { archivio } = await archivioCms();
  const x = await archivio.leggi(id);
  if (!x) return { ok: false, motivo: "contenuto inesistente" };
  const c = x.contenuto;
  if (c.stato !== "approvato" || c.versioneApprovata === null || c.improntaApprovata === null) return { ok: false, motivo: `${c.url}: non approvato (stato «${c.stato}»)` };
  if (c.collaudo && process.env.VERCEL_ENV === "production") return { ok: false, motivo: `${c.url}: contenuto di collaudo` };
  const v = await archivio.versione(id, c.versioneApprovata);
  if (!v || v.impronta !== c.improntaApprovata || impronta(v.dati) !== c.improntaApprovata) return { ok: false, motivo: `${c.url}: la versione approvata non corrisponde alla sua impronta` };
  const problemi = bloccanti(controlli(id, c.tipo, c.url, v.dati, [...confrontiDalRegistro(), ...(await archivio.confronti())])).map((p) => `${p.percorso} – ${p.messaggio}`);
  const nonOnline = collegamentiNonOnline(v.dati, [...online, ...gruppo]);
  if (nonOnline.length) problemi.push(`collegamenti a pagine non online: ${nonOnline.slice(0, 4).join(", ")}`);
  if (problemi.length) return { ok: false, motivo: `${c.url}: ${problemi.slice(0, 3).join("; ")}` };
  return { ok: true, url: c.url, versione: c.versioneApprovata, impronta: c.improntaApprovata, revisione: c.revisione, dati: v.dati };
}

/** Pubblicazione multipla (PERSONA, azione server): esclude chi non supera i controlli e lo dice. */
export async function pubblicaGruppo(db: SupabaseClient, ids: string[], attore: Attore): Promise<{ pubblicate: { id: string; url: string; pid: number }[]; escluse: string[] }> {
  const online = await urlOnline(db);
  const { archivio } = await archivioCms();
  const pronti: { id: string; url: string; versione: number; impronta: string; revisione: number; dati: DatiVersione }[] = [];
  const escluse: string[] = [];
  // primo giro: URL del gruppo (per i collegamenti reciproci), poi controlli con il gruppo dei soli contenuti approvati
  const gruppo = new Set<string>();
  for (const id of ids) {
    const x = await archivio.leggi(id);
    if (x && x.contenuto.stato === "approvato") gruppo.add(x.contenuto.url);
  }
  for (const id of ids) {
    const c = await controlliPubblicazione(id, gruppo, online);
    if (c.ok) pronti.push({ id, ...c });
    else {
      escluse.push(c.motivo);
      // chi è escluso non conta come «online» per gli altri: si ricontrolla dopo
    }
  }
  // seconda passata: un contenuto che linkava una pagina esclusa ora fallisce
  const validi = new Set(pronti.map((p) => p.url));
  const finali = pronti.filter((p) => {
    const mancanti = collegamentiNonOnline(p.dati, [...online, ...validi]);
    if (mancanti.length) escluse.push(`${p.url}: collega pagine escluse dal gruppo (${mancanti.slice(0, 3).join(", ")})`);
    return !mancanti.length;
  });
  const pubblicate: { id: string; url: string; pid: number }[] = [];
  for (const p of finali) {
    try {
      const pid = await archivio.pubblica(p.id, p.revisione, p.versione, p.impronta, attore);
      await invalidaCache(archivio, { id: pid, operazione: "pubblicazione", url: p.url, versione: p.versione, contenutoId: p.id, redirect: null, indicizzabile: p.dati.indicizzabile }, attore);
      pubblicate.push({ id: p.id, url: p.url, pid });
    } catch (x) {
      escluse.push(`${p.url}: ${(x instanceof Error ? x.message : String(x)).replace(/^seo: /, "").slice(0, 160)}`);
    }
  }
  return { pubblicate, escluse };
}

// ───── Pubblicazioni programmate (servizio, nella rotta cron) ─────
const AGENTE: Attore = { tipo: "agente", agente: "editorial-factory" };

/** Esegue le programmazioni scadute: stessi controlli della pubblicazione; se non passano, la programmazione si scarta col motivo. */
export async function eseguiProgrammate(db: SupabaseClient, adesso = new Date()): Promise<{ eseguite: number; scartate: number; verificate: number }> {
  // CMS pubblico spento: le programmazioni restano in attesa (né eseguite né scartate) finché il sito pubblico non è acceso
  if (!pubblicazioneSulSitoAttiva()) return { eseguite: 0, scartate: 0, verificate: 0 };
  const { data, error } = await db.from("seo_pubblicazioni_programmate").select("id, contenuto_id").eq("stato", "programmata").lte("pubblica_il", adesso.toISOString()).order("pubblica_il").limit(10);
  if (error) return { eseguite: 0, scartate: 0, verificate: 0 };
  let eseguite = 0;
  let scartate = 0;
  const online = await urlOnline(db);
  const { archivio } = await archivioCms();
  for (const p of (data ?? []) as { id: number; contenuto_id: string }[]) {
    const c = await controlliPubblicazione(p.contenuto_id, new Set(), online);
    if (!c.ok) {
      await db.rpc("seo_pubblicazione_programmata_scarta", { p_id: p.id, p_motivo: `controlli non superati all'ora indicata: ${c.motivo}` });
      scartate++;
      continue;
    }
    const r = await db.rpc("seo_pubblicazione_programmata_esegui", { p_id: p.id });
    if (r.error || r.data === null) {
      scartate++;
      continue;
    }
    online.add(c.url);
    await invalidaCache(archivio, { id: Number(r.data), operazione: "pubblicazione", url: c.url, versione: c.versione, contenutoId: p.contenuto_id, redirect: null, indicizzabile: c.dati.indicizzabile }, AGENTE, "rotta");
    eseguite++;
  }
  // verifica (fase 2) delle pubblicazioni programmate dei giri precedenti: la cache è già stata invalidata
  let verificate = 0;
  const { data: aperte } = await db.from("seo_pubblicazioni").select("id, contenuto_id, operazione, versione, url, il").like("da", "programmazione di %").eq("verifica", "da_verificare").lte("il", new Date(adesso.getTime() - 60_000).toISOString()).limit(5);
  for (const op of (aperte ?? []) as { id: number; contenuto_id: string; operazione: "pubblicazione"; versione: number | null; url: string }[]) {
    const v = op.versione !== null ? await archivio.versione(op.contenuto_id, op.versione) : null;
    await verificaUrl(archivio, { id: op.id, operazione: op.operazione, url: op.url, versione: op.versione, contenutoId: op.contenuto_id, redirect: null, indicizzabile: v?.dati.indicizzabile ?? true }, AGENTE);
    verificate++;
  }
  return { eseguite, scartate, verificate };
}
