import { SchemaAssente, type ArchivioPromemoria, type NuovaComunicazione } from "./archivio";
import {
  ambienteInvio,
  chiaveIdempotenza,
  configurazionePromemoria,
  datiDaEvento,
  decidiPromemoria,
  effettoEventoResend,
  eventoDemo,
  motiviNuovaVersione,
  permessoInvio,
  pianificaPromemoria,
  riduciDati,
  statoAggiornabileDalProvider,
  verificaPrimaDellInvio,
  type ConfigurazionePromemoria,
  type DatiEvento,
  type EventoCalendarioCompleto,
} from "./calcoli";
import { configurazioneGoogle, leggiEvento, leggiEventi, type ConfigurazioneGoogle } from "./calendario";
import { cercaNotifiche, notificaDiConferma, reportsAttivo } from "./google-reports";
import { consultaEmail, inviaPromemoria, type EsitoInvio } from "./resend";
import { MITTENTE_PROMEMORIA, RISPONDI_A_PREDEFINITO, componiPromemoria, datiEsempio } from "./template";
import {
  MINUTO_MS,
  STATI_IN_ATTESA,
  type Appuntamento,
  type Comunicazione,
  type Impostazioni,
  type StatoComunicazione,
  type TipoPromemoria,
} from "./tipi";

// Gestione Demo — il MOTORE di un giro del cron (ogni minuto, /api/cron/gestione-demo). Un giro, sotto un blocco nel database (Vercel
// può consegnare la stessa chiamata due volte o sovrapporre due esecuzioni):
//   1. sincronizzazione incrementale del calendario (sola lettura) → appuntamenti, versioni, pianificazione dei promemoria;
//   2. promemoria dovuti: al massimo uno per appuntamento, verifica dell'evento su Google SUBITO prima, riserva condizionata, invio con
//      chiave di idempotenza fissa;
//   3. riconciliazione: richieste interrotte o incerte (stessa chiave, entro 23 ore e dentro la finestra), consultazione di Resend per
//      gli invii accettati senza esito, riletture orarie dei prossimi appuntamenti;
//   4. (se autorizzata) ricerca della prova della conferma Google nei registri di audit.
// Nessun timer in memoria: tutto lo stato è nel database; un riavvio riprende dal punto in cui era.

export type Dipendenze = {
  archivio: ArchivioPromemoria;
  env: Record<string, string | undefined>;
  adessoMs: number;
  fetchFn?: typeof fetch;
};

export type EsitoGiro =
  | { eseguito: false; motivo: "spento_deploy" | "schema_assente" | "modulo_spento" | "occupato" | "errore" }
  | {
      eseguito: true;
      sync: EsitoSync;
      promemoria: { inviati: number; simulati: number; sospesi: number; annullati: number; scaduti: number; superati: number; incerti: number; rifiutati: number; errori: number };
      riconciliazione: { ritentati: number; consultati: number; riletti: number };
      google: { controllati: number; prove: number; esito: string };
      conservazione: { eseguita: boolean; appuntamenti: number };
    };

export type EsitoSync = { esito: "ok" | "credenziali_mancanti" | "errore"; codice?: string; eventi: number; nuovi: number; versioni: number; annullati: number; ignorati: number; errori: number; completa: boolean };

const DURATA_BLOCCO_MS = 4 * MINUTO_MS;
const MASSIMO_INVII_PER_GIRO = 20;
const ORE_VALIDITA_CHIAVE = 23; // Resend conserva la chiave 24 ore: si ritenta con margine
const MASSIMO_TENTATIVI = 5;

type Contesto = Dipendenze & { fetchFn: typeof fetch; config: ConfigurazionePromemoria; imp: Impostazioni; google: ConfigurazioneGoogle | null; adessoIso: string };

// Descrizione di un errore SENZA dati delle persone: le scritture sul database alzano «contesto: CODICE» (archivio.ts, controlla), tutto
// il resto si riduce al nome dell'errore (TypeError, …). Serve a capire un guasto dalla Diagnostica senza leggere i dati.
export function descriviErrore(e: unknown): string {
  if (e instanceof SchemaAssente) return "schema_assente";
  if (e instanceof Error) return /^[a-z ]{3,40}: [0-9A-Za-z]{5,8}$/.test(e.message) ? e.message : e.name.slice(0, 40);
  return "errore";
}

const vuotoSync = (esito: EsitoSync["esito"], codice?: string): EsitoSync => ({ esito, codice, eventi: 0, nuovi: 0, versioni: 0, annullati: 0, ignorati: 0, errori: 0, completa: false });

export async function eseguiGiro(d: Dipendenze): Promise<EsitoGiro> {
  if (d.env.DEMO_PROMEMORIA_ATTIVO !== "1") return { eseguito: false, motivo: "spento_deploy" };
  let imp: Impostazioni;
  try {
    imp = await d.archivio.leggiImpostazioni();
  } catch (e) {
    return { eseguito: false, motivo: e instanceof SchemaAssente ? "schema_assente" : "errore" };
  }
  if (!imp.moduloAttivo) return { eseguito: false, motivo: "modulo_spento" };
  if ((await d.archivio.acquisisciBlocco(d.adessoMs, DURATA_BLOCCO_MS)) !== "acquisito") return { eseguito: false, motivo: "occupato" };

  const fetchFn = d.fetchFn ?? fetch;
  const c: Contesto = { ...d, fetchFn, config: configurazionePromemoria(d.env), imp, google: configurazioneGoogle(d.env, fetchFn), adessoIso: new Date(d.adessoMs).toISOString() };
  try {
    const sync = await sincronizza(c);
    const promemoria = await elaboraPromemoria(c);
    const riconciliazione = await riconcilia(c);
    const google = await verificaConfermeGoogle(c);
    const conservazione = await conservazioneGiornaliera(c);
    const esito: EsitoGiro = { eseguito: true, sync, promemoria, riconciliazione, google, conservazione };
    await d.archivio.aggiornaStato({ ultimoGiroIl: c.adessoIso, ultimoGiroEsito: esito as unknown as Record<string, unknown> });
    return esito;
  } finally {
    await d.archivio.rilasciaBlocco();
  }
}

