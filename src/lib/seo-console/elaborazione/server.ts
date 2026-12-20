// Esecuzione SERVER dell'elaborazione orchestrata «ELABORA PAGINA COMPLETA» (FASE 09 RELEASE, AUT-6A BIS).
//
// Un passo per richiesta: seo_elaborazione_passo_inizia (interruttore, stato «in corso», gettone con scadenza contro doppio clic e
// concorrenza, spesa AUTORIZZATA dell'elaborazione) → lavoro → seo_elaborazione_passo_concludi (esito, checkpoint, contenuto, ricerca,
// fatti usati, stato successivo). Le uscite degli agenti restano nel checkpoint: la ripresa non ripete i passi già conclusi.
// Riusa i moduli esistenti (motore, ricerca, Visual, layout, CMS, piano): nessun modulo ricostruito.
// Nessun agente approva fatti, immagini o versioni né pubblica: le sospensioni lasciano la decisione a una persona.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { REGISTRO } from "@/lib/seo/registro";
import { categoriaMagazineValida } from "@/lib/seo/magazine";
import type { ArchivioCms } from "../cms/archivio";
import { archivioCms } from "../cms/contesto";
import { controllaStruttura } from "../cms/sanitizza";
import type { Attore, DatiVersione, TipoCms } from "../cms/tipi";
import { bloccanti, categoriaMagazineDaTesto, confrontiDalRegistro, controlli, type Confronto } from "../cms/workflow";
import { leggiConfigMotore, leggiMotore, MIGRAZIONE_ASSENTE } from "../intelligence-db";
import { eModello, type AgentePipeline } from "../motore/agenti";
import { fornitoreDa, LIMITE_AZIONE_MOTORE_MS, motiviBloccoMotore, type FornitoreMotore } from "../motore/fornitori";
import { bloccoIncertiEditoriali } from "../motore/porta-job-db";
import { eseguiAgente, type RegistroJob } from "../motore/orchestratore";
import type { Brief, Contesto, OrigineBrief, PaginaNota, Uscite } from "../motore/tipi";
import { eseguiRicerca, preventivoRicerca, verificaFattiRicerca } from "../ricerca/server";
import { immaginiRealiAmmesse, inserisciApprovati, leggiConfigVisual, pianificaEGenera, simulateAmmesse, stimaUnaImmagine } from "../visual/server";
import { bloccoSenzaFatti, briefDaContesto, canonico, contestoDa, ETICHETTA_STATO, PASSI, prossimoPasso, stimaPassi, type ContenutoContesto, type ContestoElaborazione, type PersonaContesto, type FattoAmmesso, type IdPasso, type OppContesto, type StatoElaborazione, type VoceContesto } from "./contesto";

export const erroreElaborazioneDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Orchestrazione non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? (e.message ?? "Conflitto: ricarica la pagina.").replace(/^seo:\s*/, "") : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

export type RigaElaborazione = {
  id: string;
  pipeline: string;
  url: string;
  tipo: TipoCms;
  origine: "opportunita" | "piano" | "miglioramento";
  opportunita_id: string | null;
  voce_url: string | null;
  contenuto_id: string | null;
  concorrente_id: string | null;
  rilevazione: string | null;
  contesto: ContestoElaborazione;
  impronta_contesto: string;
  ricerca_necessaria: boolean;
  stato: StatoElaborazione;
  passo: string | null;
  passi: Record<string, { esito?: string; il?: string; [k: string]: unknown }>;
  checkpoint: { brief?: Brief; uscite?: Uscite; [k: string]: unknown };
  ricerche: string[];
  fatti_usati: { id: number }[];
  stima_usd: number;
  autorizzato_usd: number;
  autorizzata_da: string | null;
  autorizzata_il: string | null;
  token: string | null;
  in_esecuzione_fino: string | null;
  errore: string | null;
  revisione: number;
  creato_da: string;
  creato_il: string;
  aggiornato_il: string | null;
  conclusa_il: string | null;
};

export const improntaContesto = (c: ContestoElaborazione) => createHash("sha256").update(canonico(c)).digest("hex");

export async function leggiElaborazione(db: SupabaseClient, id: string): Promise<RigaElaborazione | null> {
  const { data } = await db.from("seo_elaborazioni").select("*").eq("id", id).maybeSingle();
  return data ? ({ ...data, stima_usd: Number(data.stima_usd), autorizzato_usd: Number(data.autorizzato_usd) } as RigaElaborazione) : null;
}

