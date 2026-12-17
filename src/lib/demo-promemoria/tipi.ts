// Gestione Demo — tipi e costanti del modulo dei promemoria (vedi GUIDA-GESTIONE-DEMO.md).
//
// Il modulo è INDIPENDENTE dal tracciamento delle demo (demo-calendario-sync.ts e tabelle demo_*): ha tabelle proprie (demo_pm_*),
// un proprio syncToken del calendario e un proprio webhook di Resend. Google Calendar resta l'unica fonte delle prenotazioni e si legge
// SOLO in lettura.

export const TIPI_PROMEMORIA = ["promemoria_24h", "promemoria_12h", "promemoria_3h", "promemoria_15m"] as const;
export type TipoPromemoria = (typeof TIPI_PROMEMORIA)[number];
export type TipoComunicazione = "conferma_google" | TipoPromemoria;
export const TIPI_COMUNICAZIONE: TipoComunicazione[] = ["conferma_google", ...TIPI_PROMEMORIA];

export const MINUTO_MS = 60_000;
export const ORA_MS = 60 * MINUTO_MS;

// Anticipo rispetto all'inizio EFFETTIVO dell'appuntamento: intervalli assoluti (24 ore = 24 ore reali, anche a cavallo del cambio d'ora).
export const ANTICIPO_MS: Record<TipoPromemoria, number> = {
  promemoria_24h: 24 * ORA_MS,
  promemoria_12h: 12 * ORA_MS,
  promemoria_3h: 3 * ORA_MS,
  promemoria_15m: 15 * MINUTO_MS,
};

// Finestra di tolleranza dopo l'orario programmato: il cron di Vercel è «best effort» (può saltare o ritardare un giro). Oltre la finestra
// il promemoria NON parte (testo non più vero: «mancano 12 ore», «tra 15 minuti») e resta registrato come non inviato.
export const TOLLERANZA_MS: Record<TipoPromemoria, number> = {
  promemoria_24h: 60 * MINUTO_MS,
  promemoria_12h: 30 * MINUTO_MS,
  promemoria_3h: 15 * MINUTO_MS,
  promemoria_15m: 5 * MINUTO_MS,
};

export const NUMERO_COMUNICAZIONE: Record<TipoComunicazione, string> = {
  conferma_google: "01",
  promemoria_24h: "02",
  promemoria_12h: "03",
  promemoria_3h: "04",
  promemoria_15m: "05",
};

export const ETICHETTA_TIPO: Record<TipoComunicazione, string> = {
  conferma_google: "Conferma Google Calendar",
  promemoria_24h: "Promemoria 24 ore",
  promemoria_12h: "Promemoria 12 ore",
  promemoria_3h: "Promemoria 3 ore",
  promemoria_15m: "Promemoria 15 minuti",
};

// Stati di una comunicazione. Nessuno stato «dice» più di quanto provi l'evidenza:
//   programmata      → pianificata, nulla è partito
//   sospesa          → dovuta ma bloccata (link Meet assente o non verificabile, verifica del calendario non disponibile): si riprova nella finestra
//   in_invio         → riservata da un giro del cron, richiesta a Resend in corso
//   accettata        → Resend ha accettato la richiesta (id restituito): NON è ancora una prova di invio né di consegna
//   inviata          → Resend ha registrato l'invio (evento email.sent)
//   consegnata       → il server del destinatario ha accettato il messaggio (email.delivered): NON prova la lettura
//   non_recapitata   → rimbalzo o indirizzo soppresso
//   rifiutata        → Resend ha rifiutato la richiesta o non è riuscito a inviarla (errore definitivo)
//   incerta          → esito della richiesta sconosciuto (rete, tempo scaduto, 5xx) e non più verificabile con la stessa chiave
//   annullata        → appuntamento annullato o sostituito da una nuova versione prima dell'invio
//   non_applicabile  → l'orario era già passato quando la prenotazione (o la sua nuova versione) è nata
//   non_inviata      → l'orario è stato superato senza invio (giro saltato, verifica impossibile, superato dal promemoria successivo)
//   simulata         → DRY RUN: il promemoria sarebbe partito, nessuna email trasmessa
//   gestita_da_google → solo per la conferma nativa: la invia Google Calendar, mai OMNIA
export const STATI_COMUNICAZIONE = [
  "programmata",
  "sospesa",
  "in_invio",
  "accettata",
  "inviata",
  "consegnata",
  "non_recapitata",
  "rifiutata",
  "incerta",
  "annullata",
  "non_applicabile",
  "non_inviata",
  "simulata",
  "gestita_da_google",
] as const;
export type StatoComunicazione = (typeof STATI_COMUNICAZIONE)[number];

// Stati da cui un promemoria può ancora partire.
export const STATI_IN_ATTESA: StatoComunicazione[] = ["programmata", "sospesa"];
// Stati in cui una richiesta è già arrivata (o potrebbe essere arrivata) a Resend: MAI un secondo invio.
export const STATI_GIA_INOLTRATI: StatoComunicazione[] = ["in_invio", "accettata", "inviata", "consegnata", "non_recapitata", "incerta"];

export type LivelloEvidenza = "webhook_provider" | "registro_provider" | "risposta_api" | "audit_google" | "manuale" | "nessuna";

