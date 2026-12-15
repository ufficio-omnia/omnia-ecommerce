// Orchestratore della pipeline «bozza» (FASE 09 M4). Modulo PURO: il registro dei job è iniettato (DB in produzione, memoria nelle prove).
// Sequenza fissa, un job per agente. Prima di ogni job: controllo dell'annullamento e creazione del job (il database rifiuta i job oltre i
// tetti). Ogni uscita passa dal post-processing deterministico. Un errore ferma la pipeline.
// AUT-2 (protezioni economiche di AUT-5 riusate): UNA sola richiesta per agente, mai un nuovo tentativo automatico; il costo di un errore
// è quello NOTO (anche zero certo) oppure INCERTO (null): un costo incerto non diventa mai zero, la prenotazione del job resta e un job a
// pagamento dall'esito incerto blocca le richieste successive finché il titolare non lo riconcilia.
// L'ultimo job (QA) si chiude «in attesa di revisione»: la bozza nel CMS la crea una persona.
import type { Confronto } from "../cms/workflow";
import { AGENTI_MOTORE, PIPELINE_BOZZA, collegamentiInterni, eModello, qaEComposizione, qualitaEditoriale, ricercaTecnica, verificaFonti, type AgentePipeline } from "./agenti";
import { costoDaErrore } from "./esecuzione-strategica";
import type { FornitoreMotore } from "./fornitori";
import { pulisciOggetto } from "./postprocesso";
import type { Contesto, Uscite } from "./tipi";

export type StatoEsito = "in_esecuzione" | "completato" | "fallito" | "in_attesa_di_revisione";
export interface RegistroJob {
  crea(agente: AgentePipeline, ingresso: Record<string, unknown>, fornitore: string, costoStimatoUsd: number, versione: string): Promise<string>;
  /** costoUsd null = INCERTO: il database conserva la prenotazione (costo stimato) finché il titolare non riconcilia. */
  esito(id: string, stato: StatoEsito, uscita: Record<string, unknown> | null, errore: string | null, costoUsd: number | null): Promise<void>;
  annullata(): Promise<boolean>;
  /** Job a pagamento con esito o costo NON chiuso che bloccano una nuova richiesta (messaggio), null se nessuno. Assente = nessun controllo (prove). */
  bloccoIncerti?(): Promise<string | null>;
}

export type EsitoPipeline = { stato: "in_attesa_di_revisione" | "fallita" | "annullata" | "rifiutata"; agente: AgentePipeline | null; messaggio: string; costoUsd: number; costoIncerto: boolean; uscite: Uscite };

/** costoUsd = costo NOTO (somma dei noti); costoIncerto = almeno una richiesta dal costo non conosciuto (prenotazione mantenuta). */
export type EsitoAgente = { ok: true; costoUsd: number; costoIncerto: false; saltato?: boolean } | { ok: false; stato: "fallita" | "rifiutata"; messaggio: string; costoUsd: number; costoIncerto: boolean };

/**
 * UN agente della pipeline (AUT-6A BIS): crea il job, esegue UNA richiesta (AUT-2: nessun nuovo tentativo automatico), registra l'esito
 * con il costo noto o INCERTO e scrive l'uscita in «u». Usato dalla pipeline sincrona e dall'elaborazione a passi, che conserva «u» nel
 * checkpoint (anche dopo un passo fallito) e riprende senza ripetere gli agenti già conclusi.
 */
export async function eseguiAgente(a: AgentePipeline, ctx: Contesto, fornitore: FornitoreMotore, reg: RegistroJob, u: Uscite, altri: Confronto[]): Promise<EsitoAgente> {
  const modello = eModello(a);
  const aPagamento = modello && fornitore.id !== "simulato";
  if (aPagamento && reg.bloccoIncerti) {
    const blocco = await reg.bloccoIncerti();
    if (blocco) return { ok: false, stato: "rifiutata", messaggio: blocco, costoUsd: 0, costoIncerto: false };
  }
  const stima = modello ? fornitore.stima(a, ctx, u) : 0;
  const ingresso = { brief: ctx.brief, precedenti: Object.keys(u), oggi: ctx.oggi, ...(modello ? { modello: fornitore.modello } : {}) };
  let id: string;
  try {
    id = await reg.crea(a, ingresso, modello ? fornitore.id : "deterministico", stima, AGENTI_MOTORE[a].versione);
  } catch (e) {
    return { ok: false, stato: "rifiutata", messaggio: e instanceof Error ? e.message : "job rifiutato", costoUsd: 0, costoIncerto: false };
  }
  // costo NOTO finché nessuna richiesta è partita (zero); null dall'invio alla risposta: un errore in quel tratto è INCERTO, salvo rifiuto certo
  let speso: number | null = 0;
  try {
    await reg.esito(id, "in_esecuzione", null, null, null);
    const modifiche: string[] = [];
    let uscita: unknown;
    let dettaglio = "regole deterministiche";
    if (modello) {
      let r;
      speso = null;
      try {
        r = await fornitore.esegui(a, ctx, u);
      } catch (e) {
        speso = fornitore.id === "simulato" ? 0 : costoDaErrore(e);
        throw e;
      }
      speso = r.costoUsd;
      uscita = pulisciOggetto(r.uscita, modifiche);
      dettaglio = r.dettaglio;
    } else uscita = eseguiDeterministico(a, ctx, u, fornitore.id === "simulato", altri);
    (u as Record<string, unknown>)[a] = uscita;
    await reg.esito(id, a === "qa" ? "in_attesa_di_revisione" : "completato", { ...(uscita as object), _motore: { dettaglio, modifiche: [...new Set(modifiche)], tentativi: 1 } }, null, modello ? speso : 0);
    return { ok: true, costoUsd: speso ?? 0, costoIncerto: false };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : "errore").slice(0, 400);
    try {
      await reg.esito(id, "fallito", null, msg, speso);
    } catch {
      // esito non registrato: il job resta aperto con la prenotazione e blocca le richieste successive
    }
    const incerto = speso === null;
    return { ok: false, stato: "fallita", messaggio: `${msg}${incerto ? " — costo INCERTO: prenotazione mantenuta, nessun nuovo tentativo automatico" : " — nessun nuovo tentativo automatico"}`, costoUsd: speso ?? 0, costoIncerto: incerto };
  }
}

