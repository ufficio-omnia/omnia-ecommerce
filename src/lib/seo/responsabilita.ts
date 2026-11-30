// Responsabilità editoriale di omnia-ai.it (FASE 07). Modulo puro.
//
// REQUISITO DEFINITIVO DEL TITOLARE: tutti i contenuti sono attribuiti all'organizzazione OMNIA AI («A cura di OMNIA AI»). Non si
// pubblicano nomi, fotografie, biografie o profili di autori, revisori o responsabili editoriali; non esistono pagine /autori.
// I controlli di qualità restano: verifiche per ambito registrate nel registro interno con il RUOLO di chi le ha fatte, la data e il
// documento di riferimento. Nessun sistema di intelligenza artificiale è mai registrato come revisore; nessuna revisione legale simulata.
import type { AmbitoVerifica, RuoloInterno } from "./registro-tipi";

/** Attribuzione pubblica di ogni contenuto. */
export const ATTRIBUZIONE = "A cura di OMNIA AI";

/** Descrizione istituzionale breve: la stessa, già pubblica, del piè di pagina (nessuna informazione nuova). */
export const DESCRIZIONE_ISTITUZIONALE =
  "Intelligenza artificiale per gare d'appalto e offerte tecniche, nata dall'esperienza di professionisti che lavorano nel settore da oltre dieci anni.";

/** Quali ambiti può registrare ciascun ruolo. La verifica «legale» solo un professionista incaricato, con un parere scritto. */
export const AMBITI_DEL_RUOLO: Record<RuoloInterno, AmbitoVerifica[]> = {
  "Titolare di OMNIA AI": ["commerciale", "tecnica", "normativa"],
  "Professionista legale incaricato": ["legale"],
};

/** Nomi di sistemi o fornitori di intelligenza artificiale: non possono comparire come autori di un'approvazione o di una verifica. */
export const NON_UMANI = /\b(claude|chatgpt|gpt|openai|anthropic|gemini|copilot|mistral|llama|intelligenza artificiale|modello linguistico|assistente|automatic[oa]|bot)\b/i;

export function puoVerificare(ruolo: string, ambito: AmbitoVerifica): boolean {
  if (NON_UMANI.test(ruolo)) return false;
  return (AMBITI_DEL_RUOLO as Record<string, AmbitoVerifica[]>)[ruolo]?.includes(ambito) ?? false;
}

/** Riferimento documentale minimo: per la verifica legale deve indicare un parere scritto. */
export function riferimentoValido(ambito: AmbitoVerifica, riferimento: string): boolean {
  if (!riferimento.trim()) return false;
  return ambito !== "legale" || /parere/i.test(riferimento);
}
