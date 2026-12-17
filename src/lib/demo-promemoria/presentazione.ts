import { dataOraItaliana } from "./calcoli";
import {
  ETICHETTA_LIVELLO,
  ETICHETTA_TIPO,
  NUMERO_COMUNICAZIONE,
  TESTO_CONFERMA_SENZA_EVIDENZA,
  TIPI_COMUNICAZIONE,
  type Appuntamento,
  type Comunicazione,
  type EventoRegistro,
  type Evidenza,
  type StatoComunicazione,
  type TipoComunicazione,
} from "./tipi";

// Gestione Demo — come si DICE lo stato di una comunicazione (console, PDF, CSV: stessi testi ovunque). Regola: nessun testo afferma più
// di quanto provi l'evidenza. «Accettata» non è «inviata», «inviata» non è «consegnata», «consegnata» non è «letta»; la conferma Google
// senza prova resta «gestita da Google Calendar – evidenza di invio non disponibile»; una simulazione non è mai un invio.

export type Tono = "neutro" | "ok" | "avviso" | "errore" | "accento";

export const ETICHETTA_STATO: Record<StatoComunicazione, string> = {
  programmata: "programmata (nulla è ancora partito)",
  sospesa: "sospesa",
  in_invio: "in invio (richiesta a Resend in corso)",
  accettata: "accettata da Resend (invio non ancora registrato)",
  inviata: "inviata (registrata da Resend)",
  consegnata: "consegnata al server del destinatario",
  non_recapitata: "non recapitata",
  rifiutata: "rifiutata / non inviata per errore",
  incerta: "esito incerto",
  annullata: "annullata",
  non_applicabile: "non applicabile",
  non_inviata: "non inviata",
  simulata: "simulata (DRY RUN, nessuna email trasmessa)",
  gestita_da_google: "gestita da Google Calendar",
};

export const ETICHETTA_STATO_BREVE: Record<StatoComunicazione, string> = {
  programmata: "programmata",
  sospesa: "sospesa",
  in_invio: "in invio",
  accettata: "accettata",
  inviata: "inviata",
  consegnata: "consegnata",
  non_recapitata: "non recapitata",
  rifiutata: "rifiutata",
  incerta: "incerta",
  annullata: "annullata",
  non_applicabile: "non applicabile",
  non_inviata: "non inviata",
  simulata: "simulata",
  gestita_da_google: "Google",
};

export const TONO_STATO: Record<StatoComunicazione, Tono> = {
  programmata: "neutro",
  sospesa: "avviso",
  in_invio: "accento",
  accettata: "accento",
  inviata: "accento",
  consegnata: "ok",
  non_recapitata: "errore",
  rifiutata: "errore",
  incerta: "errore",
  annullata: "neutro",
  non_applicabile: "neutro",
  non_inviata: "avviso",
  simulata: "avviso",
  gestita_da_google: "neutro",
};

// Stato da mostrare: per la conferma Google senza prova, la frase richiesta dalla specifica.
export function statoDichiarato(c: Pick<Comunicazione, "tipo" | "stato" | "livelloEvidenza">): string {
  if (c.tipo === "conferma_google" && c.stato === "gestita_da_google") {
    if (c.livelloEvidenza === "audit_google") return "Conferma gestita da Google Calendar – notifica registrata nei log di audit Google Workspace";
    if (c.livelloEvidenza === "manuale") return "Conferma gestita da Google Calendar – evidenza caricata manualmente (vedi provenienza)";
    return TESTO_CONFERMA_SENZA_EVIDENZA;
  }
  return ETICHETTA_STATO[c.stato];
}

export function tonoDichiarato(c: Pick<Comunicazione, "tipo" | "stato" | "livelloEvidenza">): Tono {
  if (c.tipo === "conferma_google") return c.livelloEvidenza === "nessuna" ? "neutro" : "ok";
  return TONO_STATO[c.stato];
}

export function sistemaDi(c: Pick<Comunicazione, "sistema">): string {
  return c.sistema === "google_calendar" ? "Google Calendar (nativo)" : "Resend (OMNIA AI)";
}

const o = (iso: string | null) => (iso ? `${dataOraItaliana(iso, true)} (ora italiana)` : "—");

// Dettagli di una comunicazione nell'ordine in cui si leggono. Solo campi con un valore (salvo i due identificativi, che si dichiarano
// assenti in modo esplicito).
export function dettagliComunicazione(c: Comunicazione): [string, string][] {
  const righe: [string, string][] = [];
  righe.push(["Sistema", sistemaDi(c)]);
  righe.push(["Stato", statoDichiarato(c)]);
  righe.push(["Livello di evidenza", ETICHETTA_LIVELLO[c.livelloEvidenza]]);
  if (c.destinatarioEmail) righe.push(["Destinatario", c.destinatarioEmail]);
  if (c.tipo !== "conferma_google") {
    if (c.programmataPer) righe.push(["Programmata per", o(c.programmataPer)]);
    if (c.finestraFino) righe.push(["Valida fino a", o(c.finestraFino)]);
    if (c.accettataIl) righe.push(["Accettata da Resend il", o(c.accettataIl)]);
    if (c.inviataIl) righe.push(["Invio registrato da Resend il", o(c.inviataIl)]);
    if (c.consegnataIl) righe.push(["Consegna registrata il", o(c.consegnataIl)]);
    if (c.ritardoSegnalatoIl) righe.push(["Ritardo di consegna segnalato il", o(c.ritardoSegnalatoIl)]);
    if (c.esitoFinaleIl && !["consegnata", "accettata", "inviata"].includes(c.stato)) righe.push(["Esito definito il", o(c.esitoFinaleIl)]);
    righe.push(["ID email Resend", c.resendId ?? "— (nessuno: la richiesta non è stata accettata o non è partita)"]);
    righe.push(["Message-ID", c.messageId ?? "— (non ancora comunicato dal provider)"]);
    if (c.chiaveIdempotenza) righe.push(["Chiave di idempotenza", c.chiaveIdempotenza]);
    if (c.tentativi > 0) righe.push(["Richieste a Resend", String(c.tentativi)]);
    if (c.oggetto) righe.push(["Oggetto", c.oggetto]);
  } else if (c.inviataIl) {
    righe.push(["Notifica registrata il", o(c.inviataIl)]);
  }
  if (c.motivo) righe.push(["Motivo", c.motivo]);
  if (c.ultimoErrore) righe.push(["Ultimo errore / anomalia", c.ultimoErrore]);
  if (c.simulata) righe.push(["Simulazione", "Sì: nessuna email è stata trasmessa"]);
  if (c.prova) righe.push(["Prova", "Sì: comunicazione di prova, separata dai dati reali"]);
  return righe;
}

