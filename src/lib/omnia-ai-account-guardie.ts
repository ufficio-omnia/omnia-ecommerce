import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ErroreContestoAccount, leggiSospensioneAccount, risolviContestoAccount, type ContestoAccount } from "@/lib/omnia-ai-account";
import { messaggioAzioneSospesa, type SospensioneAccount } from "@/lib/omnia-ai-sospensione-calcoli";
import {
  MESSAGGIO_UFFICIO_GARE_NON_AUTORIZZATO,
  MESSAGGIO_UFFICIO_GARE_SOSPESO,
  MESSAGGIO_UFFICIO_GARE_VERIFICA_NON_RIUSCITA,
  RADICE_AREA,
} from "@/lib/omnia-ai-account-calcoli";

// Le guardie dell'area riservata di OMNIA AI. Regola: ogni pagina e ogni azione AMMINISTRATIVA (abbonamento,
// pagamenti, fatture, profilo azienda, documenti, impostazioni, acquisti) parte da una di queste due guardie del
// titolare, perché l'Ufficio Gare non deve poterle usare nemmeno scrivendo l'indirizzo a mano o richiamando
// l'azione da fuori. La barra laterale che nasconde le voci è solo cortesia: il controllo vero è qui.
// Le pagine e le azioni del LAVORO DI GARA (aperte a entrambi) usano invece leggiSessioneAccount.
// Lo scritto sotto è provato da scripts/verifica-ufficio-gare-omnia-ai.ts, che scorre ogni pagina e ogni azione.
//
// Account sospeso dalla console (migrazione 0150): ogni guardia rifiuta, per il titolare e per tutti i suoi Uffici
// Gare. Uniche eccezioni: la pagina «Abbonamento» e le sue azioni, che chiamano le guardie del titolare con
// { ancheSeSospeso: true }. Provato da scripts/verifica-sospensione-account.ts.

// sospensione: la sospensione dell'ACCOUNT (del titolare), null se non è sospeso.
export type SessioneAccount = { user: User; contesto: ContestoAccount; sospensione: SospensioneAccount | null };

export type OpzioniGuardiaTitolare = {
  // SOLO per la pagina «Abbonamento» e le sue azioni: l'unica parte dell'area aperta a un account sospeso
  ancheSeSospeso?: boolean;
};

// Chi è loggato, di che account è e se l'account è sospeso. null = nessuna sessione. Solleva ErroreContestoAccount se
// ruolo o sospensione non si riescono a verificare (mai «titolare» né «non sospeso» per difetto).
export async function leggiSessioneAccount(): Promise<SessioneAccount | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  // La chiave di servizio, non la sessione dell'utente: la ricerca del ruolo non deve dipendere dalle regole di accesso.
  // Ruolo e sospensione si leggono insieme (per il titolare l'account è lui stesso); per un Ufficio Gare la sospensione
  // che conta è quella del suo titolare, letta subito dopo.
  const admin = createAdminClient();
  const [contesto, sospensioneUtente] = await Promise.all([risolviContestoAccount(user.id, admin), leggiSospensioneAccount(user.id, admin)]);
  const sospensione = contesto.accountId === user.id ? sospensioneUtente : await leggiSospensioneAccount(contesto.accountId, admin);
  return { user, contesto, sospensione };
}

// La stessa lettura, per le sole PAGINE (layout e guardie *Pagina). cache() di React, lo schema consigliato da Next per
// lo strato di accesso ai dati: layout e pagina della STESSA richiesta leggono la sessione una volta sola invece di una
// per chiamata (ognuna è una chiamata a Supabase Auth più una query). La memoria vive solo per il disegno di quella
// singola richiesta: mai condivisa tra richieste né tra utenti. La verifica resta getUser().
// Le guardie delle AZIONI (richiediAccountAzione, richiediTitolareAzione), usate anche dalle azioni del motore (analisi,
// chat, piano di lavoro, copertina), restano su leggiSessioneAccount senza cache: il loro comportamento non cambia.
export const leggiSessioneAccountPerPagina = cache(leggiSessioneAccount);

export type EsitoGuardiaAzione = { ok: true; user: User; contesto: ContestoAccount } | { ok: false; errore: string };

