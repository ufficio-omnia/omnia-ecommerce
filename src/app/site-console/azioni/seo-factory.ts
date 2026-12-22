"use server";

// EDITORIAL FACTORY (report 85): azioni della console sui LOTTI editoriali. Solo una PERSONA amministratrice (richiediAdminAzione e, nel
// database, seo_richiedi_umano). Tre decisioni restano SEPARATE e non si confondono:
//   1. autorizzazione della SPESA del lotto (tetto, «AUTORIZZO»): fa lavorare l'esecutore, non approva nulla;
//   2. approvazioni EDITORIALI (fatti, figure, pagine): sempre elencate una per una, con la frase che riporta il numero esatto;
//   3. PUBBLICAZIONE (immediata o programmata): solo contenuti approvati, con i controlli e la frase «PUBBLICA».
// Nessuna chiamata a pagamento parte da qui: i passi li esegue l'esecutore (rotta cron), un passo alla volta.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { impronta, pubblicazioneSulSitoAttiva, MESSAGGIO_PUBBLICAZIONE_SPENTA, type Attore } from "@/lib/seo-console/cms/tipi";
import { bloccanti, confrontiDalRegistro, controlli } from "@/lib/seo-console/cms/workflow";
import { LOTTI_PROPOSTI, type VocePiano } from "@/lib/seo-console/factory/primo-lotto";
import { avviaVoci, dettaglioLotto, erroreFactoryDb, pubblicaGruppo, urlOnline, type VoceLotto } from "@/lib/seo-console/factory/server";
import { controllaComposizione, fattiApprovabili, figureDecidibili, fraseConferma, genereDa, istanteDaOraRoma, MARGINE_PAGINA_PREDEFINITO, MAX_VOCI, realisticoDi, riservaVoce, prioritaNumero, titoloPulito, type VoceProposta } from "@/lib/seo-console/factory/regole";
import { riprendiDopoFigure } from "@/lib/seo-console/visual/server";
import { REGISTRO } from "@/lib/seo/registro";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/factory";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);
const importo = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));
const conferma = (f: FormData) => String(f.get("conferma") ?? "").trim();
const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });
const aggiorna = (id?: string) => {
  revalidatePath(PAG);
  if (id) revalidatePath(`${PAG}/${id}`);
};

type Opp = { id: string; titolo: string; stato: string; tipo: string; url_proposto: string | null; keyword: string | null; priorita: string };

/** Opportunità rilevate che corrispondono alle voci di una proposta (URL proposto, altrimenti keyword). */
async function opportunitaDellaProposta(db: Awaited<ReturnType<typeof createClient>>, voci: VocePiano[]): Promise<Map<string, Opp>> {
  const { data } = await db.from("seo_opportunita").select("id, titolo, stato, tipo, url_proposto, keyword, priorita").neq("stato", "scartata").limit(1000);
  const opp = (data ?? []) as Opp[];
  const out = new Map<string, Opp>();
  for (const v of voci) {
    const k = (v.cercaKeyword ?? "").toLowerCase();
    const o = opp.find((x) => x.url_proposto === v.url) ?? (k ? opp.find((x) => (x.keyword ?? "").toLowerCase().startsWith(k)) : undefined);
    if (o) out.set(v.url, o);
  }
  return out;
}

/** Approva («pianificata») le opportunità di una proposta di lotto: elencate, con la frase che ne riporta il numero. */
export async function approvaOpportunitaProposta(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const p = LOTTI_PROPOSTI.find((x) => x.chiave === String(form.get("proposta") ?? ""));
  if (!p) return { ok: false, messaggio: "Proposta inesistente." };
  const db = await createClient();
  const mappa = await opportunitaDellaProposta(db, p.voci);
  const daApprovare = [...mappa.values()].filter((o) => o.stato === "nuova");
  if (!daApprovare.length) return { ok: true, messaggio: "Nessuna opportunità da approvare: sono già tutte «pianificate» (o la voce nasce dal piano)." };
  const attesa = fraseConferma("APPROVO", daApprovare.length, "OPPORTUNITÀ");
  if (conferma(form) !== attesa) return { ok: false, messaggio: `Per approvare queste ${daApprovare.length} opportunità scrivi «${attesa}». Elenco: ${daApprovare.map((o) => titoloPulito(o.titolo)).join(" · ").slice(0, 900)}` };
  const errori: string[] = [];
  for (const o of daApprovare) {
    const { error } = await db.rpc("seo_opportunita_decidi", { p_id: o.id, p_stato: "pianificata", p_motivo: `Editorial Factory: ${p.titolo}` });
    if (error) errori.push(`${titoloPulito(o.titolo)}: ${erroreFactoryDb(error)}`);
  }
  aggiorna();
  return { ok: !errori.length, messaggio: `Approvate ${daApprovare.length - errori.length} opportunità su ${daApprovare.length}.${errori.length ? ` Non approvate: ${errori.join("; ").slice(0, 500)}` : ""} Nessuna spesa autorizzata.` };
}

