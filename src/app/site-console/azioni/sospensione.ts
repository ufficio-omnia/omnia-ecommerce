"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { schemaAssente } from "@/lib/omnia-ai-incassi";
import { validaMotivoSospensione } from "@/lib/omnia-ai-sospensione-calcoli";
import { MESSAGGIO_CONTROLLO_UFFICIO_GARE_NON_RIUSCITO, MESSAGGIO_E_UN_UFFICIO_GARE, leggiTitolareDelMembro } from "@/lib/console/ufficio-gare";
import type { StatoAzione } from "./ordini";

// Sospensione di un account OMNIA AI (migrazione 0150). Si sospende il TITOLARE: la sospensione vale anche per tutti
// i suoi Uffici Gare (lo decidono le guardie dell'area riservata leggendo la sospensione del titolare). Ogni azione
// parte da richiediAdminAzione(). Una sospensione non si cancella: si chiude con la riattivazione.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGGIO_MIGRAZIONE = "La tabella delle sospensioni non esiste ancora (migrazione 0150): nessuna sospensione registrata.";

export type StatoSospensioneAzione = { errore?: string; ok?: boolean };

export async function sospendiAccount(_stato: StatoSospensioneAzione, formData: FormData): Promise<StatoSospensioneAzione> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };

  const userId = String(formData.get("userId") ?? "");
  if (!UUID.test(userId)) return { errore: "Utente non valido." };
  const motivo = validaMotivoSospensione(formData.get("motivo"));
  if (!motivo.ok) return { errore: motivo.errore };

  const admin = createAdminClient();
  const { data: utente } = await admin.from("users").select("id, role").eq("id", userId).maybeSingle<{ id: string; role: string }>();
  if (!utente) return { errore: "Utente non trovato." };
  if (utente.role !== "cliente") return { errore: "Si possono sospendere solo i clienti." };

  // Un Ufficio Gare non si sospende da qui: si sospende il titolare (e con lui tutti i suoi Uffici Gare).
  const titolareDelMembro = await leggiTitolareDelMembro(userId, admin);
  if (titolareDelMembro === "errore") return { errore: MESSAGGIO_CONTROLLO_UFFICIO_GARE_NON_RIUSCITO };
  if (titolareDelMembro) return { errore: MESSAGGIO_E_UN_UFFICIO_GARE };

  const { error } = await admin.from("omnia_ai_sospensioni").insert({ user_id: userId, motivo: motivo.motivo, sospeso_da_email: sessione.email });
  if (error) {
    if (schemaAssente(error)) return { errore: MESSAGGIO_MIGRAZIONE };
    // indice unico parziale: c'è già una sospensione in corso (doppio clic, due schede aperte)
    if (error.code === "23505") return { errore: "Questo account è già sospeso." };
    console.error("Console: sospensione dell'account fallita", error.message);
    return { errore: "Sospensione non riuscita." };
  }

  revalidatePath("/site-console", "layout");
  return { ok: true };
}

export async function riattivaAccount(_stato: StatoAzione, formData: FormData): Promise<StatoAzione> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };

  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { errore: "Sospensione non valida." };

  const { data, error } = await createAdminClient()
    .from("omnia_ai_sospensioni")
    .update({ riattivato_il: new Date().toISOString(), riattivato_da_email: sessione.email })
    .eq("id", id)
    .is("riattivato_il", null)
    .select("id");
  if (error) {
    console.error("Console: riattivazione dell'account fallita", error.message);
    return { errore: "Riattivazione non riuscita." };
  }
  if (!data || data.length === 0) return { errore: "L'account è già stato riattivato." };

  revalidatePath("/site-console", "layout");
  return {};
}
