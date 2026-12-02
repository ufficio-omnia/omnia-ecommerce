// Chiamate alle API di Google per la console SEO & GEO (FASE 08 BIS): cache PERSISTENTE e condivisa tra le istanze Vercel, deduplicazione
// concorrente (in processo + prenotazione nel database), retry limitati, contatori atomici dei tentativi. Solo server.
//
// Regole:
// - nessun polling, nessun cron: si chiama Google solo su comando esplicito dell'amministratore («Aggiorna»/«Ispeziona»). Aprire una
//   pagina legge SOLO la cache (anche scaduta, segnalata come «non aggiornata»): nessuna chiamata, nessuna scrittura;
// - stessa richiesta contemporanea → una sola chiamata: nella stessa istanza (mappa in memoria) e tra istanze (prenotazione atomica
//   della chiave nel database); chi non ottiene la prenotazione restituisce il dato precedente con l'avviso «aggiornamento in corso»;
// - 429 e 5xx → al massimo 2 nuovi tentativi con attesa crescente; 403 e altri 4xx → nessun nuovo tentativo;
// - OGNI tentativo HTTP effettivo è contato con un contatore atomico per giorno (Europe/Rome) e API, sotto un tetto prudenziale.
//   Sono contatori INTERNI: non sono il consumo globale delle quote Google (che può includere altri usi della stessa proprietà).
import type { FornitoreToken } from "./credenziali";

export type Api = "searchAnalytics" | "urlInspection" | "sitemaps" | "ga4";

/** Tetti interni prudenziali giornalieri (URL Inspection: limite pubblicato 2.000/giorno per proprietà). Modificabili in un punto. */
export const TETTI_GIORNALIERI: Record<Api, number> = { searchAnalytics: 1_000, urlInspection: 500, sitemaps: 200, ga4: 1_000 };

export type Esito<T> =
  | { ok: true; dati: T; daCache: boolean; acquisitoIl: string; nonAggiornato?: boolean; avviso?: string }
  | { ok: false; errore: string; stato?: number; precedente?: { dati: T; acquisitoIl: string } };

export type VoceCache = { dati: unknown; acquisitoIl: string; scadeIl: string };
/** Riga della cache con l'ultimo ERRORE (FASE 09): anche righe senza dato acquisito. */
export type StatoVoceCache = { dati?: unknown; acquisitoIl?: string | null; scadeIl?: string | null; errore?: string | null; erroreIl?: string | null };

/** Dove vivono cache, prenotazioni e contatori. Memoria (sviluppo e collaudi) o Supabase (tabelle seo_google_*), stessa interfaccia. */
export interface ArchivioGoogle {
  leggi(chiave: string): Promise<VoceCache | null>;
  /** Più chiavi in una sola lettura (pagine con molte righe: mai una query per riga). */
  leggiMolti(chiavi: string[]): Promise<Map<string, VoceCache>>;
  /** Dato E ultimo errore per chiave (anche righe con il solo errore). */
  statiMolti(chiavi: string[]): Promise<Map<string, StatoVoceCache>>;
  scrivi(chiave: string, api: Api, dati: unknown, acquisitoIl: Date, scadeIl: Date): Promise<void>;
  /** true = questa istanza ha la prenotazione e può chiamare Google. */
  prenota(chiave: string, api: Api, secondi: number): Promise<boolean>;
  rilascia(chiave: string, errore?: string): Promise<void>;
  /** Contatore atomico: true = tentativo consentito (e già contato). */
  consuma(api: Api, tetto: number): Promise<boolean>;
  tentativiOggi(): Promise<Record<Api, number>>;
}

export type Orologio = { adesso: () => number; attendi: (ms: number) => Promise<void> };
const OROLOGIO_REALE: Orologio = { adesso: () => Date.now(), attendi: (ms) => new Promise((r) => setTimeout(r, ms)) };

export const giornoRoma = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(ms));