export const ETICHETTA_LIVELLO: Record<LivelloEvidenza, string> = {
  webhook_provider: "Evento firmato del provider (webhook Resend)",
  registro_provider: "Registro del provider (consultazione API Resend)",
  risposta_api: "Risposta dell'API del provider all'invio",
  audit_google: "Registro di audit Google Workspace",
  manuale: "Evidenza caricata manualmente",
  nessuna: "Nessuna evidenza",
};

export const TESTO_CONFERMA_SENZA_EVIDENZA = "Conferma gestita da Google Calendar – evidenza di invio non disponibile";

export type StatoAppuntamento = "confermato" | "annullato";
export type OrigineAppuntamento = "sincronizzazione" | "storico";
export const ESITI_COMMERCIALI = ["da_definire", "effettuata", "mancata_presentazione", "annullata", "da_riprogrammare"] as const;
export type EsitoCommerciale = (typeof ESITI_COMMERCIALI)[number];
export const ETICHETTA_ESITO: Record<EsitoCommerciale, string> = {
  da_definire: "da definire",
  effettuata: "effettuata",
  mancata_presentazione: "mancata presentazione",
  annullata: "annullata",
  da_riprogrammare: "da riprogrammare",
};

export type Appuntamento = {
  id: string;
  calendarId: string;
  eventId: string;
  stato: StatoAppuntamento;
  versione: number;
  inizio: string; // ISO UTC
  fine: string | null;
  durataMinuti: number | null;
  titolo: string | null;
  meetLink: string | null;
  problemaMeet: string | null;
  destinatarioEmail: string | null;
  destinatarioNome: string | null;
  problemaDestinatario: string | null;
  prenotatoIl: string | null; // creazione dell'evento su Google
  aggiornatoGoogleIl: string | null;
  origine: OrigineAppuntamento;
  prova: boolean;
  esitoCommerciale: EsitoCommerciale;
  noteInterne: string | null;
  acquisitoIl: string;
  aggiornatoIl: string;
};

export type Comunicazione = {
  id: string;
  appuntamentoId: string | null; // null solo per gli invii di prova dei modelli
  versione: number;
  tipo: TipoComunicazione;
  sistema: "google_calendar" | "resend";
  mittente: string | null;
  destinatarioEmail: string | null;
  destinatarioNome: string | null;
  programmataPer: string | null;
  finestraFino: string | null;
  stato: StatoComunicazione;
  motivo: string | null;
  tentativi: number;
  chiaveIdempotenza: string | null;
  oggetto: string | null;
  html: string | null;
  testo: string | null;
  meetLink: string | null;
  primoTentativoIl: string | null;
  ultimoTentativoIl: string | null;
  accettataIl: string | null;
  inviataIl: string | null;
  consegnataIl: string | null;
  ritardoSegnalatoIl: string | null;
  esitoFinaleIl: string | null;
  resendId: string | null;
  messageId: string | null;
  ultimoErrore: string | null;
  livelloEvidenza: LivelloEvidenza;
  prova: boolean;
  simulata: boolean;
  creataIl: string;
  aggiornataIl: string;
};

export type FonteEvento = "sistema" | "resend_api" | "resend_webhook" | "resend_registro" | "google_calendar" | "google_reports" | "amministratore";

export type EventoRegistro = {
  id: number | string;
  comunicazioneId: string | null;
  appuntamentoId: string | null;
  tipo: string;
  fonte: FonteEvento;
  idEsterno: string | null;
  dati: Record<string, unknown>;
  occorsoIl: string;
  registratoIl: string;
  registratoDa: string | null;
  impronta: string;
};

export type Evidenza = {
  id: string;
  comunicazioneId: string;
  tipo: "eml" | "screenshot" | "esportazione_log" | "message_id" | "documento" | "altro";
  descrizione: string;
  provenienza: string;
  identificativoMessaggio: string | null;
  percorsoFile: string | null;
  nomeFile: string | null;
  mime: string | null;
  dimensione: number | null;
  sha256: string | null;
  caricataDaEmail: string;
  caricataIl: string;
  manuale: boolean;
};

export type Impostazioni = {
  moduloAttivo: boolean;
  inviiAttivi: boolean;
  dryRun: boolean;
  arrestoEmergenza: boolean;
  soloDestinatariAutorizzati: boolean;
  identificazioneVerificata: boolean;
  promemoriaPerPrenotazioniDal: string | null;
  conservazioneMesi: number;
  aggiornateIl: string | null;
  aggiornateDa: string | null;
};

// Valori iniziali: tutto SPENTO, DRY RUN acceso, solo destinatari autorizzati (sezione 16 della specifica).
export const IMPOSTAZIONI_INIZIALI: Impostazioni = {
  moduloAttivo: false,
  inviiAttivi: false,
  dryRun: true,
  arrestoEmergenza: false,
  soloDestinatariAutorizzati: true,
  identificazioneVerificata: false,
  promemoriaPerPrenotazioniDal: null,
  conservazioneMesi: 24,
  aggiornateIl: null,
  aggiornateDa: null,
};

export type StatoSync = {
  syncToken: string | null;
  ultimaSyncIl: string | null;
  ultimaSyncRiuscitaIl: string | null;
  ultimoErrore: string | null;
  bloccoFinoA: string | null;
  ultimoGiroIl: string | null;
  ultimoGiroEsito: Record<string, unknown> | null;
  ultimaVerificaGoogleIl: string | null;
};
