"use server";

// Motore multiagente SEO & GEO (FASE 09 M4). Solo una persona amministratrice avvia, annulla e trasforma un risultato in bozza del CMS.
// Spesa: il codice ferma il motore se non è attivato, se i tetti sono a zero o manca la chiave dedicata; il database ricontrolla tetti e
// stato a ogni job (seo_job_crea). Il fornitore simulato funziona solo nel collaudo locale. Nessun agente approva o pubblica.
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { ErroreCms } from "@/lib/seo-console/cms/archivio";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { controllaStruttura } from "@/lib/seo-console/cms/sanitizza";
import { urlDi, type Attore, type DatiVersione, type TipoCms } from "@/lib/seo-console/cms/tipi";
import { confrontiDalRegistro, type Confronto } from "@/lib/seo-console/cms/workflow";
import { leggiConfigMotore, leggiConfigurazione, leggiMotore, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { PIPELINE_BOZZA, eModello } from "@/lib/seo-console/motore/agenti";
import { leggiBrief } from "@/lib/seo-console/motore/brief";
import { fornitoreDa, LIMITE_AZIONE_MOTORE_MS, motiviBloccoMotore, PREZZI } from "@/lib/seo-console/motore/fornitori";
import { bloccoIncertiEditoriali } from "@/lib/seo-console/motore/porta-job-db";
import { eseguiPipeline, type RegistroJob } from "@/lib/seo-console/motore/orchestratore";
import { RESPONSABILITA_MODELLO, type ConfigMotore, type Contesto, type PaginaNota } from "@/lib/seo-console/motore/tipi";
import { REGISTRO } from "@/lib/seo/registro";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/motore";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Motore non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Configurazione modificata nel frattempo: ricarica la pagina." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const numero = (v: FormDataEntryValue | null) => Number(String(v ?? "0").replace(",", "."));
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);

export async function salvaConfigMotore(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const fornitore = form.get("fornitore") === "anthropic" ? "anthropic" : "simulato";
  const modello = String(form.get("modello") ?? "");
  const perJob = numero(form.get("tetto_job"));
  const mese = numero(form.get("tetto_mese"));
  if (!PREZZI[modello]) return { ok: false, messaggio: "Modello non previsto." };
  if (!Number.isFinite(perJob) || !Number.isFinite(mese) || perJob < 0 || perJob > 20 || mese < 0 || mese > 500 || perJob > mese) return { ok: false, messaggio: "Tetti non validi: per job 0–20 USD, mensile 0–500 USD, per job non oltre il mensile." };
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per attivare il motore a pagamento scrivi «ATTIVA»." };
  // AUT-5 BIS RELEASE: senza la configurazione «budget» seo_job_crea non controlla le categorie e il motore editoriale potrebbe spendere
  // insieme all'analisi strategica. Il motore a pagamento si accende solo DOPO il budget per categoria (lettura fallita = rifiuto).
  if (attivo && fornitore === "anthropic" && (await leggiConfigurazione("budget", {})).revisione === null)
    return { ok: false, messaggio: "Salva prima il budget per categoria (Impostazioni): senza budget il database non separa le categorie. Motore non attivato." };
  // FASE 09 BIS: modello per responsabilità (vuoto = il predefinito); solo modelli del listino
  const modelli: NonNullable<ConfigMotore["modelli"]> = {};
  for (const [r] of RESPONSABILITA_MODELLO) {
    const m = String(form.get(`modello_${r}`) ?? "").trim();
    if (!m) continue;
    if (!PREZZI[m]) return { ok: false, messaggio: `Modello non previsto per ${r}.` };
    modelli[r] = m;
  }
  const valore: ConfigMotore = { attivo, fornitore, modello, ...(Object.keys(modelli).length ? { modelli } : {}), tettoPerJobUsd: perJob, tettoMensileUsd: mese };
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "motore", p_revisione: intero(form.get("revisione")), p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: "Configurazione salvata. Nessun job è stato avviato." };
}

