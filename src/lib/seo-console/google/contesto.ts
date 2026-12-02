// Contesto delle chiamate Google nel server della console (FASE 08 BIS): archivio persistente con la sessione dell'amministratore,
// token del service account dalla configurazione. Usato SOLO dentro azioni e pagine che hanno già superato richiediAdmin*.
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ArchivioGoogleSupabase } from "./archivio-supabase";
import { ClientGoogle, type Api, type Esito, type StatoVoceCache } from "./chiamate";
import type { StatoIntegrazione } from "./configurazione";
import { fonteOidcVercel, fornitoreToken } from "./credenziali";
import type { ContestoGoogle } from "./search-console";

export async function clientGoogleServer(): Promise<ClientGoogle> {
  return new ClientGoogle(new ArchivioGoogleSupabase(await createClient()));
}

/**
 * Lettura della cache per APRIRE una pagina: mai una chiamata a Google, mai un'eccezione. Se l'archivio persistente non è disponibile
 * (tabelle non ancora create, database irraggiungibile) lo si dice nella pagina invece di farla fallire.
 */
export type LettoreCache = {
  leggi: <T>(chiave: string) => Promise<Extract<Esito<T>, { ok: true }> | null>;
  leggiMolti: <T>(chiavi: string[]) => Promise<Map<string, Extract<Esito<T>, { ok: true }>>>;
  /** Dato e ultimo errore per chiave (FASE 09): per distinguere «non verificata», «errore» e «dati non disponibili». */
  statiMolti: (chiavi: string[]) => Promise<Map<string, StatoVoceCache>>;
  quote: () => Promise<Record<Api, { tentativi: number; tetto: number }> | null>;
  errore: () => string | null;
};

export async function lettoreCacheGoogle(): Promise<LettoreCache> {
  let errore: string | null = null;
  const client = await clientGoogleServer();
  return {
    leggi: async <T,>(chiave: string) => {
      try {
        return await client.inCache<T>(chiave);
      } catch {
        errore = "Archivio della cache Google non disponibile (tabelle seo_google_* non ancora create o database irraggiungibile).";
        return null;
      }
    },
    leggiMolti: async <T,>(chiavi: string[]) => {
      try {
        return await client.inCacheMolti<T>(chiavi);
      } catch {
        errore = "Archivio della cache Google non disponibile (tabelle seo_google_* non ancora create o database irraggiungibile).";
        return new Map();
      }
    },
    statiMolti: async (chiavi: string[]) => {
      try {
        return await client.statiMolti(chiavi);
      } catch {
        errore = "Archivio della cache Google non disponibile (tabelle seo_google_* non ancora create o database irraggiungibile).";
        return new Map();
      }
    },
    quote: async () => {
      try {
        return await client.quote();
      } catch {
        errore = "Contatori dei tentativi non disponibili (tabella seo_google_quote non ancora creata o database irraggiungibile).";
        return null;
      }
    },
    errore: () => errore,
  };
}

export async function contestoGoogle(s: Extract<StatoIntegrazione, { stato: "configurata" }>): Promise<ContestoGoogle> {
  const h = await headers();
  return { client: await clientGoogleServer(), token: fornitoreToken(s.credenziali, fonteOidcVercel(h)), proprieta: s.proprieta };
}
