import { credenzialiDaAmbiente, ottieniTokenAccesso } from "@/lib/google-oauth";
import type { EventoCalendarioCompleto } from "./calcoli";

// Gestione Demo — lettura di Google Calendar in SOLA LETTURA (ambito calendar.readonly, le stesse credenziali del tracciamento).
// Questo file fa SOLO richieste GET (lo controlla scripts/verifica-gestione-demo.ts): nessuna creazione, modifica o cancellazione di
// eventi, nessun cambio dei promemoria nativi, nessuna rigenerazione dei link Meet. Il syncToken è PROPRIO del modulo (demo_pm_stato):
// la sincronizzazione del tracciamento continua con il suo, senza interferenze.

const BASE = "https://www.googleapis.com/calendar/v3/calendars";
const TEMPO_MASSIMO_MS = 15_000;
const PAGINE_MASSIME = 20;

export type ConfigurazioneGoogle = { calendarId: string; ottieniToken: () => Promise<string | null> };

export function configurazioneGoogle(env: Record<string, string | undefined>, fetchFn: typeof fetch = fetch): ConfigurazioneGoogle | null {
  const credenziali = credenzialiDaAmbiente(env, "GOOGLE_CALENDAR_REFRESH_TOKEN");
  const calendarId = env.GOOGLE_CALENDAR_ID?.trim();
  if (!credenziali || !calendarId) return null;
  let memoria: Promise<string | null> | null = null;
  return { calendarId, ottieniToken: () => (memoria ??= ottieniTokenAccesso(credenziali, fetchFn)) };
}

async function richiesta(url: string, token: string, fetchFn: typeof fetch): Promise<{ stato: number; corpo: unknown }> {
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), TEMPO_MASSIMO_MS);
  try {
    const r = await fetchFn(url, { method: "GET", headers: { Authorization: `Bearer ${token}` }, signal: controllo.signal });
    return { stato: r.status, corpo: r.ok ? await r.json() : null };
  } finally {
    clearTimeout(timer);
  }
}

export type LetturaEventi = { esito: "ok"; eventi: EventoCalendarioCompleto[]; nuovoToken: string | null; completa: boolean } | { esito: "token_scaduto" } | { esito: "errore"; codice: string };

// Novità dal syncToken, oppure lettura completa dagli ultimi `giorniStorico` giorni (prima volta o token scaduto: 410).
export async function leggiEventi(g: ConfigurazioneGoogle, syncToken: string | null, giorniStorico: number, adessoMs: number, fetchFn: typeof fetch = fetch): Promise<LetturaEventi> {
  const token = await g.ottieniToken();
  if (!token) return { esito: "errore", codice: "token_non_ottenuto" };
  const eventi: EventoCalendarioCompleto[] = [];
  let pagina: string | null = null;
  for (let i = 0; i < PAGINE_MASSIME; i++) {
    const p = new URLSearchParams({ showDeleted: "true", singleEvents: "true", maxResults: "250" });
    if (syncToken) p.set("syncToken", syncToken);
    else p.set("timeMin", new Date(adessoMs - giorniStorico * 86_400_000).toISOString());
    if (pagina) p.set("pageToken", pagina);
    let r: { stato: number; corpo: unknown };
    try {
      r = await richiesta(`${BASE}/${encodeURIComponent(g.calendarId)}/events?${p.toString()}`, token, fetchFn);
    } catch {
      return { esito: "errore", codice: "rete" };
    }
    if (r.stato === 410) return { esito: "token_scaduto" };
    if (!r.corpo) return { esito: "errore", codice: `calendar_${r.stato}` };
    const corpo = r.corpo as { items?: EventoCalendarioCompleto[]; nextPageToken?: string; nextSyncToken?: string };
    eventi.push(...(corpo.items ?? []).filter((e) => e && typeof e.id === "string" && e.id !== ""));
    if (corpo.nextPageToken) {
      pagina = corpo.nextPageToken;
      continue;
    }
    return { esito: "ok", eventi, nuovoToken: corpo.nextSyncToken ?? null, completa: !syncToken };
  }
  return { esito: "errore", codice: "troppe_pagine" };
}

// Prova di accesso per la console (Impostazioni → «Verifica collegamento Google»): UN evento a partire da adesso, senza syncToken (il
// token del modulo non cambia). Restituisce solo l'esito, mai dati di eventi.
export async function provaAccessoCalendario(g: ConfigurazioneGoogle, adessoMs: number, fetchFn: typeof fetch = fetch): Promise<{ esito: "ok" } | { esito: "errore"; codice: string }> {
  const token = await g.ottieniToken();
  if (!token) return { esito: "errore", codice: "token_non_ottenuto" };
  try {
    const p = new URLSearchParams({ maxResults: "1", singleEvents: "true", timeMin: new Date(adessoMs).toISOString() });
    const r = await richiesta(`${BASE}/${encodeURIComponent(g.calendarId)}/events?${p.toString()}`, token, fetchFn);
    return r.corpo ? { esito: "ok" } : { esito: "errore", codice: `calendar_${r.stato}` };
  } catch {
    return { esito: "errore", codice: "rete" };
  }
}

export type LetturaEvento ={ esito: "trovato"; evento: EventoCalendarioCompleto } | { esito: "inesistente" } | { esito: "errore"; codice: string };

// Un evento per id, subito prima di un invio. «Inesistente» (404/410) = l'appuntamento non c'è più; ogni altro esito = verifica non
// disponibile (l'invio si rinvia, non si manda un dato forse superato).
export async function leggiEvento(g: ConfigurazioneGoogle, eventId: string, fetchFn: typeof fetch = fetch): Promise<LetturaEvento> {
  const token = await g.ottieniToken();
  if (!token) return { esito: "errore", codice: "token_non_ottenuto" };
  try {
    const r = await richiesta(`${BASE}/${encodeURIComponent(g.calendarId)}/events/${encodeURIComponent(eventId)}`, token, fetchFn);
    if (r.stato === 404 || r.stato === 410) return { esito: "inesistente" };
    const evento = r.corpo as EventoCalendarioCompleto | null;
    if (!evento || evento.id !== eventId) return { esito: "errore", codice: `calendar_${r.stato}` };
    return { esito: "trovato", evento };
  } catch {
    return { esito: "errore", codice: "rete" };
  }
}