// La versione «corrente» di ciascuna delle cinque comunicazioni di un appuntamento (le versioni precedenti restano nel registro).
export function cinqueComunicazioni(a: Pick<Appuntamento, "id" | "versione">, comunicazioni: Comunicazione[]): { tipo: TipoComunicazione; numero: string; etichetta: string; corrente: Comunicazione | null; precedenti: Comunicazione[] }[] {
  return TIPI_COMUNICAZIONE.map((tipo) => {
    const dello = comunicazioni.filter((c) => c.appuntamentoId === a.id && c.tipo === tipo).sort((x, y) => y.versione - x.versione);
    // la conferma Google appartiene alla prima versione (la prenotazione): non si ripete a ogni modifica
    const corrente = tipo === "conferma_google" ? (dello[dello.length - 1] ?? null) : (dello.find((c) => c.versione === a.versione) ?? dello[0] ?? null);
    return { tipo, numero: NUMERO_COMUNICAZIONE[tipo], etichetta: ETICHETTA_TIPO[tipo], corrente, precedenti: dello.filter((c) => c !== corrente) };
  });
}

export const ETICHETTA_FONTE: Record<EventoRegistro["fonte"], string> = {
  sistema: "Sistema OMNIA",
  resend_api: "API Resend (risposta)",
  resend_webhook: "Webhook Resend (firmato)",
  resend_registro: "Registro Resend (consultazione)",
  google_calendar: "Google Calendar (lettura)",
  google_reports: "Audit Google Workspace",
  amministratore: "Amministratore",
};

export const ETICHETTA_TIPO_EVIDENZA: Record<Evidenza["tipo"], string> = {
  eml: "File .eml",
  screenshot: "Screenshot",
  esportazione_log: "Esportazione di log",
  message_id: "Message-ID",
  documento: "Documento",
  altro: "Altro",
};

// ── Esportazione CSV ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export const COLONNE_CSV = [
  "Appuntamento",
  "Inizio demo (ora italiana)",
  "Stato appuntamento",
  "Versione",
  "Destinatario",
  "N.",
  "Comunicazione",
  "Sistema",
  "Stato",
  "Livello di evidenza",
  "Programmata per",
  "Accettata da Resend",
  "Invio registrato",
  "Consegna registrata",
  "ID email Resend",
  "Message-ID",
  "Tentativi",
  "Motivo / errore",
  "Simulata",
  "Prova",
] as const;

export function rigaCsv(a: Appuntamento | null, c: Comunicazione): string[] {
  const d = (iso: string | null) => (iso ? dataOraItaliana(iso, true) : "");
  return [
    a?.id ?? "(invio di prova del modello)",
    a ? d(a.inizio) : "",
    a ? a.stato : "",
    String(c.versione),
    c.destinatarioEmail ?? "",
    NUMERO_COMUNICAZIONE[c.tipo],
    ETICHETTA_TIPO[c.tipo],
    sistemaDi(c),
    statoDichiarato(c),
    ETICHETTA_LIVELLO[c.livelloEvidenza],
    c.tipo === "conferma_google" ? "" : d(c.programmataPer),
    d(c.accettataIl),
    d(c.inviataIl),
    d(c.consegnataIl),
    c.resendId ?? "",
    c.messageId ?? "",
    String(c.tentativi),
    [c.motivo, c.ultimoErrore].filter(Boolean).join(" · "),
    c.simulata ? "sì" : "no",
    c.prova ? "sì" : "no",
  ];
}

// Cella CSV sicura: neutralizza le formule (=, +, -, @, tabulazione, a capo iniziale) che un foglio di calcolo eseguirebbe, e mette tra
// virgolette ciò che contiene separatori o virgolette.
export function cellaCsv(valore: string): string {
  let v = valore.replace(/\r\n?/g, "\n");
  if (/^[=+\-@\t\r\n]/.test(v)) v = `'${v}`;
  return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

// Separatore «;» (Excel in italiano) e BOM UTF-8, così accenti e «–» si aprono correttamente.
export function csvDa(righe: string[][]): string {
  return "﻿" + [COLONNE_CSV as readonly string[], ...righe].map((r) => r.map(cellaCsv).join(";")).join("\r\n") + "\r\n";
}
