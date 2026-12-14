// AUT-5 BIS — porta verso il database per l'esecuzione protetta (esecuzione-strategica.ts): SOLO le funzioni e la tabella della 0149.
import type { createClient } from "@/lib/supabase/server";
import { AGENTI_STRATEGICI, type JobStrategico, type PortaJob } from "./esecuzione-strategica";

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