/** Fatti AMMESSI (verificati e approvati) delle ricerche dell'elaborazione o della sua opportunità. */
export async function fattiAmmessi(db: SupabaseClient, id: string): Promise<FattoAmmesso[]> {
  const { data } = await db.rpc("seo_elaborazione_fatti", { p_id: id });
  return (data ?? []) as FattoAmmesso[];
}

// ───── Contesto e preparazione (prima di ogni spesa) ─────
export type Sorgente = { opportunita?: string | null; voce?: string | null; migliora?: string | null };
export type Preparazione = { contesto: ContestoElaborazione; origine: RigaElaborazione["origine"]; stime: { passo: IdPasso; usd: number }[]; stima: number; avvisi: string[]; contenutoStato: string | null };

/** Legge opportunità, voce del piano e contenuto esistente e li unisce in un contesto COMPLEMENTARE. Nessuna scrittura. */
export async function costruisciContesto(db: SupabaseClient, s: Sorgente, persona?: PersonaContesto): Promise<{ ok: true; p: Preparazione } | { ok: false; errori: string[] }> {
  let opp: OppContesto | null = null;
  let voce: VoceContesto | null = null;
  if (s.opportunita) opp = ((await db.from("seo_opportunita").select("*").eq("id", s.opportunita).maybeSingle()).data ?? null) as OppContesto | null;
  if (s.voce) voce = ((await db.from("seo_piano_voci").select("*").eq("url", s.voce).maybeSingle()).data ?? null) as VoceContesto | null;
  // complementari: la voce porta all'opportunità che l'ha generata, l'opportunità alla voce del suo URL
  if (!opp && voce?.opportunita_id) opp = ((await db.from("seo_opportunita").select("*").eq("id", voce.opportunita_id).maybeSingle()).data ?? null) as OppContesto | null;
  if (!voce && opp) voce = ((await db.from("seo_piano_voci").select("*").or(`opportunita_id.eq.${opp.id}${opp.url_proposto ? `,url.eq.${opp.url_proposto}` : ""}`).limit(1).maybeSingle()).data ?? null) as VoceContesto | null;
  if (s.opportunita && !opp) return { ok: false, errori: ["opportunità inesistente"] };
  if (s.voce && !voce) return { ok: false, errori: ["voce del piano inesistente: salvala prima nel piano"] };
  const url = s.migliora ?? voce?.url ?? opp?.url_proposto ?? persona?.url ?? null;
  let contenuto: ContenutoContesto | null = null;
  let contenutoStato: string | null = null;
  const { archivio } = await archivioCms();
  if (url) {
    const id = voce?.contenuto_id ?? (await archivio.confronti()).find((c) => c.url === url)?.id ?? null;
    const x = id ? await archivio.leggi(id) : null;
    if (x && x.contenuto.tipo !== "pagina_registro") {
      contenuto = { id: x.contenuto.id, tipo: x.contenuto.tipo as TipoCms, url: x.contenuto.url, revisione: x.contenuto.revisione, stato: x.contenuto.stato, h1: x.lavoro.h1, kw: x.lavoro.keywordPrincipale ?? "" };
      contenutoStato = x.contenuto.stato;
    }
  }
  if (s.migliora && !contenuto) return { ok: false, errori: [`nessun contenuto del CMS su ${s.migliora}`] };
  const { contesto, errori } = contestoDa({ opp, voce, contenuto, persona });
  if (!contesto) return { ok: false, errori };
  const avvisi: string[] = [];
  if (REGISTRO.some((r) => r.url === contesto.url)) return { ok: false, errori: ["URL gestito dal Master Registry: va prima trasferito al CMS (piano editoriale → trasferimenti)"] };
  if (contenutoStato && ["verifica", "in_approvazione", "approvato"].includes(contenutoStato)) return { ok: false, errori: [`il contenuto ${contesto.url} è «${contenutoStato}»: riportalo in bozza dalla sua scheda prima di elaborarlo`] };
  if (contenutoStato === "pubblicato") avvisi.push("pagina già pubblicata: l'elaborazione prepara una NUOVA VERSIONE di lavoro; la versione online non cambia finché una persona non riapprova e ripubblica");
  else if (contenutoStato) avvisi.push(`bozza già presente nel CMS (${contenutoStato}): verrà aggiornata, nessun duplicato`);
  const origine: RigaElaborazione["origine"] = s.migliora || contenutoStato === "pubblicato" ? "miglioramento" : opp ? "opportunita" : "piano";
  const st = await stimeDi(contesto);
  return { ok: true, p: { contesto, origine, stime: st.stime, stima: st.totale, avvisi: [...avvisi, ...st.avvisi], contenutoStato } };
}