// Solo sincronizzazione (pulsante «Sincronizza ora» della console): sotto lo stesso blocco, nessun invio.
export async function sincronizzaSolo(d: Dipendenze): Promise<EsitoSync | { esito: "occupato" }> {
  const imp = await d.archivio.leggiImpostazioni();
  if ((await d.archivio.acquisisciBlocco(d.adessoMs, DURATA_BLOCCO_MS)) !== "acquisito") return { esito: "occupato" };
  const fetchFn = d.fetchFn ?? fetch;
  try {
    return await sincronizza({ ...d, fetchFn, config: configurazionePromemoria(d.env), imp, google: configurazioneGoogle(d.env, fetchFn), adessoIso: new Date(d.adessoMs).toISOString() });
  } finally {
    await d.archivio.rilasciaBlocco();
  }
}

// ── 1. Sincronizzazione ──────────────────────────────────────────────────────────────────────────────────────────────────

async function sincronizza(c: Contesto): Promise<EsitoSync> {
  if (!c.google) return vuotoSync("credenziali_mancanti");
  const stato = await c.archivio.leggiStato();
  let lettura = await leggiEventi(c.google, stato.syncToken, c.config.giorniStorico, c.adessoMs, c.fetchFn);
  if (lettura.esito === "token_scaduto") lettura = await leggiEventi(c.google, null, c.config.giorniStorico, c.adessoMs, c.fetchFn);
  if (lettura.esito !== "ok") {
    const codice = lettura.esito === "errore" ? lettura.codice : "token_scaduto";
    await c.archivio.aggiornaStato({ ultimaSyncIl: c.adessoIso, ultimoErrore: codice });
    return vuotoSync("errore", codice);
  }
  const r: EsitoSync = { ...vuotoSync("ok"), eventi: lettura.eventi.length, completa: lettura.completa };
  for (const evento of lettura.eventi) {
    try {
      const esito = await applicaEvento(c, evento);
      if (esito === "nuovo") r.nuovi++;
      else if (esito === "versione") r.versioni++;
      else if (esito === "annullato") r.annullati++;
      else if (esito === "ignorato") r.ignorati++;
    } catch (e) {
      r.errori++;
      // primo errore del giro, SOLO come codice tecnico (mai dati delle persone): finisce nella Diagnostica e nei log di Vercel
      if (!r.codice) r.codice = descriviErrore(e);
      console.error(`Gestione Demo: evento del calendario non elaborato (${descriviErrore(e)})`);
    }
  }
  // il token avanza solo se ogni evento è stato elaborato: altrimenti il prossimo giro rilegge (è idempotente)
  const tuttoBene = r.errori === 0 && lettura.nuovoToken !== null;
  await c.archivio.aggiornaStato({
    ultimaSyncIl: c.adessoIso,
    ...(tuttoBene ? { syncToken: lettura.nuovoToken, ultimaSyncRiuscitaIl: c.adessoIso, ultimoErrore: null } : { ultimoErrore: r.errori > 0 ? `errori_su_eventi (${r.errori}: ${r.codice ?? "sconosciuto"})` : "token_mancante" }),
  });
  if (!tuttoBene) r.esito = "errore";
  return r;
}

type EsitoEvento = "nuovo" | "versione" | "annullato" | "aggiornato" | "invariato" | "ignorato";

// Applica UN evento del calendario (dalla sincronizzazione o dalla verifica prima dell'invio). Idempotente.
export async function applicaEvento(c: Contesto, evento: EventoCalendarioCompleto): Promise<EsitoEvento> {
  const memorizzato = await c.archivio.appuntamentoPerEvento(c.google?.calendarId ?? "", evento.id);
  if (evento.status === "cancelled") {
    if (memorizzato && memorizzato.stato === "confermato") {
      await annullaAppuntamento(c, memorizzato, "Evento cancellato su Google Calendar.");
      return "annullato";
    }
    return "ignorato";
  }
  if (!memorizzato) return acquisisci(c, evento);

  const dati = datiDaEvento(evento, c.config);
  if (!dati.inizio) return "ignorato";
  if (dati.annullato) {
    if (memorizzato.stato === "confermato") {
      await annullaAppuntamento(c, memorizzato, "Il partecipante ha rifiutato l'invito (annullamento della prenotazione).");
      return "annullato";
    }
    return "invariato";
  }
  const motivi = motiviNuovaVersione(memorizzato, dati);
  if (memorizzato.stato === "annullato") return nuovaVersione(c, memorizzato, dati, ["riattivato", ...motivi]);
  if (motivi.length > 0) return nuovaVersione(c, memorizzato, dati, motivi);

  // dettagli che non cambiano i promemoria (nome, titolo, durata, problemi rilevati)
  const patch: Partial<Appuntamento> = {};
  if (dati.destinatario.nome !== memorizzato.destinatarioNome) patch.destinatarioNome = dati.destinatario.nome;
  if (dati.titolo !== memorizzato.titolo) patch.titolo = dati.titolo;
  if (dati.durataMinuti !== memorizzato.durataMinuti) patch.durataMinuti = dati.durataMinuti;
  if (dati.fine !== memorizzato.fine) patch.fine = dati.fine;
  if (dati.meet.problema !== memorizzato.problemaMeet) patch.problemaMeet = dati.meet.problema;
  if (dati.destinatario.problema !== memorizzato.problemaDestinatario) patch.problemaDestinatario = dati.destinatario.problema;
  if (dati.aggiornatoGoogleIl !== memorizzato.aggiornatoGoogleIl) patch.aggiornatoGoogleIl = dati.aggiornatoGoogleIl;
  if (Object.keys(patch).length === 0) return "invariato";
  await c.archivio.aggiornaAppuntamento(memorizzato.id, memorizzato.versione, patch);
  return "aggiornato";
}

