// Fornitori dei modelli per gli agenti del motore SEO & GEO (FASE 09 M4).
// - «simulato»: deterministico, costo zero, SOLO nel collaudo locale (SEO_MOTORE_SIMULATO=1, mai su Vercel); uscite marcate.
// - «anthropic»: chiave DEDICATA (SEO_MOTORE_ANTHROPIC_KEY), separata da quella del prodotto; parte solo se il titolare ha attivato il
//   motore, fissato i tetti e la chiave esiste. I tetti li ricontrolla anche il database (seo_job_crea) prima di ogni job.
// Nessun import da Titanium, Tender Intelligence o Newsletter; nessun accesso a documenti dei clienti.
import Anthropic from "@anthropic-ai/sdk";
import { promptAgente, schemaDi, uscitaSimulata, valida, type AgenteModello } from "./agenti";
import type { ConfigMotore, Contesto, ResponsabilitaModello, Uscite } from "./tipi";

type Ambiente = Record<string, string | undefined>;

/**
 * Prezzi in USD per milione di token (listino Anthropic; Fable 5.2 riletto l'11/12/2026). Haiku 5.5: tariffa per richieste fino a 100K
 * token di ingresso (oltre: 0,50 / 2,50; le richieste del motore restano molto sotto, lo garantisce MAX_INGRESSO).
 * AUT-5 BIS: anche la cache. Nessuna richiesta usa cache_control, ma se l'API riportasse token di cache il costo li conta: scrittura al
 * prezzo PIÙ ALTO (cache di 1 ora), lettura al suo prezzo.
 */
export const PREZZI: Record<string, { ingresso: number; uscita: number; scritturaCache: number; letturaCache: number; etichetta: string }> = {
  "claude-opus-5-5": { ingresso: 4, uscita: 20, scritturaCache: 8, letturaCache: 0.2, etichetta: "Claude Opus 5.5" },
  "claude-sonnet-5-5": { ingresso: 2, uscita: 10, scritturaCache: 4, letturaCache: 0.2, etichetta: "Claude Sonnet 5.5" },
  "claude-haiku-5-5": { ingresso: 0.1, uscita: 0.5, scritturaCache: 0.2, letturaCache: 0.01, etichetta: "Claude Haiku 5.5" },
  "claude-fable-5-2": { ingresso: 8, uscita: 40, scritturaCache: 16, letturaCache: 0.2, etichetta: "Claude Fable 5.2" },
};
export const MAX_TOKEN: Record<AgenteModello, number> = { pianificazione: 4000, scrittura: 16000, geo: 4000 };
/** Ingresso massimo stimato per richiesta (caratteri): oltre, la richiesta non parte (protegge tariffa e tetti). */
export const MAX_INGRESSO_CARATTERI = 240_000;
/** Scadenza predefinita di una richiesta senza scadenza esplicita (motore: 300 s come prima di AUT-5 BIS). */
export const SCADENZA_PREDEFINITA_MS = 300_000;
/** Sotto questo margine dalla scadenza la richiesta NON parte: non avrebbe il tempo di concludersi e di essere registrata. */
export const MARGINE_MINIMO_INVIO_MS = 60_000;

/** Modello di una responsabilità: quello dedicato se configurato, altrimenti il predefinito. */
export const modelloPer = (cfg: Pick<ConfigMotore, "modello" | "modelli">, r: ResponsabilitaModello) => cfg.modelli?.[r] || cfg.modello;

/**
 * Token di ingresso stimati (AUT-5 TER, tarata sul primo collaudo reale con Fable 5.2 del 14/12/2026): caratteri / 1,8 + 3000.
 * Misura reale: 67.702 caratteri del dossier strategico = circa 33.190 token fatturati (2,04 caratteri per token, schema compreso);
 * la regola precedente (/ 2,5 + 1000) ne stimava 28.081, cioè il 15% in meno. Questa ne stima 40.613 (+22%): margine prudente.
 */
