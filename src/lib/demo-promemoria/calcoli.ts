import { createHash } from "crypto";
import { classificaPartecipanti, configurazioneDaAmbiente, type ConfigurazioneDemoCalendario, type EventoCalendario } from "@/lib/demo-calendario-calcoli";
import { normalizzaEmail } from "@/lib/demo-lead-calcoli";
import {
  ANTICIPO_MS,
  MINUTO_MS,
  STATI_GIA_INOLTRATI,
  STATI_IN_ATTESA,
  TIPI_PROMEMORIA,
  TOLLERANZA_MS,
  type Appuntamento,
  type Comunicazione,
  type Impostazioni,
  type LivelloEvidenza,
  type StatoComunicazione,
  type TipoPromemoria,
} from "./tipi";

// Gestione Demo — regole PURE (nessuna rete, nessun database). Le usano il motore (motore.ts), il webhook, la console e i test
// (scripts/verifica-gestione-demo.ts). Ogni regola che decide se un'email parte sta qui, in un posto solo.

// ── Evento del calendario (campi in più rispetto al tipo del tracciamento) ─────────────────────────────────────────────────────

export type EventoCalendarioCompleto = EventoCalendario & {
  end?: { dateTime?: string; date?: string };
  hangoutLink?: string;
  conferenceData?: {
    entryPoints?: { entryPointType?: string; uri?: string }[];
    conferenceSolution?: { key?: { type?: string } };
    createRequest?: { status?: { statusCode?: string } };
  };
  attendees?: (NonNullable<EventoCalendario["attendees"]>[number] & { displayName?: string })[];
};

export type ConfigurazionePromemoria = ConfigurazioneDemoCalendario & {
  destinatariAutorizzati: string[];
  giorniStorico: number;
};

// Riconoscimento delle demo: stessa base del tracciamento (titolo, email e domini interni), con un'espressione propria se impostata.
export function configurazionePromemoria(env: Record<string, string | undefined>): ConfigurazionePromemoria {
  const base = configurazioneDaAmbiente(env);
  let titolo = base.titolo;
  const proprio = env.DEMO_PROMEMORIA_TITOLO_REGEX?.trim();
  if (proprio) {
    try {
      titolo = new RegExp(proprio, "i");
    } catch {
      // espressione non valida: resta quella del tracciamento (la diagnostica lo segnala)
    }
  }
  const giorni = Number(env.DEMO_PROMEMORIA_GIORNI_STORICO);
  return {
    ...base,
    titolo,
    destinatariAutorizzati: destinatariAutorizzatiDaAmbiente(env.DEMO_PROMEMORIA_DESTINATARI_PROVA),
    giorniStorico: Number.isFinite(giorni) && giorni >= 0 && giorni <= 180 ? Math.floor(giorni) : 30,
  };
}

const EMAIL_VALIDA = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;

export function destinatariAutorizzatiDaAmbiente(valore: string | undefined): string[] {
  const risultato: string[] = [];
  for (const parte of (valore ?? "").split(",")) {
    const email = normalizzaEmail(parte);
    if (email && EMAIL_VALIDA.test(email) && !risultato.includes(email)) risultato.push(email);
  }
  return risultato;
}

const TIPI_ESCLUSI = ["birthday", "focusTime", "outOfOffice", "workingLocation", "fromGmail"];

export function eventoDemo(evento: EventoCalendarioCompleto, config: ConfigurazionePromemoria): boolean {
  if (evento.eventType && TIPI_ESCLUSI.includes(evento.eventType)) return false;
  return config.titolo.test(evento.summary ?? "");
}

// ── Link Google Meet ─────────────────────────────────────────────────────────────────────────────────────────────────────

// Solo indirizzi https di meet.google.com con un codice di riunione: nessun altro dominio può finire nel pulsante dell'email.
const CODICE_MEET = /^[a-z0-9]+(-[a-z0-9]+)*$/i;

export function meetValido(link: string | null | undefined): link is string {
  if (!link) return false;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.hostname !== "meet.google.com" || url.username || url.password || url.port) return false;
  const percorso = url.pathname.replace(/^\//, "");
  return percorso.length >= 3 && percorso.length <= 64 && CODICE_MEET.test(percorso);
}