async function acquisisci(c: Contesto, evento: EventoCalendarioCompleto): Promise<EsitoEvento> {
  if (!eventoDemo(evento, c.config)) return "ignorato";
  const dati = datiDaEvento(evento, c.config);
  if (!dati.inizio || dati.annullato) return "ignorato";
  const storico = Date.parse(dati.inizio) <= c.adessoMs;
  const nuovo = await c.archivio.inserisciAppuntamento({
    calendarId: c.google?.calendarId ?? "",
    eventId: evento.id,
    stato: "confermato",
    versione: 1,
    inizio: dati.inizio,
    fine: dati.fine,
    durataMinuti: dati.durataMinuti,
    titolo: dati.titolo,
    meetLink: dati.meet.link,
    problemaMeet: dati.meet.problema,
    destinatarioEmail: dati.destinatario.email,
    destinatarioNome: dati.destinatario.nome,
    problemaDestinatario: dati.destinatario.problema,
    prenotatoIl: dati.prenotatoIl,
    aggiornatoGoogleIl: dati.aggiornatoGoogleIl,
    origine: storico ? "storico" : "sincronizzazione",
    prova: dati.destinatario.email !== null && c.config.destinatariAutorizzati.includes(dati.destinatario.email),
  });
  if (!nuovo) return "invariato"; // un'altra esecuzione l'ha appena acquisito
  await c.archivio.inserisciVersione({ appuntamentoId: nuovo.id, versione: 1, stato: "confermato", inizio: nuovo.inizio, fine: nuovo.fine, meetLink: nuovo.meetLink, destinatarioEmail: nuovo.destinatarioEmail, destinatarioNome: nuovo.destinatarioNome, motivo: storico ? "acquisizione storica" : "prima acquisizione" });
  await pianifica(c, nuovo, dati.prenotatoIl ?? c.adessoIso, true);
  await c.archivio.registraEvento({
    comunicazioneId: null,
    appuntamentoId: nuovo.id,
    tipo: storico ? "appuntamento_storico_importato" : "appuntamento_acquisito",
    fonte: "google_calendar",
    dati: { eventId: evento.id, inizio: nuovo.inizio, prenotatoIl: nuovo.prenotatoIl, meet: nuovo.meetLink !== null, problemaMeet: nuovo.problemaMeet, problemaDestinatario: nuovo.problemaDestinatario },
    occorsoIl: c.adessoIso,
  });
  return "nuovo";
}

async function pianifica(c: Contesto, a: Appuntamento, riferimento: string, conConferma: boolean): Promise<void> {
  const piano = pianificaPromemoria(
    { inizio: a.inizio, versione: a.versione, riferimento, origine: a.origine, prenotatoIl: a.prenotatoIl, promemoriaPerPrenotazioniDal: c.imp.promemoriaPerPrenotazioniDal },
    c.adessoMs,
  );
  const righe: NuovaComunicazione[] = [];
  if (conConferma) {
    righe.push({
      appuntamentoId: a.id,
      versione: a.versione,
      tipo: "conferma_google",
      sistema: "google_calendar",
      mittente: "Google Calendar",
      destinatarioEmail: a.destinatarioEmail,
      destinatarioNome: a.destinatarioNome,
      programmataPer: a.prenotatoIl,
      finestraFino: null,
      stato: "gestita_da_google",
      motivo: a.origine === "storico" ? "Dato storico: conferma inviata da Google prima dell'acquisizione." : "Inviata da Google Calendar al momento della prenotazione; OMNIA AI non la invia né la duplica.",
      meetLink: a.meetLink,
      prova: a.prova,
    });
  }
  for (const p of piano) {
    righe.push({
      appuntamentoId: a.id,
      versione: a.versione,
      tipo: p.tipo,
      sistema: "resend",
      destinatarioEmail: a.destinatarioEmail,
      destinatarioNome: a.destinatarioNome,
      programmataPer: p.programmataPer,
      finestraFino: p.finestraFino,
      stato: p.stato,
      motivo: p.motivo,
      meetLink: null,
      prova: a.prova,
    });
  }
  await c.archivio.inserisciComunicazioni(righe);
}

async function nuovaVersione(c: Contesto, a: Appuntamento, dati: DatiEvento, motivi: string[]): Promise<EsitoEvento> {
  const versione = a.versione + 1;
  const ok = await c.archivio.aggiornaAppuntamento(a.id, a.versione, {
    stato: "confermato",
    versione,
    inizio: dati.inizio!,
    fine: dati.fine,
    durataMinuti: dati.durataMinuti,
    titolo: dati.titolo,
    meetLink: dati.meet.link,
    problemaMeet: dati.meet.problema,
    destinatarioEmail: dati.destinatario.email,
    destinatarioNome: dati.destinatario.nome,
    problemaDestinatario: dati.destinatario.problema,
    aggiornatoGoogleIl: dati.aggiornatoGoogleIl,
    prova: dati.destinatario.email !== null && c.config.destinatariAutorizzati.includes(dati.destinatario.email),
  });
  if (!ok) return "invariato"; // un'altra esecuzione ha già registrato la versione
  const descrizione = `Versione ${versione}: ${motivi.join(", ")}`;
  await c.archivio.inserisciVersione({ appuntamentoId: a.id, versione, stato: "confermato", inizio: dati.inizio, fine: dati.fine, meetLink: dati.meet.link, destinatarioEmail: dati.destinatario.email, destinatarioNome: dati.destinatario.nome, motivo: descrizione });
  await annullaInAttesa(c, a.id, `Sostituito dalla versione ${versione} dell'appuntamento (${motivi.join(", ")}).`);
  const aggiornato = await c.archivio.appuntamentoPerId(a.id);
  // promemoria della NUOVA versione: l'orario di riferimento è il cambiamento (gli orari già passati non si recuperano)
  if (aggiornato) await pianifica(c, aggiornato, dati.aggiornatoGoogleIl ?? c.adessoIso, false);
  await c.archivio.registraEvento({ comunicazioneId: null, appuntamentoId: a.id, tipo: "nuova_versione", fonte: "google_calendar", dati: { versione, motivi, inizio: dati.inizio, meet: dati.meet.link !== null }, occorsoIl: c.adessoIso });
  return "versione";
}

