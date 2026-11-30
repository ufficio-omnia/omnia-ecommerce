"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { richiediAdminAzione } from "@/lib/console/accesso";
import {
  ANTEPRIMA_BUCKET,
  ANTEPRIMA_CARTELLA_CARICAMENTI,
  ANTEPRIMA_LIMITE_BYTE,
  ANTEPRIMA_PERCORSO,
  ANTEPRIMA_PERCORSO_PRECEDENTE,
  OGGETTO_NOTIFICA_ANTEPRIMA,
  downloadDaNotifica,
  leggiRigheImportate,
  type NuovoDownload,
} from "@/lib/anteprima-gratuita";

// Sezione «Anteprima gratuita» della console: sostituzione del PDF scaricato dalla pagina
// /offerta-tecnica-gare-appalto-pulizia e registro di chi l'ha scaricato. Ogni azione parte
// da richiediAdminAzione().

type Esito = { errore?: string; ok?: boolean; avviso?: string };
const PAGINA = "/anteprima-gratuita";
const PERCORSO_CARICAMENTO = new RegExp(`^${ANTEPRIMA_CARTELLA_CARICAMENTI}/[0-9a-f-]{36}\\.pdf$`);

function tabellaAssente(messaggio: string): boolean {
  return /anteprima_download/.test(messaggio) && /does not exist|schema cache|not find/i.test(messaggio);
}
const MESSAGGIO_MIGRAZIONE = "Il registro dei download non è ancora attivo: va eseguita la migrazione 0143.";

// ───────────── sostituzione del PDF ─────────────

// Il PDF è più grande del limite di una richiesta al server (Vercel, 4,5 MB): il browser lo
// carica direttamente su Supabase con un permesso firmato valido solo per questo percorso,
// poi confermaCaricamentoAnteprima lo controlla e lo mette al posto del file pubblicato.
export async function preparaCaricamentoAnteprima(): Promise<{ errore?: string; bucket?: string; percorso?: string; token?: string }> {
  if (!(await richiediAdminAzione())) return { errore: "Sessione scaduta: accedi di nuovo." };
  const percorso = `${ANTEPRIMA_CARTELLA_CARICAMENTI}/${crypto.randomUUID()}.pdf`;
  const { data, error } = await createAdminClient().storage.from(ANTEPRIMA_BUCKET).createSignedUploadUrl(percorso);
  if (error || !data) {
    console.error("Console: permesso di caricamento dell'anteprima non creato", error?.message);
    return { errore: "Non è stato possibile preparare il caricamento. Riprova." };
  }
  return { bucket: ANTEPRIMA_BUCKET, percorso, token: data.token };
}

export async function confermaCaricamentoAnteprima(percorso: string): Promise<{ errore?: string }> {
  if (!(await richiediAdminAzione())) return { errore: "Sessione scaduta: accedi di nuovo." };
  if (!PERCORSO_CARICAMENTO.test(percorso)) return { errore: "Caricamento non valido." };
  const archivio = createAdminClient().storage.from(ANTEPRIMA_BUCKET);
  try {
    const { data: file, error } = await archivio.download(percorso);
    if (error || !file) return { errore: "Il file caricato non è stato trovato. Riprova." };
    if (file.size > ANTEPRIMA_LIMITE_BYTE) return { errore: "Il file supera i 50 MB." };
    // Non basta il tipo dichiarato dal browser: un PDF vero comincia con «%PDF».
    if (!(await file.slice(0, 5).text()).startsWith("%PDF")) return { errore: "Il file non è un PDF." };

    // copia del file attuale, per poter tornare indietro (la copia non sovrascrive: prima si toglie la vecchia)
    await archivio.remove([ANTEPRIMA_PERCORSO_PRECEDENTE]);
    const { error: erroreCopia } = await archivio.copy(ANTEPRIMA_PERCORSO, ANTEPRIMA_PERCORSO_PRECEDENTE);
    if (erroreCopia && !/not found/i.test(erroreCopia.message)) {
      console.error("Console: copia del PDF precedente non riuscita", erroreCopia.message);
      return { errore: "Non è stato possibile mettere da parte il file attuale: niente è stato cambiato." };
    }

    const { error: erroreScrittura } = await archivio.upload(ANTEPRIMA_PERCORSO, file, { contentType: "application/pdf", upsert: true });
    if (erroreScrittura) {
      console.error("Console: sostituzione del PDF anteprima non riuscita", erroreScrittura.message);
      return { errore: "Sostituzione non riuscita: resta pubblicato il file di prima." };
    }
    revalidatePath(PAGINA);
    return {};
  } finally {
    await archivio.remove([percorso]);
  }
}

