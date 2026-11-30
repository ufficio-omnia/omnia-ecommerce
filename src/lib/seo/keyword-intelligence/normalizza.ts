// Keyword Intelligence Engine 1.0 — normalizzazione e deduplicazione intelligente (D4).
//
// Sei livelli, dal più stretto al più largo; i primi cinque formano un gruppo di equivalenza, il sesto NO:
// 1. duplicato identico            «ufficio gare» = «ufficio gare»
// 2. variante ortografica          «gare d'appalto» ~ «gare d appalto», «più» ~ «piu», maiuscole, spazi
// 3. singolare/plurale             «gara appalto» ~ «gare appalti»
// 4. sinonimo (dizionario chiuso)  «ai» ~ «intelligenza artificiale», «codice appalti» ~ «codice dei contratti pubblici»
// 5. intenzione equivalente        stesse parole in ordine diverso: «esempio offerta tecnica» ~ «offerta tecnica esempio»
// 6. simili, intenzione diversa    differiscono per un modificatore d'intento («esempio», «software», «calcolo»…): schede separate
// I volumi non si sommano mai: Keyword Planner spesso attribuisce già lo stesso volume alle varianti vicine.

/** Parole senza peso per l'intenzione (articoli, preposizioni). «come», «cosa», «quanto» NON ci sono: cambiano l'intento. */
const STOP = new Set(
  "d di del dello della dei degli delle da dal dallo dalla dai dagli dalle in nel nello nella nei negli nelle per a ad al allo alla ai_ agli alle e ed il lo la i gli le l un una uno con su sul sullo sulla sui sugli sulle tra fra".split(
    " ",
  ),
);

/** Sinonimi chiusi e verificati a mano: si applicano alla frase già normalizzata, dal più lungo al più corto. */
export const SINONIMI: [RegExp, string][] = [
  [/\bcodice (dei|degli) (contratti pubblici|contratti|appalti pubblici|appalti)\b/g, "codice appalti"],
  [/\bcodice (contratti pubblici|contratti)\b/g, "codice appalti"],
  [/\bnuovo codice appalti\b/g, "codice appalti"],
  [/\bintelligenz[ae] artificial[ei]\b/g, "ia"],
  [/\b(ai|a i)\b/g, "ia"],
  [/\bfac ?simile\b/g, "facsimile"],
  [/\bon line\b/g, "online"],
  [/\bcriteri ambientali minimi\b/g, "cam"],
  [/\boepv\b/g, "offerta economicamente vantaggiosa"],
  [/\boffert[ae] economic(amente|a|he) (piu )?vantaggios[ae]\b/g, "offerta economicamente vantaggiosa"],
  [/\bd ?lgs\b/g, "dlgs"],
];

/** Modificatori che cambiano l'intenzione: due keyword che differiscono solo per uno di questi sono «simili, intenzione diversa». */
export const MODIFICATORI_INTENTO = new Set([
  "esemp", "facsimile", "modell", "software", "programm", "piattaform", "calcol", "simulator", "gratis", "gratuit", "prezz", "cost",
  "consulenz", "consulent", "come", "cos", "cosa", "pdf", "excel", "word", "online", "corso", "cors", "lavor", "offert",
]);

/** Livello 2: minuscole, accenti tolti, apostrofi e punteggiatura come spazio, spazi compattati. */
export function chiaveOrtografica(k: string): string {
  return k
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`´]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Radice leggera per l'italiano: solo per riconoscere singolare e plurale, non è un'analisi morfologica completa. */
export function radice(t: string): string {
  if (t.length <= 3 || /^\d+$/.test(t)) return t;
  let r = t;
  if (/io$/.test(r) && r.length > 4) r = r.slice(0, -2);
  else if (/[aeio]$/.test(r)) r = r.slice(0, -1);
  if (/[cg]h$/.test(r)) r = r.slice(0, -1);
  return r;
}

function parole(frase: string): string[] {
  return frase.split(" ").filter((p) => p && !STOP.has(p));
}

/** Livello 3: radici nell'ordine originale, senza articoli e preposizioni. */
export function chiaveNumero(k: string): string {
  return parole(chiaveOrtografica(k)).map(radice).join(" ");
}

export function conSinonimi(frase: string): string {
  let f = frase;
  for (const [re, sost] of SINONIMI) f = f.replace(re, sost);
  return f.replace(/\s+/g, " ").trim();
}

/** Livello 4: come il 3 dopo i sinonimi. */
export function chiaveSinonimi(k: string): string {
  return parole(conSinonimi(chiaveOrtografica(k))).map(radice).join(" ");
}

/** Livello 5: insieme ordinato delle radici (l'ordine delle parole non cambia l'intenzione). Chiave del gruppo di equivalenza. */
export function chiaveIntento(k: string): string {
  return [...new Set(chiaveSinonimi(k).split(" ").filter(Boolean))].sort().join(" ");
}

/** Base senza modificatori d'intento: serve a trovare le keyword «simili, intenzione diversa». */
export function chiaveBase(k: string): string {
  return chiaveIntento(k)
    .split(" ")
    .filter((t) => !MODIFICATORI_INTENTO.has(t))
    .join(" ");
}

export type Relazione = "duplicato_identico" | "variante_ortografica" | "singolare_plurale" | "sinonimo" | "intento_equivalente";

/** Relazione di una keyword con la forma rappresentativa del suo gruppo (stesso chiaveIntento). */
export function relazione(rappresentativa: string, k: string): Relazione {
  if (k.trim() === rappresentativa.trim()) return "duplicato_identico";
  // Ortografica: stesse parole (articoli e preposizioni a parte: «gare d'appalto» ~ «gare di appalto»), nello stesso ordine.
  if (parole(chiaveOrtografica(k)).join(" ") === parole(chiaveOrtografica(rappresentativa)).join(" ")) return "variante_ortografica";
  if (chiaveNumero(k) === chiaveNumero(rappresentativa)) return "singolare_plurale";
  if (chiaveSinonimi(k) === chiaveSinonimi(rappresentativa)) return "sinonimo";
  return "intento_equivalente";
}

/** Identificativo stabile e leggibile, derivato dalla chiave del gruppo (stessa keyword → stesso id a ogni importazione). */
export function idStabile(chiave: string): string {
  return (
    "kw-" +
    chiave
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 80)
  );
}