/** Crea un lotto da una proposta (pilota, lotto 2, lotto 3, commerciale). Nessuna spesa: il lotto nasce «preparato». */
export async function creaLottoDaProposta(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const p = LOTTI_PROPOSTI.find((x) => x.chiave === String(form.get("proposta") ?? ""));
  if (!p) return { ok: false, messaggio: "Proposta inesistente." };
  const db = await createClient();
  const mappa = await opportunitaDellaProposta(db, p.voci);
  const nonApprovate = p.voci.filter((v) => mappa.get(v.url)?.stato === "nuova");
  if (nonApprovate.length) return { ok: false, messaggio: `Prima approva le opportunità del lotto (${nonApprovate.length} ancora «nuove»): ${nonApprovate.map((v) => v.url).join(", ").slice(0, 600)}.` };
  const voci: VoceProposta[] = p.voci.map((v) => ({ url: v.url, genere: v.genere, titolo: v.titolo, keyword: v.keyword, priorita: v.priorita, stima: riservaVoce(v.genere, MARGINE_PAGINA_PREDEFINITO), opportunita: mappa.get(v.url)?.id ?? null }));
  // 86-bis: pagine elaborate insieme scelte da chi crea il lotto (1–3, come per il lotto personalizzato); prima era sempre 2
  const concorrenza = Math.max(1, Math.min(3, intero(form.get("concorrenza")) ?? 2));
  return creaInterna(db, p.titolo, p.obiettivo, p.composizione, concorrenza, voci);
}

/** Crea un lotto personalizzato dalle opportunità APPROVATE scelte (5, 10, 20, 50 o un numero a scelta). */
export async function creaLottoPersonalizzato(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const titolo = String(form.get("titolo") ?? "").trim().slice(0, 160);
  const obiettivo = String(form.get("obiettivo") ?? "").trim().slice(0, 1000);
  const dimensione = intero(form.get("dimensione"));
  const concorrenza = Math.max(1, Math.min(3, intero(form.get("concorrenza")) ?? 2));
  const scelte = form.getAll("opportunita").map(String).filter((x) => UUID.test(x));
  if (titolo.length < 3) return { ok: false, messaggio: "Indica un titolo del lotto." };
  if (!dimensione || dimensione < 1 || dimensione > MAX_VOCI) return { ok: false, messaggio: `Dimensione del lotto tra 1 e ${MAX_VOCI}.` };
  if (scelte.length !== dimensione) return { ok: false, messaggio: `Hai scelto ${scelte.length} opportunità: il lotto da ${dimensione} ne richiede esattamente ${dimensione}.` };
  const db = await createClient();
  const { data } = await db.from("seo_opportunita").select("id, titolo, stato, tipo, url_proposto, keyword, priorita").in("id", scelte);
  const opp = (data ?? []) as Opp[];
  const errori = opp.filter((o) => o.stato !== "pianificata").map((o) => `«${titoloPulito(o.titolo)}» non è approvata`);
  const senzaUrl = opp.filter((o) => !o.url_proposto).map((o) => `«${titoloPulito(o.titolo)}» non ha un URL proposto`);
  if (errori.length || senzaUrl.length) return { ok: false, messaggio: `Lotto non creato: ${[...errori, ...senzaUrl].slice(0, 5).join("; ")}.` };
  const registro = new Set(REGISTRO.map((r) => r.url));
  const voci: VoceProposta[] = opp.map((o) => {
    const genere = genereDa(o.url_proposto!, o.tipo, registro.has(o.url_proposto!));
    return { url: o.url_proposto!, genere, titolo: titoloPulito(o.titolo), keyword: o.keyword ?? "", priorita: prioritaNumero(o.priorita), stima: riservaVoce(genere, MARGINE_PAGINA_PREDEFINITO), opportunita: o.id };
  });
  return creaInterna(db, titolo, obiettivo, "personalizzato", concorrenza, voci);
}

