import { createHmac, timingSafeEqual } from "crypto";
import type { ArchivioPromemoria } from "./archivio";
import { riduciDati } from "./calcoli";
import { applicaEffettoProvider } from "./motore";
import { nomeAmbiente } from "./resend";
import type { Comunicazione } from "./tipi";

// Gestione Demo — webhook DEDICATO di Resend (https://app.omniaitalia.com/api/webhooks/resend-demo), con un segreto proprio
// (RESEND_DEMO_WEBHOOK_SECRET): il webhook della newsletter non cambia. I webhook di Resend valgono per tutto l'account, quindi qui
// arrivano anche gli eventi di altre email: si ignorano senza salvare nulla.
//
// Regole (documentazione letta il 17/12/2026): firma Svix su «id.timestamp.corpo» (segreto «whsec_…» in base64), un nuovo tentativo ha
// lo stesso svix-id (→ registrato una volta sola), l'ordine non è garantito (→ lo stato sale soltanto), i tentativi durano circa 32 ore.

const TOLLERANZA_S = 5 * 60;

export function verificaFirma(corpo: string, h: { id: string | null; timestamp: string | null; firma: string | null }, segreto: string | undefined, adessoS = Math.floor(Date.now() / 1000)): boolean {
  if (!segreto || !h.id || !h.timestamp || !h.firma) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(adessoS - ts) > TOLLERANZA_S) return false;
  const chiave = Buffer.from(segreto.replace(/^whsec_/, ""), "base64");
  if (chiave.length === 0) return false;
  const atteso = createHmac("sha256", chiave).update(`${h.id}.${h.timestamp}.${corpo}`).digest();
  for (const parte of h.firma.split(" ")) {
    const [versione, valore] = parte.split(",");
    if (versione !== "v1" || !valore) continue;
    const ricevuto = Buffer.from(valore, "base64");
    if (ricevuto.length === atteso.length && timingSafeEqual(ricevuto, atteso)) return true;
  }
  return false;
}

type Etichette = Record<string, unknown> | { name?: unknown; value?: unknown }[];
export type EventoWebhook = { type?: string; created_at?: string; data?: { email_id?: string; message_id?: string; created_at?: string; tags?: Etichette } };

// Resend manda le etichette come oggetto {nome: valore}; per prudenza si accetta anche la forma a elenco usata nell'invio
export function etichette(tags: Etichette | undefined | null): Record<string, string> {
  if (!tags || typeof tags !== "object") return {};
  const coppie: [unknown, unknown][] = Array.isArray(tags) ? tags.map((t) => [t?.name, t?.value]) : Object.entries(tags);
  return Object.fromEntries(coppie.filter((c): c is [string, string] => typeof c[0] === "string" && typeof c[1] === "string"));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MINUTI_RIPETIZIONE = 60;

export type EsitoWebhook = "ignorato" | "registrato" | "già registrato" | "da_ripetere" | "anomalia";

export async function gestisciEventoWebhook(archivio: ArchivioPromemoria, idEsterno: string, evento: EventoWebhook, ambiente: string | undefined, adessoMs: number): Promise<EsitoWebhook> {
  const tipo = String(evento.type ?? "");
  if (!tipo.startsWith("email.")) return "ignorato";
  const tag = etichette(evento.data?.tags);
  const emailId = typeof evento.data?.email_id === "string" ? evento.data.email_id : null;
  const nostra = tag.categoria === "demo_promemoria";
  // email del modulo partita da un altro ambiente (anteprima di collaudo ↔ produzione): non riguarda questo database
  if (nostra && tag.ambiente && tag.ambiente !== nomeAmbiente(ambiente)) return "ignorato";

  let com: Comunicazione | null = null;
  if (nostra && tag.comunicazione && UUID.test(tag.comunicazione)) com = await archivio.comunicazionePerId(tag.comunicazione);
  if (!com && emailId) com = await archivio.comunicazionePerResendId(emailId);
  if (!com) {
    // nostra ma non ancora visibile (corsa con la scrittura dell'id): Resend riprova; oltre un'ora si lascia perdere
    const creata = Date.parse(evento.created_at ?? "");
    return nostra && Number.isFinite(creata) && adessoMs - creata < MINUTI_RIPETIZIONE * 60_000 ? "da_ripetere" : "ignorato";
  }
  const quando = !Number.isNaN(Date.parse(evento.created_at ?? "")) ? new Date(evento.created_at!).toISOString() : new Date(adessoMs).toISOString();

  if (com.resendId && emailId && com.resendId !== emailId) {
    await archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "webhook_id_diverso", fonte: "resend_webhook", idEsterno, dati: riduciDati(evento) as Record<string, unknown>, occorsoIl: quando });
    return "anomalia";
  }

  const nuovo = await archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo, fonte: "resend_webhook", idEsterno, dati: riduciDati(evento) as Record<string, unknown>, occorsoIl: quando });

  // la richiesta era rimasta «in invio» o «incerta» (risposta persa): l'evento firmato con il NOSTRO tag e l'id di Resend prova che è
  // stata accettata
  if (!com.resendId && emailId && (com.stato === "in_invio" || com.stato === "incerta")) {
    const adottata = await archivio.aggiornaComunicazioneSe(com.id, ["in_invio", "incerta"], { stato: "accettata", resendId: emailId, accettataIl: quando, ultimoErrore: null, livelloEvidenza: "webhook_provider" });
    if (adottata) com = adottata;
  }
  // anche un evento già registrato si riapplica (è idempotente): se la volta precedente la scrittura dello stato era fallita, si completa
  const messageId = typeof evento.data?.message_id === "string" && evento.data.message_id ? evento.data.message_id.slice(0, 500) : null;
  const applicata = await applicaEffettoProvider(archivio, com, tipo, quando, messageId, "webhook_provider");
  if (!applicata) {
    // scrittura concorrente (un altro evento sulla stessa email): si rilegge e si riapplica una volta
    const riletta = await archivio.comunicazionePerId(com.id);
    if (riletta && !(await applicaEffettoProvider(archivio, riletta, tipo, quando, messageId, "webhook_provider"))) return "da_ripetere";
  }
  return nuovo ? "registrato" : "già registrato";
}
