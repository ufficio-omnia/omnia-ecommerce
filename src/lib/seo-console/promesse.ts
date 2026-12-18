// Promesse di risultato: una parola vietata («garantito», «vincerai»…) blocca SOLO se non è negata. Le avvertenze prudenti
// («nessun punteggio è garantito», «non garantiamo l'aggiudicazione») sono l'opposto di una promessa e la politica editoriale
// le chiede (caso /offerta-tecnica del 18/12). La negazione conta solo nello stesso inciso (dopo l'ultimo . ; : ! ? , o a capo)
// e nelle 6 parole che precedono: «Senza stress, punteggio garantito» resta una promessa.
const NEGAZIONE = /(?:^|[^\p{L}])(?:non|nessun[oa]?|né|nemmeno|neanche|neppure|senza)(?![\p{L}])/iu;
const CONFINE = /[.;:!?,\n]/;

export function negata(testo: string, inizio: number): boolean {
  const prima = testo.slice(0, inizio);
  let da = -1;
  for (let i = prima.length - 1; i >= 0; i--) {
    if (CONFINE.test(prima[i])) {
      da = i;
      break;
    }
  }
  const parole = prima.slice(da + 1).trim().split(/\s+/).filter(Boolean).slice(-6).join(" ");
  // «non solo», «non soltanto», «non a caso» rafforzano invece di negare: «Non solo: il punteggio è garantito» resta una promessa
  return NEGAZIONE.test(parole.replace(/(?:^|\s)non\s+(?:solo|soltanto|a caso)(?![\p{L}])/giu, " "));
}

/** Prima promessa NON negata trovata con `re` (senza flag g), oppure null. */
export function promessaNonNegata(testo: string, re: RegExp): string | null {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  for (const m of testo.matchAll(g)) if (!negata(testo, m.index ?? 0)) return m[0];
  return null;
}