export class ArchivioMemoria implements ArchivioGoogle {
  private cache = new Map<string, VoceCache>();
  private prenotazioni = new Map<string, number>();
  private conteggi = new Map<string, number>();
  private errori = new Map<string, { errore: string; erroreIl: string }>();
  constructor(private readonly orologio: Orologio = OROLOGIO_REALE) {}
  async leggi(chiave: string) {
    return this.cache.get(chiave) ?? null;
  }
  async leggiMolti(chiavi: string[]) {
    return new Map(chiavi.flatMap((k) => (this.cache.has(k) ? [[k, this.cache.get(k)!] as const] : [])));
  }
  async statiMolti(chiavi: string[]) {
    const out = new Map<string, StatoVoceCache>();
    for (const k of chiavi) {
      const c = this.cache.get(k);
      const e = this.errori.get(k);
      if (c || e) out.set(k, { ...(c ?? {}), ...(e ?? {}) });
    }
    return out;
  }
  async scrivi(chiave: string, _api: Api, dati: unknown, acquisitoIl: Date, scadeIl: Date) {
    this.cache.set(chiave, { dati, acquisitoIl: acquisitoIl.toISOString(), scadeIl: scadeIl.toISOString() });
  }
  async prenota(chiave: string, _api: Api, secondi: number) {
    const fino = this.prenotazioni.get(chiave);
    if (fino && fino > this.orologio.adesso()) return false;
    this.prenotazioni.set(chiave, this.orologio.adesso() + secondi * 1000);
    return true;
  }
  async rilascia(chiave: string, errore?: string) {
    this.prenotazioni.delete(chiave);
    // come seo_google_rilascia: l'errore resta finché non ne arriva uno nuovo (la classificazione confronta le date)
    if (errore) this.errori.set(chiave, { errore: errore.slice(0, 300), erroreIl: new Date(this.orologio.adesso()).toISOString() });
  }
  async consuma(api: Api, tetto: number) {
    const k = `${giornoRoma(this.orologio.adesso())}:${api}`;
    const n = this.conteggi.get(k) ?? 0;
    if (n >= tetto) return false;
    this.conteggi.set(k, n + 1);
    return true;
  }
  async tentativiOggi() {
    const g = giornoRoma(this.orologio.adesso());
    const out = {} as Record<Api, number>;
    for (const api of Object.keys(TETTI_GIORNALIERI) as Api[]) out[api] = this.conteggi.get(`${g}:${api}`) ?? 0;
    return out;
  }
}

type Richiesta = { api: Api; chiave: string; url: string; token: FornitoreToken; corpo?: unknown; ttlMs: number };

export class ClientGoogle {
  private inCorso = new Map<string, Promise<Esito<unknown>>>();
  constructor(
    readonly archivio: ArchivioGoogle,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly orologio: Orologio = OROLOGIO_REALE,
  ) {}

  /** Tentativi di oggi per API, rispetto ai tetti interni. */
  async quote(): Promise<Record<Api, { tentativi: number; tetto: number }>> {
    const t = await this.archivio.tentativiOggi();
    const out = {} as Record<Api, { tentativi: number; tetto: number }>;
    for (const api of Object.keys(TETTI_GIORNALIERI) as Api[]) out[api] = { tentativi: t[api] ?? 0, tetto: TETTI_GIORNALIERI[api] };
    return out;
  }

  /** Solo lettura della cache (per aprire le pagine): anche scaduta, con l'indicazione «non aggiornato». Mai una chiamata. */
  async inCache<T>(chiave: string): Promise<Extract<Esito<T>, { ok: true }> | null> {
    const v = await this.archivio.leggi(chiave);
    if (!v) return null;
    const scaduto = Date.parse(v.scadeIl) <= this.orologio.adesso();
    return { ok: true, dati: v.dati as T, daCache: true, acquisitoIl: v.acquisitoIl, ...(scaduto ? { nonAggiornato: true, avviso: "Dato scaduto: premi «Aggiorna»." } : {}) };
  }

  /** Dato e ultimo errore per molte chiavi, con una sola lettura (per gli stati delle ispezioni e delle sitemap). */
  async statiMolti(chiavi: string[]): Promise<Map<string, StatoVoceCache>> {
    return chiavi.length ? this.archivio.statiMolti(chiavi) : new Map();
  }

  /** Come inCache, per molte chiavi con una sola lettura. */
  async inCacheMolti<T>(chiavi: string[]): Promise<Map<string, Extract<Esito<T>, { ok: true }>>> {
    const voci = chiavi.length ? await this.archivio.leggiMolti(chiavi) : new Map<string, VoceCache>();
    const out = new Map<string, Extract<Esito<T>, { ok: true }>>();
    for (const [k, v] of voci) {
      const scaduto = Date.parse(v.scadeIl) <= this.orologio.adesso();
      out.set(k, { ok: true, dati: v.dati as T, daCache: true, acquisitoIl: v.acquisitoIl, ...(scaduto ? { nonAggiornato: true } : {}) });
    }
    return out;
  }

