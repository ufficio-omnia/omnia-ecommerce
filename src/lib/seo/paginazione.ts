// Paginazione degli HUB di omnia-ai.it (FASE 08 BIS). Modulo puro.
//
// Regole (SEO e accessibilità):
// - URL stabili e collegamenti HTML veri: /<hub> è la pagina 1, poi /<hub>/pagina/2, /<hub>/pagina/3…; ogni pagina ha il canonical su
//   se stessa (mai tutte sulla prima: Google le scarterebbe come duplicati); /<hub>/pagina/1 non esiste (la 1 è l'HUB);
// - numeri «a finestra»: prima, ultima, le due vicine per lato e i riferimenti fissi (ogni 5 pagine fino a 60, poi ogni 10). Pochi
//   collegamenti per pagina (≤ 18) anche con centinaia di pagine, e ogni contenuto resta entro 4 clic dalla home;
// - le categorie sono sotto-HUB veri (/guide/categoria/<c>, con la stessa paginazione); nessun filtro in query string indicizzabile:
//   nessuna proliferazione di URL.

export const PER_PAGINA_HUB = 24;

export const totalePagine = (elementi: number, perPagina = PER_PAGINA_HUB) => Math.max(1, Math.ceil(elementi / perPagina));

export function fetta<T>(elementi: T[], pagina: number, perPagina = PER_PAGINA_HUB): T[] {
  return elementi.slice((pagina - 1) * perPagina, pagina * perPagina);
}

/** URL della pagina n di un indice (base = URL dell'HUB o del sotto-HUB). */
export const urlPagina = (base: string, n: number) => (n <= 1 ? base : `${base}/pagina/${n}`);

/** Numeri da mostrare: prima, ultima, corrente ±2, riferimenti ogni 5 (≤ 60 pagine) o 10. Ordinati, senza doppioni; null = «…» tra due numeri non consecutivi. */
export function numeriPaginazione(corrente: number, totale: number): (number | null)[] {
  if (totale <= 1) return [];
  const s = new Set<number>([1, totale]);
  for (let d = -2; d <= 2; d++) if (corrente + d >= 1 && corrente + d <= totale) s.add(corrente + d);
  // riferimenti fissi: ogni 5 pagine fino a 60, poi ogni 10 (ogni pagina è a ≤ 2 passi da un numero mostrato dalla prima)
  const passo = totale <= 60 ? 5 : 10;
  for (let k = passo; k < totale; k += passo) s.add(k);
  const ordinati = [...s].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  ordinati.forEach((n, i) => {
    if (i > 0 && n - ordinati[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/** Numero di pagina da un segmento dell'URL: solo interi ≥ 2 scritti senza zeri iniziali (la 1 è l'HUB stesso). */
export function leggiNumeroPagina(segmento: string): number | null {
  return /^[1-9]\d{0,4}$/.test(segmento) && Number(segmento) >= 2 ? Number(segmento) : null;
}