// Scambia il file pubblicato con la copia precedente (premuto due volte, torna come prima).
export async function ripristinaAnteprimaPrecedente(_stato: { errore?: string }, _dati: FormData): Promise<{ errore?: string }> {
  if (!(await richiediAdminAzione())) return { errore: "Sessione scaduta: accedi di nuovo." };
  const archivio = createAdminClient().storage.from(ANTEPRIMA_BUCKET);
  const [attuale, precedente] = await Promise.all([archivio.download(ANTEPRIMA_PERCORSO), archivio.download(ANTEPRIMA_PERCORSO_PRECEDENTE)]);
  if (!precedente.data) return { errore: "Non c'è un file precedente da ripristinare." };
  if (!attuale.data) return { errore: "Lettura del file pubblicato non riuscita." };
  const { error } = await archivio.upload(ANTEPRIMA_PERCORSO, precedente.data, { contentType: "application/pdf", upsert: true });
  if (error) return { errore: "Ripristino non riuscito: resta pubblicato il file di prima." };
  const { error: erroreCopia } = await archivio.upload(ANTEPRIMA_PERCORSO_PRECEDENTE, attuale.data, { contentType: "application/pdf", upsert: true });
  revalidatePath(PAGINA);
  if (erroreCopia) return { errore: "Ripristinato, ma il file sostituito non è stato tenuto da parte." };
  return {};
}

// ───────────── registro dei download ─────────────

type EmailResend = { id: string; subject?: string; created_at: string };

async function chiamaResend<T>(percorso: string, chiave: string): Promise<T> {
  for (let tentativo = 0; tentativo < 3; tentativo++) {
    const risposta = await fetch(`https://api.resend.com${percorso}`, { headers: { Authorization: `Bearer ${chiave}` }, cache: "no-store" });
    if (risposta.status === 429) {
      await new Promise((r) => setTimeout(r, 1200));
      continue;
    }
    if (!risposta.ok) throw new Error(`Resend ${risposta.status}`);
    return (await risposta.json()) as T;
  }
  throw new Error("Resend: troppe richieste");
}

// Recupera i download dalle email di notifica a info@ ancora conservate da Resend (lo storico
// di Resend è limitato: le più vecchie non ci sono più). Rieseguibile: resend_id è unico.
export async function recuperaStoricoResend(_stato: Esito, _dati: FormData): Promise<Esito> {
  if (!(await richiediAdminAzione())) return { errore: "Sessione scaduta: accedi di nuovo." };
  const chiave = process.env.RESEND_API_KEY;
  if (!chiave) return { errore: "Chiave di Resend non configurata." };
  const admin = createAdminClient();

  const notifiche: EmailResend[] = [];
  try {
    let dopo: string | null = null;
    for (let pagina = 0; pagina < 50; pagina++) {
      const elenco: { data?: EmailResend[]; has_more?: boolean } = await chiamaResend(`/emails?limit=100${dopo ? `&after=${dopo}` : ""}`, chiave);
      const righe = elenco.data ?? [];
      notifiche.push(...righe.filter((e) => (e.subject ?? "").startsWith(OGGETTO_NOTIFICA_ANTEPRIMA)));
      if (!elenco.has_more || righe.length === 0) break;
      dopo = righe[righe.length - 1].id;
    }
  } catch (e) {
    console.error("Console: lettura dello storico Resend non riuscita", e instanceof Error ? e.message : e);
    return { errore: "Lettura dello storico di Resend non riuscita." };
  }
  if (notifiche.length === 0) return { ok: true, avviso: "Nello storico di Resend non ci sono notifiche di download." };

  const { data: presenti, error: erroreLettura } = await admin.from("anteprima_download").select("resend_id").in("resend_id", notifiche.map((n) => n.id));
  if (erroreLettura) return { errore: tabellaAssente(erroreLettura.message) ? MESSAGGIO_MIGRAZIONE : "Lettura del registro non riuscita." };
  const giaPresenti = new Set((presenti ?? []).map((r) => r.resend_id as string));
  const daLeggere = notifiche.filter((n) => !giaPresenti.has(n.id));

  const nuovi: NuovoDownload[] = [];
  let illeggibili = 0;
  for (const notifica of daLeggere) {
    try {
      const dettaglio: { html?: string } = await chiamaResend(`/emails/${notifica.id}`, chiave);
      const download = downloadDaNotifica(dettaglio.html ?? "", notifica.created_at, notifica.id);
      if (download) nuovi.push(download);
      else illeggibili++;
    } catch {
      illeggibili++;
    }
  }
  if (nuovi.length > 0) {
    const { error } = await admin.from("anteprima_download").upsert(nuovi, { onConflict: "resend_id", ignoreDuplicates: true });
    if (error) return { errore: tabellaAssente(error.message) ? MESSAGGIO_MIGRAZIONE : "Salvataggio nel registro non riuscito." };
  }
  revalidatePath(PAGINA);
  const parti = [`Trovate ${notifiche.length} notifiche: ${nuovi.length} aggiunte, ${giaPresenti.size} già presenti`];
  if (illeggibili) parti.push(`${illeggibili} non leggibili`);
  return { ok: true, avviso: `${parti.join(", ")}.` };
}