async function annullaAppuntamento(c: Contesto, a: Appuntamento, motivo: string): Promise<void> {
  if (a.stato === "confermato") await c.archivio.aggiornaAppuntamento(a.id, a.versione, { stato: "annullato" });
  await annullaInAttesa(c, a.id, motivo);
  await c.archivio.registraEvento({ comunicazioneId: null, appuntamentoId: a.id, tipo: "appuntamento_annullato", fonte: "google_calendar", dati: { motivo }, occorsoIl: c.adessoIso });
}

async function annullaInAttesa(c: Contesto, appuntamentoId: string, motivo: string): Promise<void> {
  for (const com of await c.archivio.comunicazioniDi([appuntamentoId])) {
    if (!STATI_IN_ATTESA.includes(com.stato)) continue;
    const fatto = await c.archivio.aggiornaComunicazioneSe(com.id, STATI_IN_ATTESA, { stato: "annullata", motivo, esitoFinaleIl: c.adessoIso });
    if (fatto) await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId, tipo: "annullata", fonte: "sistema", dati: { motivo }, occorsoIl: c.adessoIso });
  }
}

// ── 2. Promemoria dovuti ─────────────────────────────────────────────────────────────────────────────────────────────────

type ContatoriPromemoria = Extract<EsitoGiro, { eseguito: true }>["promemoria"];

async function elaboraPromemoria(c: Contesto): Promise<ContatoriPromemoria> {
  const r: ContatoriPromemoria = { inviati: 0, simulati: 0, sospesi: 0, annullati: 0, scaduti: 0, superati: 0, incerti: 0, rifiutati: 0, errori: 0 };
  const inAttesa = await c.archivio.comunicazioniInAttesa(c.adessoIso);
  let invii = 0;
  for (const decisione of decidiPromemoria(inAttesa, c.adessoMs)) {
    const com = decisione.comunicazione;
    try {
      if (decisione.azione === "scaduta") {
        const motivo = com.stato === "sospesa" && com.motivo ? `Orario superato senza invio. Ultimo blocco: ${com.motivo}` : "Orario superato senza invio (nessun giro utile nella finestra).";
        if (await c.archivio.aggiornaComunicazioneSe(com.id, STATI_IN_ATTESA, { stato: "non_inviata", motivo, esitoFinaleIl: c.adessoIso })) {
          await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "non_inviata", fonte: "sistema", dati: { motivo }, occorsoIl: c.adessoIso });
          r.scaduti++;
        }
        continue;
      }
      if (decisione.azione === "superata") {
        const motivo = "Superato dal promemoria successivo, dovuto nello stesso momento: non si inviano più promemoria insieme.";
        if (await c.archivio.aggiornaComunicazioneSe(com.id, STATI_IN_ATTESA, { stato: "non_inviata", motivo, esitoFinaleIl: c.adessoIso })) {
          await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "non_inviata", fonte: "sistema", dati: { motivo }, occorsoIl: c.adessoIso });
          r.superati++;
        }
        continue;
      }
      if (invii >= MASSIMO_INVII_PER_GIRO) continue;
      invii++;
      const esito = await trattaPromemoria(c, com);
      if (esito === "accettata") r.inviati++;
      else if (esito === "simulata") r.simulati++;
      else if (esito === "sospesa") r.sospesi++;
      else if (esito === "annullata") r.annullati++;
      else if (esito === "incerta") r.incerti++;
      else if (esito === "rifiutata") r.rifiutati++;
    } catch (e) {
      r.errori++;
      console.error(`Gestione Demo: promemoria non elaborato (${descriviErrore(e)})`);
    }
  }
  return r;
}

async function sospendi(c: Contesto, com: Comunicazione, motivo: string): Promise<"sospesa"> {
  // si scrive solo se cambia qualcosa: un blocco che dura non produce una scrittura al minuto
  if (com.stato !== "sospesa" || com.motivo !== motivo) {
    if (await c.archivio.aggiornaComunicazioneSe(com.id, STATI_IN_ATTESA, { stato: "sospesa", motivo })) {
      await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "sospesa", fonte: "sistema", dati: { motivo }, occorsoIl: c.adessoIso });
    }
  }
  return "sospesa";
}

type EsitoTrattamento = "accettata" | "simulata" | "sospesa" | "annullata" | "incerta" | "rifiutata" | "nessuno";