/** Contesto del motore per le stime (senza fatti: la stima è prudente). */
const contestoMotore = (brief: Brief, pagine: PaginaNota[] = []): Contesto => ({ brief, pagine, oggi: new Date().toISOString().slice(0, 10) });
const origineBrief = (c: ContestoElaborazione, origine: RigaElaborazione["origine"]): OrigineBrief =>
  origine === "miglioramento" ? { tipo: "miglioramento", riferimento: c.url, opportunita: c.ids.opportunita } : origine === "opportunita" ? { tipo: "opportunita", riferimento: c.ids.opportunita, opportunita: c.ids.opportunita } : { tipo: "piano", riferimento: c.url };

export async function stimeDi(c: ContestoElaborazione): Promise<{ stime: { passo: IdPasso; usd: number }[]; totale: number; avvisi: string[]; simulato: boolean }> {
  const { valore: cfg } = await leggiConfigMotore();
  const fornitore = fornitoreDa(cfg, process.env);
  const simulato = fornitore.id === "simulato";
  const ctx = contestoMotore(briefDaContesto(c, [], origineBrief(c, "opportunita")));
  const ric = c.ricercaNecessaria ? await preventivoRicerca("contenuto", c.domandaRicerca) : { stima: 0, motivi: [] as string[] };
  const { valore: vis } = await leggiConfigVisual();
  const reali = immaginiRealiAmmesse(vis);
  const stime = stimaPassi(c, { agente: (a) => (simulato || !eModello(a) ? 0 : fornitore.stima(a, ctx, {})), ricerca: () => ric.stima, immagine: () => (reali ? stimaUnaImmagine(vis) : 0), maxImmagini: vis.maxImmaginiPerPagina });
  const avvisi = [
    ...(simulato ? ["fornitore del motore SIMULATO (collaudo locale): testi segnaposto, costo zero"] : []),
    ...(c.ricercaNecessaria && ric.motivi.length ? [`ricerca: ${ric.motivi.join("; ")}`] : []),
    ...(c.visual.immaginiAi && !reali ? ["immagini AI reali non autorizzate: solo elementi deterministici (o simulate nel collaudo locale)"] : []),
  ];
  return { stime, totale: Math.round(stime.reduce((s, x) => s + x.usd, 0) * 10000) / 10000, avvisi, simulato };
}

// ───── Esecuzione di UN passo ─────
type EsitoPasso = { stato: Exclude<StatoElaborazione, "pronta" | "annullata">; dati: Record<string, unknown>; checkpoint?: Record<string, unknown>; contenuto?: string | null; ricerca?: string | null; fatti?: { id: number }[] | null; esito?: "completato" | "fallito" };
/**
 * Conflitto di concorrenza (AUT-6C BIS): un'altra sessione (seconda scheda, doppio clic) ha cambiato l'elaborazione. Non è un errore
 * dell'elaborazione: la scheda si aggiorna e mostra il checkpoint effettivo; si prosegue SOLO con un nuovo clic (nessun nuovo tentativo
 * automatico). «passo_completato» si distingue dagli altri conflitti.
 */
export type ConflittoAvanzamento = "passo_completato" | "passo_non_coerente" | "passo_in_esecuzione" | "stato_cambiato" | "gettone_superato";
export type EsitoAvanzamento = { ok: boolean; messaggio: string; stato: StatoElaborazione | null; passo: string | null; continua: boolean; conflitto?: ConflittoAvanzamento };

const etichettaPasso = (p: string | null) => (p ? (PASSI.find((x) => x.id === p)?.etichetta ?? p) : "—");

/** Classifica il rifiuto di seo_elaborazione_passo_inizia: il motivo sta nel DETAIL dell'errore (0149, AUT-6C BIS). */
export function conflittoDaErrore(e: { code?: string; details?: string | null }): ConflittoAvanzamento | null {
  const d = (e.details ?? "").trim();
  if (e.code === "PT409" && (d === "passo_completato" || d === "passo_non_coerente" || d === "passo_in_esecuzione")) return d;
  if (e.code === "P0001" && d === "stato_non_in_corso") return "stato_cambiato";
  return null;
}