async function creaInterna(db: Awaited<ReturnType<typeof createClient>>, titolo: string, obiettivo: string, composizione: string, concorrenza: number, voci: VoceProposta[]): Promise<EsitoAzione> {
  const { data: aperte } = await db.from("seo_lotti_voci").select("url").in("stato", ["in_attesa", "avviata"]);
  const online = new Set([...REGISTRO.map((r) => r.url), ...(await urlOnline(db))]);
  const problemi = controllaComposizione(voci, new Set(((aperte ?? []) as { url: string }[]).map((r) => r.url)), online);
  if (problemi.length) return { ok: false, messaggio: `Lotto non creato: ${problemi.slice(0, 5).join("; ")}.` };
  const { data, error } = await db.rpc("seo_lotto_crea", {
    p_titolo: titolo, p_obiettivo: obiettivo, p_composizione: composizione, p_concorrenza: concorrenza, p_margine: MARGINE_PAGINA_PREDEFINITO,
    p_voci: voci.map((v) => ({ url: v.url, genere: v.genere, titolo: v.titolo, keyword: v.keyword, priorita: v.priorita, stima: v.stima, opportunita: v.opportunita ?? null, voce: v.voce ?? null })),
  });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(String(data));
  const riserva = voci.reduce((s, v) => s + v.stima, 0);
  return { ok: true, messaggio: `Lotto creato con ${voci.length} pagine: preventivo realistico ${realisticoDi(voci.map((v) => v.genere)).toFixed(2)} USD, riserva prudente ${riserva.toFixed(2)} USD (il tetto non può essere più basso). È «preparato»: nessuna spesa finché non autorizzi il tetto dalla sua pagina.` };
}

/** Autorizzazione della SPESA del lotto («AUTORIZZO») e avvio delle pagine. Non approva fatti, pagine né pubblicazioni. */
export async function avviaLotto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const tetto = importo(form.get("tetto"));
  if (!UUID.test(id) || revisione === null || !Number.isFinite(tetto)) return { ok: false, messaggio: "Richiesta non valida." };
  if (conferma(form) !== "AUTORIZZO") return { ok: false, messaggio: "Per autorizzare la spesa del lotto scrivi «AUTORIZZO». Nessuna chiamata è partita." };
  const db = await createClient();
  const { error } = await db.rpc("seo_lotto_avvia", { p_id: id, p_revisione: revisione, p_tetto: tetto });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  const d = await dettaglioLotto(db, id);
  if (!d) return { ok: false, messaggio: "Lotto inesistente." };
  const r = await avviaVoci(db, d.lotto, d.voci as VoceLotto[]);
  aggiorna(id);
  return {
    ok: true,
    messaggio: `Spesa autorizzata fino a ${tetto.toFixed(2)} USD. Pagine avviate: ${r.avviate}.${r.problemi.length ? ` Restano in attesa (${r.problemi.length}): ${r.problemi.slice(0, 4).join(" · ")}` : ""} L'esecutore lavora da solo un passo alla volta (anche a browser chiuso), se è acceso.`,
  };
}

/** Riprova l'avvio delle pagine rimaste «in attesa» (per esempio dopo aver approvato un'opportunità). */
export async function avviaVociInAttesa(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const d = await dettaglioLotto(db, id);
  if (!d) return { ok: false, messaggio: "Lotto inesistente." };
  if (d.lotto.stato !== "in_corso") return { ok: false, messaggio: "Il lotto non è in corso." };
  const r = await avviaVoci(db, d.lotto, d.voci as VoceLotto[]);
  aggiorna(id);
  return { ok: !r.problemi.length, messaggio: `Pagine avviate: ${r.avviate}.${r.problemi.length ? ` Ancora in attesa: ${r.problemi.slice(0, 4).join(" · ")}` : ""}` };
}

export async function fermaLotto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_lotto_ferma", { p_id: id, p_motivo: String(form.get("motivo") ?? "").slice(0, 300) });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Lotto fermato: nessun passo nuovo parte; quelli già in corso finiscono e registrano il costo." };
}

export async function riprendiLotto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  if (!UUID.test(id) || revisione === null) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_lotto_riprendi", { p_id: id, p_revisione: revisione });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Lotto ripreso. Le pagine sospese restano sospese finché non le riammetti una per una." };
}

export async function tettoLotto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const tetto = importo(form.get("tetto"));
  if (!UUID.test(id) || revisione === null || !Number.isFinite(tetto)) return { ok: false, messaggio: "Richiesta non valida." };
  if (conferma(form) !== "AUTORIZZO") return { ok: false, messaggio: "Per cambiare il tetto del lotto scrivi «AUTORIZZO»." };
  const { error } = await (await createClient()).rpc("seo_lotto_tetto", { p_id: id, p_revisione: revisione, p_tetto: tetto });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: `Nuovo tetto del lotto: ${tetto.toFixed(2)} USD.` };
}

