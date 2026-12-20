// Revisione A1 delle pagine del registro (AUT-2 BIS): ESECUZIONE di un passo, condivisa dal pulsante «Prosegui» della console e
// dall'esecutore dei lotti di EDITORIAL FACTORY (report 85). Stesso motore, stessi agenti, stesse protezioni economiche (seo_job_crea):
// al massimo UNA richiesta a pagamento per passo. Il risultato resta una PROPOSTA privata: nessuna scrittura nel CMS né nel repository.
import type { SupabaseClient } from "@supabase/supabase-js";
import { archivioCms } from "./cms/contesto";
import { confrontiDalRegistro, type Confronto } from "./cms/workflow";
import { leggiConfigMotore, leggiMotore, MIGRAZIONE_ASSENTE } from "./intelligence-db";
import { PIPELINE_BOZZA, eModello } from "./motore/agenti";
import { fornitoreDa, LIMITE_AZIONE_MOTORE_MS, motiviBloccoMotore, type FornitoreMotore } from "./motore/fornitori";
import { bloccoIncertiEditoriali } from "./motore/porta-job-db";
import { avanzaPipeline, usciteDaJob, type RegistroJob } from "./motore/orchestratore";
import type { Brief, Contesto, PaginaNota } from "./motore/tipi";
import { leggiRevisione } from "./revisione-server";

export type EsitoRevisione = { ok: boolean; messaggio: string; stato: "in_corso" | "in_attesa_di_revisione" | "annullata" | "fallito" | "bloccata" | string };
export const erroreRevisioneDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Motore non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo: /, "") : "Errore del database.";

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

function registro(db: SupabaseClient, pipeline: string, opportunita: string | null): RegistroJob {
  return {
    async crea(agente, ingresso, forn, costo, versione) {
      const { data, error } = await db.rpc("seo_job_crea", { p_pipeline: pipeline, p_agente: agente, p_opportunita: opportunita, p_contenuto: null, p_ingresso: ingresso, p_fornitore: forn, p_costo_stimato: costo, p_versione: versione });
      if (error) throw new Error(erroreRevisioneDb(error));
      return data as string;
    },
    async esito(id, stato, uscita, errore, costo) {
      const { error } = await db.rpc("seo_job_esito", { p_id: id, p_stato: stato, p_uscita: uscita, p_errore: errore, p_costo: costo });
      if (error) throw new Error(erroreRevisioneDb(error));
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

/** UN passo della revisione (fino al prossimo agente a pagamento). */
export async function eseguiRevisione(db: SupabaseClient, brief: Brief, pipeline: string, uscite: ReturnType<typeof usciteDaJob>, fatti: string[]): Promise<EsitoRevisione> {
  const id = brief.revisione!.id;
  const { valore: cfg } = await leggiConfigMotore();
  const { disponibile, spesoMeseUsd } = await leggiMotore();
  if (!disponibile) return { ok: false, stato: "bloccata", messaggio: "Motore non disponibile: la migrazione della FASE 09 non è applicata." };
  const fornitore = fornitoreDa(cfg, process.env, { scadenza: Date.now() + LIMITE_AZIONE_MOTORE_MS });
  const altri = await altriConfronti(id);
  const pagine: PaginaNota[] = altri.map((a) => ({ id: a.id, url: a.url, titolo: a.title || a.h1, kw: a.kw }));
  const ctx: Contesto = { brief, pagine, oggi: new Date().toISOString().slice(0, 10) };
  const motivi = motiviBloccoMotore(cfg, process.env, spesoMeseUsd, stimaRestante(fornitore, ctx, fatti));
  if (motivi.length) return { ok: false, stato: "bloccata", messaggio: `Motore fermo: ${motivi.join("; ")}. Nessun job creato.` };
  const esito = await avanzaPipeline(ctx, fornitore, registro(db, pipeline, brief.origine.opportunita ?? null), uscite, altri);
  const costo = esito.costoIncerto ? ` Costo noto ${esito.costoUsd.toFixed(4)} USD, più una richiesta dal costo INCERTO (prenotazione mantenuta, nessun nuovo tentativo).` : esito.costoUsd ? ` Costo: ${esito.costoUsd.toFixed(4)} USD.` : "";
  if (esito.stato === "in_corso") return { ok: true, stato: esito.stato, messaggio: `Passo concluso: ${esito.messaggio}.${costo} Premi «Prosegui» per il passo successivo.` };
  if (esito.stato === "in_attesa_di_revisione") return { ok: true, stato: esito.stato, messaggio: `Proposta di revisione pronta per ${brief.revisione!.attuale.url} (${fornitore.id === "simulato" ? "fornitore SIMULATO" : fornitore.modello}).${costo} Nessuna modifica al sito: confronta e decidi.` };
  return { ok: false, stato: esito.stato, messaggio: `Revisione ${esito.stato} all'agente «${esito.agente}»: ${esito.messaggio}.${costo}` };
}


/**
 * Prosegue una revisione dal punto in cui si è fermata: gli agenti già conclusi non si ripetono. Un job aperto o dall'esito INCERTO
 * blocca (nessun nuovo tentativo automatico). «briefIniziale»: il brief fotografato all'avvio (lotti), per il primo passo.
 */
export async function proseguiRevisioneDb(db: SupabaseClient, pipeline: string, briefIniziale?: Brief | null): Promise<EsitoRevisione> {
  const st = await leggiRevisione(db, pipeline);
  if (!st && briefIniziale?.revisione) return eseguiRevisione(db, briefIniziale, pipeline, {}, []);
  if (!st?.brief) return { ok: false, stato: "bloccata", messaggio: "Revisione inesistente." };
  if (st.locale) return { ok: false, stato: "bloccata", messaggio: "Revisione del collaudo locale: si prosegue solo dallo script di collaudo." };
  if (st.proposta) return { ok: true, stato: "in_attesa_di_revisione", messaggio: "La proposta è già pronta: nessun altro passo." };
  if (st.job.some((j) => j.stato === "annullato")) return { ok: false, stato: "annullata", messaggio: "Revisione annullata: avviane una nuova." };
  if (st.job.some((j) => j.stato === "in_coda" || j.stato === "in_esecuzione")) return { ok: false, stato: "bloccata", messaggio: "Un passo è ancora in corso o dall'esito non registrato: attendi o riconcilia (nessun nuovo tentativo automatico)." };
  const uscite = usciteDaJob(st.job);
  return eseguiRevisione(db, st.brief, pipeline, uscite, Object.keys(uscite));
}