/** Dopo un conflitto: rilegge l'elaborazione e descrive il checkpoint EFFETTIVO, senza avviare nulla. */
async function esitoConflitto(db: SupabaseClient, id: string, tipo: ConflittoAvanzamento, tentato: string): Promise<EsitoAvanzamento> {
  const el = await leggiElaborazione(db, id);
  const completati = el ? PASSI.filter((p) => el.passi[p.id]?.esito === "completato").length : 0;
  const prossimo = el ? prossimoPasso(el.passi) : null;
  const stato = el?.stato ?? null;
  const dove = el ? `Checkpoint attuale: ${completati}/${PASSI.length} passi completati, stato «${ETICHETTA_STATO[el.stato]}»${el.stato === "in_corso" && prossimo ? `, prossimo passo «${etichettaPasso(prossimo)}»` : ""}.` : "Elaborazione non trovata.";
  const motivo =
    tipo === "passo_completato" ? `Il passo «${etichettaPasso(tentato)}» era già stato completato da un'altra sessione: non è stato rieseguito.`
    : tipo === "passo_non_coerente" ? `Il passo «${etichettaPasso(tentato)}» non era più il prossimo: lo stato è stato aggiornato da un'altra sessione.`
    : tipo === "passo_in_esecuzione" ? `Un'altra sessione sta eseguendo il passo «${etichettaPasso(el?.passo ?? null)}»: attendi che finisca, poi prosegui.`
    : tipo === "gettone_superato" ? `Il passo «${etichettaPasso(tentato)}» è stato ripreso o annullato da un'altra sessione: il risultato di questa scheda NON è stato registrato.`
    : `Lo stato è stato aggiornato da un'altra sessione.`;
  const puoProseguire = stato === "in_corso" && tipo !== "passo_in_esecuzione";
  return { ok: true, conflitto: tipo, messaggio: `Stato aggiornato da un'altra sessione. ${motivo} ${dove}${puoProseguire ? " Premi «Prosegui con i passi» per continuare dal passo corretto." : ""}`, stato, passo: el?.passo ?? null, continua: false };
}

class ErrorePasso extends Error {}

async function pagineNote(archivio: ArchivioCms, escludi: string | null): Promise<{ altri: Confronto[]; pagine: PaginaNota[] }> {
  const altri = [...confrontiDalRegistro(), ...(await archivio.confronti()).filter((c) => c.url !== escludi)];
  return { altri, pagine: altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw })) };
}

/** Costo previsto del passo con la configurazione attuale (il database lo confronta con l'importo autorizzato). */
async function costoPrevisto(el: RigaElaborazione, passo: IdPasso): Promise<number> {
  const s = await stimeDi(el.contesto);
  return s.stime.find((x) => x.passo === passo)?.usd ?? 0;
}

