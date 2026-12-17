"use server";

import { createHash, randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { archivioConsole } from "@/lib/console/gestione-demo";
import { FRASE_CONSERVAZIONE, FRASE_IDENTIFICAZIONE, FRASE_INVII_PROSPECT, FRASE_INVII_REALI, FRASE_RIPRESA } from "@/lib/console/gestione-demo-frasi";
import { SchemaAssente } from "@/lib/demo-promemoria/archivio";
import { configurazionePromemoria, daOraRomaLocale } from "@/lib/demo-promemoria/calcoli";
import { configurazioneGoogle, provaAccessoCalendario } from "@/lib/demo-promemoria/calendario";
import { eseguiConservazione, inviaProvaModello, sincronizzaSolo } from "@/lib/demo-promemoria/motore";
import { provaChiaveResend } from "@/lib/demo-promemoria/resend";
import { ESITI_COMMERCIALI, TIPI_PROMEMORIA, type EsitoCommerciale, type Evidenza, type Impostazioni, type TipoPromemoria } from "@/lib/demo-promemoria/tipi";

// Gestione Demo — azioni della console. Ogni azione comincia da richiediAdminAzione() (lo controlla scripts/verifica-console.ts) e lascia
// una riga nell'audit (demo_pm_audit, solo aggiunte). Le regole che contano (nessun secondo invio, registro immutabile, contenuto
// congelato) stanno anche nel database e nel motore: qui si controlla l'input e si riporta l'esito.
//
// Le frasi da digitare servono per i passaggi con effetti verso l'esterno (invii reali, invii ai prospect, ripresa dopo l'arresto di
// emergenza, cancellazioni della conservazione): un clic distratto non basta.

export type EsitoGestioneDemo = { errore?: string; ok?: boolean; avviso?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errore(e: unknown): EsitoGestioneDemo {
  if (e instanceof SchemaAssente) return { errore: "Le tabelle della Gestione Demo non esistono ancora: va eseguita la migrazione 0155." };
  console.error("Gestione Demo (console):", e instanceof Error ? e.message.slice(0, 200) : "errore");
  return { errore: "Operazione non riuscita (errore imprevisto). Nessun dato è stato modificato oltre a quanto indicato nel registro." };
}

function aggiorna() {
  revalidatePath("/site-console/gestione-demo", "layout");
}

const spunta = (dati: FormData, nome: string) => dati.get(nome) === "on";
const testo = (dati: FormData, nome: string, massimo: number) => String(dati.get(nome) ?? "").trim().slice(0, massimo);

// ── Interruttori ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function salvaInterruttori(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  try {
    const a = archivioConsole();
    const prima = await a.leggiImpostazioni();
    const dopo: Pick<Impostazioni, "moduloAttivo" | "inviiAttivi" | "dryRun" | "soloDestinatariAutorizzati"> = {
      moduloAttivo: spunta(dati, "moduloAttivo"),
      inviiAttivi: spunta(dati, "inviiAttivi"),
      dryRun: spunta(dati, "dryRun"),
      soloDestinatariAutorizzati: spunta(dati, "soloDestinatariAutorizzati"),
    };
    const reali = (i: typeof dopo) => i.inviiAttivi && !i.dryRun;
    const aiProspect = (i: typeof dopo) => reali(i) && !i.soloDestinatariAutorizzati;
    const frase = testo(dati, "frase", 60).toUpperCase();
    if (aiProspect(dopo) && !aiProspect(prima) && frase !== FRASE_INVII_PROSPECT) {
      return { errore: `Per attivare gli invii reali ai prospect digita «${FRASE_INVII_PROSPECT}».` };
    }
    if (reali(dopo) && !reali(prima) && !aiProspect(dopo) && frase !== FRASE_INVII_REALI && frase !== FRASE_INVII_PROSPECT) {
      return { errore: `Per attivare gli invii reali (solo agli indirizzi autorizzati) digita «${FRASE_INVII_REALI}».` };
    }
    await a.salvaImpostazioni(dopo, sessione.email);
    await a.registraAudit(sessione.userId, sessione.email, "interruttori", { prima: { moduloAttivo: prima.moduloAttivo, inviiAttivi: prima.inviiAttivi, dryRun: prima.dryRun, soloDestinatariAutorizzati: prima.soloDestinatariAutorizzati }, dopo });
    aggiorna();
    const avvisi: string[] = [];
    if (reali(dopo) && process.env.DEMO_PROMEMORIA_INVII !== "1") avvisi.push("L'interruttore del deploy DEMO_PROMEMORIA_INVII è spento: gli invii restano simulati.");
    if (reali(dopo) && !prima.identificazioneVerificata) avvisi.push("L'identificazione delle demo non è ancora confermata: gli invii reali restano bloccati.");
    return avvisi.length > 0 ? { ok: true, avviso: `Salvato. ${avvisi.join(" ")}` } : { ok: true };
  } catch (e) {
    return errore(e);
  }
}