export async function chiudiLotto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  if (conferma(form) !== "CHIUDI") return { ok: false, messaggio: "Per chiudere il lotto scrivi «CHIUDI». Contenuti, costi e storico restano." };
  const { error } = await (await createClient()).rpc("seo_lotto_chiudi", { p_id: id, p_esito: String(form.get("esito") ?? "concluso") === "annullato" ? "annullato" : "concluso" });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Lotto chiuso." };
}

export async function escludiVoce(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const voce = intero(form.get("voce"));
  const id = String(form.get("id") ?? "");
  if (voce === null || !UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_lotto_voce_escludi", { p_voce: voce, p_motivo: String(form.get("motivo") ?? "").slice(0, 300) });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Pagina esclusa dal lotto: ciò che è già stato prodotto resta." };
}

/** Riammette una pagina sospesa; se la sua elaborazione era interrotta la riprende dal checkpoint (passi conclusi non ripetuti). */
export async function riammettiVoce(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const voce = intero(form.get("voce"));
  const id = String(form.get("id") ?? "");
  if (voce === null || !UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const { data: v } = await db.from("seo_lotti_voci").select("elaborazione_id").eq("id", voce).maybeSingle();
  if (v?.elaborazione_id) {
    const { data: e } = await db.from("seo_elaborazioni").select("stato, revisione").eq("id", v.elaborazione_id).maybeSingle();
    if (e?.stato === "fallita") {
      const r = await db.rpc("seo_elaborazione_riprendi", { p_id: v.elaborazione_id, p_revisione: e.revisione });
      if (r.error) return { ok: false, messaggio: erroreFactoryDb(r.error) };
    }
  }
  const { error } = await db.rpc("seo_lotto_voce_riammetti", { p_voce: voce });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Pagina riammessa: l'esecutore riparte dal suo checkpoint." };
}

// ───── Centro di revisione del lotto ─────
/** Fatti: approvazione o rifiuto, singolo o multiplo. Solo fatti VERIFICATI dal codice; la frase riporta il numero esatto. */
export async function decidiFatti(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const esito = String(form.get("esito") ?? "") === "respinto" ? "respinto" : "approvato";
  const scelti = form.getAll("fatto").map((x) => intero(x)).filter((x): x is number => x !== null);
  if (!UUID.test(id) || !scelti.length) return { ok: false, messaggio: "Scegli almeno un fatto." };
  const db = await createClient();
  const d = await dettaglioLotto(db, id);
  if (!d) return { ok: false, messaggio: "Lotto inesistente." };
  const { approvabili, esclusi } = fattiApprovabili(d.fatti, scelti);
  if (!approvabili.length) return { ok: false, messaggio: `Nessun fatto ammissibile: ${esclusi.map((e) => `#${e.id} ${e.motivo}`).join("; ").slice(0, 500)}` };
  const attesa = fraseConferma(esito === "approvato" ? "APPROVO" : "RESPINGO", approvabili.length, "FATTI");
  if (conferma(form) !== attesa) return { ok: false, messaggio: `Scrivi «${attesa}» per ${esito === "approvato" ? "approvare" : "respingere"} esattamente: ${approvabili.map((f) => `#${f.id}`).join(", ")}.` };
  for (const f of approvabili) {
    const { error } = await db.rpc("seo_ricerca_fatto_rivedi", { p_fatto: f.id, p_esito: esito });
    if (error) return { ok: false, messaggio: `Interrotto al fatto #${f.id}: ${erroreFactoryDb(error)}` };
  }
  // le elaborazioni in attesa di fonti senza più fatti da rivedere ripartono dal checkpoint
  const ripartite = await riprendiInAttesa(db, id, "in_attesa_verifica_fonti");
  aggiorna(id);
  return { ok: true, messaggio: `${esito === "approvato" ? "Approvati" : "Respinti"} ${approvabili.length} fatti${esclusi.length ? ` (esclusi ${esclusi.length}: ${esclusi.slice(0, 3).map((e) => `#${e.id} ${e.motivo}`).join("; ")})` : ""}. Pagine ripartite: ${ripartite}.` };
}

/** Figure: approvazione o rifiuto, singolo o multiplo (solo figure in bozza delle pagine del lotto). */
export async function decidiFigure(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const stato = String(form.get("esito") ?? "") === "ritirato" ? "ritirato" : "approvato";
  const scelte = form.getAll("figura").map(String).filter((x) => UUID.test(x));
  if (!UUID.test(id) || !scelte.length) return { ok: false, messaggio: "Scegli almeno una figura." };
  const db = await createClient();
  const d = await dettaglioLotto(db, id);
  if (!d) return { ok: false, messaggio: "Lotto inesistente." };
  const { ok, esclusi } = figureDecidibili(d.figure, scelte);
  if (!ok.length) return { ok: false, messaggio: `Nessuna figura decidibile: ${esclusi.map((e) => e.motivo).join("; ").slice(0, 300)}` };
  const attesa = fraseConferma(stato === "approvato" ? "APPROVO" : "RESPINGO", ok.length, "FIGURE");
  if (conferma(form) !== attesa) return { ok: false, messaggio: `Scrivi «${attesa}» per decidere esattamente queste ${ok.length} figure.` };
  for (const f of ok) {
    const { error } = await db.rpc("seo_visual_stato", { p_id: f, p_stato: stato });
    if (error) return { ok: false, messaggio: `Interrotto: ${erroreFactoryDb(error)}` };
  }
  const ripartite = await riprendiInAttesa(db, id, "in_attesa_approvazione_visual");
  aggiorna(id);
  return { ok: true, messaggio: `${stato === "approvato" ? "Approvate" : "Rifiutate"} ${ok.length} figure. Pagine ripartite: ${ripartite}. Per rigenerare una sola figura usa la sua scheda nel Visual.` };
}

async function riprendiInAttesa(db: Awaited<ReturnType<typeof createClient>>, lotto: string, stato: "in_attesa_verifica_fonti" | "in_attesa_approvazione_visual"): Promise<number> {
  const { data: voci } = await db.from("seo_lotti_voci").select("elaborazione_id").eq("lotto_id", lotto).eq("stato", "avviata").not("elaborazione_id", "is", null);
  const ids = ((voci ?? []) as { elaborazione_id: string }[]).map((v) => v.elaborazione_id);
  if (!ids.length) return 0;
  if (stato === "in_attesa_approvazione_visual") return riprendiDopoFigure(db, { elaborazioni: ids }); // stessa regola della scheda della figura
  const { data: el } = await db.from("seo_elaborazioni").select("id, revisione").in("id", ids).eq("stato", stato);
  let n = 0;
  for (const e of (el ?? []) as { id: string; revisione: number }[]) {
    const r = await db.rpc("seo_elaborazione_riprendi", { p_id: e.id, p_revisione: e.revisione }); // rifiuta se restano fatti da rivedere
    if (!r.error) n++;
  }
  return n;
}

/**
 * Approvazione EDITORIALE multipla: solo pagine «in approvazione», ciascuna con l'impronta della versione mostrata in console (se la
 * versione cambia nel frattempo quella pagina non si approva). Non pubblica nulla.
 */
export async function approvaPagine(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const scelte = form.getAll("contenuto").map(String).filter((x) => UUID.test(x));
  if (!UUID.test(id) || !scelte.length) return { ok: false, messaggio: "Scegli almeno una pagina." };
  const attesa = fraseConferma("APPROVO", scelte.length, "PAGINE");
  if (conferma(form) !== attesa) return { ok: false, messaggio: `Scrivi «${attesa}»: approvi la versione mostrata di ciascuna pagina scelta (non la pubblichi).` };
  const { archivio } = await archivioCms();
  const altri = [...confrontiDalRegistro(), ...(await archivio.confronti())];
  const fatte: string[] = [];
  const escluse: string[] = [];
  for (const c of scelte) {
    const x = await archivio.leggi(c);
    if (!x) continue;
    const vista = String(form.get(`impronta_${c}`) ?? "");
    if (x.contenuto.stato !== "in_approvazione") escluse.push(`${x.contenuto.url}: stato «${x.contenuto.stato}»`);
    else if (vista !== impronta(x.lavoro)) escluse.push(`${x.contenuto.url}: versione cambiata dopo la lettura`);
    else {
      const problemi = bloccanti(controlli(c, x.contenuto.tipo, x.contenuto.url, x.lavoro, altri));
      if (problemi.length) escluse.push(`${x.contenuto.url}: ${problemi.slice(0, 2).map((p) => p.messaggio).join("; ")}`);
      else {
        try {
          await archivio.passa(c, x.contenuto.revisione, "approvato", attoreDa(admin), vista);
          fatte.push(x.contenuto.url);
        } catch (e) {
          escluse.push(`${x.contenuto.url}: ${(e instanceof Error ? e.message : String(e)).replace(/^seo: /, "").slice(0, 120)}`);
        }
      }
    }
  }
  aggiorna(id);
  return { ok: fatte.length > 0, messaggio: `Approvate ${fatte.length} pagine${fatte.length ? ` (${fatte.join(", ")})` : ""}.${escluse.length ? ` Non approvate: ${escluse.join("; ").slice(0, 600)}` : ""} Nulla è stato pubblicato.` };
}

/** Pubblicazione MULTIPLA immediata: solo pagine approvate che superano i controlli; le altre sono escluse con il motivo. */
export async function pubblicaPagine(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA };
  const id = String(form.get("id") ?? "");
  const scelte = [...new Set(form.getAll("contenuto").map(String).filter((x) => UUID.test(x)))];
  if (!UUID.test(id) || !scelte.length) return { ok: false, messaggio: "Scegli almeno una pagina approvata." };
  const attesa = fraseConferma("PUBBLICA", scelte.length, "PAGINE");
  if (conferma(form) !== attesa) return { ok: false, messaggio: `Scrivi «${attesa}» per pubblicare esattamente le pagine scelte.` };
  const r = await pubblicaGruppo(await createClient(), scelte, attoreDa(admin));
  aggiorna(id);
  return {
    ok: r.pubblicate.length > 0,
    messaggio: `Pubblicate ${r.pubblicate.length} pagine${r.pubblicate.length ? ` (${r.pubblicate.map((p) => p.url).join(", ")})` : ""}: cache invalidata, sitemap, HUB e correlati si aggiornano dal CMS. Verifica degli URL da «Pubblicazioni sul sito».${r.escluse.length ? ` Escluse: ${r.escluse.join("; ").slice(0, 600)}` : ""}`,
  };
}

/** Pubblicazione PROGRAMMATA: la persona sceglie data e ora; all'ora indicata il servizio pubblica SOLO se la versione è la stessa. */
export async function programmaPagine(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  // come la pubblicazione immediata: con il CMS pubblico spento una programmazione porterebbe a «pubblicato» una pagina che non è online
  if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA };
  const id = String(form.get("id") ?? "");
  const scelte = [...new Set(form.getAll("contenuto").map(String).filter((x) => UUID.test(x)))];
  const quando = String(form.get("quando") ?? "");
  const il = istanteDaOraRoma(quando); // data e ora scelte dalla persona, lette come ora di Roma (mai un'ora presunta)
  if (!UUID.test(id) || !scelte.length || !il) return { ok: false, messaggio: "Scegli le pagine e una data con ora (ora di Roma)." };
  const attesa = fraseConferma("PROGRAMMA", scelte.length, "PAGINE");
  if (conferma(form) !== attesa) return { ok: false, messaggio: `Scrivi «${attesa}» per programmare esattamente le pagine scelte.` };
  const db = await createClient();
  const { archivio } = await archivioCms();
  const fatte: string[] = [];
  const escluse: string[] = [];
  for (const c of scelte) {
    const x = await archivio.leggi(c);
    if (!x || x.contenuto.stato !== "approvato" || x.contenuto.versioneApprovata === null || !x.contenuto.improntaApprovata) {
      escluse.push(`${x?.contenuto.url ?? c}: non approvato`);
      continue;
    }
    const { error } = await db.rpc("seo_pubblicazione_programma", { p_contenuto: c, p_versione: x.contenuto.versioneApprovata, p_impronta: x.contenuto.improntaApprovata, p_il: il.toISOString(), p_lotto: id });
    if (error) escluse.push(`${x.contenuto.url}: ${erroreFactoryDb(error)}`);
    else fatte.push(x.contenuto.url);
  }
  aggiorna(id);
  return { ok: fatte.length > 0, messaggio: `Programmate ${fatte.length} pagine per ${quando.replace("T", " ")} (ora italiana). All'ora indicata si pubblicano solo se la versione approvata non è cambiata e i controlli passano.${escluse.length ? ` Escluse: ${escluse.join("; ").slice(0, 500)}` : ""}` };
}

export async function annullaProgrammata(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const p = intero(form.get("programmata"));
  if (!UUID.test(id) || p === null) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_pubblicazione_programmata_annulla", { p_id: p });
  if (error) return { ok: false, messaggio: erroreFactoryDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Pubblicazione programmata annullata." };
}