export async function avanzaUnPasso(db: SupabaseClient, id: string, attore: Attore): Promise<EsitoAvanzamento> {
  const letta = await leggiElaborazione(db, id);
  if (!letta) return { ok: false, messaggio: "Elaborazione inesistente.", stato: null, passo: null, continua: false };
  if (letta.stato !== "in_corso") return { ok: letta.stato === "completata", messaggio: ETICHETTA_STATO[letta.stato], stato: letta.stato, passo: letta.passo, continua: false };
  const passo = prossimoPasso(letta.passi);
  if (!passo) return { ok: false, messaggio: "Nessun passo da eseguire.", stato: letta.stato, passo: null, continua: false };
  const costo = await costoPrevisto(letta, passo);
  // La lettura qui sopra può essere già superata (seconda scheda): decide il database, sotto il blocco della riga.
  const t = await db.rpc("seo_elaborazione_passo_inizia", { p_id: id, p_passo: passo, p_costo: costo });
  if (t.error) {
    const c = conflittoDaErrore(t.error);
    if (c) return esitoConflitto(db, id, c, passo);
    return { ok: false, messaggio: `Passo «${etichettaPasso(passo)}» non avviato: ${erroreElaborazioneDb(t.error)}`, stato: letta.stato, passo, continua: false };
  }
  // Passo acquisito: si lavora sullo stato riletto DOPO l'acquisizione (checkpoint, ricerche e bozza aggiornati).
  const el = (await leggiElaborazione(db, id)) ?? letta;
  let r: EsitoPasso;
  try {
    r = await eseguiPasso(db, el, passo, attore);
  } catch (e) {
    r = { stato: "fallita", esito: "fallito", dati: { errore: (e instanceof Error ? e.message : String(e)).slice(0, 400) } };
  }
  const k = await db.rpc("seo_elaborazione_passo_concludi", { p_id: id, p_token: t.data, p_esito: r.esito ?? "completato", p_dati: r.dati, p_checkpoint: r.checkpoint ?? {}, p_stato: r.stato, p_contenuto: r.contenuto ?? null, p_ricerca: r.ricerca ?? null, p_fatti: r.fatti ?? null });
  if (k.error) {
    if (k.error.code === "PT409") return esitoConflitto(db, id, "gettone_superato", passo);
    return { ok: false, messaggio: `Passo «${passo}» non registrato: ${erroreElaborazioneDb(k.error)}`, stato: null, passo, continua: false };
  }
  const stato = k.data as StatoElaborazione;
  const etichetta = PASSI.find((p) => p.id === passo)?.etichetta ?? passo;
  const errore = typeof r.dati.errore === "string" ? r.dati.errore : null;
  const nota = typeof r.dati.nota === "string" ? ` ${r.dati.nota}` : "";
  return { ok: !errore, messaggio: errore ? `${etichetta}: ${errore}` : `${etichetta}: fatto.${nota}`, stato, passo, continua: stato === "in_corso" };
}