/** Avvia la pipeline «bozza» su un brief (manuale o da una voce del piano editoriale). Esecuzione sincrona, job registrati uno per uno. */
export async function avviaMotore(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const voce = String(form.get("voce") ?? "").trim();
  // FASE 09 BIS: avvio da un'opportunità del Growth Engine e «migliora la pagina esistente» (nuova versione di un contenuto del CMS)
  const opportunita = UUID.test(String(form.get("opportunita") ?? "")) ? String(form.get("opportunita")) : null;
  const migliora = String(form.get("migliora") ?? "").trim().slice(0, 200) || null;
  const origine = migliora ? { tipo: "miglioramento" as const, riferimento: migliora, opportunita } : opportunita ? { tipo: "opportunita" as const, riferimento: opportunita, opportunita } : voce ? { tipo: "piano" as const, riferimento: voce.slice(0, 200) } : { tipo: "manuale" as const, riferimento: null };
  // AUT-6A BIS (lacuna 8): «Genera nuovo contenuto» solo da un'opportunità APPROVATA; il database lo ricontrolla (seo_job_crea)
  if (opportunita) {
    const { data: o } = await (await createClient()).from("seo_opportunita").select("stato").eq("id", opportunita).maybeSingle();
    if (!o || o.stato !== "pianificata") return { ok: false, messaggio: "Opportunità non approvata: decidi prima «Pianifica» (nessun job creato)." };
  }
  const { brief, errori } = leggiBrief((k) => String(form.get(k) ?? "").trim(), origine);
  if (!brief) return { ok: false, messaggio: `Brief non valido: ${errori.slice(0, 3).join("; ")}.` };
  const url = urlDi(brief.tipo, brief.slug);
  if (migliora && migliora !== url) return { ok: false, messaggio: "Per migliorare una pagina, tipologia e slug devono restare quelli della pagina." };
  if (REGISTRO.some((s) => s.url === url)) return { ok: false, messaggio: migliora ? "La pagina è nel codice (Master Registry): per migliorarla con il motore va prima trasferita al CMS." : "URL già gestito dal Master Registry." };
  let altri: Confronto[] = confrontiDalRegistro();
  try {
    const { archivio } = await archivioCms();
    const cms = await archivio.confronti();
    const presente = cms.some((c) => c.url === url);
    if (presente && !migliora) return { ok: false, messaggio: `URL già presente nel CMS: ${url}. Per migliorarlo usa «Migliora la pagina esistente».` };
    if (!presente && migliora) return { ok: false, messaggio: `Nessun contenuto del CMS su ${url}.` };
    // la pagina da migliorare non è un «doppione» di se stessa
    altri = [...altri, ...cms.filter((c) => c.url !== migliora)];
  } catch {
    return { ok: false, messaggio: "Archivio del CMS non disponibile." };
  }
  const { valore: cfg } = await leggiConfigMotore();
  const { disponibile, spesoMeseUsd } = await leggiMotore();
  if (!disponibile) return { ok: false, messaggio: "Motore non disponibile: la migrazione della FASE 09 non è applicata." };
  // AUT-2: una scadenza unica per tutte le richieste della pipeline sincrona, sotto il limite della funzione (300 s)
  const fornitore = fornitoreDa(cfg, process.env, { scadenza: Date.now() + LIMITE_AZIONE_MOTORE_MS });
  const pagine: PaginaNota[] = altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw }));
  const ctx: Contesto = { brief, pagine, oggi: new Date().toISOString().slice(0, 10) };
  // stima prudente dell'intera pipeline (il piano non c'è ancora: margine sul prompt della scrittura)
  const stima = PIPELINE_BOZZA.filter(eModello).reduce((s, a) => s + fornitore.stima(a, ctx, {}) * (a === "pianificazione" ? 1 : 1.2), 0);
  const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stima);
  if (motivi.length) return { ok: false, messaggio: `Motore fermo: ${motivi.join("; ")}. Nessun job creato.` };
  const db = await createClient();
  const pipeline = randomUUID();
  const reg: RegistroJob = {
    async crea(agente, ingresso, forn, costo, versione) {
      const { data, error } = await db.rpc("seo_job_crea", { p_pipeline: pipeline, p_agente: agente, p_opportunita: opportunita, p_contenuto: null, p_ingresso: ingresso, p_fornitore: forn, p_costo_stimato: costo, p_versione: versione });
      if (error) throw new Error(erroreDb(error));
      return data as string;
    },
    async esito(id, stato, uscita, errore, costo) {
      const { error } = await db.rpc("seo_job_esito", { p_id: id, p_stato: stato, p_uscita: uscita, p_errore: errore, p_costo: costo });
      if (error) throw new Error(erroreDb(error));
    },
    async annullata() {
      const { count } = await db.from("seo_job_agenti").select("id", { count: "exact", head: true }).eq("pipeline", pipeline).eq("stato", "annullato");
      return (count ?? 0) > 0;
    },
    bloccoIncerti: () => bloccoIncertiEditoriali(db),
  };
  const esito = await eseguiPipeline(ctx, fornitore, reg, altri);
  revalidatePath(PAG);
  const costo = esito.costoIncerto ? ` Costo noto: ${esito.costoUsd.toFixed(4)} USD, più una richiesta dal costo INCERTO (prenotazione mantenuta fino alla riconciliazione).` : esito.costoUsd ? ` Costo: ${esito.costoUsd.toFixed(4)} USD.` : "";
  if (esito.stato === "in_attesa_di_revisione") {
    const qa = esito.uscite.qa;
    const b = qa?.rilievi.filter((r) => r.livello === "bloccante").length ?? 0;
    return { ok: true, messaggio: `Pipeline completata (${fornitore.id === "simulato" ? "fornitore SIMULATO" : fornitore.modello}): proposta in attesa di revisione per ${url}; ${b} rilievi bloccanti, ${qa?.avvisi.filter((a) => a.livello === "bloccante").length ?? 0} controlli SEO bloccanti.${costo}` };
  }
  return { ok: false, messaggio: `Pipeline ${esito.stato} all'agente «${esito.agente}»: ${esito.messaggio}.${costo}` };
}

