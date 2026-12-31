// Gestione Demo — verifica completa del modulo dei promemoria, SENZA rete e SENZA database: archivio in memoria che imita vincoli e
// trigger della migrazione 0155 e rete finta che risponde come Google e Resend (scripts/gestione-demo-finto.ts). Copre i casi della
// sezione 18 della specifica: prenotazione normale e tardiva (<24h, <12h, <3h, <15m), cambio d'ora, annullamento, riprogrammazione,
// link Meet assente o cambiato, riavvio, calendario non disponibile, Resend non disponibile, doppio invio, nuovi tentativi, esito
// incerto, webhook doppi e fuori ordine, consegna, rimbalzo, prova della conferma Google, dati storici, DRY RUN, indirizzi autorizzati,
// arresto di emergenza, esportazioni PDF/CSV, associazione degli identificativi, nessuna falsa evidenza, sola lettura su Google, nessuna
// modifica ai file della prenotazione esistente. Gratuito: gira nel livello 1 (prebuild).
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { createHmac } from "crypto";
import { PDFDocument } from "pdf-lib";
import { archivioFinto, reteFinta, type ArchivioFinto, type ReteFinta } from "./gestione-demo-finto";
import { PERIMETRO_GESTIONE_DEMO } from "./perimetro-gestione-demo";
import { chiaveIdempotenza, daOraRomaLocale, decidiPromemoria, effettoEventoResend, meetValido, nomeDaTitolo, permessoInvio, pianificaPromemoria, verificaPrimaDellInvio, versoOraRomaLocale, type EventoCalendarioCompleto } from "../src/lib/demo-promemoria/calcoli";
import { eseguiGiro, inviaProvaModello } from "../src/lib/demo-promemoria/motore";
import { componiPromemoria, oggettoPromemoria } from "../src/lib/demo-promemoria/template";
import { gestisciEventoWebhook, verificaFirma } from "../src/lib/demo-promemoria/webhook";
import { cellaCsv, cinqueComunicazioni, csvDa, rigaCsv, statoDichiarato } from "../src/lib/demo-promemoria/presentazione";
import { creaPdfRegistro } from "../src/lib/console/gestione-demo-pdf";
import { IMPOSTAZIONI_INIZIALI, TESTO_CONFERMA_SENZA_EVIDENZA, type Comunicazione, type Impostazioni, type TipoComunicazione } from "../src/lib/demo-promemoria/tipi";
import { dellAut3 } from "./perimetro-aut3";
import { delTemaNatalizio } from "./perimetro-tema-natalizio"; // 22/12: tema natalizio della dashboard ammesso per nome
import { degliAllegatiChat } from "./perimetro-allegati-chat"; // 31/12: allegati della chat di gara (caso SMAC)

const RADICE = path.join(__dirname, "..");
const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}
const leggi = (relativo: string) => fs.readFileSync(path.join(RADICE, relativo), "utf-8").replace(/\r\n/g, "\n");

const MIN = 60_000;
const ORA = 60 * MIN;
const MEET = "https://meet.google.com/abc-defg-hij";
const PROSPECT = "mario.rossi@cliente-esempio.it";
const COLLAUDO = "collaudo@omnia.test";
const CAL = "agenda@omnia.test";

const ENV_BASE: Record<string, string> = {
  DEMO_PROMEMORIA_ATTIVO: "1",
  GOOGLE_OAUTH_CLIENT_ID: "id-finto",
  GOOGLE_OAUTH_CLIENT_SECRET: "segreto-finto",
  GOOGLE_CALENDAR_REFRESH_TOKEN: "refresh-finto",
  GOOGLE_CALENDAR_ID: CAL,
  DEMO_CALENDAR_TITLE_REGEX: "demo",
  DEMO_PROMEMORIA_DESTINATARI_PROVA: COLLAUDO,
};
const ENV_REALE: Record<string, string> = { ...ENV_BASE, DEMO_PROMEMORIA_INVII: "1", RESEND_API_KEY: "re_chiave_finta", VERCEL_ENV: "production" };
const IMP_REALI: Partial<Impostazioni> = { moduloAttivo: true, dryRun: false, inviiAttivi: true, identificazioneVerificata: true, soloDestinatariAutorizzati: false };

type OpzioniEvento = { inizio: number; creato: number; aggiornato?: number; durata?: number; email?: string; nome?: string | null; meet?: string | null; stato?: string; titolo?: string; risposta?: string };
function evento(id: string, o: OpzioniEvento): EventoCalendarioCompleto {
  const meet = o.meet === undefined ? MEET : o.meet;
  return {
    id,
    status: o.stato ?? "confirmed",
    summary: o.titolo ?? "Demo OMNIA AI",
    created: new Date(o.creato).toISOString(),
    updated: new Date(o.aggiornato ?? o.creato).toISOString(),
    start: { dateTime: new Date(o.inizio).toISOString() },
    end: { dateTime: new Date(o.inizio + (o.durata ?? 45) * MIN).toISOString() },
    organizer: { email: CAL, self: true },
    creator: { email: CAL, self: true },
    attendees: [
      { email: CAL, self: true, organizer: true, responseStatus: "accepted" },
      { email: o.email ?? PROSPECT, displayName: o.nome === null ? undefined : (o.nome ?? "Mario Rossi"), responseStatus: o.risposta ?? "accepted" },
    ],
    ...(meet
      ? { hangoutLink: meet, conferenceData: { entryPoints: [{ entryPointType: "video", uri: meet }], conferenceSolution: { key: { type: "hangoutsMeet" } }, createRequest: { status: { statusCode: "success" } } } }
      : {}),
  } as EventoCalendarioCompleto;
}

const giro = (a: ArchivioFinto, r: ReteFinta, env: Record<string, string>, ms: number) => eseguiGiro({ archivio: a, env, adessoMs: ms, fetchFn: r.fetch });
const comDi = (a: ArchivioFinto, tipo: TipoComunicazione, versione?: number) => a.dati.comunicazioni.filter((c) => c.tipo === tipo && (versione === undefined || c.versione === versione));
const una = (a: ArchivioFinto, tipo: TipoComunicazione, versione = 1) => comDi(a, tipo, versione)[0];
const postResend = (r: ReteFinta) => r.richieste.filter((x) => x.metodo === "POST" && x.url.startsWith("https://api.resend.com/emails"));

// Evento firmato come lo manda Resend (Svix)
const SEGRETO = `whsec_${Buffer.from("segreto-webhook-di-prova-1234567").toString("base64")}`;
function firma(corpo: string, id: string, ts: number, segreto = SEGRETO) {
  const chiave = Buffer.from(segreto.replace(/^whsec_/, ""), "base64");
  return `v1,${createHmac("sha256", chiave).update(`${id}.${ts}.${corpo}`).digest("base64")}`;
}
let numeroSvix = 0;
function eventoResend(c: Comunicazione, tipo: string, quandoMs: number, extra: Record<string, unknown> = {}) {
  return { type: tipo, created_at: new Date(quandoMs).toISOString(), data: { email_id: c.resendId, created_at: new Date(quandoMs).toISOString(), tags: { categoria: "demo_promemoria", comunicazione: c.id, tipo: c.tipo, ambiente: "production" }, ...extra } };
}
const webhook = (a: ArchivioFinto, ev: object, id = `msg_${++numeroSvix}`, ms = Date.now()) => gestisciEventoWebhook(a, id, ev, "production", ms);