async function trattaPromemoria(c: Contesto, com: Comunicazione): Promise<EsitoTrattamento> {
  const a = com.appuntamentoId ? await c.archivio.appuntamentoPerId(com.appuntamentoId) : null;
  if (!a) return sospendi(c, com, "Appuntamento non trovato.");
  if (a.stato === "annullato") {
    await annullaInAttesa(c, a.id, "Appuntamento annullato.");
    return "annullata";
  }
  const permesso = permessoInvio(c.env, c.imp, a.destinatarioEmail, c.config);
  if (permesso.modo === "bloccato") return sospendi(c, com, permesso.motivo);

  // verifica sul calendario SUBITO prima dell'invio (anche in DRY RUN: la simulazione segue lo stesso percorso)
  if (!c.google) return sospendi(c, com, "Credenziali di Google Calendar assenti: verifica impossibile.");
  const lettura = await leggiEvento(c.google, a.eventId, c.fetchFn);
  if (lettura.esito === "inesistente") {
    await annullaAppuntamento(c, a, "L'evento non esiste più su Google Calendar.");
    return "annullata";
  }
  if (lettura.esito === "errore") return sospendi(c, com, `Verifica sul calendario non disponibile (${lettura.codice}): invio rinviato.`);
  const dati = datiDaEvento(lettura.evento, c.config);
  const verifica = verificaPrimaDellInvio(com, a, dati, c.adessoMs);
  if (verifica.esito === "annullato") {
    await annullaAppuntamento(c, a, verifica.motivo);
    return "annullata";
  }
  if (verifica.esito === "cambiato") {
    await applicaEvento(c, lettura.evento);
    return "annullata";
  }
  if (verifica.esito === "sospendi") return sospendi(c, com, verifica.motivo);

  // il nome non cambia la versione: si usa quello appena riletto da Google (e si aggiorna la scheda), così il saluto è sempre attuale
  const nome = dati.destinatario.nome;
  if (nome !== a.destinatarioNome) await c.archivio.aggiornaAppuntamento(a.id, a.versione, { destinatarioNome: nome });
  const email = componiPromemoria(com.tipo as TipoPromemoria, { nome, inizio: a.inizio, durataMinuti: a.durataMinuti, meetLink: a.meetLink!, invioIl: c.adessoIso, prova: null });
  const contenuto = { oggetto: email.oggetto, html: email.html, testo: email.testo, meetLink: a.meetLink, mittente: MITTENTE_PROMEMORIA, destinatarioEmail: a.destinatarioEmail, destinatarioNome: nome };

  if (permesso.modo === "simulato") {
    const fatto = await c.archivio.aggiornaComunicazioneSe(com.id, STATI_IN_ATTESA, { ...contenuto, stato: "simulata", simulata: true, motivo: `DRY RUN / simulazione: ${permesso.motivo} Nessuna email trasmessa.`, esitoFinaleIl: c.adessoIso });
    if (fatto) await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: a.id, tipo: "simulazione", fonte: "sistema", dati: { motivo: permesso.motivo, oggetto: email.oggetto }, occorsoIl: c.adessoIso });
    return fatto ? "simulata" : "nessuno";
  }

  // RISERVA: scrittura condizionata; vince una sola esecuzione. Da qui il contenuto è congelato (trigger della 0155).
  const chiave = chiaveIdempotenza(com.id);
  const riservata = await c.archivio.aggiornaComunicazioneSe(com.id, STATI_IN_ATTESA, {
    ...contenuto,
    stato: "in_invio",
    chiaveIdempotenza: chiave,
    tentativi: com.tentativi + 1,
    primoTentativoIl: com.primoTentativoIl ?? c.adessoIso,
    ultimoTentativoIl: c.adessoIso,
    motivo: null,
  });
  if (!riservata) return "nessuno";
  await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: a.id, tipo: "riservata", fonte: "sistema", dati: { tentativo: riservata.tentativi, chiave }, occorsoIl: c.adessoIso });
  return trasmetti(c, riservata);
}

// Invio a Resend di una comunicazione già RISERVATA (in_invio o incerta), con il contenuto congelato e la chiave fissa.
async function trasmetti(c: Contesto, com: Comunicazione): Promise<EsitoTrattamento> {
  const chiaveApi = c.env.RESEND_API_KEY?.trim() ?? "";
  if (ambienteInvio(c.env).modo !== "reale" || !chiaveApi || !com.html || !com.testo || !com.oggetto || !com.destinatarioEmail || !com.chiaveIdempotenza) {
    // non dovrebbe accadere (controllato prima): non si invia nulla e si lascia traccia
    await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "invio_bloccato", fonte: "sistema", dati: { motivo: "condizioni di invio reale non soddisfatte al momento della trasmissione" }, occorsoIl: c.adessoIso });
    return "nessuno";
  }
  const esito: EsitoInvio = await inviaPromemoria(
    { comunicazioneId: com.id, tipo: com.tipo, mittente: com.mittente ?? MITTENTE_PROMEMORIA, rispondiA: c.env.DEMO_PROMEMORIA_RISPONDI_A?.trim() || RISPONDI_A_PREDEFINITO, a: com.destinatarioEmail, oggetto: com.oggetto, html: com.html, testo: com.testo, chiaveIdempotenza: com.chiaveIdempotenza, ambiente: c.env.VERCEL_ENV ?? "locale" },
    chiaveApi,
    c.fetchFn,
  );
  const base = { comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, occorsoIl: new Date().toISOString() };
  const statiRiservati: StatoComunicazione[] = ["in_invio", "incerta"];
  switch (esito.esito) {
    case "accettata":
      await c.archivio.registraEvento({ ...base, tipo: "risposta_api", fonte: "resend_api", dati: { stato: esito.stato, risposta: esito.risposta, tentativo: com.tentativi } });
      await c.archivio.aggiornaComunicazioneSe(com.id, statiRiservati, { stato: "accettata", resendId: esito.id, accettataIl: base.occorsoIl, livelloEvidenza: "risposta_api", ultimoErrore: null });
      return "accettata";
    case "riprova":
      // nulla è partito (429, richiesta contemporanea): resta riservata e la riprende la riconciliazione con la STESSA chiave
      await c.archivio.registraEvento({ ...base, tipo: "errore_api", fonte: "resend_api", dati: { esito: "riprova", codice: esito.codice, stato: esito.stato } });
      await c.archivio.aggiornaComunicazioneSe(com.id, statiRiservati, { ultimoErrore: `${esito.codice} (nuovo tentativo con la stessa chiave)` });
      return "nessuno";
    case "incerta":
      await c.archivio.registraEvento({ ...base, tipo: "errore_api", fonte: "resend_api", dati: { esito: "incerta", codice: esito.codice, stato: esito.stato } });
      await c.archivio.aggiornaComunicazioneSe(com.id, statiRiservati, { stato: "incerta", ultimoErrore: `${esito.codice}: esito sconosciuto, verifica con la stessa chiave di idempotenza` });
      return "incerta";
    case "rifiutata":
      await c.archivio.registraEvento({ ...base, tipo: "errore_api", fonte: "resend_api", dati: { esito: "rifiutata", codice: esito.codice, stato: esito.stato, configurazione: esito.configurazione } });
      await c.archivio.aggiornaComunicazioneSe(com.id, statiRiservati, { stato: "rifiutata", ultimoErrore: `${esito.codice}: rifiutata da Resend`, esitoFinaleIl: base.occorsoIl });
      return "rifiutata";
  }
}

