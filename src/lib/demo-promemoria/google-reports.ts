import { credenzialiDaAmbiente, ottieniTokenAccesso } from "@/lib/google-oauth";
import { normalizzaEmail } from "@/lib/demo-lead-calcoli";

// Gestione Demo — ricerca di una PROVA della conferma nativa di Google Calendar nei registri di audit di Google Workspace (Admin SDK
// Reports API, attività «calendar», evento «notification_triggered»). Documentazione letta il 17/12/2026: parametri event_id,
// calendar_id, recipient_email, notification_message_id, notification_method, notification_type (new_event, changed_event,
// cancelled_event, event_reminder, …); ambito admin.reports.audit.readonly; ritardo dei dati da decine di minuti a un paio d'ore;
// conservazione 6 mesi; «in rari casi» eventi non registrati. NON è documentato che la conferma della pagina di prenotazione sia
// registrata così: questo controllo serve a VERIFICARLO con una prenotazione reale (Fase E), non lo presume.
//
// SPENTO finché non ci sono DEMO_PROMEMORIA_GOOGLE_REPORTS=1 e un refresh token di un amministratore (GOOGLE_REPORTS_REFRESH_TOKEN):
// i privilegi di amministrazione vanno autorizzati dal titolare. Solo richieste GET; l'ID dell'evento del calendario non è mai usato
// come ID del messaggio email.

export const SCOPE_REPORTS = "https://www.googleapis.com/auth/admin.reports.audit.readonly";
const URL_ATTIVITA = "https://admin.googleapis.com/admin/reports/v1/activity/users/all/applications/calendar";

export function reportsAttivo(env: Record<string, string | undefined>): boolean {
  return env.DEMO_PROMEMORIA_GOOGLE_REPORTS === "1" && credenzialiDaAmbiente(env, "GOOGLE_REPORTS_REFRESH_TOKEN") !== null;
}

type Parametro = { name?: string; value?: string; intValue?: string; boolValue?: boolean; multiValue?: string[] };
type Attivita = { id?: { time?: string; uniqueQualifier?: string }; actor?: { email?: string }; events?: { type?: string; name?: string; parameters?: Parametro[] }[] };

export type NotificaGoogle = {
  idUnivoco: string;
  quando: string;
  eventId: string;
  calendarId: string | null;
  destinatario: string | null;
  notificationMessageId: string | null;
  tipoNotifica: string | null;
  metodo: string | null;
};

function parametro(p: Parametro[] | undefined, nome: string): string | null {
  const t = (p ?? []).find((x) => x.name === nome);
  if (!t) return null;
  if (typeof t.value === "string") return t.value;
  if (typeof t.intValue === "string") return t.intValue;
  return null;
}

// Dalle attività restituite alle sole notifiche dell'evento cercato (funzione pura).
export function notificheDaAttivita(items: Attivita[], eventId: string): NotificaGoogle[] {
  const risultato: NotificaGoogle[] = [];
  for (const a of items) {
    for (const e of a.events ?? []) {
      if (e.name !== "notification_triggered") continue;
      const idEvento = parametro(e.parameters, "event_id");
      if (idEvento !== eventId) continue;
      const quando = a.id?.time;
      const univoco = a.id?.uniqueQualifier;
      if (!quando || !univoco) continue;
      const destinatario = parametro(e.parameters, "recipient_email");
      risultato.push({
        idUnivoco: `google-audit:${univoco}:${parametro(e.parameters, "notification_message_id") ?? ""}:${destinatario ?? ""}`.slice(0, 400),
        quando,
        eventId: idEvento,
        calendarId: parametro(e.parameters, "calendar_id"),
        destinatario: destinatario ? normalizzaEmail(destinatario) : null,
        notificationMessageId: parametro(e.parameters, "notification_message_id"),
        tipoNotifica: parametro(e.parameters, "notification_type"),
        metodo: parametro(e.parameters, "notification_method"),
      });
    }
  }
  return risultato;
}

// Una notifica PROVA la conferma solo se: stesso evento, stesso destinatario, tipo «new_event», metodo email, e orario vicino alla
// prenotazione. Tutto il resto si registra come informazione, ma non diventa un'attestazione.
export function notificaDiConferma(n: NotificaGoogle, destinatario: string | null, prenotatoIl: string | null): boolean {
  if (!destinatario || n.destinatario !== destinatario) return false;
  if (n.tipoNotifica !== "new_event" || (n.metodo !== null && n.metodo !== "email")) return false;
  if (!prenotatoIl) return false;
  const scarto = Date.parse(n.quando) - Date.parse(prenotatoIl);
  return Number.isFinite(scarto) && scarto >= -5 * 60_000 && scarto <= 2 * 3_600_000;
}

export type RicercaNotifiche = { esito: "ok"; notifiche: NotificaGoogle[] } | { esito: "spento" } | { esito: "errore"; codice: string };

export async function cercaNotifiche(env: Record<string, string | undefined>, eventId: string, dal: string, fetchFn: typeof fetch = fetch): Promise<RicercaNotifiche> {
  if (env.DEMO_PROMEMORIA_GOOGLE_REPORTS !== "1") return { esito: "spento" };
  const credenziali = credenzialiDaAmbiente(env, "GOOGLE_REPORTS_REFRESH_TOKEN");
  if (!credenziali) return { esito: "spento" };
  const token = await ottieniTokenAccesso(credenziali, fetchFn);
  if (!token) return { esito: "errore", codice: "token_non_ottenuto" };
  const p = new URLSearchParams({ eventName: "notification_triggered", startTime: dal, filters: `event_id==${eventId}`, maxResults: "100" });
  try {
    const r = await fetchFn(`${URL_ATTIVITA}?${p.toString()}`, { method: "GET", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return { esito: "errore", codice: `reports_${r.status}` };
    const corpo = (await r.json()) as { items?: Attivita[] };
    return { esito: "ok", notifiche: notificheDaAttivita(corpo.items ?? [], eventId) };
  } catch {
    return { esito: "errore", codice: "rete" };
  }
}
