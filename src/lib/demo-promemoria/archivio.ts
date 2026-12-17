import type { SupabaseClient } from "@supabase/supabase-js";
import { impronta } from "./calcoli";
import {
  IMPOSTAZIONI_INIZIALI,
  type Appuntamento,
  type Comunicazione,
  type EventoRegistro,
  type Evidenza,
  type FonteEvento,
  type Impostazioni,
  type StatoComunicazione,
  type StatoSync,
} from "./tipi";

// Gestione Demo — accesso ai dati. Il motore, il webhook e la console parlano SOLO con questa interfaccia: in produzione la implementa
// Supabase (tabelle demo_pm_* della migrazione 0155, con la service role, dal server); nei test un archivio in memoria che imita vincoli
// e trigger (scripts/gestione-demo-finto.ts). In locale nessuna prova scrive sul database reale.

export class SchemaAssente extends Error {
  constructor() {
    super("Tabelle della Gestione Demo assenti: eseguire la migrazione 0155.");
  }
}

export type NuovoAppuntamento = Omit<Appuntamento, "id" | "acquisitoIl" | "aggiornatoIl" | "esitoCommerciale" | "noteInterne">;
export type NuovaComunicazione = Pick<
  Comunicazione,
  "appuntamentoId" | "versione" | "tipo" | "sistema" | "destinatarioEmail" | "destinatarioNome" | "programmataPer" | "finestraFino" | "stato" | "motivo" | "meetLink" | "prova"
> &
  Partial<Pick<Comunicazione, "id" | "mittente" | "chiaveIdempotenza" | "oggetto" | "html" | "testo" | "simulata" | "livelloEvidenza">>;
export type NuovoEvento = { comunicazioneId: string | null; appuntamentoId: string | null; tipo: string; fonte: FonteEvento; idEsterno?: string | null; dati: Record<string, unknown>; occorsoIl: string; registratoDa?: string | null };
export type NuovaEvidenza = Omit<Evidenza, "id" | "caricataIl"> & { caricataDaId: string | null };
export type FiltroAppuntamenti = { dal?: string; al?: string; stato?: "confermato" | "annullato"; prova?: boolean; testo?: string; limite?: number };

export interface ArchivioPromemoria {
  leggiImpostazioni(): Promise<Impostazioni>;
  salvaImpostazioni(patch: Partial<Impostazioni>, chi: string): Promise<void>;
  leggiStato(): Promise<StatoSync>;
  aggiornaStato(patch: Partial<StatoSync>): Promise<void>;
  acquisisciBlocco(adessoMs: number, durataMs: number): Promise<"acquisito" | "occupato">;
  rilasciaBlocco(): Promise<void>;

  appuntamentoPerEvento(calendarId: string, eventId: string): Promise<Appuntamento | null>;
  appuntamentoPerId(id: string): Promise<Appuntamento | null>;
  // null = esiste già (un'altra esecuzione l'ha appena inserito)
  inserisciAppuntamento(a: NuovoAppuntamento): Promise<Appuntamento | null>;
  // scrittura condizionata alla versione letta: false se nel frattempo è cambiata
  aggiornaAppuntamento(id: string, versioneLetta: number, patch: Partial<Appuntamento>): Promise<boolean>;
  aggiornaDatiCommerciali(id: string, patch: Pick<Appuntamento, "esitoCommerciale" | "noteInterne">, chi: string): Promise<void>;
  inserisciVersione(v: { appuntamentoId: string; versione: number; stato: string; inizio: string | null; fine: string | null; meetLink: string | null; destinatarioEmail: string | null; destinatarioNome: string | null; motivo: string }): Promise<void>;
  versioni(appuntamentoId: string): Promise<{ versione: number; stato: string; inizio: string | null; meetLink: string | null; destinatarioEmail: string | null; motivo: string; rilevataIl: string }[]>;
  elencoAppuntamenti(filtro: FiltroAppuntamenti): Promise<Appuntamento[]>;

  // inserisce SOLO le comunicazioni che non esistono già (vincolo unico appuntamento+versione+tipo)
  inserisciComunicazioni(righe: NuovaComunicazione[]): Promise<number>;
  comunicazionePerId(id: string): Promise<Comunicazione | null>;
  comunicazionePerResendId(resendId: string): Promise<Comunicazione | null>;
  comunicazioniDi(appuntamentoIds: string[]): Promise<Comunicazione[]>;
  comunicazioniInAttesa(programmateFinoA: string): Promise<Comunicazione[]>;
  comunicazioniInStato(stati: StatoComunicazione[], limite: number): Promise<Comunicazione[]>;
  comunicazioniDiProva(limite: number): Promise<Comunicazione[]>;
  // aggiornamento condizionato: avviene SOLO se lo stato attuale è uno di quelli attesi (vince una sola esecuzione)
  aggiornaComunicazioneSe(id: string, statiAttesi: StatoComunicazione[], patch: Partial<Comunicazione>): Promise<Comunicazione | null>;

