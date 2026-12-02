// Termini del marchio decisi dalla console (FASE 09 M1): tabella seo_query_marchio, letta con la SESSIONE dell'amministratore (RLS).
// Solo server, solo dentro pagine e azioni che hanno già superato richiediAdmin*. Se la tabella non esiste ancora (migrazione non
// applicata) la console usa i valori di partenza del codice e lo dice: nessun errore di pagina.
import { createClient } from "@/lib/supabase/server";
import type { TermineMarchio } from "./classificazione-query";

export type TermineMarchioConsole = TermineMarchio & { id: number; creatoDa: string; creatoIl: string };

export async function leggiTerminiMarchio(): Promise<{ termini: TermineMarchioConsole[]; disponibile: boolean }> {
  try {
    const { data, error } = await (await createClient())
      .from("seo_query_marchio")
      .select("id, termine, tipo, nota, creato_da, creato_il")
      .eq("attivo", true)
      .order("termine")
      .limit(500);
    if (error) return { termini: [], disponibile: false };
    return {
      disponibile: true,
      termini: (data ?? []).map((r) => ({ id: r.id as number, termine: r.termine as string, tipo: r.tipo as TermineMarchio["tipo"], nota: (r.nota as string | null) ?? null, creatoDa: r.creato_da as string, creatoIl: r.creato_il as string })),
    };
  } catch {
    return { termini: [], disponibile: false };
  }
}
