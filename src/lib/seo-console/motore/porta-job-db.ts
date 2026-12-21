// AUT-5 BIS — porta verso il database per l'esecuzione protetta (esecuzione-strategica.ts): SOLO le funzioni e la tabella della 0149.
import type { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inEsecutore } from "../esecuzione-servizio";
import { AGENTI_EDITORIALI, AGENTI_STRATEGICI, jobIncerti, messaggioJobIncertiEditoriali, type JobStrategico, type PortaJob } from "./esecuzione-strategica";

type Db = Awaited<ReturnType<typeof createClient>>;

export function portaJobDb(
  db: Db,
  job: { pipeline: string; agente: (typeof AGENTI_STRATEGICI)[number]; ingresso: Record<string, unknown>; fornitore: string; stima: number; versione: string },
  erroreDb: (e: { code?: string; message?: string }) => string,
): PortaJob {
  return {
    async aperti() {
      const { data, error } = await db
        .from("seo_job_agenti")
        .select("id, agente, stato, fornitore, costo_effettivo_usd, costo_stimato_usd, creato_il")
        .in("agente", [...AGENTI_STRATEGICI])
        .in("stato", ["in_coda", "in_esecuzione", "fallito"])
        .not("fornitore", "in", "(simulato,deterministico)")
        .order("creato_il", { ascending: false })
        .limit(200);
      return error ? null : ((data ?? []) as JobStrategico[]);
    },
    async crea() {
      const r = await db.rpc("seo_job_crea", { p_pipeline: job.pipeline, p_agente: job.agente, p_opportunita: null, p_contenuto: null, p_ingresso: job.ingresso, p_fornitore: job.fornitore, p_costo_stimato: job.stima, p_versione: job.versione });
      return r.error ? { errore: erroreDb(r.error) } : { id: String(r.data) };
    },
    async esito(id, stato, uscita, errore, costo) {
      const { error } = await db.rpc("seo_job_esito", { p_id: id, p_stato: stato, p_uscita: uscita, p_errore: errore, p_costo: costo });
      return !error;
    },
    async annulla() {
      const { error } = await db.rpc("seo_job_annulla", { p_pipeline: job.pipeline });
      return !error;
    },
  };
}

/**
 * AUT-2 — blocco della produzione editoriale a pagamento: messaggio se esiste un job editoriale a pagamento con esito o costo non chiuso
 * (in coda, in esecuzione, fallito senza costo), null se nessuno. Una lettura non riuscita BLOCCA (mai una richiesta alla cieca).
 */
export async function bloccoIncertiEditoriali(db: Pick<SupabaseClient, "from">): Promise<string | null> {
  const { data, error } = await db
    .from("seo_job_agenti")
    .select("id, agente, stato, fornitore, costo_effettivo_usd, costo_stimato_usd, creato_il, pipeline")
    .in("agente", [...AGENTI_EDITORIALI])
    .in("stato", ["in_coda", "in_esecuzione", "fallito"])
    .not("fornitore", "in", "(simulato,deterministico)")
    .order("creato_il", { ascending: false })
    .limit(200);
  if (error) return "Impossibile verificare i job editoriali precedenti: nessuna chiamata, nessun costo.";
  let incerti: JobStrategico[] | null = jobIncerti((data ?? []) as JobStrategico[], AGENTI_EDITORIALI);
  // EDITORIAL FACTORY (concorrenza controllata): nell'esecutore dei lotti un job «in coda/in esecuzione» di un'ALTRA elaborazione che sta
  // lavorando adesso (gettone valido, non scaduto) è IN CORSO, non incerto: va lasciato finire, non blocca le altre pagine. Un job
  // «fallito» senza costo, o in esecuzione su un'elaborazione senza gettone valido (interrotta), resta INCERTO e blocca come prima.
  if (incerti.length && inEsecutore()) incerti = await escludiInCorso(db, incerti as (JobStrategico & { pipeline?: string })[]);
  if (incerti === null) return "Impossibile verificare i job editoriali precedenti: nessuna chiamata, nessun costo.";
  return incerti.length ? messaggioJobIncertiEditoriali(incerti) : null;
}

/** Toglie i job in corso su elaborazioni con gettone valido. null = lettura non riuscita (si blocca). */
export async function escludiInCorso(db: Pick<SupabaseClient, "from">, jobs: (JobStrategico & { pipeline?: string })[]): Promise<JobStrategico[] | null> {
  const pipeline = [...new Set(jobs.filter((j) => j.stato === "in_coda" || j.stato === "in_esecuzione").map((j) => j.pipeline).filter((p): p is string => !!p))];
  if (!pipeline.length) return jobs;
  const { data, error } = await db.from("seo_elaborazioni").select("pipeline, in_esecuzione_fino").in("pipeline", pipeline);
  if (error) return null;
  // revisioni A1 di un lotto: nessun gettone; un job aperto da meno della durata massima di un passo (16 minuti) è in corso
  const rev = await db.from("seo_lotti_voci").select("pipeline").in("pipeline", pipeline);
  if (rev.error) return null;
  const adesso = Date.now();
  const vive = new Set(((data ?? []) as { pipeline: string; in_esecuzione_fino: string | null }[]).filter((e) => e.in_esecuzione_fino && Date.parse(e.in_esecuzione_fino) > adesso).map((e) => e.pipeline));
  const revisioni = new Set(((rev.data ?? []) as { pipeline: string }[]).map((r) => r.pipeline));
  const recente = (j: JobStrategico) => !!j.creato_il && adesso - Date.parse(j.creato_il) < 16 * 60_000;
  return jobs.filter((j) => !((j.stato === "in_coda" || j.stato === "in_esecuzione") && j.pipeline && (vive.has(j.pipeline) || (revisioni.has(j.pipeline) && recente(j)))));
}