export async function impostaArrestoEmergenza(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  try {
    const attiva = dati.get("attiva") === "1";
    if (!attiva && testo(dati, "frase", 30).toUpperCase() !== FRASE_RIPRESA) return { errore: `Per togliere l'arresto di emergenza digita «${FRASE_RIPRESA}».` };
    const a = archivioConsole();
    await a.salvaImpostazioni({ arrestoEmergenza: attiva }, sessione.email);
    await a.registraAudit(sessione.userId, sessione.email, attiva ? "arresto_emergenza_attivato" : "arresto_emergenza_tolto", {});
    aggiorna();
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

export async function impostaIdentificazione(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  try {
    const verificata = dati.get("verificata") === "1";
    if (verificata && testo(dati, "frase", 40).toUpperCase() !== FRASE_IDENTIFICAZIONE) return { errore: `Per confermare digita «${FRASE_IDENTIFICAZIONE}».` };
    const a = archivioConsole();
    await a.salvaImpostazioni({ identificazioneVerificata: verificata }, sessione.email);
    await a.registraAudit(sessione.userId, sessione.email, verificata ? "identificazione_confermata" : "identificazione_revocata", { titolo: configurazionePromemoria(process.env).titolo.source });
    aggiorna();
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

export async function salvaParametri(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  try {
    const dalTesto = testo(dati, "promemoriaPerPrenotazioniDal", 20);
    const dal = dalTesto === "" ? null : daOraRomaLocale(dalTesto);
    if (dalTesto !== "" && !dal) return { errore: "Data e ora non valide (ora di Roma)." };
    const mesi = Number(dati.get("conservazioneMesi"));
    if (!Number.isInteger(mesi) || mesi < 6 || mesi > 120) return { errore: "Conservazione: da 6 a 120 mesi." };
    const a = archivioConsole();
    const prima = await a.leggiImpostazioni();
    await a.salvaImpostazioni({ promemoriaPerPrenotazioniDal: dal, conservazioneMesi: mesi }, sessione.email);
    await a.registraAudit(sessione.userId, sessione.email, "parametri", { prima: { promemoriaPerPrenotazioniDal: prima.promemoriaPerPrenotazioniDal, conservazioneMesi: prima.conservazioneMesi }, dopo: { promemoriaPerPrenotazioniDal: dal, conservazioneMesi: mesi } });
    aggiorna();
    return { ok: true, avviso: dal ? "Salvato. Vale per le comunicazioni pianificate da ora in poi: quelle già pianificate non cambiano." : undefined };
  } catch (e) {
    return errore(e);
  }
}

// ── Operazioni manuali ───────────────────────────────────────────────────────────────────────────────────────────────────

// Protezione contro le ripetizioni (per istanza del server), come la diagnosi del calendario.
const ultimi = new Map<string, number[]>();
function troppoPresto(chiave: string, pausaMs: number, massimoAllOra: number): string | null {
  const adesso = Date.now();
  const elenco = (ultimi.get(chiave) ?? []).filter((t) => adesso - t < 3_600_000);
  if (elenco.length > 0 && adesso - elenco[elenco.length - 1] < pausaMs) return `Attendi ${Math.ceil(pausaMs / 1000)} secondi tra due operazioni.`;
  if (elenco.length >= massimoAllOra) return "Troppe operazioni nell'ultima ora: riprova più tardi.";
  elenco.push(adesso);
  ultimi.set(chiave, elenco);
  return null;
}

export async function sincronizzaOra(): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  if (process.env.DEMO_PROMEMORIA_ATTIVO !== "1") return { errore: "Interruttore del deploy DEMO_PROMEMORIA_ATTIVO spento: nessuna sincronizzazione." };
  const attesa = troppoPresto("sync", 30_000, 20);
  if (attesa) return { errore: attesa };
  try {
    const a = archivioConsole();
    const esito = await sincronizzaSolo({ archivio: a, env: process.env, adessoMs: Date.now() });
    await a.registraAudit(sessione.userId, sessione.email, "sincronizzazione_manuale", { esito: esito.esito });
    aggiorna();
    if (esito.esito === "occupato") return { avviso: "Un giro del motore è in corso: riprova tra un minuto." };
    if (esito.esito === "credenziali_mancanti") return { errore: "Credenziali Google assenti in questo ambiente." };
    if (esito.esito === "errore") return { errore: `Sincronizzazione non riuscita (${esito.codice ?? "errore"}).` };
    return { ok: true, avviso: `Sincronizzazione in sola lettura completata: ${esito.eventi} eventi letti, ${esito.nuovi} nuovi appuntamenti, ${esito.versioni} nuove versioni, ${esito.annullati} annullati.` };
  } catch (e) {
    return errore(e);
  }
}

export type EsitoCollegamenti = { errore?: string; google?: string; resend?: string; quando?: string };

export async function verificaCollegamenti(): Promise<EsitoCollegamenti> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  const attesa = troppoPresto("collegamenti", 30_000, 20);
  if (attesa) return { errore: attesa };
  const adesso = Date.now();
  const g = configurazioneGoogle(process.env);
  let google = "credenziali assenti in questo ambiente";
  if (g) {
    const r = await provaAccessoCalendario(g, adesso);
    google = r.esito === "ok" ? "collegato (lettura del calendario riuscita, nessuna modifica)" : `non riuscito (${r.codice})`;
  }
  const chiave = process.env.RESEND_API_KEY?.trim();
  let resend = "chiave assente in questo ambiente";
  if (chiave) {
    const r = await provaChiaveResend(chiave);
    if (r.esito === "errore") resend = `non riuscito (${r.codice})`;
    else resend = r.esito === "completa" ? "chiave valida (accesso completo: la riconciliazione può leggere il registro delle email)" : "chiave valida ma di solo invio: la consultazione del registro delle email non funziona (solo webhook)";
  }
  try {
    await archivioConsole().registraAudit(sessione.userId, sessione.email, "verifica_collegamenti", { google, resend });
  } catch {
    // la verifica vale anche prima della migrazione
  }
  return { google, resend, quando: new Date(adesso).toISOString() };
}

export async function inviaProvaPromemoria(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  const tipo = String(dati.get("tipo") ?? "") as TipoPromemoria;
  const destinatario = testo(dati, "destinatario", 200).toLowerCase();
  if (!TIPI_PROMEMORIA.includes(tipo)) return { errore: "Modello non valido." };
  if (!configurazionePromemoria(process.env).destinatariAutorizzati.includes(destinatario)) return { errore: "Indirizzo non compreso nell'elenco autorizzato (DEMO_PROMEMORIA_DESTINATARI_PROVA)." };
  const attesa = troppoPresto("prova", 60_000, 10);
  if (attesa) return { errore: attesa };
  try {
    const a = archivioConsole();
    const id = randomUUID();
    const esito = await inviaProvaModello({ archivio: a, env: process.env, adessoMs: Date.now() }, tipo, destinatario, id);
    await a.registraAudit(sessione.userId, sessione.email, "invio_prova_modello", { tipo, destinatario, comunicazione: id, esito: esito.esito });
    aggiorna();
    if (esito.esito === "accettata") return { ok: true, avviso: "Prova accettata da Resend: l'esito di consegna arriverà dal webhook (vedi Diagnostica)." };
    if (esito.esito === "simulata") return { ok: true, avviso: `Prova SIMULATA, nessuna email trasmessa: ${esito.dettaglio}` };
    return { errore: `Prova non inviata (${esito.esito}): ${esito.dettaglio}` };
  } catch (e) {
    return errore(e);
  }
}

export async function eseguiConservazioneOra(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  if (testo(dati, "frase", 30).toUpperCase() !== FRASE_CONSERVAZIONE) return { errore: `Per eseguire la conservazione digita «${FRASE_CONSERVAZIONE}».` };
  try {
    const esito = await eseguiConservazione(archivioConsole(), sessione.email, new Date().toISOString());
    aggiorna();
    return { ok: true, avviso: `Conservazione eseguita: ${esito.appuntamenti} appuntamenti oltre il periodo impostato rimossi con il loro registro.` };
  } catch (e) {
    return errore(e);
  }
}

// ── Scheda di una prenotazione ───────────────────────────────────────────────────────────────────────────────────────────

export async function salvaEsitoCommerciale(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  const id = String(dati.get("id") ?? "");
  const esito = String(dati.get("esito") ?? "") as EsitoCommerciale;
  const note = String(dati.get("note") ?? "").trim();
  if (!UUID.test(id)) return { errore: "Prenotazione non valida." };
  if (!ESITI_COMMERCIALI.includes(esito)) return { errore: "Esito non valido." };
  if (note.length > 4000) return { errore: "Note troppo lunghe (massimo 4000 caratteri)." };
  try {
    const a = archivioConsole();
    const prima = await a.appuntamentoPerId(id);
    if (!prima) return { errore: "Prenotazione non trovata." };
    await a.aggiornaDatiCommerciali(id, { esitoCommerciale: esito, noteInterne: note || null }, sessione.email);
    // nell'audit l'esito sì, il testo delle note no (può contenere dati personali): solo se è cambiato
    await a.registraAudit(sessione.userId, sessione.email, "esito_commerciale", { appuntamento: id, prima: prima.esitoCommerciale, dopo: esito, noteModificate: (prima.noteInterne ?? "") !== note });
    aggiorna();
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}

const TIPI_EVIDENZA: Evidenza["tipo"][] = ["eml", "screenshot", "esportazione_log", "message_id", "documento", "altro"];
const MIME_AMMESSI: Record<string, string> = {
  "message/rfc822": "eml",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/json": "json",
};
const MASSIMO_FILE = 10 * 1024 * 1024;

// Evidenza caricata a mano: dichiarata come MANUALE, con autore, data e provenienza; registro solo-aggiunte. Non cambia lo stato della
// comunicazione (non diventa «inviata» o «consegnata» per un caricamento): alza solo il livello di evidenza se non ce n'era nessuna.
export async function caricaEvidenza(_: EsitoGestioneDemo, dati: FormData): Promise<EsitoGestioneDemo> {
  const sessione = await richiediAdminAzione();
  if (!sessione) return { errore: "Non autorizzato." };
  const comunicazioneId = String(dati.get("comunicazioneId") ?? "");
  const tipo = String(dati.get("tipo") ?? "") as Evidenza["tipo"];
  const descrizione = testo(dati, "descrizione", 2000);
  const provenienza = testo(dati, "provenienza", 500);
  const identificativo = testo(dati, "identificativo", 500) || null;
  const file = dati.get("file");
  const conFile = file instanceof File && file.size > 0;
  if (!UUID.test(comunicazioneId)) return { errore: "Comunicazione non valida." };
  if (!TIPI_EVIDENZA.includes(tipo)) return { errore: "Tipo di evidenza non valido." };
  if (descrizione.length < 3) return { errore: "Scrivi una descrizione (almeno 3 caratteri)." };
  if (provenienza.length < 3) return { errore: "Indica la provenienza (da dove viene l'evidenza: casella, pannello, persona)." };
  if (!conFile && !identificativo) return { errore: "Allega un file o indica un identificativo (es. Message-ID)." };
  let mime: string | null = null;
  if (conFile) {
    if (file.size > MASSIMO_FILE) return { errore: "File troppo grande (massimo 10 MB)." };
    mime = file.type || (file.name.toLowerCase().endsWith(".eml") ? "message/rfc822" : "");
    if (!MIME_AMMESSI[mime]) return { errore: "Formato non ammesso: .eml, PNG, JPEG, WEBP, PDF, TXT, CSV o JSON." };
  }
  try {
    const a = archivioConsole();
    const com = await a.comunicazionePerId(comunicazioneId);
    if (!com) return { errore: "Comunicazione non trovata." };
    let percorso: string | null = null;
    let sha256: string | null = null;
    let nomeFile: string | null = null;
    let dimensione: number | null = null;
    if (conFile && mime) {
      const contenuto = new Uint8Array(await file.arrayBuffer());
      sha256 = createHash("sha256").update(contenuto).digest("hex");
      nomeFile = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) || `evidenza.${MIME_AMMESSI[mime]}`;
      dimensione = contenuto.byteLength;
      percorso = `${com.appuntamentoId ?? "prove"}/${com.id}/${randomUUID()}.${MIME_AMMESSI[mime]}`;
      await a.caricaFile(percorso, contenuto, mime);
    }
    const evidenza = await a.inserisciEvidenza({
      comunicazioneId: com.id,
      tipo,
      descrizione,
      provenienza,
      identificativoMessaggio: identificativo,
      percorsoFile: percorso,
      nomeFile,
      mime,
      dimensione,
      sha256,
      caricataDaId: sessione.userId,
      caricataDaEmail: sessione.email,
      manuale: true,
    });
    await a.registraEvento({ comunicazioneId: com.id, appuntamentoId: com.appuntamentoId, tipo: "evidenza_manuale", fonte: "amministratore", dati: { evidenza: evidenza.id, tipo, sha256, nomeFile }, occorsoIl: new Date().toISOString(), registratoDa: sessione.email });
    if (com.livelloEvidenza === "nessuna") await a.aggiornaComunicazioneSe(com.id, [com.stato], { livelloEvidenza: "manuale" });
    await a.registraAudit(sessione.userId, sessione.email, "evidenza_manuale", { comunicazione: com.id, evidenza: evidenza.id, tipo, sha256 });
    aggiorna();
    return { ok: true };
  } catch (e) {
    return errore(e);
  }
}
