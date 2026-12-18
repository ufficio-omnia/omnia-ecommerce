// Gestione Demo — il codice VERO dell'archivio (archivioSupabase) contro lo schema VERO della 0155 (scripts/gestione-demo-db-finto.ts):
// motore, webhook e operazioni della console scrivono e leggono come in produzione, con le regole del database (colonne, campi
// obbligatori, valori ammessi, unicità, trigger) e con le date nel formato in cui le restituisce il database.
// Nato il 17/12/2026: al primo giro in produzione 5 demo su 5 non si salvavano (calendar_id perso nella traduzione verso le colonne)
// e, una volta salvate, il confronto tra «…+00:00» del database e «….000Z» del codice avrebbe creato una versione nuova a ogni giro.
// Nessuna rete, nessun database: tutto resta in questo processo.
import { archivioSupabase, appuntamentoVersoRiga, daRiga, normalizzaIstante, type ArchivioPromemoria } from "../src/lib/demo-promemoria/archivio";
import { type EventoCalendarioCompleto } from "../src/lib/demo-promemoria/calcoli";
import { descriviErrore, eseguiGiro, inviaProvaModello } from "../src/lib/demo-promemoria/motore";
import { componiPromemoria, datiEsempio } from "../src/lib/demo-promemoria/template";
import { gestisciEventoWebhook } from "../src/lib/demo-promemoria/webhook";
import type { Comunicazione } from "../src/lib/demo-promemoria/tipi";
import { controllaRegole, reteFinta, type ReteFinta } from "./gestione-demo-finto";
import { dbFinto, istanteComeDb, schema0155, type DbFinto } from "./gestione-demo-db-finto";

const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}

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

type OpzioniEvento = { inizio: number; creato: number; aggiornato?: number; email?: string; titolo?: string; stato?: string };
function evento(id: string, o: OpzioniEvento): EventoCalendarioCompleto {
  return {
    id,
    status: o.stato ?? "confirmed",
    summary: o.titolo ?? "Demo OMNIA AI",
    created: new Date(o.creato).toISOString(),
    updated: new Date(o.aggiornato ?? o.creato).toISOString(),
    start: { dateTime: new Date(o.inizio).toISOString() },
    end: { dateTime: new Date(o.inizio + 45 * MIN).toISOString() },
    organizer: { email: CAL, self: true },
    creator: { email: CAL, self: true },
    attendees: [
      { email: CAL, self: true, organizer: true, responseStatus: "accepted" },
      { email: o.email ?? PROSPECT, displayName: "Mario Rossi", responseStatus: "accepted" },
    ],
    hangoutLink: MEET,
    conferenceData: { entryPoints: [{ entryPointType: "video", uri: MEET }], conferenceSolution: { key: { type: "hangoutsMeet" } }, createRequest: { status: { statusCode: "success" } } },
  } as EventoCalendarioCompleto;
}

function ambiente(impostazioni: Record<string, unknown>): { db: DbFinto; a: ArchivioPromemoria; r: ReteFinta } {
  const db = dbFinto();
  db.regoleComunicazioni = (vecchia, nuova) => controllaRegole(daRiga<Comunicazione>(vecchia), daRiga<Comunicazione>(nuova));
  Object.assign(db.righe("demo_pm_impostazioni")[0], impostazioni);
  return { db, a: archivioSupabase(db.client), r: reteFinta() };
}
const giro = (x: { a: ArchivioPromemoria; r: ReteFinta }, env: Record<string, string>, ms: number) => eseguiGiro({ archivio: x.a, env, adessoMs: ms, fetchFn: x.r.fetch });
const com = (db: DbFinto, tipo: string, versione = 1) => db.righe("demo_pm_comunicazioni").filter((c) => c.tipo === tipo && c.versione === versione);