async function principale() {
  // ── 1. Modelli delle email ───────────────────────────────────────────────────────────────────────────────────────────
  console.log("--- 1. Modelli delle email ---");
  {
    const inizio = Date.parse("2027-01-14T09:00:00Z"); // 10:00 a Roma
    const base = { nome: "Mario Rossi", inizio: new Date(inizio).toISOString(), durataMinuti: 45, meetLink: MEET, prova: null };
    const e24 = componiPromemoria("promemoria_24h", { ...base, invioIl: new Date(inizio - 24 * ORA).toISOString() });
    uguale("24 ore: oggetto con «domani» quando è davvero il giorno dopo", e24.oggetto, "Ti ricordiamo la demo di OMNIA AI prevista per domani");
    atteso("24 ore: saluto con il nome («Gentile Mario,»)", e24.testo.includes("Gentile Mario,") && e24.html.includes("Gentile Mario,"));
    atteso("24 ore: testi della specifica", e24.testo.includes("ti ricordiamo il tuo appuntamento per la presentazione della piattaforma OMNIA AI.") && e24.testo.includes("Potrai partecipare direttamente attraverso il seguente collegamento:") && e24.testo.includes("Ti aspettiamo."));
    atteso("data, orario (ora italiana) e durata nei dettagli", e24.testo.includes("10:00 (ora italiana)") && /giovedì 14 gennaio 2027/i.test(e24.testo) && e24.testo.includes("45 minuti"));
    const hrefs = [...e24.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    atteso("pulsante «PARTECIPA ALLA DEMO» presente (anche per Outlook)", (e24.html.match(/PARTECIPA ALLA DEMO/g) ?? []).length >= 2);
    atteso("il pulsante e il link testuale puntano ESATTAMENTE al link Meet dell'evento", hrefs.filter((h) => h.includes("meet.google.com")).every((h) => h === MEET) && hrefs.filter((h) => h === MEET).length >= 3);
    atteso("nessun altro collegamento oltre a Meet, contatti, sito e privacy (niente tracciamento)", hrefs.every((h) => h === MEET || h.startsWith("mailto:info@omniaitalia.com") || h.startsWith("https://omnia-ai.it")), JSON.stringify(hrefs));
    atteso("nessun pixel di tracciamento", !/<img[^>]+(width="1"|height="1")/i.test(e24.html));
    const e12 = componiPromemoria("promemoria_12h", { ...base, nome: null, invioIl: new Date(inizio - 12 * ORA).toISOString() });
    uguale("12 ore: oggetto", e12.oggetto, "Mancano 12 ore alla tua demo di OMNIA AI");
    atteso("senza nome: «Buongiorno,» (il nome non si inventa)", e12.testo.includes("Buongiorno,") && !e12.testo.includes("Gentile"));
    uguale("3 ore: oggetto", componiPromemoria("promemoria_3h", { ...base, invioIl: new Date(inizio - 3 * ORA).toISOString() }).oggetto, "Tra 3 ore la tua demo di OMNIA AI");
    const e15 = componiPromemoria("promemoria_15m", { ...base, invioIl: new Date(inizio - 15 * MIN).toISOString() });
    uguale("15 minuti: oggetto", e15.oggetto, "La tua demo di OMNIA AI inizierà tra 15 minuti");
    atteso("15 minuti: testo «A tra poco.»", e15.testo.includes("il nostro appuntamento inizierà tra 15 minuti.") && e15.testo.includes("A tra poco."));
    let lanciato = false;
    try {
      componiPromemoria("promemoria_3h", { ...base, meetLink: "https://evil.example/abc", invioIl: base.inizio });
    } catch {
      lanciato = true;
    }
    atteso("link non Google Meet: l'email NON si compone", lanciato);
    atteso("meetValido rifiuta http, altri host, credenziali, porte", !meetValido("http://meet.google.com/abc-defg-hij") && !meetValido("https://meet.google.com.evil.it/abc") && !meetValido("https://user@meet.google.com/abc-defg-hij") && meetValido(MEET));
    const prova = componiPromemoria("promemoria_24h", { ...base, invioIl: base.inizio, prova: { motivo: "dati di esempio" } });
    atteso("email di prova: «[PROVA]» nell'oggetto e fascia dichiarata", prova.oggetto.startsWith("[PROVA] ") && prova.html.includes("EMAIL DI PROVA"));
    atteso("nessun contenuto promozionale nei testi (sconti, offerte, prezzi)", ![e24, e12, e15].some((e) => /sconto|offerta|promozione|prezzo|€/i.test(e.testo)));
  }

  // ── 2. Pianificazione, cambio d'ora, prenotazioni tardive ───────────────────────────────────────────────────────────
  console.log("--- 2. Pianificazione ---");
  {
    const inizio = Date.parse("2027-01-14T09:00:00Z");
    const pianifica = (prenotatoMs: number, adessoMs = prenotatoMs, extra: Partial<Parameters<typeof pianificaPromemoria>[0]> = {}) =>
      pianificaPromemoria({ inizio: new Date(inizio).toISOString(), versione: 1, riferimento: new Date(prenotatoMs).toISOString(), origine: "sincronizzazione", prenotatoIl: new Date(prenotatoMs).toISOString(), promemoriaPerPrenotazioniDal: null, ...extra }, adessoMs);
    const stati = (p: ReturnType<typeof pianifica>) => p.map((x) => x.stato);
    uguale("prenotazione con 3 giorni di anticipo: quattro promemoria programmati", stati(pianifica(inizio - 72 * ORA)), ["programmata", "programmata", "programmata", "programmata"]);
    uguale("prenotazione a 20 ore: niente 24 ore retroattivo", stati(pianifica(inizio - 20 * ORA)), ["non_applicabile", "programmata", "programmata", "programmata"]);
    uguale("prenotazione a 6 ore: solo 3 ore e 15 minuti", stati(pianifica(inizio - 6 * ORA)), ["non_applicabile", "non_applicabile", "programmata", "programmata"]);
    uguale("prenotazione a 1 ora: solo 15 minuti", stati(pianifica(inizio - 1 * ORA)), ["non_applicabile", "non_applicabile", "non_applicabile", "programmata"]);
    uguale("prenotazione a 10 minuti: nessun promemoria", stati(pianifica(inizio - 10 * MIN)), ["non_applicabile", "non_applicabile", "non_applicabile", "non_applicabile"]);
    uguale("acquisizione in ritardo oltre la finestra: «non inviata», mai in recupero", stati(pianifica(inizio - 72 * ORA, inizio - 22 * ORA)), ["non_inviata", "programmata", "programmata", "programmata"]);
    uguale(
      "prenotazioni precedenti all'attivazione: promemoria gestiti da Google",
      stati(pianifica(inizio - 72 * ORA, inizio - 72 * ORA, { promemoriaPerPrenotazioniDal: new Date(inizio - 48 * ORA).toISOString() })),
      ["non_applicabile", "non_applicabile", "non_applicabile", "non_applicabile"],
    );
    uguale("dati storici: nessun promemoria", stati(pianifica(inizio - 72 * ORA, inizio + ORA, { origine: "storico" })), ["non_applicabile", "non_applicabile", "non_applicabile", "non_applicabile"]);
    const p = pianifica(inizio - 72 * ORA);
    uguale("anticipi assoluti (24 ore, 12 ore, 3 ore, 15 minuti)", p.map((x) => (inizio - Date.parse(x.programmataPer)) / MIN), [1440, 720, 180, 15]);

    // cambio d'ora di marzo 2027 (domenica 28): 24 ore reali, «domani» solo se è vero
    const dst = Date.parse("2027-03-28T08:00:00Z"); // 10:00 ora legale
    const pd = pianificaPromemoria({ inizio: new Date(dst).toISOString(), versione: 1, riferimento: "2027-03-20T08:00:00Z", origine: "sincronizzazione", prenotatoIl: "2027-03-20T08:00:00Z", promemoriaPerPrenotazioniDal: null }, Date.parse("2027-03-20T08:00:00Z"));
    uguale("cambio d'ora: il 24 ore parte 24 ore REALI prima (alle 09:00 ora solare del giorno prima)", pd[0].programmataPer, "2027-03-27T08:00:00.000Z");
    uguale("cambio d'ora: oggetto con «domani» (sabato → domenica)", oggettoPromemoria("promemoria_24h", { inizio: new Date(dst).toISOString(), invioIl: pd[0].programmataPer }), "Ti ricordiamo la demo di OMNIA AI prevista per domani");
    const notte = Date.parse("2027-03-28T22:30:00Z"); // 00:30 di lunedì 29, ora legale
    const oggetto = oggettoPromemoria("promemoria_24h", { inizio: new Date(notte).toISOString(), invioIl: new Date(notte - 24 * ORA).toISOString() });
    atteso("cambio d'ora: 24 ore reali che saltano un giorno → niente «domani», si scrive la data", !oggetto.includes("domani") && /29 marzo 2027/.test(oggetto), oggetto);
    uguale("ora di Roma del campo della console → UTC (inverno)", daOraRomaLocale("2027-01-14T10:00"), "2027-01-14T09:00:00.000Z");
    uguale("ora di Roma del campo della console → UTC (estate)", daOraRomaLocale("2027-07-14T10:00"), "2027-07-14T08:00:00.000Z");
    uguale("ora inesistente del cambio d'ora: rifiutata", daOraRomaLocale("2027-03-28T02:30"), null);
    uguale("UTC → campo della console", versoOraRomaLocale("2027-07-14T08:00:00.000Z"), "2027-07-14T10:00");

    // al massimo UN promemoria per appuntamento in un giro
    const finta = (tipo: TipoComunicazione, prog: number, fino: number): Comunicazione => ({ ...({} as Comunicazione), id: tipo, appuntamentoId: "a", versione: 1, tipo, stato: "programmata", programmataPer: new Date(prog).toISOString(), finestraFino: new Date(fino).toISOString() });
    const decisioni = decidiPromemoria([finta("promemoria_3h", inizio - 3 * ORA, inizio), finta("promemoria_15m", inizio - 15 * MIN, inizio), finta("promemoria_24h", inizio - 24 * ORA, inizio - 23 * ORA)], inizio - 12 * MIN);
    uguale("dovuti insieme: parte solo il più vicino, gli altri non partono; quelli scaduti si chiudono", decisioni.map((d) => `${d.comunicazione.tipo}:${d.azione}`).sort(), ["promemoria_15m:invia", "promemoria_24h:scaduta", "promemoria_3h:superata"]);
  }

  // ── 3. Permessi di invio ─────────────────────────────────────────────────────────────────────────────────────────────
  console.log("--- 3. Permessi di invio ---");
  {
    const conf = { destinatariAutorizzati: [COLLAUDO] };
    const imp = (p: Partial<Impostazioni>) => ({ ...IMPOSTAZIONI_INIZIALI, ...p });
    uguale("valori iniziali: modulo spento, invii spenti, DRY RUN acceso, solo autorizzati", [IMPOSTAZIONI_INIZIALI.moduloAttivo, IMPOSTAZIONI_INIZIALI.inviiAttivi, IMPOSTAZIONI_INIZIALI.dryRun, IMPOSTAZIONI_INIZIALI.soloDestinatariAutorizzati], [false, false, true, true]);
    uguale("modulo spento → bloccato", permessoInvio(ENV_REALE, imp({}), PROSPECT, conf).modo, "bloccato");
    uguale("DRY RUN → simulato anche con tutto acceso", permessoInvio(ENV_REALE, imp({ ...IMP_REALI, dryRun: true }), PROSPECT, conf).modo, "simulato");
    uguale("arresto di emergenza → bloccato", permessoInvio(ENV_REALE, imp({ ...IMP_REALI, arrestoEmergenza: true }), PROSPECT, conf).modo, "bloccato");
    uguale("identificazione non verificata → bloccato", permessoInvio(ENV_REALE, imp({ ...IMP_REALI, identificazioneVerificata: false }), PROSPECT, conf).modo, "bloccato");
    uguale("in locale (nessun VERCEL_ENV) → sempre simulato, anche con la chiave vera", permessoInvio({ ...ENV_REALE, VERCEL_ENV: "" }, imp(IMP_REALI), PROSPECT, conf).modo, "simulato");
    uguale("interruttore del deploy spento → simulato", permessoInvio({ ...ENV_REALE, DEMO_PROMEMORIA_INVII: "0" }, imp(IMP_REALI), PROSPECT, conf).modo, "simulato");
    uguale("anteprima (preview) e prospect non autorizzato → bloccato", permessoInvio({ ...ENV_REALE, VERCEL_ENV: "preview" }, imp(IMP_REALI), PROSPECT, conf).modo, "bloccato");
    uguale("anteprima e indirizzo autorizzato → reale", permessoInvio({ ...ENV_REALE, VERCEL_ENV: "preview" }, imp(IMP_REALI), COLLAUDO, conf).modo, "reale");
    uguale("produzione, «solo autorizzati» acceso, prospect → bloccato", permessoInvio(ENV_REALE, imp({ ...IMP_REALI, soloDestinatariAutorizzati: true }), PROSPECT, conf).modo, "bloccato");
    uguale("produzione con tutto acceso → reale", permessoInvio(ENV_REALE, imp(IMP_REALI), PROSPECT, conf).modo, "reale");
  }

  // ── 4. Ciclo completo in DRY RUN ────────────────────────────────────────────────────────────────────────────────────
  console.log("--- 4. DRY RUN e acquisizione ---");
  const T0 = Date.parse("2027-01-11T09:00:00Z");
  const INIZIO = Date.parse("2027-01-14T09:00:00Z");

  // ── 4-bis. Nome del cliente: dal partecipante o dal titolo della prenotazione («DEMO OMNIA AI (Nome Cognome)») ─────────
  console.log("--- 4-bis. Nome dalla prenotazione ---");
  {
    const casi: [string, string | null][] = [
      ["DEMO OMNIA AI (Mario Rossi)", "Mario Rossi"],
      ["DEMO OMNIA AI (MARIO ROSSI)", "Mario Rossi"],
      ["DEMO OMNIA AI (maria grazia d'angelo)", "Maria Grazia D'Angelo"],
      ["DEMO OMNIA AI (Anna-Maria De Luca)  ", "Anna-Maria De Luca"],
      ["DEMO OMNIA AI (Ludovica McDonald)", "Ludovica McDonald"],
      ["DEMO OMNIA AI", null],
      ["DEMO OMNIA-AI", null],
      ["[DEMO]Presentazione<>Omnia", null],
      ["DEMO OMNIA AI (Mario)", null],
      ["DEMO OMNIA AI (Rossi Srl)", null],
      ["DEMO OMNIA AI (Comune di Pesaro)", null],
      ["DEMO OMNIA AI (Mario Rossi) spostata", null],
      ["DEMO OMNIA AI (mario.rossi@cliente-esempio.it)", null],
      ["DEMO OMNIA AI (Mario Rossi 2)", null],
      ["DEMO OMNIA AI (Uno Due Tre Quattro Cinque)", null],
    ];
    for (const [titolo, previsto] of casi) uguale(`nome dal titolo «${titolo}»`, nomeDaTitolo(titolo), previsto);

    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set("t1", evento("t1", { inizio: INIZIO, creato: T0 - MIN, nome: null, titolo: "DEMO OMNIA AI (MARIO ROSSI)" }));
    r.eventi.set("t2", evento("t2", { inizio: INIZIO + ORA, creato: T0 - MIN, nome: null, titolo: "DEMO OMNIA AI", email: "anna.bianchi@cliente-esempio.it" }));
    r.eventi.set("t3", evento("t3", { inizio: INIZIO + 2 * ORA, creato: T0 - MIN, nome: "GIULIA BIANCHI", titolo: "DEMO OMNIA AI (Mario Rossi)", email: "giulia.bianchi@cliente-esempio.it" }));
    await giro(a, r, ENV_REALE, T0);
    const nomeDi = (id: string) => a.dati.appuntamenti.find((x) => x.eventId === id)?.destinatarioNome ?? null;
    uguale("nome salvato: dal titolo, assente, dal partecipante (vince sul titolo, maiuscole sistemate)", ["t1", "t2", "t3"].map(nomeDi), ["Mario Rossi", null, "Giulia Bianchi"]);
    // scheda acquisita prima della lettura dal titolo (come la demo del 23/12/2026): nome vuoto nel registro
    a.dati.appuntamenti.find((x) => x.eventId === "t1")!.destinatarioNome = null;
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 20_000);
    await giro(a, r, ENV_REALE, INIZIO + ORA - 24 * ORA + 20_000);
    await giro(a, r, ENV_REALE, INIZIO + 2 * ORA - 24 * ORA + 20_000);
    const htmlA = (email: string) => r.invii.find((x) => x.a === email)?.html ?? "";
    atteso("nome riletto da Google subito prima dell'invio: «Gentile Mario,»", htmlA(PROSPECT).includes("Gentile Mario,") && nomeDi("t1") === "Mario Rossi");
    atteso("titolo senza nome: «Buongiorno,», nessun nome inventato", htmlA("anna.bianchi@cliente-esempio.it").includes("Buongiorno,") && !htmlA("anna.bianchi@cliente-esempio.it").includes("Gentile"));
    atteso("nome del partecipante: «Gentile Giulia,»", htmlA("giulia.bianchi@cliente-esempio.it").includes("Gentile Giulia,"));
    uguale("tre email, una per demo", r.invii.length, 3);
    uguale("il nome non crea versioni nuove", a.dati.versioni.length, 3);
  }
  {
    const a = archivioFinto({ moduloAttivo: true });
    const r = reteFinta();
    r.eventi.set("ev1", evento("ev1", { inizio: INIZIO, creato: T0 - MIN }));
    r.eventi.set("altro", { ...evento("altro", { inizio: INIZIO, creato: T0 - MIN }), summary: "Riunione interna" });
    const esito = await giro(a, r, ENV_REALE, T0);
    atteso("giro eseguito", esito.eseguito === true, JSON.stringify(esito));
    uguale("solo gli eventi demo diventano appuntamenti", a.dati.appuntamenti.map((x) => x.eventId), ["ev1"]);
    uguale("cinque comunicazioni: 01 Google + 02–05 Resend", a.dati.comunicazioni.map((c) => `${c.tipo}:${c.sistema}:${c.stato}`), ["conferma_google:google_calendar:gestita_da_google", "promemoria_24h:resend:programmata", "promemoria_12h:resend:programmata", "promemoria_3h:resend:programmata", "promemoria_15m:resend:programmata"]);
    uguale("01 senza prova: «Conferma gestita da Google Calendar – evidenza di invio non disponibile»", statoDichiarato(una(a, "conferma_google")), TESTO_CONFERMA_SENZA_EVIDENZA);
    atteso("nessuna seconda conferma via Resend alla prenotazione", postResend(r).length === 0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 30_000);
    const c24 = una(a, "promemoria_24h");
    uguale("DRY RUN: il 24 ore è «simulato»", c24.stato, "simulata");
    atteso("DRY RUN: nessuna chiamata a Resend, nessun ID provider, nessun orario di invio", postResend(r).length === 0 && c24.resendId === null && c24.inviataIl === null && c24.accettataIl === null && c24.simulata);
    atteso("DRY RUN: il contenuto simulato è conservato (visualizzabile)", (c24.html ?? "").includes(MEET));
    atteso("la verifica sul calendario avviene anche in DRY RUN (events.get)", r.richieste.some((x) => x.url.includes("/events/ev1")));
  }

  // ── 5. Invii reali: ciclo di vita completo, identificativi, webhook ──────────────────────────────────────────────────
  console.log("--- 5. Invio reale, webhook, consegna ---");
  let archivioPdf: ArchivioFinto | null = null;
  {
    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set("ev1", evento("ev1", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(a, r, ENV_REALE, T0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 20_000);
    let c = una(a, "promemoria_24h");
    uguale("24 ore accettato da Resend", c.stato, "accettata");
    uguale("una sola richiesta a Resend", postResend(r).length, 1);
    const post = postResend(r)[0];
    uguale("Idempotency-Key = chiave fissa della comunicazione", post.intestazioni["idempotency-key"], chiaveIdempotenza(c.id));
    const corpo = JSON.parse(post.corpo ?? "{}") as Record<string, unknown>;
    uguale("destinatario = partecipante esterno dell'evento", corpo.to, [PROSPECT]);
    atteso("etichette: categoria, comunicazione, tipo, ambiente", JSON.stringify(corpo.tags) === JSON.stringify([{ name: "categoria", value: "demo_promemoria" }, { name: "comunicazione", value: c.id }, { name: "tipo", value: "promemoria_24h" }, { name: "ambiente", value: "production" }]));
    atteso("nessuna opzione di tracciamento di aperture o clic nella richiesta", !/track|open|click/i.test(Object.keys(corpo).join(",")));
    atteso("ID Resend dal provider (non un ID interno), livello «risposta dell'API»", c.resendId !== null && c.resendId.startsWith("re_") && c.resendId !== c.id && c.livelloEvidenza === "risposta_api");
    atteso("«accettata» non è «inviata»: nessun orario di invio finché Resend non lo registra", c.inviataIl === null && c.consegnataIl === null);
    atteso("contenuto congelato con il link Meet dell'evento", c.meetLink === MEET && (c.html ?? "").includes(`href="${MEET}"`));
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 50_000);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 3 * MIN);
    uguale("riavvii e giri ripetuti: nessun secondo invio", postResend(r).length, 1);

    // webhook fuori ordine: consegna prima dell'invio
    const tC = INIZIO - 24 * ORA + 40_000;
    uguale("webhook «delivered» (arrivato per primo)", await webhook(a, eventoResend(c, "email.delivered", tC, { message_id: "<abc@resend.example>" }), "msg_consegna"), "registrato");
    uguale("webhook «sent» (arrivato dopo)", await webhook(a, eventoResend(c, "email.sent", tC - 10_000), "msg_invio"), "registrato");
    uguale("stesso webhook ripetuto (stesso svix-id): già registrato", await webhook(a, eventoResend(c, "email.delivered", tC), "msg_consegna"), "già registrato");
    c = una(a, "promemoria_24h");
    uguale("lo stato sale soltanto: «consegnata» resta tale anche con «sent» arrivato dopo", c.stato, "consegnata");
    atteso("orari scritti una volta, dal loro evento", c.inviataIl === new Date(tC - 10_000).toISOString() && c.consegnataIl === new Date(tC).toISOString());
    uguale("Message-ID dal provider", c.messageId, "<abc@resend.example>");
    uguale("livello di evidenza: evento firmato del provider", c.livelloEvidenza, "webhook_provider");
    uguale("un evento per svix-id nel registro", a.dati.eventi.filter((e) => e.idEsterno === "msg_consegna").length, 1);
    atteso("l'ID dell'evento Google non è mai usato come Message-ID o ID Resend", a.dati.comunicazioni.every((x) => x.messageId !== "ev1" && x.resendId !== "ev1"));

    for (const [tipo, anticipo] of [["promemoria_12h", 12 * ORA], ["promemoria_3h", 3 * ORA], ["promemoria_15m", 15 * MIN]] as const) {
      await giro(a, r, ENV_REALE, INIZIO - anticipo + 10_000);
      uguale(`${tipo}: accettato`, una(a, tipo).stato, "accettata");
    }
    uguale("quattro promemoria, quattro email, quattro chiavi diverse", new Set(r.invii.map((x) => x.chiave)).size, 4);
    uguale("oggetti delle quattro email", r.invii.map((x) => x.oggetto), ["Ti ricordiamo la demo di OMNIA AI prevista per domani", "Mancano 12 ore alla tua demo di OMNIA AI", "Tra 3 ore la tua demo di OMNIA AI", "La tua demo di OMNIA AI inizierà tra 15 minuti"]);
    for (let t = INIZIO - 2 * ORA; t < INIZIO + ORA; t += 7 * MIN) await giro(a, r, ENV_REALE, t);
    uguale("molti altri giri (riavvii, cron doppi): sempre quattro email", r.invii.length, 4);

    // rimbalzo e soppressione
    const c3 = una(a, "promemoria_3h");
    await webhook(a, eventoResend(c3, "email.delivered", INIZIO - 3 * ORA + MIN));
    await webhook(a, eventoResend(c3, "email.bounced", INIZIO - 3 * ORA + 2 * MIN));
    uguale("rimbalzo dopo la consegna: «non recapitata»", una(a, "promemoria_3h").stato, "non_recapitata");
    await webhook(a, eventoResend(una(a, "promemoria_3h"), "email.delivered", INIZIO - 3 * ORA + 3 * MIN));
    uguale("consegna dopo il rimbalzo: lo stato non torna indietro", una(a, "promemoria_3h").stato, "non_recapitata");
    const c12 = una(a, "promemoria_12h");
    await webhook(a, eventoResend(c12, "email.delivered", INIZIO - 12 * ORA + MIN));
    await webhook(a, eventoResend(c12, "email.complained", INIZIO - 12 * ORA + 5 * MIN));
    atteso("segnalazione come indesiderata: solo anomalia, stato invariato", una(a, "promemoria_12h").stato === "consegnata" && (una(a, "promemoria_12h").ultimoErrore ?? "").includes("indesiderata"));
    uguale("effetto «failed» dopo la consegna: ignorato", effettoEventoResend("consegnata", "email.failed"), null);
    uguale("nessuna violazione delle regole del database", a.violazioni, []);
    archivioPdf = a;

    // sola lettura su Google
    const google = r.richieste.filter((x) => x.url.includes("googleapis.com") && !x.url.startsWith("https://oauth2.googleapis.com/token"));
    atteso("Google Calendar: SOLO richieste GET (nessuna creazione, modifica, cancellazione)", google.length > 0 && google.every((x) => x.metodo === "GET"));
  }

  // ── 6. Riprogrammazione, verifica prima dell'invio, annullamento ─────────────────────────────────────────────────────
  console.log("--- 6. Riprogrammazione e annullamento ---");
  {
    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set("ev2", evento("ev2", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(a, r, ENV_REALE, T0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    const NUOVO = INIZIO + 48 * ORA;
    const tCambio = INIZIO - 20 * ORA;
    r.eventi.set("ev2", evento("ev2", { inizio: NUOVO, creato: T0 - MIN, aggiornato: tCambio }));
    await giro(a, r, ENV_REALE, tCambio + MIN);
    const ap = a.dati.appuntamenti[0];
    uguale("riprogrammazione: nuova versione dell'appuntamento", [ap.versione, ap.inizio], [2, new Date(NUOVO).toISOString()]);
    uguale("versione 1: il 24 ore inviato resta nel registro, gli altri annullati", comDi(a, "promemoria_24h", 1).map((c) => c.stato).concat(comDi(a, "promemoria_12h", 1).map((c) => c.stato)), ["accettata", "annullata"]);
    uguale("versione 2: quattro nuovi promemoria programmati", [1, 2, 3, 4].map((i) => a.dati.comunicazioni.filter((c) => c.versione === 2 && c.sistema === "resend")[i - 1]?.stato), ["programmata", "programmata", "programmata", "programmata"]);
    uguale("la conferma 01 non si duplica a ogni modifica", comDi(a, "conferma_google").length, 1);
    await giro(a, r, ENV_REALE, NUOVO - 24 * ORA + 10_000);
    uguale("nuovo 24 ore inviato per il nuovo orario", una(a, "promemoria_24h", 2).stato, "accettata");
    atteso("il nuovo 24 ore riporta il nuovo giorno", (una(a, "promemoria_24h", 2).testo ?? "").includes("16 gennaio 2027"));
    uguale("vista delle cinque comunicazioni sulla versione corrente", cinqueComunicazioni(ap, a.dati.comunicazioni).map((x) => x.corrente?.versione), [1, 2, 2, 2, 2]);

    // cambiamento non ancora visto dalla sincronizzazione: lo coglie la verifica subito prima dell'invio
    const PIU_TARDI = NUOVO + ORA;
    r.invisibiliAllaLista.add("ev2");
    r.eventi.set("ev2", evento("ev2", { inizio: PIU_TARDI, creato: T0 - MIN, aggiornato: NUOVO - 13 * ORA }));
    const prima = r.invii.length;
    await giro(a, r, ENV_REALE, NUOVO - 12 * ORA + 10_000);
    uguale("verifica prima dell'invio: orario cambiato → nessun promemoria con l'orario vecchio", r.invii.length, prima);
    uguale("…e nasce la versione 3", a.dati.appuntamenti[0].versione, 3);
    r.invisibiliAllaLista.clear();

    // annullamento
    r.eventi.set("ev2", { ...evento("ev2", { inizio: PIU_TARDI, creato: T0 - MIN, aggiornato: NUOVO - 11 * ORA }), status: "cancelled" });
    await giro(a, r, ENV_REALE, NUOVO - 11 * ORA + MIN);
    uguale("annullamento: appuntamento annullato", a.dati.appuntamenti[0].stato, "annullato");
    atteso("annullamento: nessun promemoria resta in attesa", a.dati.comunicazioni.every((c) => c.stato !== "programmata" && c.stato !== "sospesa"));
    const dopo = r.invii.length;
    for (let t = NUOVO - 11 * ORA; t < PIU_TARDI; t += 20 * MIN) await giro(a, r, ENV_REALE, t);
    uguale("dopo l'annullamento nessuna email", r.invii.length, dopo);

    // rifiuto dell'invito da parte del prospect
    const b = archivioFinto(IMP_REALI);
    const r2 = reteFinta();
    r2.eventi.set("ev3", evento("ev3", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(b, r2, ENV_REALE, T0);
    r2.eventi.set("ev3", evento("ev3", { inizio: INIZIO, creato: T0 - MIN, aggiornato: T0 + ORA, risposta: "declined" }));
    await giro(b, r2, ENV_REALE, T0 + ORA + MIN);
    uguale("il prospect rifiuta l'invito → prenotazione annullata", b.dati.appuntamenti[0].stato, "annullato");
    uguale("nessuna violazione delle regole del database", [...a.violazioni, ...b.violazioni], []);
  }

  // ── 7. Link Meet assente o cambiato ──────────────────────────────────────────────────────────────────────────────────
  console.log("--- 7. Link Meet ---");
  {
    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set("ev4", evento("ev4", { inizio: INIZIO, creato: T0 - MIN, meet: null }));
    await giro(a, r, ENV_REALE, T0);
    atteso("evento senza Meet: problema registrato sull'appuntamento", (a.dati.appuntamenti[0].problemaMeet ?? "").includes("non ha un link"));
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("link assente all'orario: promemoria sospeso", una(a, "promemoria_24h").stato, "sospesa");
    uguale("nessuna email senza link Meet", postResend(r).length, 0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 61 * MIN);
    uguale("oltre la finestra: «non inviata», con il motivo del blocco", [una(a, "promemoria_24h").stato, (una(a, "promemoria_24h").motivo ?? "").includes("Ultimo blocco")], ["non_inviata", true]);
    r.eventi.set("ev4", evento("ev4", { inizio: INIZIO, creato: T0 - MIN, aggiornato: INIZIO - 20 * ORA }));
    await giro(a, r, ENV_REALE, INIZIO - 20 * ORA + MIN);
    uguale("link aggiunto: nuova versione con il link", [a.dati.appuntamenti[0].versione, a.dati.appuntamenti[0].meetLink], [2, MEET]);
    await giro(a, r, ENV_REALE, INIZIO - 12 * ORA + MIN);
    atteso("il 12 ore della nuova versione parte con il link giusto", una(a, "promemoria_12h", 2).stato === "accettata" && r.invii[0]?.html.includes(`href="${MEET}"`));
    const NUOVO_MEET = "https://meet.google.com/xyz-abcd-efg";
    r.eventi.set("ev4", evento("ev4", { inizio: INIZIO, creato: T0 - MIN, aggiornato: INIZIO - 4 * ORA, meet: NUOVO_MEET }));
    await giro(a, r, ENV_REALE, INIZIO - 3 * ORA + MIN);
    atteso("link cambiato: il promemoria successivo usa il NUOVO link (mai rigenerato da OMNIA)", r.invii[r.invii.length - 1].html.includes(`href="${NUOVO_MEET}"`) && !r.invii[r.invii.length - 1].html.includes(MEET));
    const doppio = archivioFinto(IMP_REALI);
    const r2 = reteFinta();
    r2.eventi.set("ev5", { ...evento("ev5", { inizio: INIZIO, creato: T0 - MIN }), hangoutLink: "https://meet.google.com/aaa-bbbb-ccc" });
    await giro(doppio, r2, ENV_REALE, T0);
    atteso("link diversi nello stesso evento: non verificabile, nessun link scelto a caso", doppio.dati.appuntamenti[0].meetLink === null && (doppio.dati.appuntamenti[0].problemaMeet ?? "").includes("diversi"));
  }

  // ── 8. Guasti: calendario, Resend, risposta persa, crash, ritardi del cron ──────────────────────────────────────────
  console.log("--- 8. Guasti e riconciliazione ---");
  const preparato = async (nome: string) => {
    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set(nome, evento(nome, { inizio: INIZIO, creato: T0 - MIN }));
    await giro(a, r, ENV_REALE, T0);
    return { a, r };
  };
  {
    const { a, r } = await preparato("g1");
    r.calendarioGiu = true;
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("calendario non disponibile: promemoria sospeso (non si manda un dato forse superato)", una(a, "promemoria_24h").stato, "sospesa");
    uguale("…nessuna email", postResend(r).length, 0);
    r.calendarioGiu = false;
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10 * MIN);
    uguale("calendario tornato entro la finestra: inviato", una(a, "promemoria_24h").stato, "accettata");
  }
  {
    const { a, r } = await preparato("g2");
    r.resend = "giu_5xx";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("Resend 5xx: esito incerto", una(a, "promemoria_24h").stato, "incerta");
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 2 * MIN);
    r.resend = "ok";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 4 * MIN);
    const c = una(a, "promemoria_24h");
    uguale("nuovo tentativo riuscito: accettata", c.stato, "accettata");
    const chiavi = new Set(postResend(r).map((x) => x.intestazioni["idempotency-key"]));
    const corpi = new Set(postResend(r).map((x) => x.corpo));
    atteso("tutti i tentativi con la STESSA chiave e lo STESSO contenuto", chiavi.size === 1 && corpi.size === 1 && postResend(r).length === 3, `${postResend(r).length} richieste`);
    uguale("una sola email reale", r.invii.length, 1);
    uguale("tentativi contati", c.tentativi, 3);
  }
  {
    const { a, r } = await preparato("g3");
    r.resend = "accetta_poi_perde_risposta";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("risposta persa (Resend aveva accettato): esito incerto, mai «inviata»", [una(a, "promemoria_24h").stato, una(a, "promemoria_24h").resendId], ["incerta", null]);
    r.resend = "ok";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 3 * MIN);
    uguale("nuovo tentativo con la stessa chiave: Resend restituisce lo stesso ID, nessun doppione", [una(a, "promemoria_24h").stato, r.invii.length, una(a, "promemoria_24h").resendId === r.invii[0].id], ["accettata", 1, true]);
  }
  {
    const { a, r } = await preparato("g4");
    r.resend = "accetta_poi_perde_risposta";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    const inc = una(a, "promemoria_24h");
    uguale("webhook prima della risposta: l'evento firmato con la nostra etichetta adotta l'ID", await webhook(a, { ...eventoResend(inc, "email.sent", INIZIO - 24 * ORA + 20_000), data: { email_id: r.invii[0].id, tags: { categoria: "demo_promemoria", comunicazione: inc.id, ambiente: "production" } } }), "registrato");
    uguale("…stato «inviata» con l'ID del provider", [una(a, "promemoria_24h").stato, una(a, "promemoria_24h").resendId], ["inviata", r.invii[0].id]);
    r.resend = "ok";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 4 * MIN);
    uguale("…e la riconciliazione non lo ritenta", postResend(r).length, 1);
  }
  {
    const { a, r } = await preparato("g5");
    r.resend = "429";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("429: resta riservata (in invio) per un nuovo tentativo", una(a, "promemoria_24h").stato, "in_invio");
    r.resend = "ok";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 7 * MIN);
    uguale("…ripresa dopo 5 minuti con la stessa chiave: accettata", [una(a, "promemoria_24h").stato, r.invii.length], ["accettata", 1]);
  }
  {
    const { a, r } = await preparato("g6");
    r.resend = "rifiuta_422";
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    for (let t = INIZIO - 24 * ORA + 2 * MIN; t < INIZIO - 23 * ORA; t += 5 * MIN) await giro(a, r, ENV_REALE, t);
    uguale("422: rifiutata, nessun nuovo tentativo", [una(a, "promemoria_24h").stato, postResend(r).length], ["rifiutata", 1]);
  }
  {
    const { a, r } = await preparato("g7");
    // crash subito dopo la riserva (prima della chiamata a Resend)
    const originale = a.registraEvento.bind(a);
    let crash = true;
    a.registraEvento = async (e) => {
      if (crash && e.tipo === "riservata") {
        crash = false;
        throw new Error("crash simulato");
      }
      return originale(e);
    };
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("crash dopo la riserva: resta «in invio», nessuna email", [una(a, "promemoria_24h").stato, postResend(r).length], ["in_invio", 0]);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 3 * MIN);
    uguale("prima dei 5 minuti non si ritenta", postResend(r).length, 0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 7 * MIN);
    uguale("dopo il riavvio: ripresa con la stessa chiave, una email", [una(a, "promemoria_24h").stato, r.invii.length], ["accettata", 1]);
  }
  {
    const { a, r } = await preparato("g8");
    r.resend = "rete";
    await giro(a, r, ENV_REALE, INIZIO - 15 * MIN + 10_000 - 15 * MIN + 15 * MIN); // 15 minuti: finestra di 5 minuti
    await giro(a, r, ENV_REALE, INIZIO - 9 * MIN);
    const c = una(a, "promemoria_15m");
    uguale("esito incerto oltre la finestra: resta incerto, nessun invio «al buio»", c.stato, "incerta");
  }
  {
    const { a, r } = await preparato("g9");
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 61 * MIN);
    uguale("cron saltato per tutta la finestra: «non inviata», nessun invio tardivo", [una(a, "promemoria_24h").stato, postResend(r).length], ["non_inviata", 0]);
  }
  {
    const { a, r } = await preparato("g10");
    await Promise.all([giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000), giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000)]);
    uguale("due giri contemporanei (stessa chiamata del cron ripetuta): una sola email", r.invii.length, 1);
    const b = await preparato("g11");
    await Promise.all([giro(b.a, b.r, ENV_REALE, INIZIO - 24 * ORA + 10_000), giro(b.a, b.r, ENV_REALE, INIZIO - 24 * ORA + 5 * MIN + 10_000)]);
    uguale("due giri sovrapposti oltre il blocco: una sola email (riserva condizionata + idempotenza)", b.r.invii.length, 1);
    uguale("nessuna violazione delle regole del database", [...a.violazioni, ...b.a.violazioni], []);
  }
  {
    // gara persa: un altro processo riserva la comunicazione un istante prima di noi → questo giro non trasmette nulla
    const { a, r } = await preparato("g12");
    const originale = a.aggiornaComunicazioneSe.bind(a);
    let gara = true;
    a.aggiornaComunicazioneSe = async (id, stati, patch) => {
      if (gara && patch.stato === "in_invio") {
        gara = false;
        await originale(id, stati, patch); // l'altro processo vince la riserva
      }
      return originale(id, stati, patch);
    };
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("riserva persa contro un altro processo: nessuna trasmissione da questo giro", postResend(r).length, 0);
    uguale("…la comunicazione resta all'altro processo («in invio»)", una(a, "promemoria_24h").stato, "in_invio");
  }
  {
    const a0 = { id: "x", versione: 1, inizio: new Date(INIZIO).toISOString(), meetLink: MEET, destinatarioEmail: PROSPECT } as unknown as Parameters<typeof verificaPrimaDellInvio>[1];
    const c0 = { versione: 1, finestraFino: new Date(INIZIO).toISOString() } as unknown as Comunicazione;
    uguale("verifica prima dell'invio senza dati del calendario: sospende", verificaPrimaDellInvio(c0, a0, null, INIZIO - ORA).esito, "sospendi");
  }

  // ── 9. Indirizzi autorizzati, arresto di emergenza, locale, storico ──────────────────────────────────────────────────
  console.log("--- 9. Sicurezza degli invii ---");
  {
    const a = archivioFinto({ ...IMP_REALI, soloDestinatariAutorizzati: true });
    const r = reteFinta();
    r.eventi.set("p1", evento("p1", { inizio: INIZIO, creato: T0 - MIN }));
    r.eventi.set("p2", evento("p2", { inizio: INIZIO + ORA, creato: T0 - MIN, email: COLLAUDO, nome: "Collaudo" }));
    await giro(a, r, ENV_REALE, T0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    await giro(a, r, ENV_REALE, INIZIO + ORA - 24 * ORA + 10_000);
    uguale("«solo autorizzati»: nessuna email al prospect, email all'indirizzo di collaudo", r.invii.map((x) => x.a), [COLLAUDO]);
    atteso("prenotazione dell'indirizzo di collaudo marcata come PROVA (separata dai dati reali)", a.dati.appuntamenti.find((x) => x.eventId === "p2")?.prova === true && a.dati.appuntamenti.find((x) => x.eventId === "p1")?.prova === false);
  }
  {
    const a = archivioFinto({ ...IMP_REALI, arrestoEmergenza: true });
    const r = reteFinta();
    r.eventi.set("e1", evento("e1", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(a, r, ENV_REALE, T0);
    await giro(a, r, ENV_REALE, INIZIO - 24 * ORA + 10_000);
    uguale("arresto di emergenza: nessuna email", [postResend(r).length, una(a, "promemoria_24h").stato], [0, "sospesa"]);
    const prova = await inviaProvaModello({ archivio: a, env: ENV_REALE, adessoMs: T0, fetchFn: r.fetch }, "promemoria_24h", COLLAUDO, "00000000-0000-4000-8000-000000000001");
    uguale("arresto di emergenza: nemmeno l'invio di prova", prova.esito, "rifiutata");
  }
  {
    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set("l1", evento("l1", { inizio: INIZIO, creato: T0 - MIN }));
    const locale = { ...ENV_REALE, VERCEL_ENV: "" };
    await giro(a, r, locale, T0);
    await giro(a, r, locale, INIZIO - 24 * ORA + 10_000);
    uguale("in locale con la chiave vera e tutto acceso: solo simulazione", [postResend(r).length, una(a, "promemoria_24h").stato], [0, "simulata"]);
    const prova = await inviaProvaModello({ archivio: a, env: locale, adessoMs: T0, fetchFn: r.fetch }, "promemoria_3h", COLLAUDO, "00000000-0000-4000-8000-000000000002");
    uguale("invio di prova in locale: simulato", prova.esito, "simulata");
    const rifiutata = await inviaProvaModello({ archivio: a, env: ENV_REALE, adessoMs: T0, fetchFn: r.fetch }, "promemoria_3h", PROSPECT, "00000000-0000-4000-8000-000000000003");
    uguale("invio di prova a un indirizzo non autorizzato: rifiutato", rifiutata.esito, "rifiutata");
    const reale = await inviaProvaModello({ archivio: a, env: ENV_REALE, adessoMs: T0, fetchFn: r.fetch }, "promemoria_3h", COLLAUDO, "00000000-0000-4000-8000-000000000004");
    atteso("invio di prova reale: solo all'indirizzo autorizzato, «[PROVA]» nell'oggetto, registrato come prova", reale.esito === "accettata" && r.invii.length === 1 && r.invii[0].a === COLLAUDO && r.invii[0].oggetto.startsWith("[PROVA]") && a.dati.comunicazioni.find((c) => c.id === "00000000-0000-4000-8000-000000000004")?.prova === true);
  }
  {
    const a = archivioFinto({ moduloAttivo: true });
    const r = reteFinta();
    r.eventi.set("s1", evento("s1", { inizio: T0 - 5 * 24 * ORA, creato: T0 - 9 * 24 * ORA }));
    await giro(a, r, ENV_REALE, T0);
    const ap = a.dati.appuntamenti[0];
    uguale("dato storico importato come tale", ap.origine, "storico");
    atteso("storico: nessun promemoria, nessuna simulazione, nessuna evidenza inventata", a.dati.comunicazioni.filter((c) => c.sistema === "resend").every((c) => c.stato === "non_applicabile" && !c.simulata && c.livelloEvidenza === "nessuna" && c.inviataIl === null) && postResend(r).length === 0);
    uguale("storico: la conferma 01 resta «senza evidenza»", statoDichiarato(una(a, "conferma_google")), TESTO_CONFERMA_SENZA_EVIDENZA);
  }
  {
    const spento = archivioFinto(IMP_REALI);
    const r = reteFinta();
    const esito = await giro(spento, r, { ...ENV_REALE, DEMO_PROMEMORIA_ATTIVO: "0" }, T0);
    uguale("interruttore del deploy spento: il giro non legge nulla", [esito.eseguito, r.richieste.length], [false, 0]);
  }

  // ── 10. Webhook: firma e filtri ──────────────────────────────────────────────────────────────────────────────────────
  console.log("--- 10. Webhook ---");
  {
    const corpo = JSON.stringify({ type: "email.sent" });
    const ts = Math.floor(Date.now() / 1000);
    atteso("firma valida accettata", verificaFirma(corpo, { id: "msg_1", timestamp: String(ts), firma: firma(corpo, "msg_1", ts) }, SEGRETO, ts));
    atteso("firma di un altro segreto rifiutata", !verificaFirma(corpo, { id: "msg_1", timestamp: String(ts), firma: firma(corpo, "msg_1", ts, `whsec_${Buffer.from("altro-segreto-0000000000000000").toString("base64")}`) }, SEGRETO, ts));
    atteso("corpo alterato rifiutato", !verificaFirma(`${corpo} `, { id: "msg_1", timestamp: String(ts), firma: firma(corpo, "msg_1", ts) }, SEGRETO, ts));
    atteso("firma vecchia (oltre 5 minuti) rifiutata", !verificaFirma(corpo, { id: "msg_1", timestamp: String(ts - 400), firma: firma(corpo, "msg_1", ts - 400) }, SEGRETO, ts));
    atteso("senza segreto configurato: sempre rifiutato", !verificaFirma(corpo, { id: "msg_1", timestamp: String(ts), firma: firma(corpo, "msg_1", ts) }, undefined, ts));
    const a = archivioFinto(IMP_REALI);
    uguale("evento non email: ignorato", await webhook(a, { type: "contact.created" }), "ignorato");
    uguale("email di un altro sistema (newsletter): ignorata, nulla salvato", [await webhook(a, { type: "email.sent", created_at: new Date().toISOString(), data: { email_id: "re_x", tags: { categoria: "newsletter" } } }), a.dati.eventi.length], ["ignorato", 0]);
    uguale("email del modulo da un altro ambiente (anteprima): ignorata", await webhook(a, { type: "email.sent", created_at: new Date().toISOString(), data: { email_id: "re_y", tags: { categoria: "demo_promemoria", comunicazione: "00000000-0000-4000-8000-000000000009", ambiente: "preview" } } }), "ignorato");
    uguale("email del modulo non ancora visibile e recente: Resend riprova", await webhook(a, { type: "email.sent", created_at: new Date().toISOString(), data: { email_id: "re_z", tags: { categoria: "demo_promemoria", comunicazione: "00000000-0000-4000-8000-000000000009", ambiente: "production" } } }), "da_ripetere");
    const route = leggi("src/app/api/webhooks/resend-demo/route.ts");
    atteso("route del webhook: segreto proprio, 401 senza firma valida prima di leggere il database", /RESEND_DEMO_WEBHOOK_SECRET/.test(route) && route.indexOf("status: 401") < route.indexOf("createAdminClient()"));
  }

  // ── 11. Prova della conferma Google (audit Workspace) ────────────────────────────────────────────────────────────────
  console.log("--- 11. Conferma Google ---");
  {
    const env = { ...ENV_REALE, DEMO_PROMEMORIA_GOOGLE_REPORTS: "1", GOOGLE_REPORTS_REFRESH_TOKEN: "refresh-admin-finto" };
    const a = archivioFinto(IMP_REALI);
    const r = reteFinta();
    r.eventi.set("gc", evento("gc", { inizio: INIZIO, creato: T0 - MIN }));
    const notifica = (id: string, destinatario: string, tipo: string, quandoMs: number) => ({
      id: { time: new Date(quandoMs).toISOString(), uniqueQualifier: id },
      events: [{ name: "notification_triggered", parameters: [{ name: "event_id", value: "gc" }, { name: "recipient_email", value: destinatario }, { name: "notification_type", value: tipo }, { name: "notification_method", value: "email" }, { name: "notification_message_id", value: `nm-${id}` }] }],
    });
    r.attivitaReports = [notifica("u1", "altro@esempio.it", "new_event", T0), notifica("u2", PROSPECT, "event_reminder", T0)];
    await giro(a, r, env, T0);
    uguale("notifiche diverse dalla conferma al prospect: registrate ma NON attestazioni", [una(a, "conferma_google").livelloEvidenza, a.dati.eventi.filter((e) => e.fonte === "google_reports").map((e) => e.tipo).sort()], ["nessuna", ["audit_altra_notifica", "audit_altra_notifica"]]);
    r.attivitaReports = [...r.attivitaReports, notifica("u3", PROSPECT, "new_event", T0 - 30_000)];
    await giro(a, r, env, T0 + 31 * MIN);
    const c = una(a, "conferma_google");
    uguale("notifica «new_event» via email al prospect: prova dal registro di audit", c.livelloEvidenza, "audit_google");
    atteso("stato dichiarato con la fonte (audit), stato tecnico invariato", c.stato === "gestita_da_google" && statoDichiarato(c).includes("log di audit"));
    atteso("l'ID dell'evento Google non diventa un Message-ID", c.messageId === null && c.resendId === null);
    await giro(a, r, env, T0 + 62 * MIN);
    uguale("notifiche già registrate non si duplicano", a.dati.eventi.filter((e) => e.fonte === "google_reports").length, 3);
    atteso("Reports API: solo richieste GET", r.richieste.filter((x) => x.url.includes("admin.googleapis.com")).every((x) => x.metodo === "GET"));
  }

  // ── 12. Esportazioni ─────────────────────────────────────────────────────────────────────────────────────────────────
  console.log("--- 12. Esportazioni PDF e CSV ---");
  {
    uguale("CSV: formula neutralizzata", cellaCsv("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
    uguale("CSV: «+», «-», «@» neutralizzati", ["+1", "-1", "@a"].map(cellaCsv), ["'+1", "'-1", "'@a"]);
    const a = archivioPdf!;
    const ap = a.dati.appuntamenti[0];
    const righe = a.dati.comunicazioni.map((c) => rigaCsv(ap, c));
    const csv = csvDa(righe);
    atteso("CSV: BOM, separatore «;», intestazione", csv.startsWith("﻿Appuntamento;Inizio demo (ora italiana);"));
    atteso("CSV: la conferma 01 senza prova è dichiarata come tale", csv.includes(TESTO_CONFERMA_SENZA_EVIDENZA));
    atteso("CSV: ID Resend e Message-ID presenti", csv.includes(una(a, "promemoria_24h").resendId!) && csv.includes("<abc@resend.example>"));
    const pdf = await creaPdfRegistro({
      ambito: "prova automatica",
      generatoIl: new Date(T0),
      operatore: "verifica@omnia.test",
      blocchi: [{ appuntamento: ap, comunicazioni: a.dati.comunicazioni, eventi: a.dati.eventi.filter((e) => e.appuntamentoId === ap.id), evidenze: [] }],
      prove: [],
    });
    const letto = await PDFDocument.load(pdf);
    atteso("PDF valido con il titolo «Registro comunicazioni – Demo OMNIA AI»", Buffer.from(pdf.slice(0, 5)).toString() === "%PDF-" && letto.getTitle() === "Registro comunicazioni – Demo OMNIA AI" && letto.getPageCount() >= 1);
  }

  // ── 13. Controlli statici: sola lettura su Google, nessuna modifica alla prenotazione esistente, sicurezza ───────────
  console.log("--- 13. Controlli statici ---");
  {
    const calendario = leggi("src/lib/demo-promemoria/calendario.ts");
    atteso("calendario.ts: solo metodo GET, nessuna scrittura", /method: "GET"/.test(calendario) && !/method: "(POST|PUT|PATCH|DELETE)"/.test(calendario) && !/quickAdd|\/watch|\/move|\/import/.test(calendario));
    const moduli = fs.readdirSync(path.join(RADICE, "src/lib/demo-promemoria")).map((f) => leggi(`src/lib/demo-promemoria/${f}`)).join("\n");
    atteso("nessuna chiamata di scrittura verso Google nel modulo", !/googleapis\.com[^"'`]*["'`][^;]*method: "(POST|PUT|PATCH|DELETE)"/.test(moduli) && !/calendar\.events\.(insert|update|patch|delete)/.test(moduli));
    atteso("nessuna rigenerazione dei link Meet (createRequest mai inviato)", !/conferenceDataVersion|createRequest: \{/.test(moduli));
    atteso("nessuna iscrizione dei prospect a newsletter o marketing", !/newsletter_iscritti|audiences|contacts/.test(moduli));
    const migrazione = leggi("supabase/migrations/0155_demo_promemoria.sql");
    atteso("migrazione: RLS su tutte le tabelle e nessun permesso a anon/authenticated", (migrazione.match(/enable row level security/g) ?? []).length === 8 && !/grant [^;]* to (anon|authenticated)/i.test(migrazione));
    atteso("migrazione: bucket delle evidenze privato", /'demo-evidenze', 'demo-evidenze', false/.test(migrazione));
    // Su Supabase i privilegi predefiniti danno tutto anche a service_role: senza la revoca, delete e truncate scavalcherebbero i
    // registri solo-aggiunte. Il server non cancella mai: le cancellazioni passano solo dalla conservazione (security definer).
    const concessi = [...migrazione.matchAll(/grant ([^;]*?) on (?:sequence )?[^;]* to service_role/gi)].map((m) => m[1].toLowerCase()).join(",");
    atteso("migrazione: tutto revocato anche a service_role prima delle concessioni", /from public, anon, authenticated, service_role;\s*revoke all on sequence/.test(migrazione));
    atteso("migrazione: a service_role mai delete, truncate o all", concessi.length > 0 && !/delete|truncate|\ball\b|trigger|references/.test(concessi));
    atteso("migrazione: la conservazione elimina anche i file delle evidenze degli invii di prova", /c\.appuntamento_id is null and c\.creata_il < v_limite\);/.test(migrazione));
    const cron = leggi("src/app/api/cron/gestione-demo/route.ts");
    atteso("cron protetto da CRON_SECRET", /cronAutorizzato\(request\.headers\.get\("authorization"\), process\.env\.CRON_SECRET\)/.test(cron));
    const vercel = JSON.parse(leggi("vercel.json")) as { crons: { path: string; schedule: string }[] };
    atteso("cron ogni minuto dichiarato in vercel.json", vercel.crons.some((c) => c.path === "/api/cron/gestione-demo" && c.schedule === "* * * * *"));
    atteso("il cron del tracciamento esistente non cambia", vercel.crons.some((c) => c.path === "/api/cron/omnia-ai-demo-sync" && c.schedule === "*/10 * * * *"));
    // file della prenotazione esistente: identici a origin/master (pagina pubblica, link, pulsanti, tracciamento)
    const intatti = ["src/lib/omnia-ai-demo-link.ts", "src/lib/demo-calendario-sync.ts", "src/lib/demo-calendario-calcoli.ts", "src/app/api/cron/omnia-ai-demo-sync/route.ts", "src/lib/newsletter/webhook.ts", "src/app/site-omnia-ai/api/webhooks/resend/route.ts"];
    atteso("i file protetti esistono (il confronto non passa a vuoto)", intatti.every((f) => fs.existsSync(path.join(RADICE, f))));
    let base = "";
    try {
      base = execSync("git merge-base HEAD origin/master", { cwd: RADICE, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
      base = "";
    }
    if (base) {
      const cambiati = execSync(`git diff --name-only ${base} -- ${intatti.join(" ")}`, { cwd: RADICE }).toString().trim();
      uguale("prenotazione esistente, link, tracciamento e webhook newsletter: nessuna modifica", cambiati, "");
      const toccati = execSync(`git diff --name-only ${base}`, { cwd: RADICE }).toString().split("\n").filter(Boolean);
      // AUT-3 (SEO visual) ammessa per nome: `FiguraSeo` di pagina-registro.tsx e due righe di omnia-ai.css, vincolate riga per riga da
      // verifica-seo-aut3 (perimetro); nessun pulsante né pagina di prenotazione
      // 22/12: il tema natalizio della dashboard (area riservata, nessun pulsante né pagina di prenotazione) è ammesso per nome
      const pubblici = toccati.filter((f) => (f.startsWith("src/app/site-omnia-ai/") || f.startsWith("src/app/(ecommerce)/") || f.startsWith("src/components/")) && !dellAut3(f) && !delTemaNatalizio(f, RADICE) && !degliAllegatiChat(f, RADICE));
      uguale("nessun file dei siti pubblici modificato (pulsanti e pagine di prenotazione)", pubblici, []);
    } else {
      atteso("confronto con origin/master non disponibile (git): controllo saltato", true);
    }
    // il perimetro che le batterie SEO e Radar ammettono per nome non copre nulla della prenotazione esistente né del sito pubblico
    const estranei = ["src/lib/omnia-ai-demo-link.ts", "src/lib/demo-calendario-sync.ts", "src/app/site-omnia-ai/page.tsx", "src/components/omnia-ai/header.tsx", "supabase/migrations/0156_altro.sql", "scripts/verifica-radar-b4-db.ts", ".env.local"];
    uguale("perimetro ammesso dalle altre batterie: nessun file estraneo", estranei.filter((f) => PERIMETRO_GESTIONE_DEMO.test(f)), []);
    const link = leggi("src/lib/omnia-ai-demo-link.ts");
    atteso("URL di prenotazione invariato", link.includes("https://calendar.app.google/uCs53hNYmtynF9R59"));
  }

  console.log(fallimenti.length === 0 ? "\nGestione Demo: tutte le verifiche superate." : `\nGestione Demo: ${fallimenti.length} verifiche FALLITE.`);
  if (fallimenti.length > 0) process.exit(1);
}

principale().catch((e) => {
  console.error("Gestione Demo: verifica interrotta da un errore", e);
  process.exit(1);
});
