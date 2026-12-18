// Gestione Demo — doppioni di prova per scripts/verifica-gestione-demo.ts: un archivio IN MEMORIA che imita i vincoli e i trigger della
// migrazione 0155 (unicità, scritture condizionate, contenuto congelato, stati che non tornano indietro, registri solo-aggiunte) e una
// rete FINTA che risponde come Google Calendar, il server OAuth di Google, la Reports API e Resend (idempotenza compresa). Nessuna
// chiamata vera, nessun database: tutto resta in questo processo.
import { randomUUID } from "crypto";
import type { ArchivioPromemoria, NuovaComunicazione, NuovoAppuntamento } from "../src/lib/demo-promemoria/archivio";
import { impronta, type EventoCalendarioCompleto } from "../src/lib/demo-promemoria/calcoli";
import { IMPOSTAZIONI_INIZIALI, type Appuntamento, type Comunicazione, type EventoRegistro, type Evidenza, type Impostazioni, type StatoComunicazione, type StatoSync } from "../src/lib/demo-promemoria/tipi";

export class ErroreVincolo extends Error {}

const INOLTRATI: StatoComunicazione[] = ["in_invio", "accettata", "inviata", "consegnata", "non_recapitata", "incerta"];
const CONCLUSIVI: StatoComunicazione[] = ["annullata", "non_applicabile", "non_inviata", "simulata", "rifiutata", "gestita_da_google"];

// Le stesse regole del trigger demo_pm_comunicazioni_regole (0155), applicate a ogni aggiornamento.
export function controllaRegole(vecchia: Comunicazione, nuova: Comunicazione): void {
  const diversa = <K extends keyof Comunicazione>(k: K) => JSON.stringify(vecchia[k]) !== JSON.stringify(nuova[k]);
  if (["id", "appuntamentoId", "versione", "tipo", "sistema", "programmataPer", "prova"].some((k) => diversa(k as keyof Comunicazione))) throw new ErroreVincolo("identità della comunicazione immutabile");
  if (vecchia.html !== null && ["html", "testo", "oggetto", "meetLink", "destinatarioEmail", "mittente"].some((k) => diversa(k as keyof Comunicazione))) throw new ErroreVincolo("il contenuto trasmesso non si modifica");
  if (vecchia.chiaveIdempotenza !== null && diversa("chiaveIdempotenza")) throw new ErroreVincolo("chiave di idempotenza immutabile");
  for (const k of ["resendId", "messageId", "accettataIl", "inviataIl", "consegnataIl", "primoTentativoIl"] as const) {
    if (vecchia[k] !== null && diversa(k)) throw new ErroreVincolo(`identificativi e orari del provider immutabili (${k})`);
  }
  if (INOLTRATI.includes(vecchia.stato) && (nuova.stato === "programmata" || nuova.stato === "sospesa")) throw new ErroreVincolo("una comunicazione inoltrata non torna in attesa");
  if (CONCLUSIVI.includes(vecchia.stato) && nuova.stato !== vecchia.stato) throw new ErroreVincolo("stato conclusivo immutabile");
  if (nuova.tentativi < vecchia.tentativi) throw new ErroreVincolo("il numero di tentativi non diminuisce");
  if (nuova.meetLink !== null && !nuova.meetLink.startsWith("https://meet.google.com/")) throw new ErroreVincolo("meet_link non valido");
}

export type ArchivioFinto = ArchivioPromemoria & {
  dati: {
    impostazioni: Impostazioni;
    stato: StatoSync;
    appuntamenti: Appuntamento[];
    versioni: { appuntamentoId: string; versione: number; stato: string; inizio: string | null; fine: string | null; meetLink: string | null; destinatarioEmail: string | null; destinatarioNome: string | null; motivo: string; rilevataIl: string }[];
    comunicazioni: Comunicazione[];
    eventi: EventoRegistro[];
    evidenze: Evidenza[];
    audit: { quando: string; chiEmail: string; azione: string; dettagli: Record<string, unknown> }[];
    file: Map<string, Uint8Array>;
  };
  violazioni: string[];
};