  // false se l'evento era già registrato (stesso identificativo esterno)
  registraEvento(e: NuovoEvento): Promise<boolean>;
  eventiDi(comunicazioneIds: string[]): Promise<EventoRegistro[]>;
  eventiDiAppuntamento(appuntamentoId: string): Promise<EventoRegistro[]>;
  eventiRecenti(limite: number, fonti?: FonteEvento[]): Promise<EventoRegistro[]>;

  inserisciEvidenza(e: NuovaEvidenza): Promise<Evidenza>;
  evidenzeDi(comunicazioneIds: string[]): Promise<Evidenza[]>;
  evidenzaPerId(id: string): Promise<Evidenza | null>;
  caricaFile(percorso: string, contenuto: Uint8Array, mime: string): Promise<void>;
  scaricaFile(percorso: string): Promise<Uint8Array | null>;

  registraAudit(chiId: string | null, chiEmail: string, azione: string, dettagli: Record<string, unknown>): Promise<void>;
  audit(limite: number): Promise<{ quando: string; chiEmail: string; azione: string; dettagli: Record<string, unknown> }[]>;

  // procedura di conservazione (unico modo di cancellare): restituisce i file del bucket da togliere
  conservazione(chiEmail: string, adessoIso: string): Promise<{ appuntamenti: number; percorsiFile: string[] }>;
  eliminaFile(percorsi: string[]): Promise<void>;
}

// ── Conversione righe ⇄ oggetti ──────────────────────────────────────────────────────────────────────────────────────────

const aSnake = (k: string) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
const aCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

export function versoRiga(o: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) r[aSnake(k)] = v;
  return r;
}
// Il database restituisce le date come «2027-01-14T09:00:00+00:00» (o con i microsecondi); il codice le scrive e le confronta come
// «2027-01-14T09:00:00.000Z». Senza questa conversione due istanti uguali sembrerebbero diversi (es. motiviNuovaVersione vedrebbe
// cambiare l'orario a OGNI giro). Si converte solo il primo livello della riga e solo un testo che è esattamente un istante.
const ISTANTE_DB = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
export function normalizzaIstante(v: unknown): unknown {
  if (typeof v !== "string" || !ISTANTE_DB.test(v)) return v;
  const t = Date.parse(v.replace(" ", "T"));
  return Number.isFinite(t) ? new Date(t).toISOString() : v;
}
export function daRiga<T>(r: Record<string, unknown>): T {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) o[aCamel(k)] = normalizzaIstante(v);
  return o as T;
}

// Nomi di colonna diversi dalla semplice conversione.
const COLONNE_APPUNTAMENTO: Record<string, string> = { eventId: "calendar_event_id", calendarId: "calendar_id" };
// Attenzione: se la conversione semplice dà già il nome giusto (calendarId → calendar_id) non si tocca nulla. Prima del 17/12/2026 la
// chiave veniva copiata su sé stessa e poi CANCELLATA: calendar_id spariva e ogni nuovo appuntamento era rifiutato (23502, non null).
export function appuntamentoVersoRiga(a: Partial<Appuntamento>): Record<string, unknown> {
  const r = versoRiga(a as Record<string, unknown>);
  for (const [chiave, colonna] of Object.entries(COLONNE_APPUNTAMENTO)) {
    const snake = aSnake(chiave);
    if (snake !== colonna && snake in r) {
      r[colonna] = r[snake];
      delete r[snake];
    }
  }
  return r;
}
function appuntamentoDaRiga(r: Record<string, unknown>): Appuntamento {
  const o = daRiga<Appuntamento & { calendarEventId?: string }>(r);
  return { ...o, eventId: (r.calendar_event_id as string) ?? o.eventId } as Appuntamento;
}

const SCHEMA_ASSENTE = new Set(["42P01", "PGRST205", "PGRST204", "42703"]);
function controlla(error: { code?: string; message?: string } | null, contesto: string): void {
  if (!error) return;
  if (error.code && SCHEMA_ASSENTE.has(error.code)) throw new SchemaAssente();
  throw new Error(`${contesto}: ${error.code ?? "errore"}`);
}