// ── 3. Riconciliazione ───────────────────────────────────────────────────────────────────────────────────────────────────

async function riconcilia(c: Contesto): Promise<{ ritentati: number; consultati: number; riletti: number }> {
  const r = { ritentati: 0, consultati: 0, riletti: 0 };
  // a) richieste riservate da un giro interrotto (in_invio da più di 5 minuti) o con esito incerto
  for (const com of await c.archivio.comunicazioniInStato(["in_invio", "incerta"], 20)) {
    const ultimo = Date.parse(com.ultimoTentativoIl ?? com.aggiornataIl);
    if (com.stato === "in_invio" && c.adessoMs - ultimo < 5 * MINUTO_MS) continue;
    if (c.adessoMs - ultimo < MINUTO_MS) continue;
    try {
      if (await ritenta(c, com)) r.ritentati++;
    } catch {
      // al prossimo giro
    }
  }
  // b) consultazione di Resend per gli invii accettati o inviati senza esito definitivo (ogni 10 minuti, al massimo 10)
  const chiaveApi = c.env.RESEND_API_KEY?.trim();
  if (chiaveApi && ambienteInvio(c.env).modo === "reale" && new Date(c.adessoMs).getUTCMinutes() % 10 === 0) {
    for (const com of await c.archivio.comunicazioniInStato(["accettata", "inviata"], 30)) {
      if (r.consultati >= 10 || !com.resendId) continue;
      const eta = c.adessoMs - Date.parse(com.accettataIl ?? com.aggiornataIl);
      if (eta < 10 * MINUTO_MS || eta > 72 * 60 * MINUTO_MS) continue;
      r.consultati++;
      const consultazione = await consultaEmail(com.resendId, chiaveApi, c.fetchFn);
      if (consultazione.esito !== "ok") continue;
      await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "consultazione", fonte: "resend_registro", dati: consultazione.dati, occorsoIl: c.adessoIso });
      await applicaEffettoProvider(c.archivio, com, consultazione.lastEvent ?? "", c.adessoIso, consultazione.messageId, "registro_provider");
    }
  }
  // c) una volta all'ora: rilettura dei prossimi appuntamenti (entro 26 ore) per cogliere un cambiamento sfuggito alla sincronizzazione
  if (c.google && new Date(c.adessoMs).getUTCMinutes() === 30) {
    const prossimi = await c.archivio.elencoAppuntamenti({ dal: c.adessoIso, al: new Date(c.adessoMs + 26 * 60 * MINUTO_MS).toISOString(), stato: "confermato", limite: 20 });
    for (const a of prossimi) {
      const lettura = await leggiEvento(c.google, a.eventId, c.fetchFn);
      if (lettura.esito === "trovato") await applicaEvento(c, lettura.evento);
      else if (lettura.esito === "inesistente") await annullaAppuntamento(c, a, "L'evento non esiste più su Google Calendar.");
      r.riletti++;
    }
  }
  return r;
}

// Un nuovo tentativo è SICURO solo con la stessa chiave di idempotenza e lo stesso contenuto, entro la durata della chiave presso Resend:
// se la prima richiesta era arrivata, Resend restituisce lo stesso id senza un secondo invio. Oltre, o fuori dalla finestra del
// promemoria, l'esito resta INCERTO e va controllato a mano nel pannello di Resend: mai un invio «al buio».
async function ritenta(c: Contesto, com: Comunicazione): Promise<boolean> {
  const primo = Date.parse(com.primoTentativoIl ?? com.aggiornataIl);
  const finestraAperta = com.finestraFino !== null && Date.parse(com.finestraFino) >= c.adessoMs;
  const chiaveValida = c.adessoMs - primo < ORE_VALIDITA_CHIAVE * 60 * MINUTO_MS;
  const permesso = permessoInvio(c.env, c.imp, com.destinatarioEmail, c.config);
  if (!finestraAperta || !chiaveValida || com.tentativi >= MASSIMO_TENTATIVI || permesso.modo !== "reale") {
    if (com.stato === "in_invio") {
      const motivo = !finestraAperta
        ? "Invio interrotto e orario superato: esito sconosciuto, verificare nel pannello di Resend."
        : !chiaveValida
          ? "Chiave di idempotenza scaduta presso Resend: esito sconosciuto, nessun nuovo tentativo."
          : com.tentativi >= MASSIMO_TENTATIVI
            ? "Troppi tentativi: esito sconosciuto, nessun nuovo tentativo."
            : `Nuovo tentativo non consentito (${permesso.modo === "reale" ? "" : permesso.motivo}): esito sconosciuto.`;
      await c.archivio.aggiornaComunicazioneSe(com.id, ["in_invio"], { stato: "incerta", ultimoErrore: motivo });
      await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "incerta", fonte: "sistema", dati: { motivo }, occorsoIl: c.adessoIso });
    }
    return false;
  }
  // l'appuntamento non deve essere cambiato: il contenuto congelato deve essere ancora vero
  if (com.appuntamentoId && c.google) {
    const a = await c.archivio.appuntamentoPerId(com.appuntamentoId);
    const lettura = a ? await leggiEvento(c.google, a.eventId, c.fetchFn) : null;
    if (!a || !lettura || lettura.esito !== "trovato") return false;
    const verifica = verificaPrimaDellInvio({ ...com, finestraFino: com.finestraFino }, a, datiDaEvento(lettura.evento, c.config), c.adessoMs);
    if (verifica.esito !== "ok" || a.meetLink !== com.meetLink || a.destinatarioEmail !== com.destinatarioEmail) {
      if (com.stato === "in_invio") await c.archivio.aggiornaComunicazioneSe(com.id, ["in_invio"], { stato: "incerta", ultimoErrore: "Appuntamento cambiato dopo un invio interrotto: esito sconosciuto, nessun nuovo tentativo." });
      return false;
    }
  }
  const aggiornata = await c.archivio.aggiornaComunicazioneSe(com.id, ["in_invio", "incerta"], { tentativi: com.tentativi + 1, ultimoTentativoIl: c.adessoIso });
  if (!aggiornata) return false;
  await c.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "nuovo_tentativo_stessa_chiave", fonte: "sistema", dati: { tentativo: aggiornata.tentativi }, occorsoIl: c.adessoIso });
  await trasmetti(c, aggiornata);
  return true;
}

