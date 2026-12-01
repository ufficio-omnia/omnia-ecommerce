// Stato dell'installazione SEO nel database, letto con la SESSIONE dell'amministratore (FASE 08 RELEASE). Solo server, solo dentro pagine
// che hanno già superato richiediAdminPagina. Usa le connessioni vere dell'API: serve a verificare dopo il rilascio che app.seo_ambiente
// valga «produzione» anche per le connessioni dell'applicazione e che la funzione di pulizia di collaudo NON esista.
import { createClient } from "@/lib/supabase/server";

export type StatoInstallazione = { ambiente: string | null; puliziaCollaudoInstallata: boolean; contenutiCollaudo: number } | { errore: string };

export async function statoInstallazione(): Promise<StatoInstallazione> {
  try {
    const { data, error } = await (await createClient()).rpc("seo_stato_installazione");
    if (error || !data) return { errore: "stato non disponibile (0147 non installata o database irraggiungibile)" };
    const d = data as { ambiente: string | null; pulizia_collaudo_installata: boolean; contenuti_collaudo: number };
    return { ambiente: d.ambiente, puliziaCollaudoInstallata: d.pulizia_collaudo_installata, contenutiCollaudo: Number(d.contenuti_collaudo) };
  } catch {
    return { errore: "stato non disponibile" };
  }
}