async function eseguiPasso(db: SupabaseClient, el: RigaElaborazione, passo: IdPasso, attore: Attore): Promise<EsitoPasso> {
  const c = el.contesto;
  switch (passo) {
    case "contesto": {
      if (el.opportunita_id) {
        const { data: o } = await db.from("seo_opportunita").select("stato, impronta").eq("id", el.opportunita_id).maybeSingle();
        if (!o || o.stato !== "pianificata") throw new ErrorePasso("l'opportunità non è più approvata («pianificata»)");
        const cambiate = (o.impronta ?? null) !== (c.versioni.opportunita ?? null);
        return { stato: "in_corso", dati: { impronta: el.impronta_contesto, evidenzeCambiate: cambiate, nota: cambiate ? "Le evidenze dell'opportunità sono cambiate dopo la preparazione: il contesto usato resta quello fotografato." : "" }, checkpoint: { contesto: { impronta: el.impronta_contesto, il: new Date().toISOString() } } };
      }
      return { stato: "in_corso", dati: { impronta: el.impronta_contesto }, checkpoint: { contesto: { impronta: el.impronta_contesto, il: new Date().toISOString() } } };
    }
    case "ricerca": {
      if (!el.ricerca_necessaria) return { stato: "in_corso", dati: { saltato: true, nota: "Ricerca non necessaria per questo contesto." } };
      const gia = await fattiAmmessi(db, el.id);
      if (gia.length) return { stato: "in_corso", dati: { saltato: true, riusati: gia.length, nota: `Riusati ${gia.length} fatti già approvati dell'opportunità: nessuna nuova ricerca.` } };
      const r = await eseguiRicerca(db, "contenuto", c.domandaRicerca, { pipeline: el.pipeline, opportunita: el.opportunita_id });
      if (!r.ok) throw new ErrorePasso(r.messaggio);
      return { stato: "in_corso", ricerca: r.ricerca, dati: { ricerca: r.ricerca, fatti: r.fatti, costo: r.costoUsd, simulata: r.simulata, nota: `${r.fatti} fatti da verificare${r.simulata ? " (ricerca SIMULATA)" : ""}.` } };
    }
    case "verifica_fonti": {
      if (!el.ricerche.length) {
        const blocco = bloccoSenzaFatti({ ricercaNecessaria: el.ricerca_necessaria, ammessi: (await fattiAmmessi(db, el.id)).length });
        if (blocco) throw new ErrorePasso(blocco);
        return { stato: "in_corso", dati: { saltato: true } };
      }
      const conteggi: Record<string, number> = {};
      for (const r of el.ricerche) {
        const v = await verificaFattiRicerca(db, r);
        if (!v.ok) throw new ErrorePasso(v.messaggio);
        for (const [k, n] of Object.entries(v.conteggi)) conteggi[k] = (conteggi[k] ?? 0) + n;
      }
      const { data } = await db.from("seo_ricerca_fatti").select("id, verifica, revisione").in("ricerca_id", el.ricerche);
      const daRivedere = ((data ?? []) as { verifica: string; revisione: string }[]).filter((f) => f.verifica === "verificato" && f.revisione === "da_rivedere").length;
      const respintiDalCodice = ((data ?? []) as { verifica: string }[]).filter((f) => f.verifica !== "verificato").length;
      const blocco = bloccoSenzaFatti({ ricercaNecessaria: el.ricerca_necessaria, ammessi: (await fattiAmmessi(db, el.id)).length, daRivedere, respintiDalCodice });
      if (blocco) throw new ErrorePasso(blocco);
      return { stato: daRivedere ? "in_attesa_verifica_fonti" : "in_corso", dati: { conteggi, daRivedere, nota: daRivedere ? `${daRivedere} fatti verificati attendono l'approvazione di una persona.` : "Nessun fatto da approvare." } };
    }
    case "pianificazione":
    case "redazione":
    case "geo":
    case "collegamenti":
    case "seo":
    case "qa":
      return passoMotore(db, el, passo);
    case "bozza_cms":
      return bozzaCms(db, el, attore);
    case "visual": {
      const cid = el.contenuto_id;
      if (!cid) throw new ErrorePasso("nessuna bozza nel CMS");
      const { count } = await db.from("seo_visual_asset").select("id", { count: "exact", head: true }).eq("contenuto_id", cid).gte("creato_il", el.creato_il);
      if (count) return { stato: "in_attesa_approvazione_visual", dati: { riusati: count, nota: `${count} elementi già generati per questa elaborazione: nessuna nuova generazione.` } };
      const { archivio } = await archivioCms();
      const { valore: vis } = await leggiConfigVisual();
      const conHero = c.visual.immaginiAi && (immaginiRealiAmmesse(vis) || (await simulateAmmesse()));
      const p = await pianificaEGenera(db, archivio, cid, conHero, { pipeline: el.pipeline, opportunita: el.opportunita_id });
      if (!p) throw new ErrorePasso("contenuto inesistente");
      return { stato: p.generati ? "in_attesa_approvazione_visual" : "in_corso", dati: { elementi: p.elementi, generati: p.generati, costo: p.costo, esiti: p.esiti.slice(0, 6), scarti: p.scarti.length, nota: p.generati ? `${p.generati} elementi in BOZZA: approvali, rigenerali o ritirali uno per uno, poi riprendi.` : p.nota || "Nessun elemento visivo necessario." } };
    }
    case "impaginazione": {
      const cid = el.contenuto_id;
      if (!cid) throw new ErrorePasso("nessuna bozza nel CMS");
      const { archivio } = await archivioCms();
      const x = await archivio.leggi(cid);
      if (!x) throw new ErrorePasso("contenuto inesistente");
      const r = await inserisciApprovati(db, archivio, cid, x.contenuto.revisione, attore, c.visual.modelloLayout);
      if (!r.ok) throw new ErrorePasso(r.messaggio);
      return { stato: "in_corso", dati: { versione: r.versione, figure: r.figure, modello: r.modello, nota: `${r.figure} figure approvate, composizione «${r.modello}».` } };
    }
    case "anteprima": {
      const cid = el.contenuto_id;
      if (!cid) throw new ErrorePasso("nessuna bozza nel CMS");
      const { archivio } = await archivioCms();
      const x = await archivio.leggi(cid);
      if (!x) throw new ErrorePasso("contenuto inesistente");
      const { altri } = await pagineNote(archivio, x.contenuto.url);
      const avvisi = controlli(cid, x.contenuto.tipo, x.contenuto.url, x.lavoro, altri);
      const b = bloccanti(avvisi);
      return { stato: "completata", contenuto: cid, dati: { anteprima: `/anteprima-seo/${cid}`, versione: x.contenuto.versioneLavoro, bloccanti: b.length, avvisi: avvisi.length, statoCms: x.contenuto.stato, nota: `Anteprima pronta; ${b.length} controlli bloccanti da risolvere nella revisione umana. Nessuna approvazione o pubblicazione automatica.` } };
    }
  }
}

