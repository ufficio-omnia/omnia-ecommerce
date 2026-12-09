import { createAdminClient } from "@/lib/supabase/admin";
import { schemaAssente } from "@/lib/omnia-ai-incassi";

// Letture per il riquadro «Sospensione dell'account» della scheda cliente (migrazione 0150). Prima della migrazione
// la tabella non c'è: `disponibile: false`, e il riquadro lo dice.

export type SospensioneScheda = {
  id: string;
  motivo: string;
  sospesoIl: string;
  sospesoDa: string;
  riattivatoIl: string | null;
  riattivatoDa: string | null;
};

export type SospensioniCliente = { disponibile: boolean; errore: boolean; inCorso: SospensioneScheda | null; storico: SospensioneScheda[] };

type Riga = { id: string; motivo: string; sospeso_il: string; sospeso_da_email: string; riattivato_il: string | null; riattivato_da_email: string | null };

export async function leggiSospensioniCliente(userId: string): Promise<SospensioniCliente> {
  const { data, error } = await createAdminClient()
    .from("omnia_ai_sospensioni")
    .select("id, motivo, sospeso_il, sospeso_da_email, riattivato_il, riattivato_da_email")
    .eq("user_id", userId)
    .order("sospeso_il", { ascending: false })
    .limit(50)
    .returns<Riga[]>();
  if (error) {
    if (schemaAssente(error)) return { disponibile: false, errore: false, inCorso: null, storico: [] };
    console.error("Console: lettura delle sospensioni fallita", error.message);
    return { disponibile: true, errore: true, inCorso: null, storico: [] };
  }
  const righe = (data ?? []).map((r) => ({
    id: r.id,
    motivo: r.motivo,
    sospesoIl: r.sospeso_il,
    sospesoDa: r.sospeso_da_email,
    riattivatoIl: r.riattivato_il,
    riattivatoDa: r.riattivato_da_email,
  }));
  return { disponibile: true, errore: false, inCorso: righe.find((r) => r.riattivatoIl === null) ?? null, storico: righe.filter((r) => r.riattivatoIl !== null) };
}