  /** Acquisizione su comando: rispetta la cache valida salvo `forza`, deduplica, conta i tentativi. */
  async richiedi<T>(opz: Richiesta & { forza?: boolean }): Promise<Esito<T>> {
    if (!opz.forza) {
      const v = await this.inCache<T>(opz.chiave);
      if (v && !v.nonAggiornato) return v;
    }
    const gia = this.inCorso.get(opz.chiave);
    if (gia) return gia as Promise<Esito<T>>;
    const p = this.conPrenotazione<T>(opz).finally(() => this.inCorso.delete(opz.chiave));
    this.inCorso.set(opz.chiave, p as Promise<Esito<unknown>>);
    return p;
  }

  private async conPrenotazione<T>(opz: Richiesta): Promise<Esito<T>> {
    const precedente = await this.archivio.leggi(opz.chiave);
    // durata della prenotazione: più lunga del caso peggiore (3 tentativi + attese) per non chiamare due volte
    if (!(await this.archivio.prenota(opz.chiave, opz.api, 90))) {
      if (precedente) return { ok: true, dati: precedente.dati as T, daCache: true, acquisitoIl: precedente.acquisitoIl, nonAggiornato: true, avviso: "Aggiornamento già in corso da un'altra richiesta: mostro il dato precedente." };
      return { ok: false, errore: "Aggiornamento già in corso da un'altra richiesta: riprova tra poco." };
    }
    let errore: string | undefined;
    try {
      const e = await this.esegui<T>(opz);
      if (!e.ok) {
        errore = e.errore;
        return precedente ? { ...e, precedente: { dati: precedente.dati as T, acquisitoIl: precedente.acquisitoIl } } : e;
      }
      return e;
    } finally {
      await this.archivio.rilascia(opz.chiave, errore);
    }
  }

  private async esegui<T>(opz: Richiesta): Promise<Esito<T>> {
    const token = await opz.token();
    if (!token) return { ok: false, errore: "Accesso a Google non riuscito: controlla la configurazione del service account." };
    for (let tentativo = 0; tentativo <= 2; tentativo++) {
      if (!(await this.archivio.consuma(opz.api, TETTI_GIORNALIERI[opz.api]))) {
        return { ok: false, errore: `Tetto interno giornaliero raggiunto per ${opz.api} (${TETTI_GIORNALIERI[opz.api]} tentativi): riprova domani.` };
      }
      let risposta: Response;
      try {
        risposta = await this.fetchFn(opz.url, {
          method: opz.corpo === undefined ? "GET" : "POST",
          headers: { Authorization: `Bearer ${token}`, ...(opz.corpo === undefined ? {} : { "Content-Type": "application/json" }) },
          body: opz.corpo === undefined ? undefined : JSON.stringify(opz.corpo),
          cache: "no-store",
        });
      } catch {
        if (tentativo < 2) {
          await this.orologio.attendi(1000 * 2 ** tentativo);
          continue;
        }
        return { ok: false, errore: "Google non raggiungibile." };
      }
      if (risposta.ok) {
        const dati = (await risposta.json()) as T;
        const ora = this.orologio.adesso();
        await this.archivio.scrivi(opz.chiave, opz.api, dati, new Date(ora), new Date(ora + opz.ttlMs));
        return { ok: true, dati, daCache: false, acquisitoIl: new Date(ora).toISOString() };
      }
      if ((risposta.status === 429 || risposta.status >= 500) && tentativo < 2) {
        await this.orologio.attendi(1000 * 2 ** tentativo);
        continue;
      }
      // il corpo dell'errore di Google non si mostra (può contenere dettagli della proprietà): solo lo stato
      return {
        ok: false,
        errore:
          risposta.status === 403 ? "Accesso negato dalla proprietà Google: controlla i permessi del service account."
          : risposta.status === 429 ? "Google ha limitato le richieste (429): riprova più tardi."
          : `Google ha risposto ${risposta.status}.`,
        stato: risposta.status,
      };
    }
    return { ok: false, errore: "Tentativi esauriti." };
  }
}