export const tokenIngressoStimati = (caratteri: number) => Math.ceil(caratteri / 1.8) + 3000;

/** Costo massimo stimato di una richiesta: ingresso stimato + TUTTI i token di uscita ammessi (ragionamento compreso). */
export function stimaRichiesta(modello: string, caratteriIngresso: number, maxUscita: number): number {
  const p = PREZZI[modello];
  if (!p) return 0;
  return arrotonda((tokenIngressoStimati(caratteriIngresso) * p.ingresso + maxUscita * p.uscita) / 1_000_000);
}

/**
 * AUT-5 TER: token di uscita di una richiesta = quanti ne stanno nel tetto per job dopo l'ingresso stimato (a multipli di 1000, con
 * 0,001 USD di margine), al massimo `massimo`. null quando non ne stanno almeno `minimo`: la richiesta NON parte, nessun costo.
 * Così la prenotazione (ingresso stimato + tutta l'uscita ammessa) resta sempre entro il tetto per job.
 */
export function uscitaNelTetto(modello: string, caratteriIngresso: number, tettoPerJobUsd: number, massimo: number, minimo: number): number | null {
  const p = PREZZI[modello];
  if (!p || !(tettoPerJobUsd > 0)) return null;
  const disponibileUsd = tettoPerJobUsd - 0.001 - (tokenIngressoStimati(caratteriIngresso) * p.ingresso) / 1_000_000;
  const n = Math.min(massimo, Math.floor((disponibileUsd * 1_000_000) / p.uscita / 1000) * 1000);
  return n >= minimo ? n : null;
}

/** Utilizzo FINALE di un messaggio (cumulativo: i conteggi dello streaming NON si sommano, vale solo il totale del messaggio). */
export type Utilizzo = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
/** Costo reale: ingresso + scrittura e lettura della cache + uscita (che comprende i token di ragionamento). */
export function costoDaUtilizzo(modello: string, u: Utilizzo): number {
  const p = PREZZI[modello];
  if (!p) throw new Error("modello senza prezzo");
  const n = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);
  return arrotonda((n(u.input_tokens) * p.ingresso + n(u.cache_creation_input_tokens) * p.scritturaCache + n(u.cache_read_input_tokens) * p.letturaCache + n(u.output_tokens) * p.uscita) / 1_000_000);
}

export type OpzioniRichiesta = {
  /** «high» per le due elaborazioni strategiche (AUT-5 BIS); il motore resta «medium». */
  effort?: "medium" | "high";
  /** Ragionamento adattivo esplicito (Claude Fable 5.2 lo applica comunque: mai «disabled», mai budget_tokens). */
  ragionamento?: boolean;
  /** Istante (ms dall'epoca) oltre il quale la richiesta viene interrotta: conta dall'inizio dell'azione, i ping non lo spostano. */
  scadenza?: number;
  /** Solo collaudo simulato: fetch sostituito (nessuna rete). */
  fetch?: typeof fetch;
  /** Solo collaudo simulato: orologio. */
  adesso?: () => number;
  /** Solo collaudo simulato: margine minimo prima della scadenza (in produzione MARGINE_MINIMO_INVIO_MS). */
  margineMinimoMs?: number;
};

/**
 * Errore di una richiesta al modello. `costoUsd`: numero = costo NOTO (0 se la richiesta non è partita o è stata respinta prima della
 * generazione); null = costo INCERTO (la richiesta può essere stata elaborata e fatturata senza che l'utilizzo finale sia arrivato):
 * chi registra il job NON deve scrivere zero e la prenotazione resta.
 */
export class ErroreModello extends Error {
  readonly costoUsd: number | null;
  readonly inviata: boolean;
  constructor(messaggio: string, costoUsd: number | null, inviata: boolean) {
    super(messaggio);
    this.name = "ErroreModello";
    this.costoUsd = costoUsd;
    this.inviata = inviata;
  }
}

