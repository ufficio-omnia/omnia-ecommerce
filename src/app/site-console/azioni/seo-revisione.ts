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
import { MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { eseguiRevisione, proseguiRevisioneDb } from "@/lib/seo-console/revisione-esecuzione";
import { briefRevisione } from "@/lib/seo-console/revisione-server";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/revisioni";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const aggiorna = (pipeline: string) => {
  revalidatePath(PAG);
  revalidatePath(`${PAG}/${pipeline}`);
};
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Motore non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";

/** Avvia la revisione di una pagina del registro dalle opportunità APPROVATE scelte (stesso URL). */
export async function avviaRevisione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("pagina") ?? "").trim().slice(0, 80);
  const opportunita = form.getAll("opportunita").map(String).filter((x) => UUID.test(x)).slice(0, 6);
  const db = await createClient();
  const b = await briefRevisione(db, id, opportunita);
  if (!b.ok) return { ok: false, messaggio: `Revisione non avviata: ${b.errori.slice(0, 3).join("; ")}.` };
  const pipeline = randomUUID();
  const e = await eseguiRevisione(db, b.brief, pipeline, {}, []);
  aggiorna(pipeline);
  const r: EsitoAzione = { ok: e.ok, messaggio: e.messaggio };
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
  const e = await proseguiRevisioneDb(await createClient(), pipeline);
  aggiorna(pipeline);
  // «proposta già pronta» resta un rifiuto per il pulsante (nessun passo eseguito)
  return { ok: e.ok && !/già pronta/.test(e.messaggio), messaggio: e.messaggio };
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
