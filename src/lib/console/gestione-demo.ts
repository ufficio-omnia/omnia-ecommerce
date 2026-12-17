import { createAdminClient } from "@/lib/supabase/admin";
import { SchemaAssente, archivioSupabase, type ArchivioPromemoria } from "@/lib/demo-promemoria/archivio";
import { ambienteInvio, configurazionePromemoria, permessoInvio } from "@/lib/demo-promemoria/calcoli";
import { configurazioneGoogle } from "@/lib/demo-promemoria/calendario";
import { reportsAttivo } from "@/lib/demo-promemoria/google-reports";
import { cinqueComunicazioni } from "@/lib/demo-promemoria/presentazione";
import {
  MINUTO_MS,
  STATI_COMUNICAZIONE,
  type Appuntamento,
  type Comunicazione,
  type EventoRegistro,
  type Evidenza,
  type Impostazioni,
  type StatoComunicazione,
  type StatoSync,
} from "@/lib/demo-promemoria/tipi";

// Gestione Demo — letture della console (tabelle demo_pm_* della migrazione 0155). Solo la console le usa, sempre DOPO il controllo admin
// della pagina o della route. Prima della migrazione le tabelle non ci sono: si risponde «schema_assente» e la pagina lo dice. Nessuna
// scrittura qui: le scritture sono nelle azioni (src/app/site-console/azioni/gestione-demo.ts), ognuna con la propria riga di audit.

export type Lettura<T> = { stato: "ok"; dati: T } | { stato: "schema_assente" } | { stato: "errore"; messaggio: string };

export function archivioConsole(): ArchivioPromemoria {
  return archivioSupabase(createAdminClient());
}

async function leggi<T>(f: (a: ArchivioPromemoria) => Promise<T>): Promise<Lettura<T>> {
  try {
    return { stato: "ok", dati: await f(archivioConsole()) };
  } catch (e) {
    if (e instanceof SchemaAssente) return { stato: "schema_assente" };
    // niente dettagli: un messaggio d'errore potrebbe contenere dati
    return { stato: "errore", messaggio: "Lettura dei dati della Gestione Demo non riuscita (errore imprevisto)." };
  }
}

// ── Configurazione del deploy: SOLO sì/no e modalità, mai valori segreti ─────────────────────────────────────────────────
export type Configurazione = {
  deployAttivo: boolean;
  inviiDeploy: boolean;
  ambiente: string;
  invioReale: { possibile: boolean; motivo: string | null };
  google: boolean;
  googleReports: boolean;
  resendChiave: boolean;
  webhookSegreto: boolean;
  cronSegreto: boolean;
  destinatariAutorizzati: string[];
  titoloDemo: string;
  giorniStorico: number;
};

export function configurazioneDeploy(env: Record<string, string | undefined> = process.env): Configurazione {
  const config = configurazionePromemoria(env);
  const amb = ambienteInvio(env);
  return {
    deployAttivo: env.DEMO_PROMEMORIA_ATTIVO === "1",
    inviiDeploy: env.DEMO_PROMEMORIA_INVII === "1",
    ambiente: env.VERCEL_ENV ?? "locale",
    invioReale: amb.modo === "reale" ? { possibile: true, motivo: null } : { possibile: false, motivo: amb.motivo },
    google: configurazioneGoogle(env) !== null,
    googleReports: reportsAttivo(env),
    resendChiave: Boolean(env.RESEND_API_KEY?.trim()),
    webhookSegreto: Boolean(env.RESEND_DEMO_WEBHOOK_SECRET?.trim()),
    cronSegreto: Boolean(env.CRON_SECRET?.trim()),
    destinatariAutorizzati: config.destinatariAutorizzati,
    titoloDemo: config.titolo.source,
    giorniStorico: config.giorniStorico,
  };
}

// Che cosa succederebbe OGGI a un promemoria dovuto per un prospect qualunque (non autorizzato) e per un indirizzo autorizzato.
export function modalitaEffettiva(imp: Impostazioni, env: Record<string, string | undefined> = process.env): { prospect: string; autorizzato: string } {
  const config = configurazionePromemoria(env);
  const descrivi = (destinatario: string | null) => {
    if (env.DEMO_PROMEMORIA_ATTIVO !== "1") return "nessuna elaborazione (interruttore del deploy spento)";
    const p = permessoInvio(env, imp, destinatario, config);
    return p.modo === "reale" ? "INVIO REALE" : p.modo === "simulato" ? `simulazione — ${p.motivo}` : `bloccato — ${p.motivo}`;
  };
  return { prospect: descrivi("prospect-non-autorizzato@esempio.invalid"), autorizzato: descrivi(config.destinatariAutorizzati[0] ?? null) };
}