/**
 * AUT-5 BIS RELEASE: rifiuti PRIMA DELL'ESECUZIONE riconoscibili con certezza. Solo una risposta HTTP vera (con intestazioni), arrivata
 * prima di `message_start`, con uno di questi stati E il tipo d'errore corrispondente nel corpo: richiesta non valida, autenticazione,
 * fatturazione, permessi, risorsa o modello inesistente, richiesta troppo grande, limite di frequenza. Tutto il resto resta a costo
 * INCERTO (prenotazione mantenuta): altri 4xx o 4xx senza tipo riconosciuto, 408/409/499, 5xx, 529 (sovraccarico), errori dentro il
 * flusso, scadenze, interruzioni, errori di rete. Un costo incerto si chiarisce solo con dati consolidati o con conferma del fornitore.
 */
export const RIFIUTI_PRIMA_DELL_ESECUZIONE: Readonly<Record<number, string>> = {
  400: "invalid_request_error",
  401: "authentication_error",
  402: "billing_error",
  403: "permission_error",
  404: "not_found_error",
  413: "request_too_large",
  429: "rate_limit_error",
};
export function rifiutoPrimaDellEsecuzione(e: unknown): boolean {
  const x = e as { status?: unknown; type?: unknown; headers?: unknown; error?: { error?: { type?: unknown } } } | null;
  if (!x || typeof x.status !== "number" || !x.headers) return false; // senza risposta HTTP (rete, flusso, interruzione) mai certo
  const atteso = RIFIUTI_PRIMA_DELL_ESECUZIONE[x.status];
  const tipo = typeof x.type === "string" ? x.type : x.error?.error?.type;
  return !!atteso && tipo === atteso;
}

/**
 * UNICO punto con l'SDK dei modelli: una richiesta con uscita in JSON vincolata a uno schema, in STREAMING (AUT-5 BIS: le elaborazioni
 * lunghe superano i limiti di una richiesta sincrona). Nessun nuovo tentativo dell'SDK (maxRetries 0) né del codice. La scadenza è
 * ASSOLUTA: un temporizzatore unico interrompe richiesta e streaming, i ping non lo rinnovano. Il costo si legge SOLO dal messaggio
 * finale. Il contenuto esterno arriva come DATO nel messaggio utente, mai nelle istruzioni.
 */