// Forma canonica (senza parametri né «/» finale): il confronto tra due letture dello stesso evento non dipende da dettagli di formato.
export function meetCanonico(link: string): string {
  const url = new URL(link);
  return `https://meet.google.com/${url.pathname.replace(/^\//, "").replace(/\/$/, "").toLowerCase()}`;
}

export type EsitoMeet = { link: string | null; problema: string | null };

// Il link è quello ORIGINALE dell'evento: non si genera mai. Se hangoutLink e il punto di accesso video non coincidono, il link non è
// verificabile e l'invio si sospende.
export function estraiMeet(evento: EventoCalendarioCompleto): EsitoMeet {
  const stato = evento.conferenceData?.createRequest?.status?.statusCode;
  if (stato === "pending") return { link: null, problema: "Link Google Meet ancora in creazione su Google." };
  if (stato === "failure") return { link: null, problema: "Google non è riuscito a creare il link Google Meet." };
  const video = (evento.conferenceData?.entryPoints ?? []).filter((p) => p.entryPointType === "video" && p.uri);
  const candidati = [evento.hangoutLink, ...video.map((v) => v.uri)].filter((l): l is string => typeof l === "string" && l.trim() !== "");
  if (candidati.length === 0) return { link: null, problema: "L'evento non ha un link Google Meet." };
  const tipoSoluzione = evento.conferenceData?.conferenceSolution?.key?.type;
  if (evento.conferenceData && tipoSoluzione && tipoSoluzione !== "hangoutsMeet") return { link: null, problema: "La videochiamata dell'evento non è Google Meet." };
  if (!candidati.every(meetValido)) return { link: null, problema: "Il link della videochiamata non è un indirizzo Google Meet valido." };
  const canonici = new Set(candidati.map(meetCanonico));
  if (canonici.size > 1) return { link: null, problema: "L'evento riporta link Google Meet diversi tra loro: non verificabile." };
  return { link: [...canonici][0], problema: null };
}

// ── Destinatario ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export type EsitoDestinatario = { email: string | null; nome: string | null; problema: string | null; esterni: number };

// Nome solo se è davvero un nome (Google lo fornisce «se disponibile»): niente indirizzi, niente collegamenti, niente caratteri di controllo.
export function nomeAffidabile(nome: string | undefined | null, email: string | null): string | null {
  if (!nome) return null;
  const pulito = nome.replace(/[\p{C}]/gu, " ").replace(/\s+/g, " ").trim();
  if (pulito.length < 2 || pulito.length > 80) return null;
  if (/[@<>]|https?:|www\./i.test(pulito)) return null;
  if (email && pulito.toLowerCase() === email.toLowerCase()) return null;
  return pulito;
}

