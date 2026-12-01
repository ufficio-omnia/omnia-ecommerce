// Lotti di pubblicazione e procedura semplificata di approvazione (FASE 07). Modulo puro.
//
// Una sola riga per lotto: quando il titolare autorizza un lotto si aggiunge la sua approvazione in APPROVAZIONI_LOTTI (ruolo, data,
// riferimento al documento di autorizzazione, ambiti verificati). Il registro la applica a TUTTE le pagine del lotto: stato «pubblicata»,
// data di pubblicazione, approvazione aziendale e verifiche per ambito. Niente decine di passaggi manuali, nessuna pagina dimenticata.
//
// REGOLA: qui si registrano solo approvazioni EFFETTIVAMENTE ricevute. Finché un lotto non ha la sua riga, le sue pagine restano
// «in revisione» e in produzione rispondono 404. I controlli automatici (scripts/verifica-registro-seo.ts) bloccano comunque la
// pubblicazione se la pagina contiene blocchi che richiedono un ambito non coperto (es. un'interpretazione senza parere legale).
import type { AmbitoVerifica, ControlloDocumentale, RuoloInterno } from "./registro-tipi";

export type IdLotto = "A" | "A2" | "B1" | "B2" | "C1" | "C2" | "D" | "E" | "PE";

export type Lotto = {
  titolo: string;
  /** Tranche di rilascio proposta (FASE 07, sezione I); 0 = già online, null = fuori dalle tranche. */
  tranche: 0 | 1 | 2 | null;
  /** id delle schede del registro. */
  pagine: string[];
};

export const LOTTI: Record<IdLotto, Lotto> = {
  A: {
    titolo: "Lotto A – Soluzioni (online dal 30/11/2026)",
    tranche: 0,
    pagine: ["software-gare-appalto", "offerta-tecnica", "analisi-documenti-gara", "ai-specialistica-vs-ai-generica"],
  },
  B1: {
    titolo: "Lotto B1 – Settori",
    tranche: 1,
    pagine: ["settori", "settore-pulizie-sanificazione", "settore-facility-management", "settore-facchinaggio", "settore-ausiliariato"],
  },
  B2: { titolo: "Lotto B2 – Portierato e vigilanza", tranche: 1, pagine: ["settore-portierato-vigilanza"] },
  E: {
    titolo: "Lotto E – OMNIA AI Free Tools",
    tranche: 1,
    pagine: [
      "strumenti",
      "strumento-codici-cpv",
      "strumento-calcolo-ribasso",
      "strumento-calcolo-punteggio-gara",
      "strumento-calcolo-scadenze",
      "strumento-calcolo-riparametrazione",
      "strumento-calcolo-iva",
      "strumento-conversione-ore-minuti",
      "strumento-calcolo-incidenza-percentuale",
    ],
  },
  C1: {
    titolo: "Lotto C1 – Knowledge Center",
    tranche: 2,
    pagine: ["guide", "guida-offerta-tecnica", "guida-esempio-offerta-tecnica", "guida-ufficio-gare", "guida-disciplinare", "guida-capitolato"],
  },
  C2: {
    titolo: "Lotto C2 – Guide normative",
    tranche: 2,
    pagine: ["guida-oepv", "guida-criteri-valutazione", "guida-riparametrazione", "guida-cam-pulizie", "guida-clausola-sociale"],
  },
  D: {
    titolo: "Lotto D – Glossario",
    tranche: 2,
    pagine: [
      "glossario",
      "glossario-stazione-appaltante",
      "glossario-operatore-economico",
      "glossario-codice-cpv",
      "glossario-oepv",
      "glossario-rup",
      "glossario-bdncp",
      "glossario-alta-intensita-manodopera",
      "glossario-soglia-di-sbarramento",
      "glossario-sopralluogo",
      "glossario-chiarimenti",
    ],
  },
  PE: { titolo: "Politica editoriale", tranche: 2, pagine: ["politica-editoriale"] },
  A2: {
    titolo: "Lotto A2 – Pagine che restano in revisione",
    tranche: null,
    pagine: ["revisione-offerta-tecnica", "piano-di-lavoro-pulizie", "chi-siamo"],
  },
};

export type ApprovazioneLotto = {
  da: RuoloInterno;
  /** Data dell'autorizzazione (AAAA-MM-GG): diventa la data di pubblicazione delle pagine del lotto. */
  il: string;
  /** Documento o messaggio che contiene l'autorizzazione. */
  riferimento: string;
  /**
   * Revisioni UMANE effettivamente svolte per il lotto, oltre all'approvazione aziendale. Vuoto se non ce ne sono state: l'approvazione
   * aziendale copre i contenuti commerciali e professionali dichiarati conformi, i controlli documentali coprono la normativa descrittiva.
   */
  revisioniUmane: AmbitoVerifica[];
  /** Controlli documentali delle fonti svolti durante la preparazione (non revisioni umane). */
  controlliDocumentali: ControlloDocumentale[];
};

/** Autorizzazione del titolare FASE 07 BIS (01/12/2026): approvazione aziendale alla pubblicazione delle tranche 1 e 2. */
const AUTORIZZAZIONE_FASE_07_BIS = {
  da: "Titolare di OMNIA AI",
  il: "2026-12-01",
  riferimento: "Autorizzazione espressa del titolare, FASE 07 BIS – Production release (SEO_GEO_GROWTH_ENGINE/38-rilascio-produzione.md)",
} as const;

/** Confronto delle affermazioni normative con le fonti ufficiali, fatto in preparazione e documentato (NON una revisione umana). */
const CONTROLLO_FONTI = {
  ambito: "normativa",
  il: "2026-11-30",
  riferimento: "Confronto con le fonti ufficiali documentato in SEO_GEO_GROWTH_ENGINE 11, 17, 26, 27 e 30 (preparazione assistita, non revisione umana)",
} as const;

/**
 * Approvazioni EFFETTIVAMENTE ricevute. Il lotto A è registrato direttamente nelle sue schede (FASE 04). Le revisioni umane separate
 * non sono state svolte e quindi NON sono registrate (revisioniUmane vuoto).
 */
export const APPROVAZIONI_LOTTI: Partial<Record<IdLotto, ApprovazioneLotto>> = {
  // Tranche 1
  B1: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [CONTROLLO_FONTI] },
  B2: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [CONTROLLO_FONTI] },
  E: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [CONTROLLO_FONTI] },
  // Tranche 2 (dopo il superamento dei controlli dal vivo della tranche 1)
  C1: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [CONTROLLO_FONTI] },
  C2: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [CONTROLLO_FONTI] },
  D: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [CONTROLLO_FONTI] },
  // Politica editoriale: descrive solo procedure in funzione (verificate nel codice: responsabilità aziendale, fonti con data,
  // funzionalità verificate, approvazione registrata, nessuna approvazione da sistemi di AI).
  PE: { ...AUTORIZZAZIONE_FASE_07_BIS, revisioniUmane: [], controlliDocumentali: [] },
};

export function lottoDi(id: string): IdLotto | undefined {
  return (Object.keys(LOTTI) as IdLotto[]).find((l) => LOTTI[l].pagine.includes(id));
}