export async function eseguiPipeline(ctx: Contesto, fornitore: FornitoreMotore, reg: RegistroJob, altri: Confronto[]): Promise<EsitoPipeline> {
  const u: Uscite = {};
  let costo = 0;
  for (const a of PIPELINE_BOZZA) {
    if (await reg.annullata()) return { stato: "annullata", agente: a, messaggio: "pipeline annullata da una persona", costoUsd: costo, costoIncerto: false, uscite: u };
    const r = await eseguiAgente(a, ctx, fornitore, reg, u, altri);
    costo += r.costoUsd;
    if (!r.ok) return { stato: r.stato, agente: a, messaggio: r.messaggio, costoUsd: costo, costoIncerto: r.costoIncerto, uscite: u };
  }
  return { stato: "in_attesa_di_revisione", agente: null, messaggio: "bozza pronta per la revisione", costoUsd: costo, costoIncerto: false, uscite: u };
}

/**
 * AUT-2 BIS - pipeline A PASSI (revisione A1): riparte dalle uscite già registrate («u», ricostruite dai job conclusi), esegue gli agenti
 * mancanti in ordine e si ferma DOPO una richiesta a pagamento: ogni richiesta del server resta così sotto il limite della funzione
 * (300 s) qualunque sia la durata del modello. Gli agenti già conclusi non si ripetono mai (nessun costo doppio).
 */
export type EsitoPasso = EsitoPipeline | { stato: "in_corso"; agente: AgentePipeline; messaggio: string; costoUsd: number; costoIncerto: false; uscite: Uscite };
export async function avanzaPipeline(ctx: Contesto, fornitore: FornitoreMotore, reg: RegistroJob, u: Uscite, altri: Confronto[]): Promise<EsitoPasso> {
  let costo = 0;
  const mancanti = PIPELINE_BOZZA.filter((a) => !(a in u));
  for (const [i, a] of mancanti.entries()) {
    if (await reg.annullata()) return { stato: "annullata", agente: a, messaggio: "pipeline annullata da una persona", costoUsd: costo, costoIncerto: false, uscite: u };
    const r = await eseguiAgente(a, ctx, fornitore, reg, u, altri);
    costo += r.costoUsd;
    if (!r.ok) return { stato: r.stato, agente: a, messaggio: r.messaggio, costoUsd: costo, costoIncerto: r.costoIncerto, uscite: u };
    const prossimo = mancanti[i + 1];
    if (prossimo && eModello(a) && fornitore.id !== "simulato") return { stato: "in_corso", agente: prossimo, messaggio: `agente «${a}» concluso: prosegui con «${prossimo}»`, costoUsd: costo, costoIncerto: false, uscite: u };
  }
  return { stato: "in_attesa_di_revisione", agente: null, messaggio: "proposta pronta per la revisione", costoUsd: costo, costoIncerto: false, uscite: u };
}

/** Uscite già registrate di una pipeline (job conclusi), senza i metadati del motore: base della ripresa a passi. */
export function usciteDaJob(job: { agente: string; stato: string; uscita: Record<string, unknown> | null }[]): Uscite {
  const u: Record<string, unknown> = {};
  const conclusi = job.filter((j) => (PIPELINE_BOZZA as readonly string[]).includes(j.agente) && j.uscita && (j.stato === "completato" || j.stato === "in_attesa_di_revisione"));
  for (const j of conclusi) {
    const { _motore, ...resto } = j.uscita!;
    void _motore;
    u[j.agente] = resto;
  }
  return u as Uscite;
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
