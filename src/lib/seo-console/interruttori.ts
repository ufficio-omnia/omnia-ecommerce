// Interruttori AMMINISTRATIVI persistenti del Growth Engine (FASE 09 TER), salvati in seo_configurazione «interruttori» e letti dal
// DATABASE nelle funzioni che contano (effetto immediato, nessun redeploy):
//   bloccaElaborazioni     seo_job_crea, esplorazioni, visual: nessun nuovo job, nemmeno simulato;
//   bloccaPubblicazioni    trigger su seo_pubblicazioni + seo_trasferimento_attiva: nessuna NUOVA pubblicazione (rollback e archiviazione restano);
//   sospendiProgrammazione nessuna esecuzione programmata del Growth Engine (oggi non ne esiste nessuna: guardia per quelle future);
//   disabilitaCmsPubblico  il sito smette di leggere il CMS (indice vuoto, /media/seo → 404) con invalidazione immediata della cache.
// Le variabili d'ambiente (SEO_CMS_PUBBLICO, SEO_MOTORE_SIMULATO…) restano un blocco IN PIÙ e richiedono un nuovo deploy per cambiare.
export type Interruttori = { bloccaElaborazioni: boolean; bloccaPubblicazioni: boolean; sospendiProgrammazione: boolean; disabilitaCmsPubblico: boolean };
export const INTERRUTTORI_SPENTI: Interruttori = { bloccaElaborazioni: false, bloccaPubblicazioni: false, sospendiProgrammazione: false, disabilitaCmsPubblico: false };
export const DESCRIZIONE_INTERRUTTORI: Record<keyof Interruttori, { etichetta: string; effetto: string }> = {
  bloccaElaborazioni: { etichetta: "Blocca le elaborazioni", effetto: "nessun nuovo job degli agenti, nessuna esplorazione, nessun elemento visivo (anche simulati)" },
  bloccaPubblicazioni: { etichetta: "Blocca le pubblicazioni", effetto: "nessuna nuova pubblicazione o trasferimento; ripubblicazione di una versione precedente e archiviazione restano possibili" },
  sospendiProgrammazione: { etichetta: "Sospendi la programmazione", effetto: "nessuna esecuzione automatica del Growth Engine (oggi non ce n'è nessuna attiva)" },
  disabilitaCmsPubblico: { etichetta: "Disabilita il CMS pubblico", effetto: "il sito torna al solo registro nel codice; figure del CMS non servite; cache invalidata subito" },
};
export const interruttoriDa = (x: Partial<Interruttori> | null | undefined): Interruttori => ({
  bloccaElaborazioni: x?.bloccaElaborazioni === true,
  bloccaPubblicazioni: x?.bloccaPubblicazioni === true,
  sospendiProgrammazione: x?.sospendiProgrammazione === true,
  disabilitaCmsPubblico: x?.disabilitaCmsPubblico === true,
});

/** Proposta di budget del collaudo reale (FASE 09 TER): massimo 50 USD al mese, ripartiti per categoria con un margine comune. */
export type CategoriaBudget = "strategia" | "contenuti" | "ricerca" | "immagini" | "geo" | "margine";
/**
 * «margineAutorizzato» (EDITORIAL FACTORY, migrazione 0156): il margine comune copre lo sforamento di una categoria SOLO se il titolare lo
 * ha autorizzato in console con la conferma scritta «MARGINE». Assente o false = NO (prima della 0156 il margine era automatico).
 */
export type ConfigBudget = { totaleUsd: number; categorie: Record<CategoriaBudget, number>; margineAutorizzato?: boolean };
export const BUDGET_PROPOSTO: ConfigBudget = { totaleUsd: 50, categorie: { strategia: 5, contenuti: 15, ricerca: 5, immagini: 10, geo: 10, margine: 5 } };
export const CATEGORIE_BUDGET: CategoriaBudget[] = ["strategia", "contenuti", "ricerca", "immagini", "geo", "margine"];
/** Budget coerente: categorie non negative, somma uguale al totale, totale entro 50 USD (tetto della proposta). */
export function validaBudget(b: ConfigBudget): string | null {
  if (!(b.totaleUsd >= 0 && b.totaleUsd <= 50)) return "totale tra 0 e 50 USD";
  if (CATEGORIE_BUDGET.some((c) => !(b.categorie[c] >= 0))) return "importi delle categorie non validi";
  const somma = CATEGORIE_BUDGET.reduce((s, c) => s + b.categorie[c], 0);
  if (Math.abs(somma - b.totaleUsd) > 0.001) return `la somma delle categorie (${somma}) deve essere uguale al totale (${b.totaleUsd})`;
  return null;
}