// Maiuscole di un nome scritto tutto in maiuscolo o tutto in minuscolo («MARIO», «d'angelo» → «Mario», «D'Angelo»); un nome già misto
// («McDonald») resta com'è.
export function maiuscoleNome(parola: string): string {
  if (parola !== parola.toUpperCase() && parola !== parola.toLowerCase()) return parola;
  return parola.toLowerCase().replace(/(^|['’-])(\p{L})/gu, (_, separatore: string, lettera: string) => separatore + lettera.toUpperCase());
}

// Il nome della prenotazione dal TITOLO dell'evento. Sulle prenotazioni vere Google non compila il nome del partecipante (displayName
// vuoto su tutte e 6 le demo acquisite, verificato il 18/12/2026), ma la pagina di prenotazione titola l'evento «DEMO OMNIA AI (Nome
// Cognome)». Il nome si prende SOLO dalle parentesi finali, con 2–4 parole fatte di lettere (apostrofo e trattino ammessi) e nessuna
// parola da azienda o da nota: nel dubbio nessun nome, e l'email saluta con «Buongiorno,». Il nome non si inventa.
const PAROLE_NON_NOME = new Set([
  "srl", "srls", "spa", "snc", "sas", "ditta", "impresa", "societa", "società", "comune", "cooperativa", "coop", "consorzio", "studio", "gruppo",
  "azienda", "ente", "provincia", "regione", "demo", "omnia", "prova", "test", "annullata", "annullato", "rinviata", "rinviato", "spostata",
  "spostato", "online", "meet", "call", "riunione", "presentazione",
]);

export function nomeDaTitolo(titolo: string | null | undefined): string | null {
  if (!titolo) return null;
  const m = /\(([^()]{2,80})\)\s*$/.exec(titolo.replace(/[\p{C}]/gu, " ").trim());
  if (!m) return null;
  const parole = m[1].replace(/\s+/g, " ").trim().split(" ");
  if (parole.length < 2 || parole.length > 4) return null;
  if (!parole.every((p) => /^\p{L}+(?:['’-]\p{L}+)*$/u.test(p))) return null;
  if (parole.some((p) => PAROLE_NON_NOME.has(p.toLowerCase()))) return null;
  return parole.map(maiuscoleNome).join(" ");
}

export function primoNome(nomeCompleto: string | null): string | null {
  if (!nomeCompleto) return null;
  return nomeCompleto.split(" ")[0] || null;
}

// Il destinatario è l'UNICO partecipante esterno che non ha rifiutato (squadra, calendario, organizzatore e risorse esclusi con le regole
// del tracciamento). Più esterni = non si sceglie a caso: problema da verificare, nessun invio.
export function destinatarioDaEvento(evento: EventoCalendarioCompleto, config: ConfigurazionePromemoria): EsitoDestinatario {
  const esterni = classificaPartecipanti(evento, config).filter((p) => p.ruolo === "esterno");
  const attivi = esterni.filter((p) => !p.rifiutato);
  if (esterni.length > 0 && attivi.length === 0) return { email: null, nome: null, problema: "Il partecipante ha rifiutato l'invito.", esterni: esterni.length };
  if (attivi.length === 0) return { email: null, nome: null, problema: "Nessun partecipante esterno sull'evento.", esterni: 0 };
  if (attivi.length > 1) return { email: null, nome: null, problema: `${attivi.length} partecipanti esterni: destinatario non univoco.`, esterni: attivi.length };
  const email = attivi[0].email;
  if (!EMAIL_VALIDA.test(email)) return { email: null, nome: null, problema: "Email del partecipante non valida.", esterni: 1 };
  const grezzo = ((evento.attendees ?? []) as { email?: string; displayName?: string }[]).find((a) => normalizzaEmail(a.email ?? "") === email);
  const nome = nomeAffidabile(grezzo?.displayName, email);
  return { email, nome: nome ? nome.split(" ").map(maiuscoleNome).join(" ") : nomeDaTitolo(evento.summary), problema: null, esterni: 1 };
}

// ── Dati dell'appuntamento dall'evento ───────────────────────────────────────────────────────────────────────────────────────

function istante(valore: string | undefined | null): number | null {
  if (!valore) return null;
  const t = Date.parse(valore);
  return Number.isFinite(t) ? t : null;
}
const iso = (ms: number) => new Date(ms).toISOString();

export type DatiEvento = {
  inizio: string | null;
  fine: string | null;
  durataMinuti: number | null;
  titolo: string | null;
  prenotatoIl: string | null;
  aggiornatoGoogleIl: string | null;
  meet: EsitoMeet;
  destinatario: EsitoDestinatario;
  annullato: boolean;
};

export function datiDaEvento(evento: EventoCalendarioCompleto, config: ConfigurazionePromemoria): DatiEvento {
  const inizio = istante(evento.start?.dateTime);
  const fine = istante(evento.end?.dateTime);
  const destinatario = destinatarioDaEvento(evento, config);
  return {
    inizio: inizio === null ? null : iso(inizio),
    fine: fine === null ? null : iso(fine),
    durataMinuti: inizio !== null && fine !== null && fine > inizio ? Math.round((fine - inizio) / MINUTO_MS) : null,
    titolo: evento.summary ? evento.summary.replace(/[\p{C}]/gu, " ").slice(0, 200) : null,
    prenotatoIl: istante(evento.created) === null ? null : iso(istante(evento.created)!),
    aggiornatoGoogleIl: istante(evento.updated) === null ? null : iso(istante(evento.updated)!),
    meet: estraiMeet(evento),
    destinatario,
    // annullato dall'organizzatore (evento cancellato) oppure dal prospect (unico esterno che rifiuta)
    annullato: evento.status === "cancelled" || destinatario.problema === "Il partecipante ha rifiutato l'invito.",
  };
}

// Una NUOVA VERSIONE nasce se cambia ciò che i promemoria dicono o dove li mandano: orario, link Meet, destinatario.
export function motiviNuovaVersione(memorizzato: Pick<Appuntamento, "inizio" | "meetLink" | "destinatarioEmail">, dati: DatiEvento): string[] {
  const motivi: string[] = [];
  if (dati.inizio && dati.inizio !== memorizzato.inizio) motivi.push("orario");
  if ((dati.meet.link ?? null) !== (memorizzato.meetLink ?? null)) motivi.push("link_meet");
  if ((dati.destinatario.email ?? null) !== (memorizzato.destinatarioEmail ?? null)) motivi.push("destinatario");
  return motivi;
}

// ── Pianificazione ───────────────────────────────────────────────────────────────────────────────────────────────────────

export type PianoPromemoria = { tipo: TipoPromemoria; programmataPer: string; finestraFino: string; stato: StatoComunicazione; motivo: string | null };

export type ContestoPiano = {
  inizio: string;
  versione: number;
  // per la versione 1 la creazione dell'evento; per le versioni successive il momento del cambiamento (updated dell'evento)
  riferimento: string | null;
  origine: "sincronizzazione" | "storico";
  prenotatoIl: string | null;
  promemoriaPerPrenotazioniDal: string | null;
};

export function finestraFino(tipo: TipoPromemoria, inizioMs: number): number {
  return inizioMs - ANTICIPO_MS[tipo] + TOLLERANZA_MS[tipo];
}

export function pianificaPromemoria(c: ContestoPiano, adessoMs: number): PianoPromemoria[] {
  const inizioMs = Date.parse(c.inizio);
  const riferimentoMs = istante(c.riferimento);
  const dal = istante(c.promemoriaPerPrenotazioniDal);
  const prenotatoMs = istante(c.prenotatoIl);
  return TIPI_PROMEMORIA.map((tipo) => {
    const programmata = inizioMs - ANTICIPO_MS[tipo];
    const base = { tipo, programmataPer: iso(programmata), finestraFino: iso(finestraFino(tipo, inizioMs)) };
    if (c.origine === "storico") return { ...base, stato: "non_applicabile", motivo: "Dato storico: appuntamento già iniziato o concluso quando è stato acquisito. Nessun promemoria." };
    if (dal !== null && (prenotatoMs === null || prenotatoMs < dal)) {
      return { ...base, stato: "non_applicabile", motivo: "Prenotazione precedente all'attivazione dei promemoria OMNIA AI: promemoria gestiti da Google." };
    }
    if (riferimentoMs !== null && programmata <= riferimentoMs) {
      return {
        ...base,
        stato: "non_applicabile",
        motivo: c.versione === 1 ? "Prenotazione effettuata dopo l'orario di questo promemoria." : "Appuntamento modificato dopo l'orario di questo promemoria.",
      };
    }
    if (finestraFino(tipo, inizioMs) < adessoMs) {
      return { ...base, stato: "non_inviata", motivo: "Orario del promemoria già superato quando la prenotazione è stata acquisita (ritardo della sincronizzazione)." };
    }
    return { ...base, stato: "programmata", motivo: null };
  });
}

// Promemoria da trattare in questo giro. Per OGNI appuntamento parte al massimo UN promemoria (il più vicino all'inizio fra quelli
// dovuti): i precedenti ancora dovuti nello stesso istante non partono insieme (specifica 12.A). Quelli oltre la finestra si chiudono.
export type Decisione = { comunicazione: Comunicazione; azione: "invia" | "scaduta" | "superata" };

export function decidiPromemoria(comunicazioni: Comunicazione[], adessoMs: number): Decisione[] {
  const decisioni: Decisione[] = [];
  const perAppuntamento = new Map<string, Comunicazione[]>();
  for (const c of comunicazioni) {
    if (c.tipo === "conferma_google" || !STATI_IN_ATTESA.includes(c.stato) || !c.programmataPer || !c.finestraFino || !c.appuntamentoId) continue;
    const programmata = Date.parse(c.programmataPer);
    const fino = Date.parse(c.finestraFino);
    if (fino < adessoMs) {
      decisioni.push({ comunicazione: c, azione: "scaduta" });
      continue;
    }
    if (programmata > adessoMs) continue;
    const chiave = `${c.appuntamentoId}#${c.versione}`;
    perAppuntamento.set(chiave, [...(perAppuntamento.get(chiave) ?? []), c]);
  }
  for (const dovute of perAppuntamento.values()) {
    const ordinate = [...dovute].sort((a, b) => Date.parse(b.programmataPer!) - Date.parse(a.programmataPer!));
    decisioni.push({ comunicazione: ordinate[0], azione: "invia" });
    for (const altra of ordinate.slice(1)) decisioni.push({ comunicazione: altra, azione: "superata" });
  }
  return decisioni;
}

// ── Controllo immediatamente prima dell'invio ────────────────────────────────────────────────────────────────────────────

export type EsitoVerifica =
  | { esito: "ok" }
  | { esito: "annullato"; motivo: string }
  | { esito: "cambiato"; motivi: string[] }
  | { esito: "sospendi"; motivo: string };

export function verificaPrimaDellInvio(c: Comunicazione, appuntamento: Appuntamento, dati: DatiEvento | null, adessoMs: number): EsitoVerifica {
  if (!dati) return { esito: "sospendi", motivo: "Verifica sul calendario non disponibile: invio rinviato per non trasmettere dati forse superati." };
  if (dati.annullato) return { esito: "annullato", motivo: "Appuntamento annullato su Google Calendar." };
  const motivi = motiviNuovaVersione(appuntamento, dati);
  if (motivi.length > 0) return { esito: "cambiato", motivi };
  if (c.versione !== appuntamento.versione) return { esito: "cambiato", motivi: ["versione"] };
  if (!dati.meet.link) return { esito: "sospendi", motivo: dati.meet.problema ?? "Link Google Meet non disponibile." };
  if (!dati.destinatario.email) return { esito: "sospendi", motivo: dati.destinatario.problema ?? "Destinatario non disponibile." };
  if (c.finestraFino && Date.parse(c.finestraFino) < adessoMs) return { esito: "sospendi", motivo: "Orario del promemoria superato." };
  if (dati.inizio && Date.parse(dati.inizio) <= adessoMs) return { esito: "annullato", motivo: "L'appuntamento è già iniziato." };
  return { esito: "ok" };
}

// ── Permesso di invio reale ──────────────────────────────────────────────────────────────────────────────────────────────

export type PermessoInvio = { modo: "reale" } | { modo: "simulato"; motivo: string } | { modo: "bloccato"; motivo: string };

// Tutte le condizioni insieme (rapporto preliminare §4). «Simulato» = DRY RUN: si registra, nessuna email esce. «Bloccato» = non si
// registra nemmeno la simulazione (modulo spento, arresto di emergenza): i promemoria restano programmati e scadono da soli.
export function permessoInvio(env: Record<string, string | undefined>, imp: Impostazioni, destinatario: string | null, config: Pick<ConfigurazionePromemoria, "destinatariAutorizzati">): PermessoInvio {
  if (!imp.moduloAttivo) return { modo: "bloccato", motivo: "Modulo spento." };
  if (imp.arrestoEmergenza) return { modo: "bloccato", motivo: "Arresto di emergenza attivo." };
  if (imp.dryRun) return { modo: "simulato", motivo: "Modalità DRY RUN." };
  if (!imp.inviiAttivi) return { modo: "bloccato", motivo: "Invii spenti nelle impostazioni." };
  if (!imp.identificazioneVerificata) return { modo: "bloccato", motivo: "Identificazione delle demo non ancora verificata sul calendario reale." };
  const ambiente = ambienteInvio(env);
  if (ambiente.modo !== "reale") return { modo: "simulato", motivo: ambiente.motivo };
  const autorizzato = destinatario !== null && config.destinatariAutorizzati.includes(destinatario);
  if ((imp.soloDestinatariAutorizzati || env.VERCEL_ENV !== "production") && !autorizzato) {
    return { modo: "bloccato", motivo: "Destinatario non compreso tra gli indirizzi autorizzati al collaudo." };
  }
  return { modo: "reale" };
}

// L'ambiente: in locale e senza l'interruttore del deploy, MAI un invio reale (in .env.local c'è la chiave vera di Resend).
export function ambienteInvio(env: Record<string, string | undefined>): PermessoInvio {
  if (env.DEMO_PROMEMORIA_INVII !== "1") return { modo: "simulato", motivo: "Interruttore DEMO_PROMEMORIA_INVII del deploy spento." };
  if (!env.RESEND_API_KEY?.trim()) return { modo: "simulato", motivo: "Chiave Resend assente." };
  if (env.VERCEL_ENV !== "production" && env.VERCEL_ENV !== "preview") return { modo: "simulato", motivo: "Ambiente locale: invio sempre simulato." };
  return { modo: "reale" };
}

// ── Eventi del provider: stati che non tornano mai indietro ──────────────────────────────────────────────────────────────

const RANGO: Partial<Record<StatoComunicazione, number>> = { in_invio: 1, incerta: 1, accettata: 2, inviata: 3, consegnata: 4, non_recapitata: 5, rifiutata: 5 };

export type EffettoEvento = { stato?: StatoComunicazione; campo?: "inviataIl" | "consegnataIl" | "ritardoSegnalatoIl"; anomalia?: string };

// Effetto di un evento di Resend (webhook o consultazione) su una comunicazione. Gli eventi possono arrivare doppi e fuori ordine:
// lo stato sale soltanto (consegnata non torna «inviata»); un rimbalzo vince sulla consegna (rimbalzo asincrono), mai il contrario.
export function effettoEventoResend(statoAttuale: StatoComunicazione, tipoEvento: string): EffettoEvento | null {
  const sale = (nuovo: StatoComunicazione): StatoComunicazione | undefined => ((RANGO[nuovo] ?? 0) > (RANGO[statoAttuale] ?? 0) ? nuovo : undefined);
  switch (tipoEvento) {
    case "email.sent":
    case "sent":
      return { stato: sale("inviata"), campo: "inviataIl" };
    case "email.delivered":
    case "delivered":
      return { stato: sale("consegnata"), campo: "consegnataIl" };
    case "email.delivery_delayed":
    case "delivery_delayed":
      return { campo: "ritardoSegnalatoIl" };
    case "email.bounced":
    case "bounced":
      return { stato: "non_recapitata" };
    case "email.suppressed":
    case "suppressed":
      return { stato: "non_recapitata", anomalia: "Indirizzo nella lista di soppressione di Resend: email non inviata." };
    case "email.failed":
    case "failed":
      return statoAttuale === "consegnata" || statoAttuale === "non_recapitata" ? null : { stato: "rifiutata" };
    case "email.complained":
    case "complained":
      return { anomalia: "Il destinatario ha segnalato l'email come indesiderata." };
    default:
      return null;
  }
}

// Stati che un webhook o una consultazione possono aggiornare (gli altri non hanno nulla presso Resend).
export function statoAggiornabileDalProvider(stato: StatoComunicazione): boolean {
  return STATI_GIA_INOLTRATI.includes(stato) || stato === "rifiutata";
}

// ── Livello di evidenza ──────────────────────────────────────────────────────────────────────────────────────────────────

const ORDINE_LIVELLI: LivelloEvidenza[] = ["webhook_provider", "registro_provider", "audit_google", "risposta_api", "manuale", "nessuna"];

export function livelloDaFonti(fonti: { fonte: string; tipo: string }[], evidenzeManuali: number): LivelloEvidenza {
  const presenti = new Set<LivelloEvidenza>();
  for (const f of fonti) {
    if (f.fonte === "resend_webhook") presenti.add("webhook_provider");
    if (f.fonte === "resend_registro") presenti.add("registro_provider");
    if (f.fonte === "resend_api" && f.tipo === "risposta_api") presenti.add("risposta_api");
    if (f.fonte === "google_reports" && f.tipo === "audit_notifica") presenti.add("audit_google");
  }
  if (evidenzeManuali > 0) presenti.add("manuale");
  return ORDINE_LIVELLI.find((l) => presenti.has(l)) ?? "nessuna";
}

// ── Date in ora italiana ─────────────────────────────────────────────────────────────────────────────────────────────────

const FUSO = "Europe/Rome";

export function dataItaliana(isoUtc: string): string {
  return new Intl.DateTimeFormat("it-IT", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(isoUtc));
}
export function oraItaliana(isoUtc: string): string {
  return new Intl.DateTimeFormat("it-IT", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(isoUtc));
}
export function dataOraItaliana(isoUtc: string | null, secondi = false): string {
  if (!isoUtc) return "—";
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(secondi ? { second: "2-digit" } : {}),
    hour12: false,
  }).format(new Date(isoUtc));
}

// «AAAA-MM-GGTHH:MM» letto come ora di ROMA (campo datetime-local della console) → istante ISO UTC. null se non valido o se l'ora non
// esiste (salto del cambio d'ora). Nell'ora ripetuta di ottobre vale la prima occorrenza (ora legale).
export function daOraRomaLocale(valore: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valore.trim());
  if (!m) return null;
  const [anno, mese, giorno, ora, minuto] = m.slice(1).map(Number);
  const comeUtc = Date.UTC(anno, mese - 1, giorno, ora, minuto);
  if (Number.isNaN(comeUtc)) return null;
  for (const scarto of [2, 1]) {
    const candidato = comeUtc - scarto * 3_600_000;
    const parti = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(candidato));
    const v = (t: string) => Number(parti.find((p) => p.type === t)?.value);
    if (v("year") === anno && v("month") === mese && v("day") === giorno && v("hour") === ora && v("minute") === minuto) return new Date(candidato).toISOString();
  }
  return null;
}

// Istante ISO → «AAAA-MM-GGTHH:MM» in ora di Roma (valore iniziale del campo datetime-local).
export function versoOraRomaLocale(iso: string | null): string {
  if (!iso) return "";
  const parti = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const v = (t: string) => parti.find((p) => p.type === t)?.value ?? "";
  return `${v("year")}-${v("month")}-${v("day")}T${v("hour")}:${v("minute")}`;
}

// Giorno di calendario a Roma, come numero di giorni (per dire «domani» solo quando è vero).
export function giornoRoma(ms: number): number {
  const parti = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const v = (t: string) => Number(parti.find((p) => p.type === t)?.value);
  return Math.round(Date.UTC(v("year"), v("month") - 1, v("day")) / 86_400_000);
}

export function durataLeggibile(minuti: number | null): string | null {
  if (minuti === null || minuti <= 0) return null;
  const ore = Math.floor(minuti / 60);
  const resto = minuti % 60;
  if (ore === 0) return `${resto} minuti`;
  return `${ore === 1 ? "1 ora" : `${ore} ore`}${resto > 0 ? ` e ${resto} minuti` : ""}`;
}

// ── Identificativi e impronte ────────────────────────────────────────────────────────────────────────────────────────────

// Chiave di idempotenza di Resend: una per comunicazione, sempre la stessa a ogni tentativo (stesso contenuto, congelato alla riserva).
export function chiaveIdempotenza(comunicazioneId: string): string {
  return `omnia-demo-promemoria/${comunicazioneId}`;
}

export function impronta(dati: unknown): string {
  return createHash("sha256").update(JSON.stringify(dati ?? null)).digest("hex");
}

// Dati del provider da conservare: SOLO campi noti e brevi (mai intestazioni di autorizzazione, mai corpi arbitrari lunghi).
export function riduciDati(dati: unknown, profondita = 0): unknown {
  if (dati === null || typeof dati === "number" || typeof dati === "boolean") return dati;
  if (typeof dati === "string") return dati.slice(0, 2000);
  if (profondita > 4) return "[omesso]";
  if (Array.isArray(dati)) return dati.slice(0, 50).map((v) => riduciDati(v, profondita + 1));
  if (typeof dati === "object") {
    const uscita: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dati as Record<string, unknown>).slice(0, 60)) {
      if (/authorization|api[_-]?key|secret|token|password/i.test(k)) continue;
      if (k === "html" || k === "text") continue; // il contenuto trasmesso è già nella comunicazione
      uscita[k] = riduciDati(v, profondita + 1);
    }
    return uscita;
  }
  return String(dati).slice(0, 200);
}
