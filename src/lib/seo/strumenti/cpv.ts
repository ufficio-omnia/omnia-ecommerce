// Motore di consultazione dei codici CPV (FASE 05). Modulo PURO e deterministico: nessuna AI, nessun database, nessuna rete.
// Lo usano il componente client dello strumento (sui dati scaricati una volta dalla rotta statica) e i test.
//
// Struttura del CPV (Regolamento (CE) n. 213/2008): le prime due cifre indicano la divisione, le prime tre il gruppo, le prime quattro la
// classe, le prime cinque la categoria; le ultime tre cifre danno un ulteriore grado di precisione. La nona cifra (di controllo) non è
// fornita dalla fonte usata e non viene calcolata qui.

export type VoceGrezza = [codice: string, descrizione: string, madre: string | null];

export type DatiCpv = { versione: string; fonte: string; estrattoIl: string; lingua: string; sha256Origine: string; nota: string; voci: VoceGrezza[] };

export type Livello = "divisione" | "gruppo" | "classe" | "categoria" | "sottocategoria";

export type Voce = { codice: string; descrizione: string; madre: string | null; livello: Livello; testo: string };

export type IndiceCpv = {
  voci: Voce[];
  perCodice: Map<string, Voce>;
  figli: Map<string, Voce[]>;
  divisioni: Voce[];
};

export const ETICHETTA_LIVELLO: Record<Livello, string> = {
  divisione: "Divisione",
  gruppo: "Gruppo",
  classe: "Classe",
  categoria: "Categoria",
  sottocategoria: "Sottocategoria",
};

/** Livello dalla posizione dell'ultima cifra significativa (es. 90000000 divisione, 90900000 gruppo, 90910000 classe). */
export function livello(codice: string): Livello {
  const significative = codice.replace(/0+$/, "").length;
  if (significative <= 2) return "divisione";
  if (significative === 3) return "gruppo";
  if (significative === 4) return "classe";
  if (significative === 5) return "categoria";
  return "sottocategoria";
}

/** Minuscole, senza accenti né apostrofi: «Servizi di pulizia d'edifici» → «servizi di pulizia d edifici». */
export function normalizzaTesto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function creaIndice(dati: DatiCpv): IndiceCpv {
  const voci: Voce[] = dati.voci.map(([codice, descrizione, madre]) => ({ codice, descrizione, madre, livello: livello(codice), testo: normalizzaTesto(descrizione) }));
  const perCodice = new Map(voci.map((v) => [v.codice, v]));
  const figli = new Map<string, Voce[]>();
  for (const v of voci) {
    if (!v.madre) continue;
    if (!figli.has(v.madre)) figli.set(v.madre, []);
    figli.get(v.madre)!.push(v);
  }
  for (const l of figli.values()) l.sort((a, b) => a.codice.localeCompare(b.codice));
  return { voci, perCodice, figli, divisioni: voci.filter((v) => !v.madre).sort((a, b) => a.codice.localeCompare(b.codice)) };
}

/** Percorso dalla divisione alla voce (inclusa). */
export function percorso(indice: IndiceCpv, codice: string): Voce[] {
  const out: Voce[] = [];
  let v = indice.perCodice.get(codice);
  const visti = new Set<string>();
  while (v && !visti.has(v.codice)) {
    out.unshift(v);
    visti.add(v.codice);
    v = v.madre ? indice.perCodice.get(v.madre) : undefined;
  }
  return out;
}

/** Voci correlate: le altre figlie della stessa voce madre (stesso ramo), al massimo `limite`. */
export function correlate(indice: IndiceCpv, codice: string, limite = 8): Voce[] {
  const v = indice.perCodice.get(codice);
  if (!v?.madre) return [];
  return (indice.figli.get(v.madre) ?? []).filter((x) => x.codice !== codice).slice(0, limite);
}

export type Risultato = { voce: Voce; punteggio: number };

/**
 * Ricerca: per codice (intero o parziale, anche con trattino e cifra di controllo, che viene ignorata) o per parole della descrizione
 * (tutte le parole devono comparire come inizio di parola; l'ordine non conta). Risultati ordinati per pertinenza e poi per codice.
 */
export function cerca(indice: IndiceCpv, query: string, limite = 50): { risultati: Risultato[]; totale: number; perCodice: boolean } {
  const q = query.trim();
  if (!q) return { risultati: [], totale: 0, perCodice: false };
  const soloCifre = q.replace(/[\s.-]/g, "");
  if (/^\d{2,9}$/.test(soloCifre)) {
    const prefisso = soloCifre.slice(0, 8); // la nona cifra, se presente, è quella di controllo
    const trovate = indice.voci.filter((v) => v.codice.startsWith(prefisso));
    const risultati = trovate
      .map((v) => ({ voce: v, punteggio: v.codice === prefisso.padEnd(8, "0") ? 100 : 50 - v.codice.replace(/0+$/, "").length }))
      .sort((a, b) => b.punteggio - a.punteggio || a.voce.codice.localeCompare(b.voce.codice));
    return { risultati: risultati.slice(0, limite), totale: risultati.length, perCodice: true };
  }
  const frase = normalizzaTesto(q);
  const parole = frase.split(" ").filter((p) => p.length >= 2);
  if (parole.length === 0) return { risultati: [], totale: 0, perCodice: false };
  const risultati: Risultato[] = [];
  for (const v of indice.voci) {
    const parti = v.testo.split(" ");
    if (!parole.every((p) => parti.some((w) => w.startsWith(p)))) continue;
    let punteggio = 10;
    if (v.testo === frase) punteggio += 100;
    else if (v.testo.startsWith(frase)) punteggio += 60;
    else if (v.testo.includes(frase)) punteggio += 30;
    punteggio += parole.filter((p) => parti.includes(p)).length * 5; // parole intere
    punteggio -= Math.min(20, Math.floor(v.testo.length / 10)); // descrizioni più brevi = più generali
    risultati.push({ voce: v, punteggio });
  }
  risultati.sort((a, b) => b.punteggio - a.punteggio || a.voce.codice.localeCompare(b.voce.codice));
  return { risultati: risultati.slice(0, limite), totale: risultati.length, perCodice: false };
}

/** Esempi di partenza per i settori presidiati: solo codici esistenti nel dataset (lo verifica il test). Non sono indicazioni per una gara. */
export const ESEMPI_SETTORI: { settore: string; codici: string[] }[] = [
  { settore: "Pulizie", codici: ["90910000", "90911200", "90921000"] },
  { settore: "Facility management", codici: ["79993000", "79993100", "50700000"] },
  { settore: "Portierato", codici: ["98341120", "98341130", "79992000"] },
  { settore: "Vigilanza", codici: ["79710000", "79713000", "98341140"] },
  { settore: "Facchinaggio e traslochi", codici: ["98392000", "63110000"] },
];