async function principale() {
  // ── 0. Lo strumento stesso: schema letto dalla migrazione e date come le restituisce il database ──────────────────────
  console.log("--- 0. Schema 0155 e formato delle date ---");
  {
    const s = schema0155();
    uguale("8 tabelle lette dalla migrazione", [...s.keys()].sort(), ["demo_pm_appuntamenti", "demo_pm_audit", "demo_pm_comunicazioni", "demo_pm_eventi", "demo_pm_evidenze", "demo_pm_impostazioni", "demo_pm_stato", "demo_pm_versioni"]);
    const ap = s.get("demo_pm_appuntamenti")!;
    atteso("calendar_id e calendar_event_id obbligatori, unici insieme", ap.colonne.get("calendar_id")!.obbligatoria && ap.colonne.get("calendar_event_id")!.obbligatoria && ap.unici.some((u) => u.join() === "calendar_id,calendar_event_id"));
    uguale("valori ammessi letti dal check (stato dell'appuntamento)", ap.colonne.get("stato")!.valori, ["confermato", "annullato"]);
    uguale("data come la restituisce il database", istanteComeDb("2027-01-14T09:00:00.000Z"), "2027-01-14T09:00:00+00:00");
    uguale("…con i millesimi senza zeri finali", istanteComeDb("2026-12-17T16:35:26.360Z"), "2026-12-17T16:35:26.36+00:00");
    uguale("lettura: «+00:00» del database → «Z» del codice", normalizzaIstante("2027-01-14T09:00:00+00:00"), "2027-01-14T09:00:00.000Z");
    uguale("lettura: microsecondi del database → millesimi", normalizzaIstante("2026-12-17T16:35:26.366123+00:00"), "2026-12-17T16:35:26.366Z");
    uguale("lettura: un testo che non è una data resta com'è", normalizzaIstante("Demo del 2027-01-14"), "Demo del 2027-01-14");
  }

  // ── 1. La traduzione dell'appuntamento verso le colonne ─────────────────────────────────────────────────────────────
  console.log("--- 1. Appuntamento → colonne ---");
  {
    const riga = appuntamentoVersoRiga({ calendarId: CAL, eventId: "ev1", stato: "confermato", versione: 1, inizio: "2027-01-14T09:00:00.000Z", meetLink: MEET, prova: false });
    uguale("calendar_id resta nella riga (era il guasto del 17/12/2026)", riga.calendar_id, CAL);
    uguale("eventId → calendar_event_id", [riga.calendar_event_id, "event_id" in riga, "calendarId" in riga], ["ev1", false, false]);
    const colonne = schema0155().get("demo_pm_appuntamenti")!.colonne;
    const ignote = Object.keys(riga).filter((k) => !colonne.has(k));
    uguale("nessuna chiave che non sia una colonna vera", ignote, []);
    uguale("codice dell'errore senza dati delle persone", descriviErrore(new Error("inserimento appuntamento: 23502")), "inserimento appuntamento: 23502");
    uguale("…anche con i codici di PostgREST", descriviErrore(new Error("inserimento comunicazioni: PGRST204")), "inserimento comunicazioni: PGRST204");
    uguale("dati di esempio (anteprima e invio di prova): 60 minuti, come le demo vere", datiEsempio("promemoria_24h", Date.parse("2027-01-11T09:00:00Z")).durataMinuti, 60);
    atteso("…scritti «1 ora» nell'email di esempio", componiPromemoria("promemoria_24h", datiEsempio("promemoria_24h", Date.parse("2027-01-11T09:00:00Z"))).testo.includes("1 ora"));
    uguale("un messaggio qualsiasi non passa (potrebbe contenere dati): resta il tipo", descriviErrore(new TypeError("mario.rossi@cliente-esempio.it non valido")), "TypeError");
  }

  // ── 2. Primo giro in DRY RUN come in produzione il 17/12 ─────────────────────────────────────────────────────────────
  console.log("--- 2. Acquisizione in DRY RUN ---");
  const T0 = Date.parse("2027-01-11T09:00:00Z");
  const INIZIO = Date.parse("2027-01-14T09:00:00Z");
  {
    const x = ambiente({ modulo_attivo: true });
    x.r.eventi.set("ev1", evento("ev1", { inizio: INIZIO, creato: T0 - MIN }));
    x.r.eventi.set("passato", evento("passato", { inizio: T0 - 2 * 24 * ORA, creato: T0 - 5 * 24 * ORA }));
    x.r.eventi.set("collaudo", evento("collaudo", { inizio: INIZIO + 2 * ORA, creato: T0 - MIN, email: COLLAUDO }));
    x.r.eventi.set("altro", evento("altro", { inizio: INIZIO, creato: T0 - MIN, titolo: "Riunione interna" }));
    x.r.eventi.set("cancellato", evento("cancellato", { inizio: INIZIO, creato: T0 - MIN, stato: "cancelled" }));
    const esito = await giro(x, ENV_BASE, T0);
    const sync = esito.eseguito ? esito.sync : null;
    uguale("sincronizzazione riuscita: 3 demo nuove, 2 eventi ignorati, 0 errori", sync && [sync.esito, sync.nuovi, sync.ignorati, sync.errori], ["ok", 3, 2, 0]);
    const ap = x.db.righe("demo_pm_appuntamenti");
    uguale("3 appuntamenti salvati con il calendario e l'evento", ap.map((r) => `${r.calendar_id}/${r.calendar_event_id}`).sort(), [`${CAL}/collaudo`, `${CAL}/ev1`, `${CAL}/passato`]);
    uguale("origine: storico per la demo passata", ap.filter((r) => r.origine === "storico").map((r) => r.calendar_event_id), ["passato"]);
    uguale("indirizzo autorizzato → appuntamento di prova", ap.filter((r) => r.prova).map((r) => r.calendar_event_id), ["collaudo"]);
    uguale("una versione per appuntamento", x.db.righe("demo_pm_versioni").length, 3);
    uguale("durata presa dal calendario (fine − inizio dell'evento), non da un valore fisso", x.db.righe("demo_pm_appuntamenti").map((r) => r.durata_minuti), [45, 45, 45]);
    uguale("01 di Google per le 3 demo; 02–05 programmati per le 2 demo future", ["conferma_google", "promemoria_24h", "promemoria_12h", "promemoria_3h", "promemoria_15m"].map((t) => x.db.righe("demo_pm_comunicazioni").filter((c) => c.tipo === t && (t === "conferma_google" || c.stato === "programmata")).length), [3, 2, 2, 2, 2]);
    const st = x.db.righe("demo_pm_stato")[0];
    atteso("stato: token salvato, nessun errore, sincronizzazione riuscita", st.sync_token !== null && st.ultimo_errore === null && st.ultima_sync_riuscita_il !== null, JSON.stringify(st));
    uguale("nessuna violazione delle regole del database", x.db.violazioni, []);

    const versioniPrima = x.db.righe("demo_pm_versioni").length;
    const righePrima = JSON.stringify(x.db.righe("demo_pm_appuntamenti").map((r) => [r.versione, r.inizio, r.fine, r.aggiornato_google_il]));
    for (let t = T0 + MIN; t <= T0 + 5 * MIN; t += MIN) await giro(x, ENV_BASE, t);
    uguale("giri successivi senza cambiamenti: nessuna versione nuova (date del database confrontate come istanti)", x.db.righe("demo_pm_versioni").length, versioniPrima);
    uguale("…e appuntamenti invariati", JSON.stringify(x.db.righe("demo_pm_appuntamenti").map((r) => [r.versione, r.inizio, r.fine, r.aggiornato_google_il])), righePrima);
    x.r.syncTokenScaduto = true;
    x.r.eventi.set("ev1", evento("ev1", { inizio: INIZIO, creato: T0 - MIN })); // rilettura completa dello stesso evento
    await giro(x, ENV_BASE, T0 + 6 * MIN);
    uguale("rilettura completa (token scaduto): ancora nessuna versione nuova", x.db.righe("demo_pm_versioni").length, versioniPrima);

    await giro(x, ENV_BASE, INIZIO - 24 * ORA + 30_000);
    const c24 = com(x.db, "promemoria_24h").find((c) => c.prova === false && x.db.righe("demo_pm_appuntamenti").find((a) => a.id === c.appuntamento_id)?.calendar_event_id === "ev1");
    uguale("DRY RUN: il 24 ore è «simulato», senza ID del provider", c24 && [c24.stato, c24.simulata, c24.resend_id], ["simulata", true, null]);
    uguale("DRY RUN: nessuna richiesta a Resend", x.r.richieste.filter((q) => q.metodo === "POST" && q.url.startsWith("https://api.resend.com")).length, 0);
    uguale("nessuna violazione dopo i giri", x.db.violazioni, []);
  }

  // ── 3. Invii reali, webhook, riprogrammazione e annullamento ─────────────────────────────────────────────────────────
  console.log("--- 3. Invii reali, webhook, riprogrammazione ---");
  {
    const x = ambiente({ modulo_attivo: true, dry_run: false, invii_attivi: true, identificazione_verificata: true, solo_destinatari_autorizzati: false });
    x.r.eventi.set("ev1", evento("ev1", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(x, ENV_REALE, T0);
    x.db.righe("demo_pm_appuntamenti")[0].destinatario_nome = null; // scheda salvata senza nome (prima della lettura dal titolo)
    await giro(x, ENV_REALE, INIZIO - 24 * ORA + 20_000);
    uguale("nome aggiornato nella scheda subito prima dell'invio", x.db.righe("demo_pm_appuntamenti")[0].destinatario_nome, "Mario Rossi");
    atteso("…e usato nel saluto dell'email", (x.r.invii[0]?.html ?? "").includes("Gentile Mario,"));
    let c = com(x.db, "promemoria_24h")[0];
    uguale("24 ore accettato da Resend, con il suo ID", [c.stato, String(c.resend_id).startsWith("re_")], ["accettata", true]);
    for (let t = INIZIO - 24 * ORA + MIN; t < INIZIO - 24 * ORA + 6 * MIN; t += MIN) await giro(x, ENV_REALE, t);
    uguale("giri ripetuti: una sola email", x.r.invii.length, 1);
    const cc = daRiga<Comunicazione>(c);
    const ev = (tipo: string, ms: number, extra: Record<string, unknown> = {}) => ({ type: tipo, created_at: new Date(ms).toISOString(), data: { email_id: cc.resendId ?? undefined, created_at: new Date(ms).toISOString(), tags: { categoria: "demo_promemoria", comunicazione: cc.id, tipo: cc.tipo, ambiente: "production" }, ...extra } });
    const tC = INIZIO - 24 * ORA + 40_000;
    uguale("webhook «delivered»", await gestisciEventoWebhook(x.a, "msg_1", ev("email.delivered", tC, { message_id: "<abc@resend.example>" }), "production", tC), "registrato");
    uguale("webhook «sent» arrivato dopo", await gestisciEventoWebhook(x.a, "msg_2", ev("email.sent", tC - 10_000), "production", tC), "registrato");
    uguale("stesso webhook ripetuto: già registrato", await gestisciEventoWebhook(x.a, "msg_1", ev("email.delivered", tC), "production", tC), "già registrato");
    c = com(x.db, "promemoria_24h")[0];
    uguale("consegnata, con Message-ID", [c.stato, c.message_id], ["consegnata", "<abc@resend.example>"]);
    for (const [tipo, anticipo] of [["promemoria_12h", 12 * ORA], ["promemoria_3h", 3 * ORA], ["promemoria_15m", 15 * MIN]] as const) {
      await giro(x, ENV_REALE, INIZIO - anticipo + 10_000);
      uguale(`${tipo}: accettato`, com(x.db, tipo)[0].stato, "accettata");
    }
    for (let t = INIZIO - 2 * ORA; t < INIZIO + ORA; t += 7 * MIN) await giro(x, ENV_REALE, t);
    uguale("quattro promemoria, quattro email", x.r.invii.length, 4);
    uguale("nessuna violazione (trigger delle comunicazioni compresi)", x.db.violazioni, []);

    // riprogrammazione e annullamento
    const y = ambiente({ modulo_attivo: true, dry_run: false, invii_attivi: true, identificazione_verificata: true, solo_destinatari_autorizzati: false });
    y.r.eventi.set("ev2", evento("ev2", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(y, ENV_REALE, T0);
    const NUOVO = INIZIO + 48 * ORA;
    y.r.eventi.set("ev2", evento("ev2", { inizio: NUOVO, creato: T0 - MIN, aggiornato: T0 + ORA }));
    await giro(y, ENV_REALE, T0 + ORA + MIN);
    const ap = y.db.righe("demo_pm_appuntamenti")[0];
    uguale("spostata: versione 2 con il nuovo orario", [ap.versione, normalizzaIstante(ap.inizio)], [2, new Date(NUOVO).toISOString()]);
    uguale("due versioni nel registro", y.db.righe("demo_pm_versioni").length, 2);
    uguale("promemoria della versione 1 annullati", com(y.db, "promemoria_24h", 1)[0].stato, "annullata");
    uguale("promemoria della versione 2 programmati", com(y.db, "promemoria_24h", 2)[0].stato, "programmata");
    for (let t = T0 + ORA + 2 * MIN; t < T0 + ORA + 6 * MIN; t += MIN) await giro(y, ENV_REALE, t);
    uguale("dopo lo spostamento, nessuna altra versione ai giri successivi", y.db.righe("demo_pm_versioni").length, 2);
    y.r.eventi.set("ev2", evento("ev2", { inizio: NUOVO, creato: T0 - MIN, aggiornato: T0 + 2 * ORA, stato: "cancelled" }));
    await giro(y, ENV_REALE, T0 + 2 * ORA + MIN);
    uguale("annullata su Google: appuntamento annullato", y.db.righe("demo_pm_appuntamenti")[0].stato, "annullato");
    uguale("…e nessun promemoria ancora programmato", y.db.righe("demo_pm_comunicazioni").filter((r) => r.stato === "programmata").length, 0);
    uguale("nessuna violazione", y.db.violazioni, []);
  }

  // ── 4. Operazioni della console e invio di prova ─────────────────────────────────────────────────────────────────────
  console.log("--- 4. Console, prove, evidenze, conservazione ---");
  {
    const x = ambiente({ modulo_attivo: true, dry_run: false, invii_attivi: true, identificazione_verificata: true });
    x.r.eventi.set("ev3", evento("ev3", { inizio: INIZIO, creato: T0 - MIN }));
    await giro(x, ENV_REALE, T0);
    const prova = await inviaProvaModello({ archivio: x.a, env: ENV_REALE, adessoMs: T0 + MIN, fetchFn: x.r.fetch }, "promemoria_24h", COLLAUDO, "11111111-2222-4333-8444-555555555555");
    uguale("invio di prova accettato", prova.esito, "accettata");
    const righeProva = x.db.righe("demo_pm_comunicazioni").filter((r) => r.appuntamento_id === null);
    atteso("comunicazione di prova salvata", righeProva.length === 1 && righeProva[0].prova === true);
    uguale("elenco delle prove dalla console", (await x.a.comunicazioniDiProva(5)).length, 1);
    await x.a.salvaImpostazioni({ dryRun: true, promemoriaPerPrenotazioniDal: "2027-01-01T09:00:00.000Z" }, "admin@omnia.test");
    const imp = await x.a.leggiImpostazioni();
    uguale("impostazioni salvate e rilette (data nel formato del codice)", [imp.dryRun, imp.promemoriaPerPrenotazioniDal, imp.aggiornateDa], [true, "2027-01-01T09:00:00.000Z", "admin@omnia.test"]);
    await x.a.registraAudit(null, "admin@omnia.test", "interruttori", { moduloAttivo: true });
    uguale("audit scritto e riletto", (await x.a.audit(5)).map((r) => r.azione), ["interruttori"]);
    const ap = (await x.a.elencoAppuntamenti({ testo: "mario", limite: 10 }))[0];
    uguale("ricerca per nome dalla console", ap?.eventId, "ev3");
    uguale("filtri per periodo, stato e prova", (await x.a.elencoAppuntamenti({ dal: new Date(INIZIO - ORA).toISOString(), al: new Date(INIZIO + ORA).toISOString(), stato: "confermato", prova: false })).length, 1);
    uguale("date dell'appuntamento nel formato del codice", ap?.inizio, new Date(INIZIO).toISOString());
    await x.a.aggiornaDatiCommerciali(ap!.id, { esitoCommerciale: "effettuata", noteInterne: "nota" }, "admin@omnia.test");
    uguale("esito commerciale salvato", (await x.a.appuntamentoPerId(ap!.id))?.esitoCommerciale, "effettuata");
    const c01 = (await x.a.comunicazioniDi([ap!.id])).find((c) => c.tipo === "conferma_google")!;
    const gia = (await x.a.comunicazioniDi([ap!.id])).find((c) => c.tipo === "promemoria_12h")!;
    const doppione = { appuntamentoId: gia.appuntamentoId, versione: gia.versione, tipo: gia.tipo, sistema: gia.sistema, destinatarioEmail: gia.destinatarioEmail, destinatarioNome: gia.destinatarioNome, programmataPer: gia.programmataPer, finestraFino: gia.finestraFino, stato: "programmata" as const, motivo: null, meetLink: gia.meetLink, prova: gia.prova };
    uguale("pianificazione ripetuta (due giri insieme): nessun doppione, nessun errore", [await x.a.inserisciComunicazioni([doppione]), (await x.a.comunicazioniDi([ap!.id])).filter((c) => c.tipo === "promemoria_12h").length], [0, 1]);
    await x.a.caricaFile(`evidenze/${c01.id}/prova.txt`, new TextEncoder().encode("ciao"), "text/plain");
    const evid = await x.a.inserisciEvidenza({ comunicazioneId: c01.id, tipo: "screenshot", descrizione: "Schermata della conferma", provenienza: "casella del titolare", identificativoMessaggio: null, percorsoFile: `evidenze/${c01.id}/prova.txt`, nomeFile: "prova.txt", mime: "text/plain", dimensione: 4, sha256: "a".repeat(64), caricataDaId: null, caricataDaEmail: "admin@omnia.test", manuale: true } as Parameters<ArchivioPromemoria["inserisciEvidenza"]>[0]);
    uguale("evidenza manuale salvata e riletta", [(await x.a.evidenzeDi([c01.id])).length, (await x.a.evidenzaPerId(evid.id))?.descrizione], [1, "Schermata della conferma"]);
    uguale("file dell'evidenza riletto", new TextDecoder().decode((await x.a.scaricaFile(`evidenze/${c01.id}/prova.txt`)) ?? new Uint8Array()), "ciao");
    atteso("eventi dell'appuntamento e recenti", (await x.a.eventiDiAppuntamento(ap!.id)).length > 0 && (await x.a.eventiRecenti(10)).length > 0);
    uguale("conservazione: funzione e argomenti come nella 0155", (await x.a.conservazione("admin@omnia.test", new Date(T0).toISOString())).appuntamenti, 0);
    uguale("nessuna violazione", x.db.violazioni, []);
  }

  // ── 5. Il guasto del 17/12 resta visibile se tornasse ────────────────────────────────────────────────────────────────
  console.log("--- 5. Errore di scrittura: visibile nella Diagnostica, senza dati ---");
  {
    const x = ambiente({ modulo_attivo: true });
    x.r.eventi.set("ev1", evento("ev1", { inizio: INIZIO, creato: T0 - MIN }));
    const rotto: ArchivioPromemoria = { ...x.a, inserisciAppuntamento: () => Promise.reject(new Error("inserimento appuntamento: 23502")) };
    const errori: string[] = [];
    const originale = console.error;
    console.error = (...m: unknown[]) => errori.push(m.join(" "));
    try {
      await eseguiGiro({ archivio: rotto, env: ENV_BASE, adessoMs: T0, fetchFn: x.r.fetch });
    } finally {
      console.error = originale;
    }
    uguale("ultimo errore con il codice tecnico", x.db.righe("demo_pm_stato")[0].ultimo_errore, "errori_su_eventi (1: inserimento appuntamento: 23502)");
    atteso("riga nei log di Vercel con il codice, senza email", errori.length === 1 && errori[0].includes("23502") && !errori[0].includes("@"), JSON.stringify(errori));
  }

  console.log(fallimenti.length === 0 ? "\nGestione Demo contro lo schema 0155: tutte le verifiche superate." : `\n${fallimenti.length} VERIFICHE FALLITE`);
  process.exit(fallimenti.length === 0 ? 0 : 1);
}

principale().catch((e) => {
  console.error(e);
  process.exit(1);
});