// ── Cruscotto ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Cruscotto = {
  impostazioni: Impostazioni;
  stato: StatoSync;
  prossimi: { appuntamento: Appuntamento; comunicazioni: Comunicazione[] }[];
  prossimiPromemoria: { appuntamento: Appuntamento; comunicazione: Comunicazione }[];
  conteggi: Record<StatoComunicazione, number>;
  appuntamenti30: number;
  problemi: { appuntamento: Appuntamento | null; comunicazione: Comunicazione }[];
};

const STATI_PROBLEMA: StatoComunicazione[] = ["sospesa", "incerta", "non_recapitata", "rifiutata", "in_invio"];

export function leggiCruscotto(adessoMs: number): Promise<Lettura<Cruscotto>> {
  return leggi(async (a) => {
    const [impostazioni, stato] = await Promise.all([a.leggiImpostazioni(), a.leggiStato()]);
    const adesso = new Date(adessoMs).toISOString();
    const prossimiApp = await a.elencoAppuntamenti({ dal: adesso, al: new Date(adessoMs + 7 * 24 * 60 * MINUTO_MS).toISOString(), stato: "confermato", limite: 100 });
    const recenti = await a.elencoAppuntamenti({ dal: new Date(adessoMs - 30 * 24 * 60 * MINUTO_MS).toISOString(), al: new Date(adessoMs + 60 * 24 * 60 * MINUTO_MS).toISOString(), limite: 500 });
    const comunicazioni = await a.comunicazioniDi(recenti.map((x) => x.id));
    const perApp = (id: string) => comunicazioni.filter((c) => c.appuntamentoId === id);
    const conteggi = Object.fromEntries(STATI_COMUNICAZIONE.map((s) => [s, 0])) as Record<StatoComunicazione, number>;
    for (const c of comunicazioni) if (!c.prova) conteggi[c.stato]++;
    const prossimiPromemoria = prossimiApp
      .flatMap((ap) => perApp(ap.id).filter((c) => (c.stato === "programmata" || c.stato === "sospesa") && c.versione === ap.versione).map((c) => ({ appuntamento: ap, comunicazione: c })))
      .sort((x, y) => Date.parse(x.comunicazione.programmataPer ?? "") - Date.parse(y.comunicazione.programmataPer ?? ""))
      .slice(0, 12);
    const inProblema = await a.comunicazioniInStato(STATI_PROBLEMA, 50);
    const problemi: Cruscotto["problemi"] = [];
    for (const c of inProblema) {
      // «in invio» è un problema solo se dura (un giro normale lo chiude in pochi secondi)
      if (c.stato === "in_invio" && adessoMs - Date.parse(c.ultimoTentativoIl ?? c.aggiornataIl) < 5 * MINUTO_MS) continue;
      problemi.push({ appuntamento: c.appuntamentoId ? (recenti.find((x) => x.id === c.appuntamentoId) ?? (await a.appuntamentoPerId(c.appuntamentoId))) : null, comunicazione: c });
    }
    return {
      impostazioni,
      stato,
      prossimi: [...prossimiApp].reverse().slice(0, 10).map((ap) => ({ appuntamento: ap, comunicazioni: perApp(ap.id) })),
      prossimiPromemoria,
      conteggi,
      appuntamenti30: recenti.filter((x) => Date.parse(x.inizio) <= adessoMs && !x.prova).length,
      problemi,
    };
  });
}

// ── Prenotazioni ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export type FiltroPrenotazioni = { vista: "prossime" | "passate" | "annullate" | "prova" | "tutte"; testo: string };

export function filtroDaParametri(p: { vista?: string; q?: string }): FiltroPrenotazioni {
  const viste: FiltroPrenotazioni["vista"][] = ["prossime", "passate", "annullate", "prova", "tutte"];
  return { vista: viste.includes(p.vista as FiltroPrenotazioni["vista"]) ? (p.vista as FiltroPrenotazioni["vista"]) : "prossime", testo: (p.q ?? "").slice(0, 80) };
}

export type RigaPrenotazione = { appuntamento: Appuntamento; cinque: ReturnType<typeof cinqueComunicazioni> };

export function leggiPrenotazioni(f: FiltroPrenotazioni, adessoMs: number): Promise<Lettura<RigaPrenotazione[]>> {
  return leggi(async (a) => {
    const adesso = new Date(adessoMs).toISOString();
    const base = { testo: f.testo || undefined, limite: 300 };
    const elenco =
      f.vista === "prossime"
        ? await a.elencoAppuntamenti({ ...base, dal: adesso, stato: "confermato", prova: false })
        : f.vista === "passate"
          ? await a.elencoAppuntamenti({ ...base, al: adesso, prova: false })
          : f.vista === "annullate"
            ? await a.elencoAppuntamenti({ ...base, stato: "annullato" })
            : f.vista === "prova"
              ? await a.elencoAppuntamenti({ ...base, prova: true })
              : await a.elencoAppuntamenti(base);
    const ordinato = f.vista === "prossime" ? [...elenco].reverse() : elenco;
    const comunicazioni = await a.comunicazioniDi(ordinato.map((x) => x.id));
    return ordinato.map((ap) => ({ appuntamento: ap, cinque: cinqueComunicazioni(ap, comunicazioni) }));
  });
}