export const BUCKET_EVIDENZE = "demo-evidenze";

export function archivioSupabase(db: SupabaseClient): ArchivioPromemoria {
  return {
    async leggiImpostazioni() {
      const { data, error } = await db.from("demo_pm_impostazioni").select("*").eq("id", 1).maybeSingle();
      controlla(error, "impostazioni");
      if (!data) return IMPOSTAZIONI_INIZIALI;
      const o = daRiga<Impostazioni & { id: number }>(data);
      return {
        moduloAttivo: o.moduloAttivo,
        inviiAttivi: o.inviiAttivi,
        dryRun: o.dryRun,
        arrestoEmergenza: o.arrestoEmergenza,
        soloDestinatariAutorizzati: o.soloDestinatariAutorizzati,
        identificazioneVerificata: o.identificazioneVerificata,
        promemoriaPerPrenotazioniDal: o.promemoriaPerPrenotazioniDal,
        conservazioneMesi: o.conservazioneMesi,
        aggiornateIl: o.aggiornateIl,
        aggiornateDa: o.aggiornateDa,
      };
    },
    async salvaImpostazioni(patch, chi) {
      const { error } = await db
        .from("demo_pm_impostazioni")
        .update(versoRiga({ ...patch, aggiornateIl: new Date().toISOString(), aggiornateDa: chi }))
        .eq("id", 1);
      controlla(error, "salvataggio impostazioni");
    },
    async leggiStato() {
      const { data, error } = await db.from("demo_pm_stato").select("*").eq("id", 1).maybeSingle();
      controlla(error, "stato");
      const o = data ? daRiga<StatoSync>(data) : null;
      return {
        syncToken: o?.syncToken ?? null,
        ultimaSyncIl: o?.ultimaSyncIl ?? null,
        ultimaSyncRiuscitaIl: o?.ultimaSyncRiuscitaIl ?? null,
        ultimoErrore: o?.ultimoErrore ?? null,
        bloccoFinoA: o?.bloccoFinoA ?? null,
        ultimoGiroIl: o?.ultimoGiroIl ?? null,
        ultimoGiroEsito: o?.ultimoGiroEsito ?? null,
        ultimaVerificaGoogleIl: o?.ultimaVerificaGoogleIl ?? null,
      };
    },
    async aggiornaStato(patch) {
      const { error } = await db.from("demo_pm_stato").update(versoRiga(patch)).eq("id", 1);
      controlla(error, "aggiornamento stato");
    },
    async acquisisciBlocco(adessoMs, durataMs) {
      const { data, error } = await db.from("demo_pm_stato").select("blocco_fino_a").eq("id", 1).maybeSingle<{ blocco_fino_a: string | null }>();
      controlla(error, "blocco");
      const attuale = data?.blocco_fino_a ?? null;
      if (attuale && Date.parse(attuale) > adessoMs) return "occupato";
      const nuovo = new Date(adessoMs + durataMs).toISOString();
      const scrittura = db.from("demo_pm_stato").update({ blocco_fino_a: nuovo }).eq("id", 1);
      const { data: presi, error: e2 } = await (attuale === null ? scrittura.is("blocco_fino_a", null) : scrittura.eq("blocco_fino_a", attuale)).select("id");
      controlla(e2, "blocco");
      return (presi ?? []).length > 0 ? "acquisito" : "occupato";
    },
    async rilasciaBlocco() {
      await db.from("demo_pm_stato").update({ blocco_fino_a: null }).eq("id", 1);
    },

    async appuntamentoPerEvento(calendarId, eventId) {
      const { data, error } = await db.from("demo_pm_appuntamenti").select("*").eq("calendar_id", calendarId).eq("calendar_event_id", eventId).maybeSingle();
      controlla(error, "appuntamento");
      return data ? appuntamentoDaRiga(data) : null;
    },
    async appuntamentoPerId(id) {
      const { data, error } = await db.from("demo_pm_appuntamenti").select("*").eq("id", id).maybeSingle();
      controlla(error, "appuntamento");
      return data ? appuntamentoDaRiga(data) : null;
    },
    async inserisciAppuntamento(a) {
      const { data, error } = await db.from("demo_pm_appuntamenti").insert(appuntamentoVersoRiga(a)).select("*").maybeSingle();
      if (error?.code === "23505") return null;
      controlla(error, "inserimento appuntamento");
      return data ? appuntamentoDaRiga(data) : null;
    },
    async aggiornaAppuntamento(id, versioneLetta, patch) {
      const { data, error } = await db
        .from("demo_pm_appuntamenti")
        .update({ ...appuntamentoVersoRiga(patch), aggiornato_il: new Date().toISOString() })
        .eq("id", id)
        .eq("versione", versioneLetta)
        .select("id");
      controlla(error, "aggiornamento appuntamento");
      return (data ?? []).length > 0;
    },
    async aggiornaDatiCommerciali(id, patch, chi) {
      const { error } = await db
        .from("demo_pm_appuntamenti")
        .update({ esito_commerciale: patch.esitoCommerciale, note_interne: patch.noteInterne, esito_aggiornato_il: new Date().toISOString(), esito_aggiornato_da: chi, aggiornato_il: new Date().toISOString() })
        .eq("id", id);
      controlla(error, "esito commerciale");
    },
    async inserisciVersione(v) {
      const { error } = await db.from("demo_pm_versioni").insert(versoRiga(v));
      if (error?.code === "23505") return;
      controlla(error, "versione");
    },
    async versioni(appuntamentoId) {
      const { data, error } = await db.from("demo_pm_versioni").select("*").eq("appuntamento_id", appuntamentoId).order("versione");
      controlla(error, "versioni");
      return (data ?? []).map((r) => daRiga(r));
    },
    async elencoAppuntamenti(f) {
      let q = db.from("demo_pm_appuntamenti").select("*");
      if (f.dal) q = q.gte("inizio", f.dal);
      if (f.al) q = q.lt("inizio", f.al);
      if (f.stato) q = q.eq("stato", f.stato);
      if (f.prova !== undefined) q = q.eq("prova", f.prova);
      if (f.testo) {
        const t = f.testo.replace(/[%,()*\\]/g, " ").trim();
        if (t) q = q.or(`destinatario_email.ilike.%${t}%,destinatario_nome.ilike.%${t}%`);
      }
      const { data, error } = await q.order("inizio", { ascending: false }).limit(f.limite ?? 500);
      controlla(error, "elenco appuntamenti");
      return (data ?? []).map(appuntamentoDaRiga);
    },

    async inserisciComunicazioni(righe) {
      if (righe.length === 0) return 0;
      const { data, error } = await db
        .from("demo_pm_comunicazioni")
        .upsert(righe.map((r) => versoRiga(r)), { onConflict: "appuntamento_id,versione,tipo", ignoreDuplicates: true })
        .select("id");
      controlla(error, "inserimento comunicazioni");
      return (data ?? []).length;
    },
    async comunicazionePerId(id) {
      const { data, error } = await db.from("demo_pm_comunicazioni").select("*").eq("id", id).maybeSingle();
      controlla(error, "comunicazione");
      return data ? daRiga<Comunicazione>(data) : null;
    },
    async comunicazionePerResendId(resendId) {
      const { data, error } = await db.from("demo_pm_comunicazioni").select("*").eq("resend_id", resendId).maybeSingle();
      controlla(error, "comunicazione");
      return data ? daRiga<Comunicazione>(data) : null;
    },
    async comunicazioniDi(ids) {
      if (ids.length === 0) return [];
      const risultato: Comunicazione[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await db.from("demo_pm_comunicazioni").select("*").in("appuntamento_id", ids.slice(i, i + 200));
        controlla(error, "comunicazioni");
        risultato.push(...(data ?? []).map((r) => daRiga<Comunicazione>(r)));
      }
      return risultato;
    },
    async comunicazioniInAttesa(finoA) {
      const { data, error } = await db.from("demo_pm_comunicazioni").select("*").in("stato", ["programmata", "sospesa"]).lte("programmata_per", finoA).order("programmata_per").limit(200);
      controlla(error, "comunicazioni in attesa");
      return (data ?? []).map((r) => daRiga<Comunicazione>(r));
    },
    async comunicazioniInStato(stati, limite) {
      const { data, error } = await db.from("demo_pm_comunicazioni").select("*").in("stato", stati).order("aggiornata_il").limit(limite);
      controlla(error, "comunicazioni per stato");
      return (data ?? []).map((r) => daRiga<Comunicazione>(r));
    },
    async comunicazioniDiProva(limite) {
      const { data, error } = await db.from("demo_pm_comunicazioni").select("*").is("appuntamento_id", null).order("creata_il", { ascending: false }).limit(limite);
      controlla(error, "comunicazioni di prova");
      return (data ?? []).map((r) => daRiga<Comunicazione>(r));
    },
    async aggiornaComunicazioneSe(id, statiAttesi, patch) {
      const { data, error } = await db.from("demo_pm_comunicazioni").update(versoRiga(patch)).eq("id", id).in("stato", statiAttesi).select("*");
      controlla(error, "aggiornamento comunicazione");
      const riga = (data ?? [])[0];
      return riga ? daRiga<Comunicazione>(riga) : null;
    },

    async registraEvento(e) {
      const { error } = await db.from("demo_pm_eventi").insert({
        comunicazione_id: e.comunicazioneId,
        appuntamento_id: e.appuntamentoId,
        tipo: e.tipo,
        fonte: e.fonte,
        id_esterno: e.idEsterno ?? null,
        dati: e.dati,
        occorso_il: e.occorsoIl,
        registrato_da: e.registratoDa ?? null,
        impronta: impronta({ tipo: e.tipo, fonte: e.fonte, dati: e.dati, occorsoIl: e.occorsoIl }),
      });
      if (error?.code === "23505") return false;
      controlla(error, "registro eventi");
      return true;
    },
    async eventiDi(ids) {
      if (ids.length === 0) return [];
      const { data, error } = await db.from("demo_pm_eventi").select("*").in("comunicazione_id", ids).order("occorso_il").order("id");
      controlla(error, "eventi");
      return (data ?? []).map((r) => daRiga<EventoRegistro>(r));
    },
    async eventiDiAppuntamento(id) {
      const { data, error } = await db.from("demo_pm_eventi").select("*").eq("appuntamento_id", id).order("occorso_il").order("id").limit(1000);
      controlla(error, "eventi");
      return (data ?? []).map((r) => daRiga<EventoRegistro>(r));
    },
    async eventiRecenti(limite, fonti) {
      let q = db.from("demo_pm_eventi").select("*");
      if (fonti && fonti.length > 0) q = q.in("fonte", fonti);
      const { data, error } = await q.order("registrato_il", { ascending: false }).limit(limite);
      controlla(error, "eventi recenti");
      return (data ?? []).map((r) => daRiga<EventoRegistro>(r));
    },

    async inserisciEvidenza(e) {
      const { data, error } = await db.from("demo_pm_evidenze").insert(versoRiga(e)).select("*").single();
      controlla(error, "evidenza");
      return daRiga<Evidenza>(data);
    },
    async evidenzeDi(ids) {
      if (ids.length === 0) return [];
      const { data, error } = await db.from("demo_pm_evidenze").select("*").in("comunicazione_id", ids).order("caricata_il");
      controlla(error, "evidenze");
      return (data ?? []).map((r) => daRiga<Evidenza>(r));
    },
    async evidenzaPerId(id) {
      const { data, error } = await db.from("demo_pm_evidenze").select("*").eq("id", id).maybeSingle();
      controlla(error, "evidenza");
      return data ? daRiga<Evidenza>(data) : null;
    },
    async caricaFile(percorso, contenuto, mime) {
      const { error } = await db.storage.from(BUCKET_EVIDENZE).upload(percorso, contenuto, { contentType: mime, upsert: false });
      if (error) throw new Error("caricamento del file non riuscito");
    },
    async scaricaFile(percorso) {
      const { data, error } = await db.storage.from(BUCKET_EVIDENZE).download(percorso);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },

    async registraAudit(chiId, chiEmail, azione, dettagli) {
      const { error } = await db.from("demo_pm_audit").insert({ chi_id: chiId, chi_email: chiEmail, azione, dettagli });
      controlla(error, "audit");
    },
    async audit(limite) {
      const { data, error } = await db.from("demo_pm_audit").select("quando, chi_email, azione, dettagli").order("quando", { ascending: false }).limit(limite);
      controlla(error, "audit");
      return (data ?? []).map((r) => daRiga(r));
    },

    async conservazione(chiEmail, adessoIso) {
      const { data, error } = await db.rpc("demo_pm_conservazione", { p_chi_email: chiEmail, p_adesso: adessoIso });
      if (error?.code === "PGRST202") throw new SchemaAssente();
      controlla(error, "conservazione");
      const riga = (Array.isArray(data) ? data[0] : data) as { appuntamenti?: number; percorsi_file?: string[] } | null;
      return { appuntamenti: riga?.appuntamenti ?? 0, percorsiFile: riga?.percorsi_file ?? [] };
    },
    async eliminaFile(percorsi) {
      for (let i = 0; i < percorsi.length; i += 100) {
        const { error } = await db.storage.from(BUCKET_EVIDENZE).remove(percorsi.slice(i, i + 100));
        if (error) throw new Error("rimozione dei file non riuscita");
      }
    },
  };
}