// Effetto di un evento del provider (webhook o consultazione) su una comunicazione: stato che sale soltanto, orari scritti una volta.
export async function applicaEffettoProvider(
  archivio: ArchivioPromemoria,
  com: Comunicazione,
  tipoEvento: string,
  quando: string,
  messageId: string | null,
  livello: "webhook_provider" | "registro_provider",
): Promise<Comunicazione | null> {
  const patch: Partial<Comunicazione> = {};
  const conclusivi: StatoComunicazione[] = ["rifiutata", "annullata", "non_applicabile", "non_inviata", "simulata", "gestita_da_google"];
  const effetto = statoAggiornabileDalProvider(com.stato) && !conclusivi.includes(com.stato) ? effettoEventoResend(com.stato, tipoEvento) : null;
  if (effetto?.stato && effetto.stato !== com.stato) patch.stato = effetto.stato;
  if (effetto?.campo === "inviataIl" && !com.inviataIl) patch.inviataIl = quando;
  // l'orario di invio NON si deduce da una consegna arrivata prima: si scrive solo con il suo evento
  if (effetto?.campo === "consegnataIl" && !com.consegnataIl) patch.consegnataIl = quando;
  if (effetto?.campo === "ritardoSegnalatoIl" && !com.ritardoSegnalatoIl) patch.ritardoSegnalatoIl = quando;
  if (patch.stato === "consegnata" || patch.stato === "non_recapitata" || patch.stato === "rifiutata") patch.esitoFinaleIl = quando;
  if (effetto?.anomalia) patch.ultimoErrore = effetto.anomalia;
  if (messageId && !com.messageId) patch.messageId = messageId;
  const rango = { webhook_provider: 0, registro_provider: 1, audit_google: 2, risposta_api: 3, manuale: 4, nessuna: 5 } as const;
  if (rango[livello] < rango[com.livelloEvidenza]) patch.livelloEvidenza = livello;
  if (Object.keys(patch).length === 0) return com;
  return archivio.aggiornaComunicazioneSe(com.id, [com.stato], patch);
}

// ── 4. Prova della conferma Google (Reports API, solo se autorizzata) ─────────────────────────────────────────────────────

async function verificaConfermeGoogle(c: Contesto): Promise<{ controllati: number; prove: number; esito: string }> {
  const r = { controllati: 0, prove: 0, esito: "spento" };
  if (!reportsAttivo(c.env)) return r;
  const stato = await c.archivio.leggiStato();
  if (stato.ultimaVerificaGoogleIl && c.adessoMs - Date.parse(stato.ultimaVerificaGoogleIl) < 30 * MINUTO_MS) return { ...r, esito: "non_ancora" };
  await c.archivio.aggiornaStato({ ultimaVerificaGoogleIl: c.adessoIso });
  r.esito = "ok";
  const conferme = (await c.archivio.comunicazioniInStato(["gestita_da_google"], 200)).filter((x) => x.livelloEvidenza === "nessuna" && x.appuntamentoId);
  for (const com of conferme) {
    if (r.controllati >= 10) break;
    const a = await c.archivio.appuntamentoPerId(com.appuntamentoId!);
    if (!a?.prenotatoIl || a.origine === "storico") continue;
    // i registri arrivano con ore di ritardo e restano 6 mesi: si cerca per 7 giorni dalla prenotazione
    if (c.adessoMs - Date.parse(a.prenotatoIl) > 7 * 24 * 60 * MINUTO_MS) continue;
    r.controllati++;
    const ricerca = await cercaNotifiche(c.env, a.eventId, new Date(Date.parse(a.prenotatoIl) - 10 * MINUTO_MS).toISOString(), c.fetchFn);
    if (ricerca.esito !== "ok") {
      r.esito = ricerca.esito === "errore" ? ricerca.codice : ricerca.esito;
      continue;
    }
    for (const n of ricerca.notifiche) {
      const conferma = notificaDiConferma(n, a.destinatarioEmail, a.prenotatoIl);
      const nuovo = await c.archivio.registraEvento({
        comunicazioneId: com.id,
        appuntamentoId: a.id,
        tipo: conferma ? "audit_notifica" : "audit_altra_notifica",
        fonte: "google_reports",
        idEsterno: n.idUnivoco,
        dati: riduciDati(n) as Record<string, unknown>,
        occorsoIl: n.quando,
      });
      if (nuovo && conferma) {
        await c.archivio.aggiornaComunicazioneSe(com.id, ["gestita_da_google"], { livelloEvidenza: "audit_google", ...(com.inviataIl ? {} : { inviataIl: n.quando }) });
        r.prove++;
      }
    }
  }
  return r;
}