/**
 * Passi del motore: gli agenti del passo, con le uscite precedenti dal checkpoint. Il brief si fissa alla pianificazione.
 * AUT-2: un agente a pagamento la cui uscita è già nel checkpoint NON si ripete alla ripresa (nessun costo doppio); dopo un errore il
 * passo si chiude «fallito» CONSERVANDO nel checkpoint le uscite già ottenute; una scadenza unica sotto il limite della funzione vale per
 * tutte le richieste del passo; un job editoriale dall'esito incerto blocca le nuove richieste a pagamento.
 */
async function passoMotore(db: SupabaseClient, el: RigaElaborazione, passo: IdPasso): Promise<EsitoPasso> {
  const inizio = Date.now();
  const agenti = PASSI.find((p) => p.id === passo)!.agenti as readonly AgentePipeline[];
  const { valore: cfg } = await leggiConfigMotore();
  const fornitore: FornitoreMotore = fornitoreDa(cfg, process.env, { scadenza: inizio + LIMITE_AZIONE_MOTORE_MS });
  const { archivio } = await archivioCms();
  const { altri, pagine } = await pagineNote(archivio, el.origine === "miglioramento" ? el.url : null);
  let brief = el.checkpoint.brief;
  let fatti: { id: number }[] | null = null;
  if (!brief || passo === "pianificazione") {
    const ammessi = await fattiAmmessi(db, el.id);
    const blocco = bloccoSenzaFatti({ ricercaNecessaria: el.ricerca_necessaria, ammessi: ammessi.length });
    if (blocco) throw new ErrorePasso(blocco);
    brief = briefDaContesto(el.contesto, ammessi, origineBrief(el.contesto, el.origine));
    fatti = ammessi.map((f) => ({ id: f.id }));
  }
  const ctx: Contesto = { brief, pagine, oggi: new Date().toISOString().slice(0, 10) };
  const u: Uscite = { ...(el.checkpoint.uscite ?? {}) };
  // agenti a pagamento già conclusi in un tentativo precedente di questo passo (uscita nel checkpoint): non si ripetono
  const daEseguire = agenti.filter((a) => !(eModello(a) && (u as Record<string, unknown>)[a] !== undefined));
  if (fornitore.id !== "simulato") {
    const { spesoMeseUsd } = await leggiMotore();
    const stima = daEseguire.filter(eModello).reduce((s, a) => s + fornitore.stima(a, ctx, u), 0);
    const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stima);
    if (motivi.length) throw new ErrorePasso(`motore fermo: ${motivi.join("; ")}`);
  }
  const reg: RegistroJob = {
    async crea(agente, ingresso, forn, costo, versione) {
      const { data, error } = await db.rpc("seo_job_crea", { p_pipeline: el.pipeline, p_agente: agente, p_opportunita: el.opportunita_id, p_contenuto: el.contenuto_id, p_ingresso: { ...ingresso, elaborazione: el.id, passo }, p_fornitore: forn, p_costo_stimato: costo, p_versione: versione });
      if (error) throw new Error(erroreElaborazioneDb(error));
      return data as string;
    },
    async esito(id, stato, uscita, errore, costo) {
      const { error } = await db.rpc("seo_job_esito", { p_id: id, p_stato: stato, p_uscita: uscita, p_errore: errore, p_costo: costo });
      if (error) throw new Error(erroreElaborazioneDb(error));
    },
    async annullata() {
      return false;
    },
    bloccoIncerti: () => bloccoIncertiEditoriali(db),
  };
  let costo = 0;
  for (const a of daEseguire) {
    const r = await eseguiAgente(a, ctx, fornitore, reg, u, altri);
    costo += r.costoUsd;
    if (!r.ok) {
      // checkpoint PARZIALE: le uscite già ottenute (e pagate) restano per la ripresa; l'agente fallito si rifà solo con un nuovo clic
      const conservate = Object.keys(u).filter((k) => agenti.includes(k as AgentePipeline));
      return {
        stato: "fallita",
        esito: "fallito",
        dati: { errore: `agente «${a}»: ${r.messaggio}`.slice(0, 400), agenti, costo, costoIncerto: r.costoIncerto, conservate },
        checkpoint: { uscite: u, ...(passo === "pianificazione" ? { brief } : {}) },
        fatti,
      };
    }
  }
  const extra: Record<string, unknown> = {};
  if (passo === "qa") {
    const qa = u.qa;
    extra.rilieviBloccanti = qa?.rilievi.filter((r) => r.livello === "bloccante").length ?? 0;
    extra.controlliBloccanti = qa?.avvisi.filter((a) => a.livello === "bloccante").length ?? 0;
    extra.nota = `${extra.rilieviBloccanti} rilievi e ${extra.controlliBloccanti} controlli SEO bloccanti da risolvere nella revisione umana.`;
  }
  return { stato: "in_corso", dati: { agenti, ...(daEseguire.length < agenti.length ? { riusati: agenti.filter((a) => !daEseguire.includes(a)) } : {}), costo, fornitore: fornitore.id === "simulato" ? "simulato" : fornitore.modello, ...extra }, checkpoint: { uscite: u, ...(passo === "pianificazione" ? { brief } : {}) }, fatti };
}

