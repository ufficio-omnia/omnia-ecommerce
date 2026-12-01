// Chiamate alle API di Google per la console SEO & GEO (FASE 08): cache, deduplicazione, retry limitati con backoff, contatore delle
// quote. Solo server. `fetchFn` e l'orologio si sostituiscono nei test (nessuna rete nei collaudi).
//
// Regole:
// - nessun polling: si chiama Google solo su richiesta esplicita dell'amministratore («Aggiorna») o quando la cache è scaduta e la pagina
//   la chiede; aprire una pagina con dati in cache NON produce chiamate;
// - richieste identiche contemporanee → una sola chiamata (deduplicazione);
// - errori 429 e 5xx → al massimo 2 nuovi tentativi, con attesa crescente; mai su 4xx diversi da 429;
// - quota: contatore per API e per giorno (UTC), con un tetto prudenziale sotto i limiti ufficiali; superato il tetto non si chiama.
//
// La cache qui è in memoria (per istanza del server). La cache persistente proposta è la tabella seo_cache_google (SQL proposto, NON
// applicato): con un solo amministratore e aggiornamenti manuali la memoria basta per il collaudo.

export type Api = "searchAnalytics" | "urlInspection" | "sitemaps" | "ga4";

/**
 * Tetti prudenziali giornalieri (sotto i limiti pubblicati da Google: URL Inspection 2.000 richieste al giorno per proprietà; Search
 * Analytics e GA4 hanno limiti per minuto e token di quota). Modificabili in un punto solo.
 */
export const TETTI_GIORNALIERI: Record<Api, number> = { searchAnalytics: 1_000, urlInspection: 500, sitemaps: 200, ga4: 1_000 };

export type Esito<T> = { ok: true; dati: T; daCache: boolean; acquisitoIl: string } | { ok: false; errore: string; stato?: number };

type Voce = { dati: unknown; acquisitoIl: string; scade: number };

export type Orologio = { adesso: () => number; attendi: (ms: number) => Promise<void> };
const OROLOGIO_REALE: Orologio = { adesso: () => Date.now(), attendi: (ms) => new Promise((r) => setTimeout(r, ms)) };

export class ClientGoogle {
  private cache = new Map<string, Voce>();
  private inCorso = new Map<string, Promise<Esito<unknown>>>();
  private conteggi = new Map<string, number>();
  constructor(
    private readonly fetchFn: typeof fetch = fetch,
    private readonly orologio: Orologio = OROLOGIO_REALE,
  ) {}

  /** Chiamate fatte oggi (UTC) per API: per l'indicatore delle quote. */
  quote(): Record<Api, { usate: number; tetto: number }> {
    const giorno = new Date(this.orologio.adesso()).toISOString().slice(0, 10);
    const out = {} as Record<Api, { usate: number; tetto: number }>;
    for (const api of Object.keys(TETTI_GIORNALIERI) as Api[]) out[api] = { usate: this.conteggi.get(`${giorno}:${api}`) ?? 0, tetto: TETTI_GIORNALIERI[api] };
    return out;
  }

  /** Dati in cache, senza chiamare Google (per aprire le pagine senza consumare quota). */
  inCache<T>(chiave: string): Esito<T> | null {
    const v = this.cache.get(chiave);
    return v ? { ok: true, dati: v.dati as T, daCache: true, acquisitoIl: v.acquisitoIl } : null;
  }

  async richiedi<T>(opz: { api: Api; chiave: string; url: string; token: string; corpo?: unknown; ttlMs: number; forza?: boolean }): Promise<Esito<T>> {
    const ora = this.orologio.adesso();
    const v = this.cache.get(opz.chiave);
    if (v && !opz.forza && v.scade > ora) return { ok: true, dati: v.dati as T, daCache: true, acquisitoIl: v.acquisitoIl };
    const gia = this.inCorso.get(opz.chiave);
    if (gia) return gia as Promise<Esito<T>>;
    const p = this.esegui<T>(opz).finally(() => this.inCorso.delete(opz.chiave));
    this.inCorso.set(opz.chiave, p as Promise<Esito<unknown>>);
    return p;
  }

  private async esegui<T>(opz: { api: Api; chiave: string; url: string; token: string; corpo?: unknown; ttlMs: number }): Promise<Esito<T>> {
    const giorno = new Date(this.orologio.adesso()).toISOString().slice(0, 10);
    const chiaveQuota = `${giorno}:${opz.api}`;
    for (let tentativo = 0; tentativo <= 2; tentativo++) {
      const usate = this.conteggi.get(chiaveQuota) ?? 0;
      if (usate >= TETTI_GIORNALIERI[opz.api]) return { ok: false, errore: `Tetto giornaliero prudenziale raggiunto per ${opz.api} (${usate}/${TETTI_GIORNALIERI[opz.api]}): riprova domani.` };
      this.conteggi.set(chiaveQuota, usate + 1);
      let risposta: Response;
      try {
        risposta = await this.fetchFn(opz.url, {
          method: opz.corpo === undefined ? "GET" : "POST",
          headers: { Authorization: `Bearer ${opz.token}`, ...(opz.corpo === undefined ? {} : { "Content-Type": "application/json" }) },
          body: opz.corpo === undefined ? undefined : JSON.stringify(opz.corpo),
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
        const acquisitoIl = new Date(this.orologio.adesso()).toISOString();
        this.cache.set(opz.chiave, { dati, acquisitoIl, scade: this.orologio.adesso() + opz.ttlMs });
        return { ok: true, dati, daCache: false, acquisitoIl };
      }
      if ((risposta.status === 429 || risposta.status >= 500) && tentativo < 2) {
        await this.orologio.attendi(1000 * 2 ** tentativo);
        continue;
      }
      // il corpo dell'errore di Google non si mostra (può contenere dettagli della proprietà): solo lo stato
      return { ok: false, errore: risposta.status === 403 ? "Accesso negato dalla proprietà Google: controlla i permessi." : `Google ha risposto ${risposta.status}.`, stato: risposta.status };
    }
    return { ok: false, errore: "Tentativi esauriti." };
  }
}

/** Un solo client per istanza del server (cache e contatori condivisi tra le richieste della stessa istanza). */
let condiviso: ClientGoogle | null = null;
export function clientGoogle(): ClientGoogle {
  condiviso ??= new ClientGoogle();
  return condiviso;
}
