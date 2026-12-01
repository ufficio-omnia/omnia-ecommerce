// Scelta dell'archivio delle keyword nel server della console (FASE 08 BIS). Solo dentro pagine e azioni già protette da richiediAdmin*.
//   - in locale con SEO_KEYWORD_ARCHIVIO: cartella dell'archivio (sviluppo e collaudo);
//   - altrimenti (Vercel, staging, produzione): Supabase con la sessione dell'amministratore. Mai file su Vercel.
import { createClient } from "@/lib/supabase/server";
import { ArchivioKeywordFile, cartellaKeyword, type ArchivioKeyword } from "./archivio";
import { ArchivioKeywordSupabase } from "./archivio-supabase";

export async function archivioKeyword(): Promise<ArchivioKeyword> {
  const dir = cartellaKeyword(process.env);
  return dir ? new ArchivioKeywordFile(dir) : new ArchivioKeywordSupabase(await createClient());
}

/** Versione attiva del Master, o il motivo per cui non è disponibile (mai un'eccezione verso la pagina). */
export async function attivaSicura(a: ArchivioKeyword) {
  try {
    return { attiva: await a.attiva(), errore: null as string | null };
  } catch {
    return { attiva: null, errore: "Archivio delle keyword non disponibile (tabelle seo_keyword_* non ancora create o database irraggiungibile)." };
  }
}