export function archivioFinto(impostazioni: Partial<Impostazioni> = {}): ArchivioFinto {
  const d: ArchivioFinto["dati"] = {
    impostazioni: { ...IMPOSTAZIONI_INIZIALI, ...impostazioni },
    stato: { syncToken: null, ultimaSyncIl: null, ultimaSyncRiuscitaIl: null, ultimoErrore: null, bloccoFinoA: null, ultimoGiroIl: null, ultimoGiroEsito: null, ultimaVerificaGoogleIl: null },
    appuntamenti: [],
    versioni: [],
    comunicazioni: [],
    eventi: [],
    evidenze: [],
    audit: [],
    file: new Map(),
  };
  const violazioni: string[] = [];
  const copia = <T>(x: T): T => structuredClone(x);
  const adesso = () => new Date().toISOString();
  let idEvento = 0;

  const archivio: ArchivioFinto = {
    dati: d,
    violazioni,
    async leggiImpostazioni() {
      return copia(d.impostazioni);
    },
    async salvaImpostazioni(patch, chi) {
      d.impostazioni = { ...d.impostazioni, ...patch, aggiornateIl: adesso(), aggiornateDa: chi };
    },
    async leggiStato() {
      return copia(d.stato);
    },
    async aggiornaStato(patch) {
      d.stato = { ...d.stato, ...patch };
    },
    async acquisisciBlocco(adessoMs, durataMs) {
      if (d.stato.bloccoFinoA && Date.parse(d.stato.bloccoFinoA) > adessoMs) return "occupato";
      d.stato.bloccoFinoA = new Date(adessoMs + durataMs).toISOString();
      return "acquisito";
    },
    async rilasciaBlocco() {
      d.stato.bloccoFinoA = null;
    },

    async appuntamentoPerEvento(calendarId, eventId) {
      const a = d.appuntamenti.find((x) => x.calendarId === calendarId && x.eventId === eventId);
      return a ? copia(a) : null;
    },
    async appuntamentoPerId(id) {
      const a = d.appuntamenti.find((x) => x.id === id);
      return a ? copia(a) : null;
    },
    async inserisciAppuntamento(a: NuovoAppuntamento) {
      if (d.appuntamenti.some((x) => x.calendarId === a.calendarId && x.eventId === a.eventId)) return null;
      if (a.meetLink !== null && !a.meetLink.startsWith("https://meet.google.com/")) throw new ErroreVincolo("meet_link non valido");
      const nuovo: Appuntamento = { ...a, id: randomUUID(), esitoCommerciale: "da_definire", noteInterne: null, acquisitoIl: adesso(), aggiornatoIl: adesso() };
      d.appuntamenti.push(nuovo);
      return copia(nuovo);
    },
    async aggiornaAppuntamento(id, versioneLetta, patch) {
      const a = d.appuntamenti.find((x) => x.id === id && x.versione === versioneLetta);
      if (!a) return false;
      Object.assign(a, patch, { aggiornatoIl: adesso() });
      return true;
    },
    async aggiornaDatiCommerciali(id, patch) {
      const a = d.appuntamenti.find((x) => x.id === id);
      if (a) Object.assign(a, patch);
    },
    async inserisciVersione(v) {
      if (d.versioni.some((x) => x.appuntamentoId === v.appuntamentoId && x.versione === v.versione)) return;
      d.versioni.push({ ...v, rilevataIl: adesso() });
    },
    async versioni(appuntamentoId) {
      return copia(d.versioni.filter((v) => v.appuntamentoId === appuntamentoId).sort((x, y) => x.versione - y.versione));
    },
    async elencoAppuntamenti(f) {
      return copia(
        d.appuntamenti
          .filter((a) => (!f.dal || a.inizio >= f.dal) && (!f.al || a.inizio < f.al) && (!f.stato || a.stato === f.stato) && (f.prova === undefined || a.prova === f.prova))
          .filter((a) => !f.testo || `${a.destinatarioEmail ?? ""} ${a.destinatarioNome ?? ""}`.toLowerCase().includes(f.testo.toLowerCase()))
          .sort((x, y) => y.inizio.localeCompare(x.inizio))
          .slice(0, f.limite ?? 500),
      );
    },

    async inserisciComunicazioni(righe: NuovaComunicazione[]) {
      let n = 0;
      for (const r of righe) {
        if (r.appuntamentoId !== null && d.comunicazioni.some((c) => c.appuntamentoId === r.appuntamentoId && c.versione === r.versione && c.tipo === r.tipo)) continue;
        if (r.chiaveIdempotenza && d.comunicazioni.some((c) => c.chiaveIdempotenza === r.chiaveIdempotenza)) throw new ErroreVincolo("chiave di idempotenza duplicata");
        if ((r.tipo === "conferma_google") !== (r.sistema === "google_calendar")) throw new ErroreVincolo("sistema incoerente con il tipo");
        if (r.sistema !== "resend" && r.stato !== "gestita_da_google" && r.stato !== "non_applicabile") throw new ErroreVincolo("stato non ammesso per Google");
        if (r.appuntamentoId === null && !r.prova) throw new ErroreVincolo("comunicazione senza appuntamento che non è una prova");
        const c: Comunicazione = {
          id: r.id ?? randomUUID(),
          appuntamentoId: r.appuntamentoId,
          versione: r.versione,
          tipo: r.tipo,
          sistema: r.sistema,
          mittente: r.mittente ?? null,
          destinatarioEmail: r.destinatarioEmail,
          destinatarioNome: r.destinatarioNome,
          programmataPer: r.programmataPer,
          finestraFino: r.finestraFino,
          stato: r.stato,
          motivo: r.motivo,
          tentativi: 0,
          chiaveIdempotenza: r.chiaveIdempotenza ?? null,
          oggetto: r.oggetto ?? null,
          html: r.html ?? null,
          testo: r.testo ?? null,
          meetLink: r.meetLink,
          primoTentativoIl: null,
          ultimoTentativoIl: null,
          accettataIl: null,
          inviataIl: null,
          consegnataIl: null,
          ritardoSegnalatoIl: null,
          esitoFinaleIl: null,
          resendId: null,
          messageId: null,
          ultimoErrore: null,
          livelloEvidenza: r.livelloEvidenza ?? "nessuna",
          prova: r.prova,
          simulata: r.simulata ?? false,
          creataIl: adesso(),
          aggiornataIl: adesso(),
        };
        d.comunicazioni.push(c);
        n++;
      }
      return n;
    },
    async comunicazionePerId(id) {
      const c = d.comunicazioni.find((x) => x.id === id);
      return c ? copia(c) : null;
    },
    async comunicazionePerResendId(resendId) {
      const c = d.comunicazioni.find((x) => x.resendId === resendId);
      return c ? copia(c) : null;
    },
    async comunicazioniDi(ids) {
      return copia(d.comunicazioni.filter((c) => c.appuntamentoId !== null && ids.includes(c.appuntamentoId)));
    },
    async comunicazioniInAttesa(finoA) {
      return copia(d.comunicazioni.filter((c) => (c.stato === "programmata" || c.stato === "sospesa") && c.programmataPer !== null && c.programmataPer <= finoA).sort((x, y) => (x.programmataPer ?? "").localeCompare(y.programmataPer ?? "")));
    },
    async comunicazioniInStato(stati, limite) {
      return copia(d.comunicazioni.filter((c) => stati.includes(c.stato)).slice(0, limite));
    },
    async comunicazioniDiProva(limite) {
      return copia(d.comunicazioni.filter((c) => c.appuntamentoId === null).slice(0, limite));
    },
    async aggiornaComunicazioneSe(id, statiAttesi, patch) {
      const c = d.comunicazioni.find((x) => x.id === id);
      if (!c || !statiAttesi.includes(c.stato)) return null;
      const nuova = { ...c, ...patch, aggiornataIl: adesso() } as Comunicazione;
      if (nuova.resendId && d.comunicazioni.some((x) => x.id !== id && x.resendId === nuova.resendId)) throw new ErroreVincolo("resend_id duplicato");
      try {
        controllaRegole(c, nuova);
      } catch (e) {
        violazioni.push((e as Error).message);
        throw e;
      }
      Object.assign(c, nuova);
      return copia(c);
    },

    async registraEvento(e) {
      if (e.idEsterno && d.eventi.some((x) => x.idEsterno === e.idEsterno)) return false;
      d.eventi.push({ id: ++idEvento, comunicazioneId: e.comunicazioneId, appuntamentoId: e.appuntamentoId, tipo: e.tipo, fonte: e.fonte, idEsterno: e.idEsterno ?? null, dati: copia(e.dati), occorsoIl: e.occorsoIl, registratoIl: adesso(), registratoDa: e.registratoDa ?? null, impronta: impronta(e.dati) });
      return true;
    },
    async eventiDi(ids) {
      return copia(d.eventi.filter((e) => e.comunicazioneId !== null && ids.includes(e.comunicazioneId)));
    },
    async eventiDiAppuntamento(id) {
      return copia(d.eventi.filter((e) => e.appuntamentoId === id));
    },
    async eventiRecenti(limite, fonti) {
      return copia(d.eventi.filter((e) => !fonti || fonti.includes(e.fonte)).slice(-limite).reverse());
    },

    async inserisciEvidenza(e) {
      if (!e.percorsoFile && !e.identificativoMessaggio) throw new ErroreVincolo("evidenza senza file né identificativo");
      const ev: Evidenza = { ...e, id: randomUUID(), caricataIl: adesso() };
      d.evidenze.push(ev);
      return copia(ev);
    },
    async evidenzeDi(ids) {
      return copia(d.evidenze.filter((e) => ids.includes(e.comunicazioneId)));
    },
    async evidenzaPerId(id) {
      const e = d.evidenze.find((x) => x.id === id);
      return e ? copia(e) : null;
    },
    async caricaFile(percorso, contenuto) {
      if (d.file.has(percorso)) throw new ErroreVincolo("file già presente");
      d.file.set(percorso, contenuto);
    },
    async scaricaFile(percorso) {
      return d.file.get(percorso) ?? null;
    },
    async registraAudit(_, chiEmail, azione, dettagli) {
      d.audit.push({ quando: adesso(), chiEmail, azione, dettagli: copia(dettagli) });
    },
    async audit(limite) {
      return copia(d.audit.slice(-limite).reverse());
    },
    async conservazione(chiEmail, adessoIso) {
      const limite = new Date(Date.parse(adessoIso));
      limite.setUTCMonth(limite.getUTCMonth() - d.impostazioni.conservazioneMesi);
      const vecchi = d.appuntamenti.filter((a) => Date.parse(a.inizio) < limite.getTime()).map((a) => a.id);
      const comVecchie = d.comunicazioni.filter((c) => (c.appuntamentoId !== null && vecchi.includes(c.appuntamentoId)) || (c.appuntamentoId === null && Date.parse(c.creataIl) < limite.getTime())).map((c) => c.id);
      const percorsiFile = d.evidenze.filter((e) => comVecchie.includes(e.comunicazioneId) && e.percorsoFile).map((e) => e.percorsoFile!);
      d.appuntamenti = d.appuntamenti.filter((a) => !vecchi.includes(a.id));
      d.versioni = d.versioni.filter((v) => !vecchi.includes(v.appuntamentoId));
      d.comunicazioni = d.comunicazioni.filter((c) => !comVecchie.includes(c.id));
      d.eventi = d.eventi.filter((e) => !(e.appuntamentoId && vecchi.includes(e.appuntamentoId)) && !(e.comunicazioneId && comVecchie.includes(e.comunicazioneId)));
      d.evidenze = d.evidenze.filter((e) => !comVecchie.includes(e.comunicazioneId));
      d.audit.push({ quando: adessoIso, chiEmail, azione: "conservazione", dettagli: { appuntamenti: vecchi.length } });
      return { appuntamenti: vecchi.length, percorsiFile };
    },
    async eliminaFile(percorsi) {
      for (const p of percorsi) d.file.delete(p);
    },
  };
  return archivio;
}

