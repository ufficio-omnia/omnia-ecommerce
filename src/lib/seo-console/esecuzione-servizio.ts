// EDITORIAL FACTORY (report 85): contesto di esecuzione del SERVIZIO per l'esecutore dei lotti (cron), senza sessione nel browser.
//
// Il motore (intelligence-db, archivio del CMS, ricerca, Visual) legge il database con il client della SESSIONE dell'amministratore.
// L'esecutore dei lotti gira invece in una rotta cron, senza cookie: dentro conServizio() le stesse funzioni usano il client del
// servizio (service_role), che il database tratta come «servizio» (seo_richiedi_admin: sì; seo_richiedi_umano: NO). Quindi il servizio
// avanza i passi già autorizzati da una persona, ma non approva, non pubblica, non avvia né riprende elaborazioni.
// Fuori da conServizio() nulla cambia: dbSeo() restituisce il client della sessione, come prima.
import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

type Contesto = { db: SupabaseClient; esecutore: "editorial-factory" };
const deposito = new AsyncLocalStorage<Contesto>();

/** Esegue fn con il client del servizio per tutto il motore (solo nell'esecutore dei lotti). */
export function conServizio<T>(db: SupabaseClient, fn: () => Promise<T>): Promise<T> {
  return deposito.run({ db, esecutore: "editorial-factory" }, fn);
}

/** true dentro l'esecutore dei lotti. */
export const inEsecutore = (): boolean => deposito.getStore()?.esecutore === "editorial-factory";

/** Client del database per il motore SEO: quello del servizio dentro l'esecutore, altrimenti quello della sessione. */
export async function dbSeo(): Promise<SupabaseClient> {
  const c = deposito.getStore();
  return c ? c.db : ((await createClient()) as unknown as SupabaseClient);
}
