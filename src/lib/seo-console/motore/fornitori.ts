// Fornitori dei modelli per gli agenti del motore SEO & GEO (FASE 09 M4).
// - «simulato»: deterministico, costo zero, SOLO nel collaudo locale (SEO_MOTORE_SIMULATO=1, mai su Vercel); uscite marcate.
// - «anthropic»: chiave DEDICATA (SEO_MOTORE_ANTHROPIC_KEY), separata da quella del prodotto; parte solo se il titolare ha attivato il
//   motore, fissato i tetti e la chiave esiste. I tetti li ricontrolla anche il database (seo_job_crea) prima di ogni job.
// Nessun import da Titanium, Tender Intelligence o Newsletter; nessun accesso a documenti dei clienti.
import Anthropic from "@anthropic-ai/sdk";
import { SCHEMI, promptAgente, uscitaSimulata, valida, type AgenteModello } from "./agenti";
import type { ConfigMotore, Contesto, ResponsabilitaModello, Uscite } from "./tipi";

type Ambiente = Record<string, string | undefined>;

/**
 * Prezzi in USD per milione di token (listino Anthropic letto il 03/12/2026, documentazione dell'SDK in uso). Haiku 5.5: tariffa per
 * richieste fino a 100K token di ingresso (oltre: 0,50 / 2,50; le richieste del motore restano molto sotto, lo garantisce MAX_INGRESSO).
 */
export const PREZZI: Record<string, { ingresso: number; uscita: number; etichetta: string }> = {
  "claude-opus-5-5": { ingresso: 4, uscita: 20, etichetta: "Claude Opus 5.5" },
  "claude-sonnet-5-5": { ingresso: 2, uscita: 10, etichetta: "Claude Sonnet 5.5" },
  "claude-haiku-5-5": { ingresso: 0.1, uscita: 0.5, etichetta: "Claude Haiku 5.5" },
  "claude-fable-5-2": { ingresso: 8, uscita: 40, etichetta: "Claude Fable 5.2" },
};
export const MAX_TOKEN: Record<AgenteModello, number> = { pianificazione: 4000, scrittura: 16000, geo: 4000 };
/** Ingresso massimo stimato per richiesta (caratteri): oltre, la richiesta non parte (protegge tariffa e tetti). */
export const MAX_INGRESSO_CARATTERI = 240_000;

/** Modello di una responsabilità: quello dedicato se configurato, altrimenti il predefinito. */
export const modelloPer = (cfg: Pick<ConfigMotore, "modello" | "modelli">, r: ResponsabilitaModello) => cfg.modelli?.[r] || cfg.modello;

/** Costo massimo stimato di una richiesta: ingresso (caratteri / 3) + tutti i token di uscita ammessi. */
export function stimaRichiesta(modello: string, caratteriIngresso: number, maxUscita: number): number {
  const p = PREZZI[modello];
  if (!p) return 0;
  return arrotonda(((Math.ceil(caratteriIngresso / 3) + 200) * p.ingresso + maxUscita * p.uscita) / 1_000_000);
}

/**
 * UNICO punto con l'SDK dei modelli: una richiesta con uscita in JSON vincolata a uno schema. Errori con il costo già speso, così i
 * tentativi e la spesa del mese restano esatti. Il contenuto esterno arriva come DATO nel messaggio utente, mai nelle istruzioni.
 */
export async function richiestaJson(modello: string, chiave: string, sistema: string, utente: string, schema: object, maxUscita: number): Promise<EsitoModello> {
  const p = PREZZI[modello];
  if (!chiave || !p) throw new Error("fornitore non configurato");
  if (sistema.length + utente.length > MAX_INGRESSO_CARATTERI) throw new Error("ingresso troppo lungo per una richiesta");
  const client = new Anthropic({ apiKey: chiave, maxRetries: 1, timeout: 300_000 });
  const r = await client.messages.create({
    model: modello,
    max_tokens: maxUscita,
    system: sistema,
    messages: [{ role: "user", content: utente }],
    output_config: { effort: "medium", format: { type: "json_schema", schema: schema as Record<string, unknown> } },
  });
  const costoUsd = arrotonda((r.usage.input_tokens * p.ingresso + r.usage.output_tokens * p.uscita) / 1_000_000);
  if (r.stop_reason === "refusal") throw Object.assign(new Error("il modello ha rifiutato la richiesta"), { costoUsd });
  if (r.stop_reason === "max_tokens") throw Object.assign(new Error("uscita troncata (limite di token)"), { costoUsd });
  const testo = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return { uscita: JSON.parse(testo), costoUsd, dettaglio: `${modello}: ${r.usage.input_tokens} token in ingresso, ${r.usage.output_tokens} in uscita` };
  } catch {
    throw Object.assign(new Error("uscita non in JSON"), { costoUsd });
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
  const tokenIngresso = Math.ceil((sistema.length + utente.length) / 3) + 200;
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
export function fornitoreAnthropic(modello: string, env: Ambiente, modelli: ConfigMotore["modelli"] = {}): FornitoreMotore {
  const di = (a: AgenteModello) => modelli?.[a] || modello;
  return {
    id: "anthropic",
    modello,
    stima: (a, ctx, prec) => stimaCosto(di(a), a, ctx, prec),
    async esegui(a, ctx, prec) {
      const { sistema, utente } = promptAgente(a, ctx, prec);
      const r = await richiestaJson(di(a), env.SEO_MOTORE_ANTHROPIC_KEY ?? "", sistema, utente, SCHEMI[a], MAX_TOKEN[a]);
      return { ...r, uscita: valida(a, r.uscita, ctx) };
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

export function fornitoreDa(cfg: ConfigMotore, env: Ambiente): FornitoreMotore {
  return cfg.fornitore === "anthropic" ? fornitoreAnthropic(cfg.modello, env, cfg.modelli) : fornitoreSimulato;
}