export async function annullaPipeline(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("pipeline") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const { data, error } = await (await createClient()).rpc("seo_job_annulla", { p_pipeline: id });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Job annullati: ${data ?? 0}.` };
}

/** Una PERSONA trasforma la proposta in una bozza del CMS (stato «bozza»): da lì valgono editor, verifica, approvazione e pubblicazione. */
export async function creaBozzaDaMotore(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("pipeline") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const { data, error } = await (await createClient()).from("seo_job_agenti").select("id, ingresso, uscita, stato").eq("pipeline", id).eq("agente", "qa").maybeSingle();
  if (error) return { ok: false, messaggio: erroreDb(error) };
  if (!data || data.stato !== "in_attesa_di_revisione") return { ok: false, messaggio: "La pipeline non ha una proposta in attesa di revisione." };
  const uscita = data.uscita as { bozza?: DatiVersione; url?: string; revisione?: unknown } | null;
  // AUT-2 BIS: una proposta di revisione di una pagina del registro (A1) non diventa MAI una bozza del CMS (niente trasferimento)
  if (uscita?.revisione) return { ok: false, messaggio: "Proposta di revisione di una pagina del registro: si confronta e si approva da «Revisioni», poi si applica al codice. Nessuna bozza nel CMS." };
  const brief = (data.ingresso as { brief?: { tipo?: TipoCms; origine?: { tipo?: string; riferimento?: string | null } } }).brief;
  const tipo = brief?.tipo;
  if (!uscita?.bozza || !uscita.url || !tipo) return { ok: false, messaggio: "Proposta incompleta." };
  const problemi = controllaStruttura(uscita.bozza.contenuto);
  if (problemi.length) return { ok: false, messaggio: `Struttura non valida: ${problemi.slice(0, 2).map((p) => p.messaggio).join("; ")}.` };
  const attore: Attore = { tipo: "amministratore", id: admin.userId, email: admin.email };
  if (brief?.origine?.tipo === "miglioramento") {
    // nuova VERSIONE del contenuto esistente: un pubblicato passa «da aggiornare» (online resta la versione pubblicata), poi bozza.
    try {
      const { archivio } = await archivioCms();
      const id = (await archivio.confronti()).find((c) => c.url === uscita.url)?.id;
      if (!id) return { ok: false, messaggio: `Il contenuto ${uscita.url} non è più nel CMS.` };
      const letto = await archivio.leggi(id);
      if (!letto) return { ok: false, messaggio: "Contenuto non trovato." };
      let c = letto.contenuto;
      if (c.stato === "pubblicato") c = await archivio.passa(id, c.revisione, "da_aggiornare", attore);
      if (!["pianificato", "bozza", "da_aggiornare"].includes(c.stato)) return { ok: false, messaggio: `Il contenuto è «${c.stato}»: riportalo in bozza dalla sua scheda prima di applicare la proposta.` };
      await archivio.salva(id, c.revisione, uscita.bozza, attore);
      revalidatePath(PAG);
      revalidatePath("/seo-geo/contenuti");
      return { ok: true, messaggio: `Nuova versione di lavoro per ${uscita.url} (stato «bozza»). La versione online non cambia finché una persona non approva e ripubblica dalla scheda del contenuto.` };
    } catch (e) {
      return { ok: false, messaggio: e instanceof ErroreCms ? e.message : "Archivio del CMS non disponibile." };
    }
  }
  try {
    const { archivio } = await archivioCms();
    const db = await createClient();
    // AUT-6A BIS (lacuna 4): priorità e data dalla voce del piano; una bozza già presente per lo stesso URL si aggiorna (nessun duplicato)
    const { data: voce } = await db.from("seo_piano_voci").select("url, priorita, data_prevista, contenuto_id").eq("url", uscita.url).maybeSingle();
    const esistente = voce?.contenuto_id ?? (await archivio.confronti()).find((x) => x.url === uscita.url)?.id ?? null;
    let id: string;
    if (esistente) {
      const letto = await archivio.leggi(esistente);
      if (!letto) return { ok: false, messaggio: "Contenuto non trovato." };
      if (!["pianificato", "bozza", "da_aggiornare"].includes(letto.contenuto.stato)) return { ok: false, messaggio: `Esiste già un contenuto «${letto.contenuto.stato}» su ${uscita.url}: usa «Migliora la pagina esistente» o riportalo in bozza.` };
      let c = await archivio.salva(esistente, letto.contenuto.revisione, uscita.bozza, attore);
      if (c.stato === "pianificato") c = await archivio.passa(esistente, c.revisione, "bozza", attore);
      id = esistente;
    } else {
      const c = await archivio.crea({ url: uscita.url, tipo, dati: uscita.bozza, priorita: (voce?.priorita as "P1" | "P2" | "P3" | undefined) ?? "P2", dataPrevista: voce?.data_prevista ?? null, collaudo: process.env.SEO_CMS_COLLAUDO === "1" }, attore);
      await archivio.passa(c.id, c.revisione, "bozza", attore);
      id = c.id;
    }
    if (voce && voce.contenuto_id !== id) await db.rpc("seo_piano_collega", { p_url: uscita.url, p_contenuto: id });
    revalidatePath(PAG);
    revalidatePath("/seo-geo/contenuti");
    revalidatePath("/seo-geo/piano");
    return { ok: true, messaggio: `${esistente ? "Bozza esistente aggiornata" : "Bozza creata"} nel CMS: ${uscita.url} (stato «bozza»)${voce ? ", collegata alla voce del piano (priorità e data della voce)" : ""}. Approvazione e pubblicazione restano nella scheda del contenuto.` };
  } catch (e) {
    return { ok: false, messaggio: e instanceof ErroreCms ? e.message : "Archivio del CMS non disponibile." };
  }
}
