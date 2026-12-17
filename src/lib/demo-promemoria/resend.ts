// Gestione Demo — adattatore di Resend per i quattro promemoria. Separato da src/lib/email.ts (transazionali) e dalla newsletter, che
// non cambiano. Documentazione letta il 17/12/2026: POST /emails restituisce solo «id»; Idempotency-Key conservata 24 ore (max 256
// caratteri), stessa chiave e stesso contenuto = stessa risposta senza un secondo invio, contenuto diverso = 409
// invalid_idempotent_request, richieste contemporanee = 409 concurrent_idempotent_requests; GET /emails/{id} restituisce message_id e
// last_event; limite di 10 richieste al secondo per il team.
//
// La rete passa SOLO dalla funzione iniettata (nei test è finta). La chiave dell'API non compare mai in log, errori o registri.

export const URL_RESEND = "https://api.resend.com/emails";
const TEMPO_MASSIMO_MS = 20_000;
export const TAG_CATEGORIA = { name: "categoria", value: "demo_promemoria" };

export type MessaggioPromemoria = {
  comunicazioneId: string;
  tipo: string;
  mittente: string;
  rispondiA: string | null;
  a: string;
  oggetto: string;
  html: string;
  testo: string;
  chiaveIdempotenza: string;
  // ambiente del deploy (production / preview): il webhook di un ambiente ignora le email dell'altro (i webhook di Resend valgono per tutto l'account)
  ambiente: string;
};

export type EsitoInvio =
  | { esito: "accettata"; id: string; stato: number; risposta: Record<string, unknown> }
  | { esito: "riprova"; codice: string; stato: number | null } // nulla è partito: si può ripetere con la STESSA chiave
  | { esito: "incerta"; codice: string; stato: number | null } // la richiesta potrebbe essere arrivata
  | { esito: "rifiutata"; codice: string; stato: number; configurazione: boolean };

export function nomeAmbiente(valore: string | undefined): string {
  const v = (valore ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
  return v || "locale";
}

export function corpoRichiesta(m: MessaggioPromemoria): Record<string, unknown> {
  return {
    from: m.mittente,
    to: [m.a],
    subject: m.oggetto,
    html: m.html,
    text: m.testo,
    ...(m.rispondiA ? { reply_to: m.rispondiA } : {}),
    // nessun tracciamento di aperture o clic: si chiedono solo invio, consegna e rimbalzi
    tags: [TAG_CATEGORIA, { name: "comunicazione", value: m.comunicazioneId }, { name: "tipo", value: m.tipo }, { name: "ambiente", value: nomeAmbiente(m.ambiente) }],
  };
}

export function classificaRisposta(stato: number, corpo: unknown): EsitoInvio {
  const c = corpo && typeof corpo === "object" ? (corpo as Record<string, unknown>) : {};
  const nome = typeof c.name === "string" ? c.name.slice(0, 80) : "";
  if (stato >= 200 && stato < 300) {
    return typeof c.id === "string" && c.id.trim() !== "" ? { esito: "accettata", id: c.id.slice(0, 200), stato, risposta: { id: c.id } } : { esito: "incerta", codice: "risposta_senza_id", stato };
  }
  if (stato === 409 && nome === "concurrent_idempotent_requests") return { esito: "riprova", codice: nome, stato };
  if (stato === 409) return { esito: "incerta", codice: nome || "409", stato };
  if (stato === 429 && (nome === "daily_quota_exceeded" || nome === "monthly_quota_exceeded")) return { esito: "rifiutata", codice: nome, stato, configurazione: true };
  if (stato === 429) return { esito: "riprova", codice: nome || "429", stato };
  if (stato >= 500) return { esito: "incerta", codice: nome || String(stato), stato };
  return { esito: "rifiutata", codice: nome || String(stato), stato, configurazione: stato === 401 || stato === 403 };
}

export async function inviaPromemoria(m: MessaggioPromemoria, chiaveApi: string, fetchFn: typeof fetch = fetch): Promise<EsitoInvio> {
  if (!m.chiaveIdempotenza || m.chiaveIdempotenza.length > 256) throw new Error("chiave di idempotenza non valida");
  try {
    const r = await fetchFn(URL_RESEND, {
      method: "POST",
      headers: { Authorization: `Bearer ${chiaveApi}`, "Content-Type": "application/json", "Idempotency-Key": m.chiaveIdempotenza },
      body: JSON.stringify(corpoRichiesta(m)),
      signal: AbortSignal.timeout(TEMPO_MASSIMO_MS),
    });
    const corpo = await r.json().catch(() => null);
    return classificaRisposta(r.status, corpo);
  } catch {
    // rete caduta o tempo scaduto: la richiesta potrebbe essere arrivata a Resend
    return { esito: "incerta", codice: "rete_o_tempo_scaduto", stato: null };
  }
}

// Prova della chiave per la console (Impostazioni → «Verifica collegamento Resend»), SENZA inviare nulla: GET /domains. Una chiave con
// permesso di solo invio risponde 401 «restricted_api_key»: la chiave è valida ma non può leggere il registro delle email (la
// riconciliazione via GET /emails/{id} non funzionerebbe: si dice).
export async function provaChiaveResend(chiaveApi: string, fetchFn: typeof fetch = fetch): Promise<{ esito: "completa" | "solo_invio" } | { esito: "errore"; codice: string }> {
  try {
    const r = await fetchFn("https://api.resend.com/domains", { method: "GET", headers: { Authorization: `Bearer ${chiaveApi}` }, signal: AbortSignal.timeout(TEMPO_MASSIMO_MS) });
    if (r.ok) return { esito: "completa" };
    const c = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (r.status === 401 && c.name === "restricted_api_key") return { esito: "solo_invio" };
    return { esito: "errore", codice: typeof c.name === "string" ? c.name.slice(0, 80) : `resend_${r.status}` };
  } catch {
    return { esito: "errore", codice: "rete" };
  }
}

export type Consultazione ={ esito: "ok"; lastEvent: string | null; messageId: string | null; creataIl: string | null; dati: Record<string, unknown> } | { esito: "errore"; codice: string };

// Consultazione del registro di Resend per id (riconciliazione quando il webhook non arriva o tarda).
export async function consultaEmail(id: string, chiaveApi: string, fetchFn: typeof fetch = fetch): Promise<Consultazione> {
  try {
    const r = await fetchFn(`${URL_RESEND}/${encodeURIComponent(id)}`, { method: "GET", headers: { Authorization: `Bearer ${chiaveApi}` }, signal: AbortSignal.timeout(TEMPO_MASSIMO_MS) });
    if (!r.ok) return { esito: "errore", codice: `resend_${r.status}` };
    const c = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (c.id !== id) return { esito: "errore", codice: "id_diverso" };
    return {
      esito: "ok",
      lastEvent: typeof c.last_event === "string" ? c.last_event : null,
      messageId: typeof c.message_id === "string" && c.message_id ? c.message_id.slice(0, 500) : null,
      creataIl: typeof c.created_at === "string" ? c.created_at : null,
      dati: { id: c.id, last_event: c.last_event ?? null, message_id: c.message_id ?? null, created_at: c.created_at ?? null, to: c.to ?? null, subject: c.subject ?? null },
    };
  } catch {
    return { esito: "errore", codice: "rete" };
  }
}