// ── Rete finta ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RichiestaRegistrata = { metodo: string; url: string; corpo: string | null; intestazioni: Record<string, string> };

export type ReteFinta = {
  fetch: typeof fetch;
  richieste: RichiestaRegistrata[];
  eventi: Map<string, EventoCalendarioCompleto>;
  // comportamento configurabile
  calendarioGiu: boolean;
  resend: "ok" | "giu_5xx" | "rete" | "429" | "rifiuta_422" | "accetta_poi_perde_risposta";
  emailResend: Map<string, { id: string; chiave: string; corpo: string; lastEvent: string; messageId: string | null }>;
  invii: { a: string; oggetto: string; chiave: string; id: string; html: string; tags: { name: string; value: string }[] }[];
  attivitaReports: unknown[];
  syncTokenScaduto: boolean;
  // eventi che la lettura incrementale NON restituisce (per provare la verifica subito prima dell'invio)
  invisibiliAllaLista: Set<string>;
};

export function reteFinta(): ReteFinta {
  const r: ReteFinta = {
    richieste: [],
    eventi: new Map(),
    calendarioGiu: false,
    resend: "ok",
    emailResend: new Map(),
    invii: [],
    attivitaReports: [],
    syncTokenScaduto: false,
    invisibiliAllaLista: new Set(),
    fetch: (async () => {
      throw new Error("sostituita sotto");
    }) as typeof fetch,
  };
  let contatoreToken = 0;
  const modificatiDal = new Map<string, number>(); // syncToken → istante logico
  let orologio = 0;
  const versioneEvento = new Map<string, number>();

  // segna un evento come modificato (lo restituirà la prossima lettura incrementale)
  const tocca = (id: string) => versioneEvento.set(id, ++orologio);
  r.eventi = new Proxy(new Map<string, EventoCalendarioCompleto>(), {
    get(target, prop) {
      if (prop === "set") return (k: string, v: EventoCalendarioCompleto) => (tocca(k), target.set(k, v));
      const valore = Reflect.get(target, prop, target);
      return typeof valore === "function" ? valore.bind(target) : valore;
    },
  });

  const risposta = (stato: number, corpo: unknown) => new Response(corpo === null ? null : JSON.stringify(corpo), { status: stato, headers: { "Content-Type": "application/json" } });

  r.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const metodo = (init?.method ?? "GET").toUpperCase();
    const intestazioni: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (intestazioni[k.toLowerCase()] = v));
    const corpo = init?.body === undefined || init?.body === null ? null : String(init.body);
    r.richieste.push({ metodo, url, corpo, intestazioni });
    const u = new URL(url);

    if (u.hostname === "oauth2.googleapis.com") return risposta(200, { access_token: "token-finto", expires_in: 3600 });

    if (u.hostname === "www.googleapis.com" && u.pathname.startsWith("/calendar/v3/calendars/")) {
      if (metodo !== "GET") return risposta(405, { error: "solo GET nei test" });
      if (r.calendarioGiu) throw new Error("rete giù");
      const parti = u.pathname.split("/");
      const iEvents = parti.indexOf("events");
      if (iEvents > 0 && parti[iEvents + 1]) {
        const ev = r.eventi.get(decodeURIComponent(parti[iEvents + 1]));
        return ev ? risposta(200, ev) : risposta(404, { error: { code: 404 } });
      }
      const sync = u.searchParams.get("syncToken");
      if (sync && r.syncTokenScaduto) {
        r.syncTokenScaduto = false;
        return risposta(410, { error: { code: 410 } });
      }
      const dal = sync ? (modificatiDal.get(sync) ?? 0) : -1;
      const items = [...r.eventi.values()].filter((e) => (versioneEvento.get(e.id) ?? 0) > dal && !r.invisibiliAllaLista.has(e.id));
      const maxResults = Number(u.searchParams.get("maxResults") ?? "250");
      const nuovo = `sync-${++contatoreToken}`;
      modificatiDal.set(nuovo, orologio);
      return risposta(200, { items: items.slice(0, maxResults), nextSyncToken: nuovo });
    }

    if (u.hostname === "admin.googleapis.com") {
      if (metodo !== "GET") return risposta(405, {});
      return risposta(200, { items: r.attivitaReports });
    }

    if (u.hostname === "api.resend.com") {
      if (u.pathname === "/domains") return risposta(401, { name: "restricted_api_key" });
      if (metodo === "GET" && u.pathname.startsWith("/emails/")) {
        const id = u.pathname.split("/")[2];
        const e = [...r.emailResend.values()].find((x) => x.id === id);
        return e ? risposta(200, { id: e.id, last_event: e.lastEvent, message_id: e.messageId, created_at: new Date().toISOString(), to: ["x"], subject: "s" }) : risposta(404, { name: "not_found" });
      }
      if (metodo === "POST" && u.pathname === "/emails") {
        if (r.resend === "rete") throw new Error("rete giù");
        if (r.resend === "giu_5xx") return risposta(503, { name: "internal_server_error" });
        if (r.resend === "429") return risposta(429, { name: "rate_limit_exceeded" });
        if (r.resend === "rifiuta_422") return risposta(422, { name: "validation_error" });
        const chiave = intestazioni["idempotency-key"] ?? "";
        const gia = r.emailResend.get(chiave);
        if (gia) return gia.corpo === corpo ? risposta(200, { id: gia.id }) : risposta(409, { name: "invalid_idempotent_request" });
        const id = `re_${randomUUID()}`;
        const dati = JSON.parse(corpo ?? "{}") as { to: string[]; subject: string; html: string; tags: { name: string; value: string }[] };
        r.emailResend.set(chiave, { id, chiave, corpo: corpo ?? "", lastEvent: "sent", messageId: `<${id}@posta.finta>` });
        r.invii.push({ a: dati.to[0], oggetto: dati.subject, chiave, id, html: dati.html, tags: dati.tags });
        if (r.resend === "accetta_poi_perde_risposta") throw new Error("risposta persa");
        return risposta(200, { id });
      }
    }
    return risposta(404, { error: "host sconosciuto nei test" });
  }) as typeof fetch;
  return r;
}