/** Bozza nel CMS: crea, o aggiorna la bozza esistente dello stesso URL (nessun duplicato). Un pubblicato passa «da aggiornare». */
async function bozzaCms(db: SupabaseClient, el: RigaElaborazione, attore: Attore): Promise<EsitoPasso> {
  const qa = el.checkpoint.uscite?.qa;
  if (!qa?.bozza || !qa.url) throw new ErrorePasso("proposta del motore incompleta");
  if (qa.url !== el.url) throw new ErrorePasso(`la proposta riguarda ${qa.url}, non ${el.url}`);
  let bozza: DatiVersione = qa.bozza;
  // Magazine: la categoria è obbligatoria. Se la proposta non la porta, si prende quella dichiarata dall'opportunità o dalla voce del
  // piano (testo del contesto); se non ne dichiarano una sola, resta vuota e il controllo del CMS la chiede a una persona.
  if (el.tipo === "magazine" && !categoriaMagazineValida(bozza.categoria)) {
    const c = categoriaMagazineDaTesto(`${el.contesto.titolo} ${el.contesto.argomento}`);
    if (c) bozza = { ...bozza, categoria: c };
  }
  const problemi = controllaStruttura(bozza.contenuto);
  if (problemi.length) throw new ErrorePasso(`struttura non valida: ${problemi.slice(0, 2).map((p) => p.messaggio).join("; ")}`);
  const { archivio } = await archivioCms();
  let cid = el.contenuto_id ?? (await archivio.confronti()).find((x) => x.url === el.url)?.id ?? null;
  let azione: string;
  if (cid) {
    const x = await archivio.leggi(cid);
    if (!x) throw new ErrorePasso("contenuto non trovato");
    let k = x.contenuto;
    const eraPubblicato = k.stato === "pubblicato";
    if (eraPubblicato) k = await archivio.passa(cid, k.revisione, "da_aggiornare", attore);
    if (!["pianificato", "bozza", "da_aggiornare"].includes(k.stato)) throw new ErrorePasso(`il contenuto è «${k.stato}»: riportalo in bozza dalla sua scheda, poi riprendi`);
    k = await archivio.salva(cid, k.revisione, bozza, attore);
    if (k.stato === "pianificato") k = await archivio.passa(cid, k.revisione, "bozza", attore);
    azione = eraPubblicato ? "nuova versione di lavoro (la versione online non cambia)" : "bozza esistente aggiornata";
  } else {
    const c = await archivio.crea({ url: el.url, tipo: el.tipo, dati: bozza, priorita: el.contesto.priorita, dataPrevista: el.contesto.dataPrevista, collaudo: process.env.SEO_CMS_COLLAUDO === "1" }, attore);
    await archivio.passa(c.id, c.revisione, "bozza", attore);
    cid = c.id;
    azione = "bozza creata";
  }
  // collegamento alla voce del piano (priorità e data restano quelle della voce)
  const { data: v } = await db.from("seo_piano_voci").select("url, contenuto_id").eq("url", el.url).maybeSingle();
  if (v && v.contenuto_id !== cid) {
    const l = await db.rpc("seo_piano_collega", { p_url: el.url, p_contenuto: cid });
    if (l.error) throw new ErrorePasso(`bozza salvata ma non collegata al piano: ${erroreElaborazioneDb(l.error)}`);
  }
  return { stato: "in_corso", contenuto: cid, dati: { contenuto: cid, azione, collegataAlPiano: !!v, nota: `${azione[0].toUpperCase()}${azione.slice(1)}${v ? ", collegata alla voce del piano" : ""}.` } };
}
