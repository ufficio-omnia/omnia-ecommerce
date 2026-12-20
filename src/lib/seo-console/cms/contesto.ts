// Scelta dell'archivio del CMS nel server della console (FASE 08 BIS). Solo dentro pagine e azioni che hanno già superato richiediAdmin*.
//   - in locale con SEO_CMS_ARCHIVIO_LOCALE: archivio su file (sviluppo e collaudo, dati dichiarati di collaudo);
//   - altrimenti (Vercel, staging, produzione): Supabase con la SESSIONE dell'amministratore (funzioni seo_cms_*). Mai file su Vercel.
// EDITORIAL FACTORY: dentro l'esecutore dei lotti il client è quello del servizio (esecuzione-servizio.ts); altrove resta la sessione.
import { dbSeo as createClient } from "../esecuzione-servizio";
import { ArchivioFile, cartellaCms, type ArchivioCms } from "./archivio";
import { ArchivioSupabase } from "./archivio-supabase";

export async function archivioCms(): Promise<{ archivio: ArchivioCms; origine: "file locale" | "Supabase" }> {
  const dir = cartellaCms(process.env);
  if (dir) return { archivio: new ArchivioFile(dir), origine: "file locale" };
  return { archivio: new ArchivioSupabase(await createClient()), origine: "Supabase" };
}

/** Prova di disponibilità (tabelle create, database raggiungibile) senza far fallire la pagina. */
export async function archivioDisponibile(a: ArchivioCms): Promise<string | null> {
  try {
    await a.elenca({ pagina: 1, perPagina: 1 });
    return null;
  } catch {
    return "Archivio del CMS non disponibile (tabelle seo_contenuti* non ancora create o database irraggiungibile).";
  }
}
