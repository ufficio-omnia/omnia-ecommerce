"use server";

// Revisione A1 delle pagine del Master Registry (AUT-2 BIS). Solo una persona amministratrice avvia, prosegue o annulla. Il motore è
// quello esistente (stessi agenti, stesse protezioni economiche, stesso seo_job_crea): cambia solo il brief (pagina attuale + opportunità
// approvate) e la composizione finale. La pipeline va A PASSI: al massimo UNA richiesta a pagamento per azione, sotto il limite della
// funzione. Il risultato è una PROPOSTA privata: nessuna scrittura nel CMS né nel repository (l'applicazione al codice è uno script
// lanciato da una persona dopo l'approvazione del titolare).
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { confrontiDalRegistro, type Confronto } from "@/lib/seo-console/cms/workflow";
import { leggiConfigMotore, leggiMotore, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { PIPELINE_BOZZA, eModello } from "@/lib/seo-console/motore/agenti";
import { fornitoreDa, LIMITE_AZIONE_MOTORE_MS, motiviBloccoMotore, type FornitoreMotore } from "@/lib/seo-console/motore/fornitori";
import { bloccoIncertiEditoriali } from "@/lib/seo-console/motore/porta-job-db";
import { avanzaPipeline, usciteDaJob, type RegistroJob } from "@/lib/seo-console/motore/orchestratore";
import type { Brief, Contesto, PaginaNota } from "@/lib/seo-console/motore/tipi";
import { briefRevisione, leggiRevisione } from "@/lib/seo-console/revisione-server";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/revisioni";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Motore non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

async function altriConfronti(id: string): Promise<Confronto[]> {
  let altri: Confronto[] = confrontiDalRegistro().filter((c) => c.id !== id);
  try {
    const { archivio } = await archivioCms();
    altri = [...altri, ...(await archivio.confronti())];
  } catch {
    // archivio non disponibile: restano i confronti del registro
  }
  return altri;
}

function registro(db: Awaited<ReturnType<typeof createClient>>, pipeline: string, opportunita: string | null): RegistroJob {
  return {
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
}

/** Stima PRUDENTE di tutti gli agenti a modello ancora da eseguire (stesso margine del motore sulla scrittura). */
function stimaRestante(fornitore: FornitoreMotore, ctx: Contesto, fatti: string[]): number {
  return PIPELINE_BOZZA.filter(eModello)
    .filter((a) => !fatti.includes(a))
    .reduce((s, a) => s + fornitore.stima(a, ctx, {}) * (a === "pianificazione" ? 1 : 1.2), 0);
}

async function esegui(brief: Brief, pipeline: string, uscite: Awaited<ReturnType<typeof usciteDaJob>>, fatti: string[]): Promise<EsitoAzione> {
  const id = brief.revisione!.id;
  const { valore: cfg } = await leggiConfigMotore();
  const { disponibile, spesoMeseUsd } = await leggiMotore();
  if (!disponibile) return { ok: false, messaggio: "Motore non disponibile: la migrazione della FASE 09 non è applicata." };
  const fornitore = fornitoreDa(cfg, process.env, { scadenza: Date.now() + LIMITE_AZIONE_MOTORE_MS });
  const altri = await altriConfronti(id);
  const pagine: PaginaNota[] = altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw }));
  const ctx: Contesto = { brief, pagine, oggi: new Date().toISOString().slice(0, 10) };
  const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stimaRestante(fornitore, ctx, fatti));
  if (motivi.length) return { ok: false, messaggio: `Motore fermo: ${motivi.join("; ")}. Nessun job creato.` };
  const db = await createClient();
  const esito = await avanzaPipeline(ctx, fornitore, registro(db, pipeline, brief.origine.opportunita ?? null), uscite, altri);
  revalidatePath(PAG);
  revalidatePath(`${PAG}/${pipeline}`);
  const costo = esito.costoIncerto ? ` Costo noto ${esito.costoUsd.toFixed(4)} USD, più una richiesta dal costo INCERTO (prenotazione mantenuta, nessun nuovo tentativo).` : esito.costoUsd ? ` Costo: ${esito.costoUsd.toFixed(4)} USD.` : "";
  if (esito.stato === "in_corso") return { ok: true, messaggio: `Passo concluso: ${esito.messaggio}.${costo} Premi «Prosegui» per il passo successivo.` };
  if (esito.stato === "in_attesa_di_revisione") return { ok: true, messaggio: `Proposta di revisione pronta per ${brief.revisione!.attuale.url} (${fornitore.id === "simulato" ? "fornitore SIMULATO" : fornitore.modello}).${costo} Nessuna modifica al sito: confronta e decidi.` };
  return { ok: false, messaggio: `Revisione ${esito.stato} all'agente «${esito.agente}»: ${esito.messaggio}.${costo}` };
}

/** Avvia la revisione di una pagina del registro dalle opportunità APPROVATE scelte (stesso URL). */
export async function avviaRevisione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("pagina") ?? "").trim().slice(0, 80);
  const opportunita = form.getAll("opportunita").map(String).filter((x) => UUID.test(x)).slice(0, 6);
  const db = await createClient();
  const b = await briefRevisione(db, id, opportunita);
  if (!b.ok) return { ok: false, messaggio: `Revisione non avviata: ${b.errori.slice(0, 3).join("; ")}.` };
  const r = await esegui(b.brief, randomUUID(), {}, []);
  return b.avvisi.length ? { ...r, messaggio: `${r.messaggio} (${b.avvisi.join("; ")})` } : r;
}

/**
 * Prosegue una revisione dal punto in cui si è fermata: gli agenti già conclusi non si ripetono. Un job aperto o dall'esito INCERTO
 * blocca (nessun nuovo tentativo automatico); un agente fallito con costo NOTO si riesegue solo con questo clic di una persona.
 */
export async function proseguiRevisione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const pipeline = String(form.get("pipeline") ?? "");
  if (!UUID.test(pipeline)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const st = await leggiRevisione(db, pipeline);
  if (!st?.brief) return { ok: false, messaggio: "Revisione inesistente." };
  if (st.locale) return { ok: false, messaggio: "Revisione del collaudo locale: si prosegue solo dallo script di collaudo." };
  if (st.proposta) return { ok: false, messaggio: "La proposta è già pronta: nessun altro passo." };
  if (st.job.some((j) => j.stato === "annullato")) return { ok: false, messaggio: "Revisione annullata: avviane una nuova." };
  if (st.job.some((j) => j.stato === "in_coda" || j.stato === "in_esecuzione")) return { ok: false, messaggio: "Un passo è ancora in corso o dall'esito non registrato: attendi o riconcilia (nessun nuovo tentativo automatico)." };
  const uscite = usciteDaJob(st.job);
  return esegui(st.brief, pipeline, uscite, Object.keys(uscite));
}

export async function annullaRevisione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const pipeline = String(form.get("pipeline") ?? "");
  if (!UUID.test(pipeline)) return { ok: false, messaggio: "Richiesta non valida." };
  const { data, error } = await (await createClient()).rpc("seo_job_annulla", { p_pipeline: pipeline });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  revalidatePath(`${PAG}/${pipeline}`);
  return { ok: true, messaggio: `Revisione annullata (job annullati: ${data ?? 0}).` };
}
