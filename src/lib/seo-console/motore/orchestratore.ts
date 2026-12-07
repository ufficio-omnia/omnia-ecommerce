// Orchestratore della pipeline «bozza» (FASE 09 M4). Modulo PURO: il registro dei job è iniettato (DB in produzione, memoria nelle prove).
// Sequenza fissa, un job per agente. Prima di ogni job: controllo dell'annullamento e creazione del job (il database rifiuta i job oltre i
// tetti). Ogni uscita passa dal post-processing deterministico. Un errore ferma la pipeline (al massimo 2 tentativi per i modelli).
// L'ultimo job (QA) si chiude «in attesa di revisione»: la bozza nel CMS la crea una persona.
import type { Confronto } from "../cms/workflow";
import { AGENTI_MOTORE, PIPELINE_BOZZA, collegamentiInterni, eModello, qaEComposizione, qualitaEditoriale, ricercaTecnica, verificaFonti, type AgentePipeline } from "./agenti";
import type { FornitoreMotore } from "./fornitori";
import { pulisciOggetto } from "./postprocesso";
import type { Contesto, Uscite } from "./tipi";

export type StatoEsito = "in_esecuzione" | "completato" | "fallito" | "in_attesa_di_revisione";
export interface RegistroJob {
  crea(agente: AgentePipeline, ingresso: Record<string, unknown>, fornitore: string, costoStimatoUsd: number, versione: string): Promise<string>;
  esito(id: string, stato: StatoEsito, uscita: Record<string, unknown> | null, errore: string | null, costoUsd: number | null): Promise<void>;
  annullata(): Promise<boolean>;
}

export type EsitoPipeline = { stato: "in_attesa_di_revisione" | "fallita" | "annullata" | "rifiutata"; agente: AgentePipeline | null; messaggio: string; costoUsd: number; uscite: Uscite };

export type EsitoAgente = { ok: true; costoUsd: number } | { ok: false; stato: "fallita" | "rifiutata"; messaggio: string; costoUsd: number };

/**
 * UN agente della pipeline (AUT-6A BIS): crea il job, esegue (al massimo 2 tentativi per i modelli), registra l'esito e scrive l'uscita
 * in «u». Usato dalla pipeline sincrona e dall'elaborazione a passi, che conserva «u» nel checkpoint e riprende senza ripetere gli agenti.
 */
export async function eseguiAgente(a: AgentePipeline, ctx: Contesto, fornitore: FornitoreMotore, reg: RegistroJob, u: Uscite, altri: Confronto[]): Promise<EsitoAgente> {
  const modello = eModello(a);
  const stima = modello ? fornitore.stima(a, ctx, u) : 0;
  const ingresso = { brief: ctx.brief, precedenti: Object.keys(u), oggi: ctx.oggi, ...(modello ? { modello: fornitore.modello } : {}) };
  let id: string;
  try {
    id = await reg.crea(a, ingresso, modello ? fornitore.id : "deterministico", stima, AGENTI_MOTORE[a].versione);
  } catch (e) {
    return { ok: false, stato: "rifiutata", messaggio: e instanceof Error ? e.message : "job rifiutato", costoUsd: 0 };
  }
  await reg.esito(id, "in_esecuzione", null, null, null);
  let tentativi = 0;
  let costo = 0;
  for (;;) {
    tentativi++;
    let speso = 0;
    try {
      const modifiche: string[] = [];
      let uscita: unknown;
      let dettaglio = "regole deterministiche";
      if (modello) {
        const r = await fornitore.esegui(a, ctx, u);
        speso = r.costoUsd;
        uscita = pulisciOggetto(r.uscita, modifiche);
        dettaglio = r.dettaglio;
      } else uscita = eseguiDeterministico(a, ctx, u, fornitore.id === "simulato", altri);
      costo += speso;
      (u as Record<string, unknown>)[a] = uscita;
      await reg.esito(id, a === "qa" ? "in_attesa_di_revisione" : "completato", { ...(uscita as object), _motore: { dettaglio, modifiche: [...new Set(modifiche)], tentativi } }, null, modello ? speso : 0);
      return { ok: true, costoUsd: costo };
    } catch (e) {
      const s = Number((e as { costoUsd?: number }).costoUsd ?? 0) || speso;
      costo += s;
      const msg = (e instanceof Error ? e.message : "errore").slice(0, 400);
      if (modello && tentativi < 2) continue;
      await reg.esito(id, "fallito", null, msg, modello ? s : 0);
      return { ok: false, stato: "fallita", messaggio: msg, costoUsd: costo };
    }
  }
}

export async function eseguiPipeline(ctx: Contesto, fornitore: FornitoreMotore, reg: RegistroJob, altri: Confronto[]): Promise<EsitoPipeline> {
  const u: Uscite = {};
  let costo = 0;
  for (const a of PIPELINE_BOZZA) {
    if (await reg.annullata()) return { stato: "annullata", agente: a, messaggio: "pipeline annullata da una persona", costoUsd: costo, uscite: u };
    const r = await eseguiAgente(a, ctx, fornitore, reg, u, altri);
    costo += r.costoUsd;
    if (!r.ok) return { stato: r.stato, agente: a, messaggio: r.messaggio, costoUsd: costo, uscite: u };
  }
  return { stato: "in_attesa_di_revisione", agente: null, messaggio: "bozza pronta per la revisione", costoUsd: costo, uscite: u };
}

function eseguiDeterministico(a: AgentePipeline, ctx: Contesto, u: Uscite, simulata: boolean, altri: Confronto[]): unknown {
  switch (a) {
    case "ricerca-tecnica":
      return ricercaTecnica(ctx);
    case "collegamenti":
      return collegamentiInterni(ctx);
    case "fonti":
      return verificaFonti(ctx, u);
    case "qualita":
      return qualitaEditoriale(ctx, u);
    case "qa":
      return qaEComposizione(ctx, u, simulata, altri);
    default:
      throw new Error(`agente ${a} non deterministico`);
  }
}