export async function richiestaJson(modello: string, chiave: string, sistema: string, utente: string, schema: object, maxUscita: number, opz: OpzioniRichiesta = {}): Promise<EsitoModello> {
  const adesso = opz.adesso ?? Date.now;
  const p = PREZZI[modello];
  if (!chiave || !p) throw new ErroreModello("fornitore non configurato", 0, false);
  if (sistema.length + utente.length > MAX_INGRESSO_CARATTERI) throw new ErroreModello("ingresso troppo lungo per una richiesta", 0, false);
  const restante = (opz.scadenza ?? adesso() + SCADENZA_PREDEFINITA_MS) - adesso();
  if (restante < (opz.margineMinimoMs ?? MARGINE_MINIMO_INVIO_MS)) throw new ErroreModello("tempo insufficiente prima della scadenza: richiesta non inviata", 0, false);
  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), restante);
  let iniziato = false; // message_start ricevuto: da qui il modello sta generando
  try {
    const client = new Anthropic({ apiKey: chiave, maxRetries: 0, timeout: restante, ...(opz.fetch ? { fetch: opz.fetch } : {}) });
    const flusso = client.messages.stream(
      {
        model: modello,
        max_tokens: maxUscita,
        system: sistema,
        messages: [{ role: "user", content: utente }],
        ...(opz.ragionamento ? { thinking: { type: "adaptive" as const } } : {}),
        output_config: { effort: opz.effort ?? "medium", format: { type: "json_schema", schema: schema as Record<string, unknown> } },
      },
      { signal: controllo.signal, maxRetries: 0, timeout: restante },
    );
    flusso.on("streamEvent", (e) => {
      if (e.type === "message_start") iniziato = true;
    });
    let r: Awaited<ReturnType<typeof flusso.finalMessage>>;
    try {
      r = await flusso.finalMessage();
    } catch (e) {
      const status = (e as { status?: number }).status;
      const scaduta = controllo.signal.aborted;
      if (!iniziato && !scaduta && rifiutoPrimaDellEsecuzione(e)) throw new ErroreModello(`richiesta respinta dall'API prima dell'esecuzione (HTTP ${status}, ${RIFIUTI_PRIMA_DELL_ESECUZIONE[status as number]})`, 0, true);
      const motivo = scaduta
        ? "scadenza raggiunta: richiesta interrotta"
        : iniziato
          ? "streaming interrotto prima della fine del messaggio"
          : typeof status === "number"
            ? `risposta HTTP ${status} non classificabile come rifiuto prima dell'esecuzione`
            : "errore di rete o del servizio senza risposta completa";
      throw new ErroreModello(`${motivo} (${e instanceof Error ? e.message.slice(0, 160) : "errore"}): costo INCERTO, prenotazione mantenuta`, null, true);
    }
    // AUT-5 BIS RELEASE: il modello EFFETTIVAMENTE usato deve essere quello autorizzato (anche una sua versione datata); altrimenti
    // nessuna uscita registrata, costo dal listino del modello restituito se noto, altrimenti INCERTO
    const usato = String(r.model ?? "");
    if (usato !== modello && !usato.startsWith(`${modello}-`)) {
      const c = PREZZI[usato] ? costoDaUtilizzo(usato, r.usage) : null;
      throw new ErroreModello(`modello restituito «${usato.slice(0, 60)}» diverso da quello autorizzato «${modello}»: nessuna uscita registrata${c === null ? ", costo INCERTO" : ""}`, c, true);
    }
    const costoUsd = costoDaUtilizzo(modello, r.usage);
    const cache = r.usage.cache_read_input_tokens || r.usage.cache_creation_input_tokens ? `, cache ${r.usage.cache_creation_input_tokens ?? 0} scritti / ${r.usage.cache_read_input_tokens ?? 0} letti` : "";
    const dettaglio = `${usato}: ${r.usage.input_tokens} token in ingresso, ${r.usage.output_tokens} in uscita (ragionamento compreso)${cache}`;
    if (r.stop_reason === "refusal") throw new ErroreModello("il modello ha rifiutato la richiesta", costoUsd, true);
    if (r.stop_reason === "max_tokens") throw new ErroreModello("uscita troncata (limite di token): nessuna proposta registrata", costoUsd, true);
    if (r.stop_reason !== "end_turn" && r.stop_reason !== "stop_sequence") throw new ErroreModello(`messaggio non concluso (${r.stop_reason ?? "motivo assente"})`, costoUsd, true);
    const testo = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    try {
      return { uscita: JSON.parse(testo), costoUsd, dettaglio };
    } catch {
      throw new ErroreModello("uscita non in JSON", costoUsd, true);
    }
  } finally {
    clearTimeout(timer);
  }
}

export type EsitoModello = { uscita: unknown; costoUsd: number; dettaglio: string };
export interface FornitoreMotore {
  id: "simulato" | "anthropic";
  modello: string;
  /** Costo MASSIMO stimato del job (ingresso stimato + tutti i token di uscita ammessi). */
  stima(a: AgenteModello, ctx: Contesto, prec: Uscite): number;
  esegui(a: AgenteModello, ctx: Contesto, prec: Uscite): Promise<EsitoModello>;
}

const arrotonda = (x: number) => Math.ceil(x * 10_000) / 10_000;

export function stimaCosto(modello: string, a: AgenteModello, ctx: Contesto, prec: Uscite): number {
  const p = PREZZI[modello];
  if (!p) return 0;
  const { sistema, utente } = promptAgente(a, ctx, prec);
  const tokenIngresso = tokenIngressoStimati(sistema.length + utente.length);
  return arrotonda((tokenIngresso * p.ingresso + MAX_TOKEN[a] * p.uscita) / 1_000_000);
}