export type DettaglioPrenotazione = {
  appuntamento: Appuntamento;
  versioni: Awaited<ReturnType<ArchivioPromemoria["versioni"]>>;
  comunicazioni: Comunicazione[];
  cinque: ReturnType<typeof cinqueComunicazioni>;
  eventi: EventoRegistro[];
  evidenze: Evidenza[];
};

export function leggiPrenotazione(id: string): Promise<Lettura<DettaglioPrenotazione | null>> {
  return leggi(async (a) => {
    const appuntamento = await a.appuntamentoPerId(id);
    if (!appuntamento) return null;
    const [versioni, comunicazioni] = await Promise.all([a.versioni(id), a.comunicazioniDi([id])]);
    const ids = comunicazioni.map((c) => c.id);
    const [eventi, evidenze] = await Promise.all([a.eventiDiAppuntamento(id), a.evidenzeDi(ids)]);
    return { appuntamento, versioni, comunicazioni, cinque: cinqueComunicazioni(appuntamento, comunicazioni), eventi, evidenze };
  });
}

// ── Registro comunicazioni ───────────────────────────────────────────────────────────────────────────────────────────────
export type FiltroRegistro = { dal: string | null; al: string | null; stato: StatoComunicazione | null; prova: boolean };

export function filtroRegistroDaParametri(p: { dal?: string; al?: string; stato?: string; prova?: string }): FiltroRegistro {
  const data = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
  return { dal: data(p.dal), al: data(p.al), stato: STATI_COMUNICAZIONE.includes(p.stato as StatoComunicazione) ? (p.stato as StatoComunicazione) : null, prova: p.prova === "1" };
}

export type RigaRegistro = { appuntamento: Appuntamento | null; comunicazione: Comunicazione };

// Le date del filtro sono giorni di calendario: si prendono larghi (±1 giorno in UTC) e si lascia la precisione alla pagina.
export function leggiRegistro(f: FiltroRegistro, adessoMs: number): Promise<Lettura<RigaRegistro[]>> {
  return leggi(async (a) => {
    const dal = f.dal ? new Date(Date.parse(f.dal) - 86_400_000).toISOString() : new Date(adessoMs - 90 * 86_400_000).toISOString();
    const al = f.al ? new Date(Date.parse(f.al) + 2 * 86_400_000).toISOString() : new Date(adessoMs + 60 * 86_400_000).toISOString();
    const appuntamenti = await a.elencoAppuntamenti({ dal, al, prova: f.prova ? undefined : false, limite: 500 });
    const comunicazioni = await a.comunicazioniDi(appuntamenti.map((x) => x.id));
    const righe: RigaRegistro[] = comunicazioni.map((c) => ({ appuntamento: appuntamenti.find((x) => x.id === c.appuntamentoId) ?? null, comunicazione: c }));
    if (f.prova) for (const c of await a.comunicazioniDiProva(100)) righe.push({ appuntamento: null, comunicazione: c });
    return righe
      .filter((r) => !f.stato || r.comunicazione.stato === f.stato)
      .sort((x, y) => Date.parse(y.appuntamento?.inizio ?? y.comunicazione.creataIl) - Date.parse(x.appuntamento?.inizio ?? x.comunicazione.creataIl) || x.comunicazione.tipo.localeCompare(y.comunicazione.tipo));
  });
}

// ── Diagnostica ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Diagnostica = {
  impostazioni: Impostazioni;
  stato: StatoSync;
  eventiSistema: EventoRegistro[];
  eventiProvider: EventoRegistro[];
  audit: Awaited<ReturnType<ArchivioPromemoria["audit"]>>;
  prove: Comunicazione[];
};

export function leggiDiagnostica(): Promise<Lettura<Diagnostica>> {
  return leggi(async (a) => {
    const [impostazioni, stato, eventiSistema, eventiProvider, audit, prove] = await Promise.all([
      a.leggiImpostazioni(),
      a.leggiStato(),
      a.eventiRecenti(60, ["sistema", "google_calendar"]),
      a.eventiRecenti(60, ["resend_api", "resend_webhook", "resend_registro", "google_reports"]),
      a.audit(60),
      a.comunicazioniDiProva(30),
    ]);
    return { impostazioni, stato, eventiSistema, eventiProvider, audit, prove };
  });
}

export function leggiImpostazioniConsole(): Promise<Lettura<{ impostazioni: Impostazioni; stato: StatoSync; prove: Comunicazione[] }>> {
  return leggi(async (a) => {
    const [impostazioni, stato, prove] = await Promise.all([a.leggiImpostazioni(), a.leggiStato(), a.comunicazioniDiProva(10)]);
    return { impostazioni, stato, prove };
  });
}
