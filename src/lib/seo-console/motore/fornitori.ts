// Fornitori dei modelli per gli agenti del motore SEO & GEO (FASE 09 M4).
// - «simulato»: deterministico, costo zero, SOLO nel collaudo locale (SEO_MOTORE_SIMULATO=1, mai su Vercel); uscite marcate.
// - «anthropic»: chiave DEDICATA (SEO_MOTORE_ANTHROPIC_KEY), separata da quella del prodotto; parte solo se il titolare ha attivato il
//   motore, fissato i tetti e la chiave esiste. I tetti li ricontrolla anche il database (seo_job_crea) prima di ogni job.
// Nessun import da Titanium, Tender Intelligence o Newsletter; nessun accesso a documenti dei clienti.
import Anthropic from "@anthropic-ai/sdk";
import { SCHEMI, promptAgente, uscitaSimulata, valida, type AgenteModello } from "./agenti";
import type { ConfigMotore, Contesto, Uscite } from "./tipi";

type Ambiente = Record<string, string | undefined>;

/** Prezzi in USD per milione di token (listino Anthropic letto il 03/12/2026). */
export const PREZZI: Record<string, { ingresso: number; uscita: number; etichetta: string }> = {
  "claude-opus-5-5": { ingresso: 4, uscita: 20, etichetta: "Claude Opus 5.5" },
  "claude-sonnet-5-5": { ingresso: 2, uscita: 10, etichetta: "Claude Sonnet 5.5" },
};
export const MAX_TOKEN: Record<AgenteModello, number> = { pianificazione: 4000, scrittura: 16000, geo: 4000 };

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

export function fornitoreAnthropic(modello: string, env: Ambiente): FornitoreMotore {
  return {
    id: "anthropic",
    modello,
    stima: (a, ctx, prec) => stimaCosto(modello, a, ctx, prec),
    async esegui(a, ctx, prec) {
      const chiave = env.SEO_MOTORE_ANTHROPIC_KEY;
      const p = PREZZI[modello];
      if (!chiave || !p) throw new Error("fornitore non configurato");
      const client = new Anthropic({ apiKey: chiave, maxRetries: 1, timeout: 300_000 });
      const { sistema, utente } = promptAgente(a, ctx, prec);
      const r = await client.messages.create({
        model: modello,
        max_tokens: MAX_TOKEN[a],
        system: sistema,
        messages: [{ role: "user", content: utente }],
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMI[a] as Record<string, unknown> } },
      });
      const costoUsd = arrotonda((r.usage.input_tokens * p.ingresso + r.usage.output_tokens * p.uscita) / 1_000_000);
      if (r.stop_reason === "refusal") throw Object.assign(new Error("il modello ha rifiutato la richiesta"), { costoUsd });
      if (r.stop_reason === "max_tokens") throw Object.assign(new Error("uscita troncata (limite di token)"), { costoUsd });
      const testo = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      let json: unknown;
      try {
        json = JSON.parse(testo);
      } catch {
        throw Object.assign(new Error("uscita non in JSON"), { costoUsd });
      }
      return { uscita: valida(a, json, ctx), costoUsd, dettaglio: `${r.usage.input_tokens} token in ingresso, ${r.usage.output_tokens} in uscita` };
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
  if (!env.SEO_MOTORE_ANTHROPIC_KEY) m.push("chiave dedicata assente nell'ambiente (SEO_MOTORE_ANTHROPIC_KEY)");
  if (cfg.tettoMensileUsd > 0 && spesoMeseUsd + stimaPipelineUsd > cfg.tettoMensileUsd) m.push("tetto mensile insufficiente per la pipeline");
  return m;
}

export function fornitoreDa(cfg: ConfigMotore, env: Ambiente): FornitoreMotore {
  return cfg.fornitore === "anthropic" ? fornitoreAnthropic(cfg.modello, env) : fornitoreSimulato;
}