export const fornitoreSimulato: FornitoreMotore = {
  id: "simulato",
  modello: "simulato",
  stima: () => 0,
  async esegui(a, ctx, prec) {
    return { uscita: valida(a, uscitaSimulata(a, ctx, prec), ctx), costoUsd: 0, dettaglio: "uscita simulata deterministica" };
  },
};

/** Fornitore Anthropic; `modelli` sceglie il modello per agente (FASE 09 BIS), `modello` resta il predefinito. */
export function fornitoreAnthropic(modello: string, env: Ambiente, modelli: ConfigMotore["modelli"] = {}, opz: OpzioniRichiesta = {}): FornitoreMotore {
  const di = (a: AgenteModello) => modelli?.[a] || modello;
  return {
    id: "anthropic",
    modello,
    stima: (a, ctx, prec) => stimaCosto(di(a), a, ctx, prec),
    async esegui(a, ctx, prec) {
      const { sistema, utente } = promptAgente(a, ctx, prec);
      const r = await richiestaJson(di(a), env.SEO_MOTORE_ANTHROPIC_KEY ?? "", sistema, utente, schemaDi(a, ctx), MAX_TOKEN[a], opz);
      try {
        return { ...r, uscita: valida(a, r.uscita, ctx) };
      } catch (e) {
        // risposta arrivata e costo NOTO: un'uscita non valida non rende il costo incerto (e non si ripete la richiesta)
        throw new ErroreModello(`uscita non valida: ${e instanceof Error ? e.message.slice(0, 200) : "errore"}`, r.costoUsd, true);
      }
    },
  };
}

/** Perché il motore NON può partire con questa configurazione (vuoto = può partire). */
export function motiviBloccoMotore(cfg: ConfigMotore, env: Ambiente, spesoMeseUsd: number, stimaPipelineUsd: number): string[] {
  const m: string[] = [];
  if (cfg.fornitore === "simulato") {
    if (env.VERCEL || env.NODE_ENV === "production" || env.SEO_MOTORE_SIMULATO !== "1") m.push("il fornitore simulato è ammesso solo nel collaudo locale (SEO_MOTORE_SIMULATO=1)");
    return m;
  }
  if (!cfg.attivo) m.push("motore non attivato dal titolare");
  if (!(cfg.tettoPerJobUsd > 0)) m.push("tetto per job a zero");
  if (!(cfg.tettoMensileUsd > 0)) m.push("tetto mensile a zero");
  if (!PREZZI[cfg.modello]) m.push(`modello «${cfg.modello}» non previsto`);
  for (const [r, x] of Object.entries(cfg.modelli ?? {})) if (x && !PREZZI[x]) m.push(`modello «${x}» per «${r}» non previsto`);
  if (!env.SEO_MOTORE_ANTHROPIC_KEY) m.push("chiave dedicata assente nell'ambiente (SEO_MOTORE_ANTHROPIC_KEY)");
  if (cfg.tettoMensileUsd > 0 && spesoMeseUsd + stimaPipelineUsd > cfg.tettoMensileUsd) m.push("tetto mensile insufficiente per la pipeline");
  return m;
}

/**
 * `opz.scadenza` (AUT-2): istante ASSOLUTO comune a tutte le richieste dell'azione, sotto il limite della funzione su Vercel (le pagine
 * del motore, delle elaborazioni e delle revisioni hanno maxDuration 800 s). Oltre la scadenza nessuna richiesta parte (costo zero certo); una richiesta
 * interrotta dalla scadenza resta a costo INCERTO.
 */
export function fornitoreDa(cfg: ConfigMotore, env: Ambiente, opz: OpzioniRichiesta = {}): FornitoreMotore {
  return cfg.fornitore === "anthropic" ? fornitoreAnthropic(cfg.modello, env, cfg.modelli, opz) : fornitoreSimulato;
}

/** Limite prudenziale delle azioni del motore e dei passi delle elaborazioni: 800 s di funzione meno 80 s per letture e registrazioni. */
export const LIMITE_AZIONE_MOTORE_MS = 720_000;