// Per le azioni amministrative: solo il titolare, e non sospeso (salvo le azioni della pagina Abbonamento).
// L'errore è un testo da mostrare, mai un'eccezione.
export async function richiediTitolareAzione(opzioni: OpzioniGuardiaTitolare = {}): Promise<EsitoGuardiaAzione> {
  let sessione: SessioneAccount | null;
  try {
    sessione = await leggiSessioneAccount();
  } catch (e) {
    if (e instanceof ErroreContestoAccount) return { ok: false, errore: MESSAGGIO_UFFICIO_GARE_VERIFICA_NON_RIUSCITA };
    throw e;
  }
  if (!sessione) return { ok: false, errore: "Sessione scaduta, ricarica la pagina." };
  if (sessione.contesto.ruolo !== "titolare") return { ok: false, errore: MESSAGGIO_UFFICIO_GARE_NON_AUTORIZZATO };
  if (sessione.sospensione && !opzioni.ancheSeSospeso) return { ok: false, errore: messaggioAzioneSospesa(sessione.sospensione) };
  return { ok: true, user: sessione.user, contesto: sessione.contesto };
}

// Per le pagine amministrative: senza sessione porta al login, all'Ufficio Gare alla dashboard (l'unica pagina
// che gli spetta insieme alle gare). null se il ruolo non si riesce a verificare: la pagina mostra un invito a riprovare.
// Account sospeso (salvo la pagina Abbonamento): alla dashboard, dove il layout mostra solo il motivo.
export async function richiediTitolarePagina(opzioni: OpzioniGuardiaTitolare = {}): Promise<SessioneAccount | null> {
  let sessione: SessioneAccount | null;
  try {
    sessione = await leggiSessioneAccountPerPagina();
  } catch (e) {
    if (e instanceof ErroreContestoAccount) return null;
    throw e;
  }
  if (!sessione) redirect("/login");
  if (sessione.contesto.ruolo !== "titolare") redirect(RADICE_AREA);
  if (sessione.sospensione && !opzioni.ancheSeSospeso) redirect(RADICE_AREA);
  return sessione;
}

// ───── il lavoro di gara: aperto al titolare e all'Ufficio Gare ─────
//
// Chi lavora sulle gare (gare, documenti, chat, analisi, relazione, download) può essere il titolare o il suo
// Ufficio Gare. In entrambi i casi i dati sono del TITOLARE: da qui in poi il codice usa contesto.accountId
// (mai user.id) per ogni dato dell'azienda. Un Ufficio Gare sospeso, o un account sospeso, non lavora su nulla.

// Per le azioni del lavoro di gara. L'errore è un testo da mostrare, mai un'eccezione.
export async function richiediAccountAzione(): Promise<EsitoGuardiaAzione> {
  let sessione: SessioneAccount | null;
  try {
    sessione = await leggiSessioneAccount();
  } catch (e) {
    if (e instanceof ErroreContestoAccount) return { ok: false, errore: MESSAGGIO_UFFICIO_GARE_VERIFICA_NON_RIUSCITA };
    throw e;
  }
  if (!sessione) return { ok: false, errore: "Sessione scaduta, ricarica la pagina." };
  if (sessione.contesto.sospeso) return { ok: false, errore: MESSAGGIO_UFFICIO_GARE_SOSPESO };
  if (sessione.sospensione) return { ok: false, errore: messaggioAzioneSospesa(sessione.sospensione) };
  return { ok: true, user: sessione.user, contesto: sessione.contesto };
}

// Per le pagine del lavoro di gara: senza sessione porta al login; null se il ruolo non si riesce a verificare,
// l'Ufficio Gare è sospeso o l'account è sospeso (la pagina non mostra nulla: il riquadro che spiega il perché lo mette il layout).
export async function richiediAccountPagina(): Promise<SessioneAccount | null> {
  let sessione: SessioneAccount | null;
  try {
    sessione = await leggiSessioneAccountPerPagina();
  } catch (e) {
    if (e instanceof ErroreContestoAccount) return null;
    throw e;
  }
  if (!sessione) redirect("/login");
  if (sessione.contesto.sospeso) return null;
  if (sessione.sospensione) return null;
  return sessione;
}