// ── 5. Conservazione: una volta al giorno (02:45 UTC) si tolgono gli appuntamenti più vecchi del periodo impostato ─────────────
export async function eseguiConservazione(archivio: ArchivioPromemoria, chiEmail: string, adessoIso: string): Promise<{ eseguita: boolean; appuntamenti: number }> {
  const esito = await archivio.conservazione(chiEmail, adessoIso);
  if (esito.percorsiFile.length > 0) {
    try {
      await archivio.eliminaFile(esito.percorsiFile);
    } catch {
      await archivio.registraAudit(null, chiEmail, "conservazione_file_non_rimossi", { file: esito.percorsiFile.length });
    }
  }
  return { eseguita: true, appuntamenti: esito.appuntamenti };
}

async function conservazioneGiornaliera(c: Contesto): Promise<{ eseguita: boolean; appuntamenti: number }> {
  const ora = new Date(c.adessoMs);
  if (ora.getUTCHours() !== 2 || ora.getUTCMinutes() !== 45) return { eseguita: false, appuntamenti: 0 };
  try {
    return await eseguiConservazione(c.archivio, "sistema (conservazione automatica)", c.adessoIso);
  } catch {
    return { eseguita: false, appuntamenti: 0 };
  }
}

// ── Invio di PROVA di un modello (console → Impostazioni) ─────────────────────────────────────────────────────────────────
// Solo verso un indirizzo dell'elenco autorizzato, con dati di ESEMPIO dichiarati nella fascia «EMAIL DI PROVA» e «[PROVA]» nell'oggetto.
// Registrata come comunicazione di prova (senza appuntamento), separata dai dati di produzione. Fuori dalla produzione/anteprima o con
// l'interruttore del deploy spento è solo simulata.
export type EsitoProva = { esito: "accettata" | "simulata" | "incerta" | "rifiutata" | "riprova"; dettaglio: string; resendId?: string };

export async function inviaProvaModello(d: Dipendenze, tipo: TipoPromemoria, destinatario: string, idNuovo: string): Promise<EsitoProva> {
  const config = configurazionePromemoria(d.env);
  if (!config.destinatariAutorizzati.includes(destinatario)) return { esito: "rifiutata", dettaglio: "Indirizzo non compreso nell'elenco autorizzato (DEMO_PROMEMORIA_DESTINATARI_PROVA)." };
  const imp = await d.archivio.leggiImpostazioni();
  if (imp.arrestoEmergenza) return { esito: "rifiutata", dettaglio: "Arresto di emergenza attivo: nessun invio, nemmeno di prova." };
  const adessoIso = new Date(d.adessoMs).toISOString();
  const email = componiPromemoria(tipo, datiEsempio(tipo, d.adessoMs));
  const ambiente = ambienteInvio(d.env);
  const reale = ambiente.modo === "reale";
  await d.archivio.inserisciComunicazioni([
    {
      id: idNuovo,
      appuntamentoId: null,
      versione: 1,
      tipo,
      sistema: "resend",
      mittente: MITTENTE_PROMEMORIA,
      destinatarioEmail: destinatario,
      destinatarioNome: null,
      programmataPer: adessoIso,
      finestraFino: new Date(d.adessoMs + 10 * MINUTO_MS).toISOString(),
      stato: reale ? "in_invio" : "simulata",
      motivo: ambiente.modo === "reale" ? "Invio di prova del modello con dati di esempio." : `Invio di prova SIMULATO: ${ambiente.motivo}`,
      meetLink: datiEsempio(tipo, d.adessoMs).meetLink,
      oggetto: email.oggetto,
      html: email.html,
      testo: email.testo,
      chiaveIdempotenza: chiaveIdempotenza(idNuovo),
      simulata: !reale,
      prova: true,
    },
  ]);
  const com = await d.archivio.comunicazionePerId(idNuovo);
  if (!com) return { esito: "rifiutata", dettaglio: "Registrazione della prova non riuscita." };
  await d.archivio.registraEvento({ comunicazioneId: com.id, appuntamentoId: null, tipo: reale ? "prova_modello" : "prova_modello_simulata", fonte: "sistema", dati: { tipo }, occorsoIl: adessoIso });
  if (ambiente.modo !== "reale") return { esito: "simulata", dettaglio: ambiente.motivo };
  const riservata = await d.archivio.aggiornaComunicazioneSe(com.id, ["in_invio"], { tentativi: 1, primoTentativoIl: adessoIso, ultimoTentativoIl: adessoIso });
  if (!riservata) return { esito: "rifiutata", dettaglio: "Riserva della prova non riuscita." };
  const fetchFn = d.fetchFn ?? fetch;
  const c: Contesto = { ...d, fetchFn, config, imp, google: null, adessoIso };
  const esito = await trasmetti(c, riservata);
  const finale = await d.archivio.comunicazionePerId(com.id);
  if (esito === "accettata") return { esito: "accettata", dettaglio: "Accettata da Resend.", resendId: finale?.resendId ?? undefined };
  if (esito === "incerta") return { esito: "incerta", dettaglio: finale?.ultimoErrore ?? "Esito sconosciuto." };
  if (esito === "rifiutata") return { esito: "rifiutata", dettaglio: finale?.ultimoErrore ?? "Rifiutata da Resend." };
  return { esito: "riprova", dettaglio: finale?.ultimoErrore ?? "Da ripetere più tardi." };
}
