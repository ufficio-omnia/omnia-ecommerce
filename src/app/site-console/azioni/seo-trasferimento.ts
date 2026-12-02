"use server";

// Azioni del TRASFERIMENTO CONTROLLATO dal Master Registry al CMS (FASE 09 M1, punto 5.1). Ogni azione verifica per prima cosa
// l'amministratore; il database ricontrolla che sia una PERSONA (seo_richiedi_umano) e ricava l'autore dalla sessione (seo_attore).
//  - Prepara: copia FEDELE della pagina nel CMS (tipo «pagina_registro», stato pianificato) + istantanea e impronta del registro. Il sito
//    continua a servire il REGISTRO. Una pagina alla volta, frase di conferma «TRASFERISCI».
//  - Attiva: solo con una versione approvata o pubblicata nel CMS; il sito serve la versione PUBBLICATA (e solo con il CMS pubblico
//    acceso). Frase «ATTIVA».
//  - Annulla (rollback immediato): il sito torna al registro. Frase «ANNULLA». La copia nel CMS resta, con il suo storico.
// Nessuna di queste azioni pubblica qualcosa: la pubblicazione resta quella del CMS (frase «PUBBLICA», CMS pubblico acceso).
import { revalidatePath, updateTag } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { TAG_CMS, tagUrlCms } from "@/lib/seo/cms-pubblico";
import { REGISTRO } from "@/lib/seo/registro";
import { copiaDalRegistro } from "@/lib/seo-console/trasferimento";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : NaN);
const erroreDb = (e: { code?: string; message?: string }) =>
  e.code === "PT409"
    ? "Il trasferimento è stato modificato nel frattempo: ricarica la pagina."
    : e.code === "PGRST202" || e.code === "42883" || e.code === "42P01"
      ? "Trasferimento non disponibile: la migrazione della FASE 09 non è applicata a questo database."
      : e.code === "42501"
        ? "Serve un amministratore (persona)."
        : e.code === "P0001" || e.code === "P0002"
          ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "")
          : "Operazione non riuscita.";
const urlDelRegistro = (v: FormDataEntryValue | null) => {
  const u = String(v ?? "");
  return REGISTRO.some((s) => s.url === u) ? u : null;
};
function aggiorna(url: string) {
  // l'indice pubblico e la pagina: effetto immediato (con il CMS pubblico spento non cambia nulla sul sito)
  updateTag(TAG_CMS);
  updateTag(tagUrlCms(url));
  revalidatePath("/seo-geo/contenuti/trasferimenti");
  revalidatePath("/seo-geo/contenuti");
}

export async function preparaTrasferimento(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (String(form.get("conferma") ?? "").trim() !== "TRASFERISCI") return { ok: false, messaggio: "Conferma mancante: scrivi «TRASFERISCI»." };
  const copia = copiaDalRegistro(String(form.get("id") ?? ""));
  if (!copia) return { ok: false, messaggio: "Pagina del registro inesistente." };
  if (copia.motivi.length) return { ok: false, messaggio: `Pagina non trasferibile: ${copia.motivi.slice(0, 3).join("; ")}` };
  const { data, error } = await (await createClient()).rpc("seo_trasferimento_prepara", {
    p_url: copia.scheda.url,
    p_id_registro: copia.scheda.id,
    p_dati: copia.dati,
    p_impronta_dati: copia.improntaDati,
    p_istantanea: copia.istantanea,
    p_impronta_registro: copia.improntaRegistro,
  });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(copia.scheda.url);
  return { ok: true, messaggio: `Copia fedele di ${copia.scheda.url} creata nel CMS (contenuto ${String(data).slice(0, 8)}…, stato pianificato). Il sito serve ancora il registro: rivedi, approva e pubblica dal CMS, poi attiva il trasferimento.` };
}

export async function attivaTrasferimento(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Conferma mancante: scrivi «ATTIVA»." };
  const url = urlDelRegistro(form.get("url"));
  const revisione = intero(form.get("revisione"));
  if (!url || Number.isNaN(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_trasferimento_attiva", { p_url: url, p_revisione: revisione });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(url);
  return { ok: true, messaggio: `Trasferimento di ${url} attivo: il sito serve la versione PUBBLICATA del CMS (solo con il CMS pubblico acceso; altrimenti resta il registro). Ripeti la verifica dell'URL da «Operazioni sul sito da completare» in Gestione contenuti.` };
}

export async function annullaTrasferimento(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (String(form.get("conferma") ?? "").trim() !== "ANNULLA") return { ok: false, messaggio: "Conferma mancante: scrivi «ANNULLA»." };
  const url = urlDelRegistro(form.get("url"));
  const revisione = intero(form.get("revisione"));
  if (!url || Number.isNaN(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_trasferimento_annulla", { p_url: url, p_revisione: revisione });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(url);
  return { ok: true, messaggio: `Trasferimento di ${url} annullato: il sito serve di nuovo la pagina del registro.` };
}