// Importazione a mano dei download più vecchi (copiati dalle email nella casella info@).
// Una riga già presente (stessa email, stesso giorno) non si aggiunge due volte.
export async function importaDownloadAnteprima(_stato: Esito, dati: FormData): Promise<Esito> {
  if (!(await richiediAdminAzione())) return { errore: "Sessione scaduta: accedi di nuovo." };
  const testo = String(dati.get("elenco") ?? "").slice(0, 200_000);
  const righe = leggiRigheImportate(testo);
  if (righe.length === 0) return { errore: "Nessuna riga da importare." };
  const errori = righe.filter((r) => r.errore);
  if (errori.length > 0) {
    return { errore: `Niente importato: correggi ${errori.slice(0, 5).map((r) => `riga ${r.riga} (${r.errore})`).join(", ")}${errori.length > 5 ? "…" : ""}.` };
  }
  const validi = righe.map((r) => r.download!);
  const admin = createAdminClient();
  const { data: esistenti, error: erroreLettura } = await admin.from("anteprima_download").select("email, scaricato_il").in("email", [...new Set(validi.map((v) => v.email))]);
  if (erroreLettura) return { errore: tabellaAssente(erroreLettura.message) ? MESSAGGIO_MIGRAZIONE : "Lettura del registro non riuscita." };
  const giornoRoma = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" });
  const chiavi = new Set((esistenti ?? []).map((r) => `${r.email}|${giornoRoma(r.scaricato_il as string)}`));
  const nuovi: NuovoDownload[] = [];
  for (const v of validi) {
    const chiaveRiga = `${v.email}|${giornoRoma(v.scaricato_il)}`;
    if (chiavi.has(chiaveRiga)) continue;
    chiavi.add(chiaveRiga);
    nuovi.push(v);
  }
  if (nuovi.length > 0) {
    const { error } = await admin.from("anteprima_download").insert(nuovi);
    if (error) return { errore: "Salvataggio nel registro non riuscito." };
  }
  revalidatePath(PAGINA);
  const saltati = validi.length - nuovi.length;
  return { ok: true, avviso: `Importati ${nuovi.length} download${saltati ? `, ${saltati} già presenti (stessa email e stesso giorno)` : ""}.` };
}

export async function eliminaDownloadAnteprima(_stato: { errore?: string }, dati: FormData): Promise<{ errore?: string }> {
  if (!(await richiediAdminAzione())) return { errore: "Sessione scaduta: accedi di nuovo." };
  const id = String(dati.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { errore: "Riga non valida." };
  const { error } = await createAdminClient().from("anteprima_download").delete().eq("id", id);
  if (error) return { errore: "Eliminazione non riuscita." };
  revalidatePath(PAGINA);
  return {};
}
