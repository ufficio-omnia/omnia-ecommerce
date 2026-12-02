"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { getOmniaAiAccessState } from "@/lib/omnia-ai-access";
import { schemaAssente } from "@/lib/omnia-ai-incassi";
import { leggiOffertaPilotAperta } from "@/lib/omnia-ai-pilot";
import { oggiRoma, validaOffertaPiattaforma, validaPacchettoGare } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";
import type { StatoAzione } from "./ordini";

// Offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148), dalla scheda cliente della console. Ogni azione parte
// da richiediAdminAzione(). L'offerta della piattaforma si offre solo a un cliente senza abbonamento attivo (una aperta alla
// volta: la nuova sostituisce quella aperta); un'offerta acquistata non si tocca (il prezzo è su Stripe e si rinnova). I
// pacchetti si creano quando si vuole, anche dopo l'abbonamento; si revocano finché non sono chiusi.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGGIO_MIGRAZIONE = "Le tabelle dell'offerta dedicata non esistono ancora (migrazione 0148): nessuna modifica.";

export type StatoOffertaPiattaformaAzione = { errore?: string; ok?: boolean };

async function clienteValido(admin: ReturnType<typeof createAdminClient>, userId: string): Promise<string | null> {
  if (!UUID.test(userId)) return "Utente non valido.";
  const { data: utente } = await admin.from("users").select("id, role").eq("id", userId).maybeSingle<{ id: string; role: string }>();
  if (!utente) return "Utente non trovato.";
  if (utente.role !== "cliente") return "L'offerta dedicata è solo per i clienti.";
  // l'Ufficio Gare non compra nulla: l'offerta va al titolare
  const { data: ufficio } = await admin.from("omnia_ai_membri").select("membro_id").eq("membro_id", userId).eq("ruolo", "ufficio_gare").limit(1);
  if (ufficio && ufficio.length > 0) return "Questo utente è un Ufficio Gare: l'offerta va fatta al titolare.";
  return null;
}

export async function creaOffertaPiattaforma(_stato: StatoOffertaPiattaformaAzione, formData: FormData): Promise<StatoOffertaPiattaformaAzione> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };

  const userId = String(formData.get("userId") ?? "");
  const admin = createAdminClient();
  const erroreCliente = await clienteValido(admin, userId);
  if (erroreCliente) return { errore: erroreCliente };

  const accesso = await getOmniaAiAccessState(userId, admin);
  if (accesso.stato === "attivo") return { errore: "Il cliente ha già un abbonamento attivo: l'offerta della piattaforma serve a chi deve ancora abbonarsi." };

  // Un'offerta pilot aperta mostrerebbe al cliente due proposte diverse: prima si revoca quella.
  if (await leggiOffertaPilotAperta(userId)) return { errore: "Il cliente ha un'offerta pilot aperta: revocala prima di creare l'offerta dedicata." };

  const esito = validaOffertaPiattaforma({ prezzo: String(formData.get("prezzo") ?? ""), nota: String(formData.get("nota") ?? "") });
  if (!esito.ok) return { errore: esito.errore };
  const v = esito.valori;

  // Una sola offerta aperta: la nuova sostituisce quella non ancora acquistata.
  const adesso = new Date().toISOString();
  const { error: erroreRevoca } = await admin.from("omnia_ai_offerte_piattaforma").update({ stato: "revocata", chiusa_il: adesso, chiusa_da_email: sessione.email }).eq("user_id", userId).eq("stato", "attiva");
  if (erroreRevoca) {
    if (schemaAssente(erroreRevoca)) return { errore: MESSAGGIO_MIGRAZIONE };
    console.error("Console: sostituzione dell'offerta piattaforma fallita", erroreRevoca.message);
    return { errore: "Non sono riuscito a sostituire l'offerta aperta: nessuna offerta creata." };
  }

  const { error } = await admin.from("omnia_ai_offerte_piattaforma").insert({ user_id: userId, prezzo_centesimi: v.prezzoCentesimi, nota: v.nota, stato: "attiva", creata_da_email: sessione.email });
  if (error) {
    if (schemaAssente(error)) return { errore: MESSAGGIO_MIGRAZIONE };
    console.error("Console: creazione dell'offerta piattaforma fallita", error.message);
    return { errore: "Creazione dell'offerta non riuscita." };
  }

  revalidatePath("/site-console", "layout");
  return { ok: true };
}

export async function revocaOffertaPiattaforma(_stato: StatoAzione, formData: FormData): Promise<StatoAzione> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { errore: "Offerta non valida." };

  const { data, error } = await createAdminClient()
    .from("omnia_ai_offerte_piattaforma")
    .update({ stato: "revocata", chiusa_il: new Date().toISOString(), chiusa_da_email: sessione.email })
    .eq("id", id)
    .eq("stato", "attiva")
    .select("id");
  if (error) {
    console.error("Console: revoca dell'offerta piattaforma fallita", error.message);
    return { errore: "Revoca non riuscita." };
  }
  if (!data || data.length === 0) return { errore: "L'offerta non è più aperta (acquistata o già revocata)." };

  revalidatePath("/site-console", "layout");
  return {};
}

export async function creaPacchettoGare(_stato: StatoOffertaPiattaformaAzione, formData: FormData): Promise<StatoOffertaPiattaformaAzione> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };

  const userId = String(formData.get("userId") ?? "");
  const admin = createAdminClient();
  const erroreCliente = await clienteValido(admin, userId);
  if (erroreCliente) return { errore: erroreCliente };

  const esito = validaPacchettoGare(
    {
      gare: String(formData.get("gare") ?? ""),
      prezzo: String(formData.get("prezzo") ?? ""),
      includeCopertina: formData.get("includeCopertina") === "on",
      includePianoLavoro: formData.get("includePianoLavoro") === "on",
      ripetibile: formData.get("unaVolta") !== "on",
      scadeIl: String(formData.get("scadeIl") ?? ""),
      nota: String(formData.get("nota") ?? ""),
    },
    oggiRoma(),
  );
  if (!esito.ok) return { errore: esito.errore };
  const v = esito.valori;

  const { error } = await admin.from("omnia_ai_pacchetti_gare").insert({ user_id: userId, gare: v.gare, prezzo_centesimi: v.prezzoCentesimi, include_copertina: v.includeCopertina, include_piano_lavoro: v.includePianoLavoro, ripetibile: v.ripetibile, scade_il: v.scadeIl, nota: v.nota, stato: "attivo", creato_da_email: sessione.email });
  if (error) {
    if (schemaAssente(error)) return { errore: MESSAGGIO_MIGRAZIONE };
    console.error("Console: creazione del pacchetto di gare fallita", error.message);
    return { errore: "Creazione del pacchetto non riuscita." };
  }

  revalidatePath("/site-console", "layout");
  return { ok: true };
}

// Il cliente non lo vede più e non può più comprarlo; le gare già acquistate restano sue.
export async function revocaPacchettoGare(_stato: StatoAzione, formData: FormData): Promise<StatoAzione> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { errore: "Pacchetto non valido." };

  const { data, error } = await createAdminClient()
    .from("omnia_ai_pacchetti_gare")
    .update({ stato: "revocato", chiuso_il: new Date().toISOString(), chiuso_da_email: sessione.email })
    .eq("id", id)
    .eq("stato", "attivo")
    .select("id");
  if (error) {
    console.error("Console: revoca del pacchetto di gare fallita", error.message);
    return { errore: "Revoca non riuscita." };
  }
  if (!data || data.length === 0) return { errore: "Il pacchetto non è più acquistabile (già chiuso o revocato)." };

  revalidatePath("/site-console", "layout");
  return {};
}
