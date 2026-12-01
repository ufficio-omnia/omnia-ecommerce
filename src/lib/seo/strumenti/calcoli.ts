// Calcoli degli strumenti gratuiti di omnia-ai.it (FASE 07). Modulo PURO e deterministico: nessuna AI, nessuna rete, nessun database,
// nessun salvataggio. Lo usano i componenti client (i valori restano nel browser) e i test (scripts/verifica-strumenti-gratuiti.ts).
//
// Principio: «regaliamo la comodità, vendiamo la competenza e l'automazione». Qui solo formule aritmetiche dichiarate; nessuna regola
// di gara, fiscale o procedurale viene decisa dallo strumento (ribassabilità, aliquote, termini legali, metodi del disciplinare).

// ───── Numeri in formato italiano ─────

export type Lettura = { ok: true; valore: number } | { ok: false; errore: string };

/**
 * Legge un numero scritto come lo scrive un utente italiano: «1.234,56», «1234,56», «1 234,5», «12,5 %», «€ 1.000».
 * - con la virgola: la virgola è il separatore dei decimali e i punti sono separatori delle migliaia;
 * - senza virgola: «1.234» o «1.234.567» (gruppi di tre cifre) sono migliaia; un solo punto con 1, 2 o più di 3 decimali («12.5»)
 *   è letto come separatore decimale, perché è quello che scrive chi copia un numero da un foglio di calcolo.
 */
export function leggiNumero(testo: string, opzioni: { negativi?: boolean } = {}): Lettura {
  const pulito = testo.replace(/[\s  €%]/g, "").replace(/^\+/, "");
  if (pulito === "") return { ok: false, errore: "Campo vuoto" };
  const negativo = pulito.startsWith("-");
  const corpo = negativo ? pulito.slice(1) : pulito;
  let normale: string;
  if (corpo.includes(",")) {
    if ((corpo.match(/,/g) ?? []).length > 1) return { ok: false, errore: "Una sola virgola per i decimali" };
    const [intera, decimali] = corpo.split(",");
    if (!/^(\d{1,3}(\.\d{3})+|\d+)$/.test(intera || "0") || !/^\d*$/.test(decimali)) return { ok: false, errore: "Numero non valido" };
    normale = `${(intera || "0").replace(/\./g, "")}.${decimali || "0"}`;
  } else if (/^\d{1,3}(\.\d{3})+$/.test(corpo)) {
    normale = corpo.replace(/\./g, "");
  } else if (/^\d+(\.\d+)?$/.test(corpo)) {
    normale = corpo;
  } else {
    return { ok: false, errore: "Numero non valido" };
  }
  const valore = Number(normale) * (negativo ? -1 : 1);
  if (!Number.isFinite(valore)) return { ok: false, errore: "Numero non valido" };
  if (negativo && !opzioni.negativi) return { ok: false, errore: "Il valore non può essere negativo" };
  return { ok: true, valore };
}

/** Arrotondamento commerciale (metà verso l'alto in valore assoluto) senza gli errori della virgola mobile (1,005 → 1,01). */
export function arrotonda(x: number, decimali = 2): number {
  if (!Number.isFinite(x)) return x;
  const segno = x < 0 ? -1 : 1;
  const r = Number(`${Math.round(Number(`${Math.abs(x)}e${decimali}`))}e-${decimali}`);
  return r === 0 ? 0 : segno * r;
}

/** Formato italiano: separatore delle migliaia «.», decimali «,». */
export function formatta(x: number, decimali = 2, opzioni: { minimi?: number } = {}): string {
  return new Intl.NumberFormat("it-IT", {
    minimumFractionDigits: opzioni.minimi ?? decimali,
    maximumFractionDigits: decimali,
    useGrouping: true,
  }).format(arrotonda(x, decimali));
}

export const euro = (x: number) => `${formatta(x, 2)} €`;
export const percento = (x: number, decimali = 3) => `${formatta(x, decimali, { minimi: 0 })} %`;

/** true se il valore mostrato è arrotondato rispetto a quello esatto. */
export const arrotondato = (x: number, decimali: number) => Math.abs(arrotonda(x, decimali) - x) > 1e-12;

export type Esito<T> = { ok: true; risultato: T; avvisi: string[] } | { ok: false; errori: Record<string, string> };

const fallito = <T,>(errori: Record<string, string>): Esito<T> => ({ ok: false, errori });

function leggiCampi<K extends string>(campi: Record<K, string>, regole: Partial<Record<K, { min?: number; max?: number; minEscluso?: number; negativi?: boolean }>> = {}) {
  const valori = {} as Record<K, number>;
  const errori: Record<string, string> = {};
  for (const k of Object.keys(campi) as K[]) {
    const r = regole[k] ?? {};
    const l = leggiNumero(campi[k], { negativi: r.negativi });
    if (!l.ok) {
      errori[k] = l.errore;
      continue;
    }
    if (r.min !== undefined && l.valore < r.min) errori[k] = `Deve essere almeno ${formatta(r.min, 4, { minimi: 0 })}`;
    else if (r.max !== undefined && l.valore > r.max) errori[k] = `Non può superare ${formatta(r.max, 4, { minimi: 0 })}`;
    else if (r.minEscluso !== undefined && l.valore <= r.minEscluso) errori[k] = `Deve essere maggiore di ${formatta(r.minEscluso, 4, { minimi: 0 })}`;
    else valori[k] = l.valore;
  }
  return { valori, errori };
}

// ───── E2. Ribasso percentuale ─────

export type RisultatoRibasso = { importoIniziale: number; percentuale: number; importoRibasso: number; importoRisultante: number };

/** Ribasso = importo × percentuale / 100; importo risultante = importo − ribasso. */
export function ribassoDaPercentuale(campi: { importo: string; percentuale: string }): Esito<RisultatoRibasso> {
  const { valori, errori } = leggiCampi(campi, { importo: { minEscluso: 0 }, percentuale: { min: 0, max: 100 } });
  if (Object.keys(errori).length) return fallito(errori);
  const importoRibasso = (valori.importo * valori.percentuale) / 100;
  return {
    ok: true,
    risultato: { importoIniziale: valori.importo, percentuale: valori.percentuale, importoRibasso, importoRisultante: valori.importo - importoRibasso },
    avvisi: valori.percentuale === 100 ? ["Con un ribasso del 100% l'importo risultante è zero."] : [],
  };
}

/** Calcolo inverso: percentuale = (iniziale − finale) / iniziale × 100. */
export function percentualeDaImporti(campi: { iniziale: string; finale: string }): Esito<RisultatoRibasso> {
  const { valori, errori } = leggiCampi(campi, { iniziale: { minEscluso: 0 }, finale: { min: 0 } });
  if (Object.keys(errori).length) return fallito(errori);
  const importoRibasso = valori.iniziale - valori.finale;
  return {
    ok: true,
    risultato: { importoIniziale: valori.iniziale, percentuale: (importoRibasso / valori.iniziale) * 100, importoRibasso, importoRisultante: valori.finale },
    avvisi: valori.finale > valori.iniziale ? ["L'importo finale è più alto di quello iniziale: il risultato è un aumento, non un ribasso (percentuale negativa)."] : [],
  };
}

// ───── E3. Punteggio di gara, esempio con attribuzione lineare ─────

export type RisultatoPunteggio = { tecnico: number; economico: number; totale: number; massimoTotale: number; coefficienteEconomico: number };

/**
 * Attribuzione lineare: punteggio = coefficiente (da 0 a 1) × punteggio massimo. Il coefficiente economico si inserisce a mano oppure,
 * come ESEMPIO, si ricava con la formula lineare «ribasso dell'offerta / ribasso più alto». Non è necessariamente il metodo della gara.
 */
export function punteggioLineare(campi: {
  massimoTecnico: string;
  massimoEconomico: string;
  coefficienteTecnico: string;
  coefficienteEconomico?: string;
  ribassoOfferta?: string;
  ribassoMassimo?: string;
}): Esito<RisultatoPunteggio> {
  const daRibassi = campi.coefficienteEconomico === undefined;
  const base = leggiCampi(
    { massimoTecnico: campi.massimoTecnico, massimoEconomico: campi.massimoEconomico, coefficienteTecnico: campi.coefficienteTecnico },
    { massimoTecnico: { min: 0, max: 1000 }, massimoEconomico: { min: 0, max: 1000 }, coefficienteTecnico: { min: 0, max: 1 } },
  );
  const errori: Record<string, string> = { ...base.errori };
  let coefficienteEconomico = 0;
  if (daRibassi) {
    const r = leggiCampi({ ribassoOfferta: campi.ribassoOfferta ?? "", ribassoMassimo: campi.ribassoMassimo ?? "" }, { ribassoOfferta: { min: 0, max: 100 }, ribassoMassimo: { minEscluso: 0, max: 100 } });
    Object.assign(errori, r.errori);
    if (!Object.keys(r.errori).length) {
      if (r.valori.ribassoOfferta > r.valori.ribassoMassimo) errori.ribassoOfferta = "Non può superare il ribasso più alto";
      else coefficienteEconomico = r.valori.ribassoOfferta / r.valori.ribassoMassimo;
    }
  } else {
    const r = leggiCampi({ coefficienteEconomico: campi.coefficienteEconomico ?? "" }, { coefficienteEconomico: { min: 0, max: 1 } });
    Object.assign(errori, r.errori);
    coefficienteEconomico = r.valori.coefficienteEconomico;
  }
  if (Object.keys(errori).length) return fallito(errori);
  const v = base.valori;
  if (v.massimoTecnico + v.massimoEconomico === 0) return fallito({ massimoTecnico: "Almeno uno dei due punteggi massimi deve essere maggiore di zero" });
  const tecnico = v.coefficienteTecnico * v.massimoTecnico;
  const economico = coefficienteEconomico * v.massimoEconomico;
  const massimoTotale = v.massimoTecnico + v.massimoEconomico;
  return {
    ok: true,
    risultato: { tecnico, economico, totale: tecnico + economico, massimoTotale, coefficienteEconomico },
    avvisi: massimoTotale !== 100 ? [`I punteggi massimi sommano ${formatta(massimoTotale, 2, { minimi: 0 })}, non 100: controlla che corrispondano al disciplinare.`] : [],
  };
}

// ───── E4. Date e giorni (calcolo di calendario) ─────
// Le date sono giorni del calendario (AAAA-MM-GG), calcolati in UTC: nessun fuso orario o cambio dell'ora legale può spostarle.

export type Data = { anno: number; mese: number; giorno: number };
const GIORNO_MS = 86_400_000;
export const GIORNI_SETTIMANA = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/** Legge «AAAA-MM-GG» (campo data del browser) o «GG/MM/AAAA»; rifiuta le date inesistenti (31/02, 29/02 di un anno non bisestile). */
export function leggiData(testo: string): { ok: true; data: Data } | { ok: false; errore: string } {
  const t = testo.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const ita = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (!t) return { ok: false, errore: "Inserisci una data" };
  const [anno, mese, giorno] = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : ita ? [Number(ita[3]), Number(ita[2]), Number(ita[1])] : [NaN, NaN, NaN];
  if (!Number.isInteger(anno)) return { ok: false, errore: "Data non valida (usa GG/MM/AAAA)" };
  const d = new Date(Date.UTC(anno, mese - 1, giorno));
  if (anno < 1900 || anno > 2200 || d.getUTCFullYear() !== anno || d.getUTCMonth() !== mese - 1 || d.getUTCDate() !== giorno) return { ok: false, errore: "Data inesistente" };
  return { ok: true, data: { anno, mese, giorno } };
}

const giornoAssoluto = (d: Data) => Date.UTC(d.anno, d.mese - 1, d.giorno) / GIORNO_MS;
const daGiornoAssoluto = (n: number): Data => {
  const d = new Date(n * GIORNO_MS);
  return { anno: d.getUTCFullYear(), mese: d.getUTCMonth() + 1, giorno: d.getUTCDate() };
};
export const giornoSettimana = (d: Data) => new Date(giornoAssoluto(d) * GIORNO_MS).getUTCDay();
const feriale = (n: number) => {
  const g = new Date(n * GIORNO_MS).getUTCDay();
  return g !== 0 && g !== 6;
};
export const isoData = (d: Data) => `${d.anno}-${String(d.mese).padStart(2, "0")}-${String(d.giorno).padStart(2, "0")}`;
export const dataEstesa = (d: Data) => `${GIORNI_SETTIMANA[giornoSettimana(d)]} ${d.giorno} ${MESI[d.mese - 1]} ${d.anno}`;
export const bisestile = (anno: number) => (anno % 4 === 0 && anno % 100 !== 0) || anno % 400 === 0;

export type TipoGiorni = "calendario" | "lavorativi";

/**
 * Aggiunge (o toglie) N giorni a una data.
 * - di calendario: con «giorno di partenza escluso» il primo giorno contato è quello successivo (o precedente); con «incluso» la data
 *   di partenza conta come giorno 1 (quindi il risultato è spostato di N − 1);
 * - dal lunedì al venerdì: si contano solo i giorni feriali; sabato e domenica si saltano. Festività NON considerate.
 */
export function spostaData(campi: { data: string; giorni: string }, opzioni: { verso: "avanti" | "indietro"; tipo: TipoGiorni; includiPartenza: boolean }): Esito<{ data: Data; giorniContati: number; cadeNelFineSettimana: boolean }> {
  const d = leggiData(campi.data);
  const n = leggiNumero(campi.giorni);
  const errori: Record<string, string> = {};
  if (!d.ok) errori.data = d.errore;
  if (!n.ok) errori.giorni = n.errore;
  else if (!Number.isInteger(n.valore)) errori.giorni = "Inserisci un numero intero di giorni";
  else if (n.valore > 36_500) errori.giorni = "Al massimo 36.500 giorni";
  if (!d.ok || !n.ok || Object.keys(errori).length) return fallito(errori);
  const passo = opzioni.verso === "avanti" ? 1 : -1;
  const partenza = giornoAssoluto(d.data);
  let corrente = partenza;
  let contati = 0;
  const avvisi: string[] = [];
  if (n.valore === 0) return { ok: true, risultato: { data: d.data, giorniContati: 0, cadeNelFineSettimana: !feriale(partenza) }, avvisi };
  if (opzioni.tipo === "calendario") {
    corrente = partenza + passo * (opzioni.includiPartenza ? n.valore - 1 : n.valore);
    contati = n.valore;
  } else {
    if (opzioni.includiPartenza && feriale(partenza)) contati = 1;
    else if (opzioni.includiPartenza) avvisi.push("La data di partenza cade di sabato o domenica: non è contata tra i giorni lavorativi.");
    while (contati < n.valore) {
      corrente += passo;
      if (feriale(corrente)) contati++;
    }
  }
  const data = daGiornoAssoluto(corrente);
  const fineSettimana = !feriale(corrente);
  if (fineSettimana) avvisi.push(`La data risultante cade di ${GIORNI_SETTIMANA[giornoSettimana(data)]}: verifica negli atti di gara come si tratta un termine che scade in un giorno non lavorativo.`);
  return { ok: true, risultato: { data, giorniContati: contati, cadeNelFineSettimana: fineSettimana }, avvisi };
}

/**
 * Giorni tra due date. Di calendario: differenza tra le date (la data iniziale esclusa, quella finale inclusa); con «conta entrambe» si
 * aggiunge 1. Lavorativi: giorni dal lunedì al venerdì nello stesso intervallo.
 */
export function giorniTraDate(campi: { inizio: string; fine: string }, opzioni: { tipo: TipoGiorni; contaEntrambe: boolean }): Esito<{ giorni: number; settimane: number; resto: number; invertite: boolean }> {
  const a = leggiData(campi.inizio);
  const b = leggiData(campi.fine);
  const errori: Record<string, string> = {};
  if (!a.ok) errori.inizio = a.errore;
  if (!b.ok) errori.fine = b.errore;
  if (!a.ok || !b.ok) return fallito(errori);
  let x = giornoAssoluto(a.data);
  let y = giornoAssoluto(b.data);
  const invertite = y < x;
  if (invertite) [x, y] = [y, x];
  let giorni: number;
  if (opzioni.tipo === "calendario") giorni = y - x + (opzioni.contaEntrambe ? 1 : 0);
  else {
    giorni = 0;
    for (let g = opzioni.contaEntrambe ? x : x + 1; g <= y; g++) if (feriale(g)) giorni++;
  }
  return {
    ok: true,
    risultato: { giorni, settimane: Math.floor(giorni / 7), resto: giorni % 7, invertite },
    avvisi: invertite ? ["La data finale è precedente a quella iniziale: il conteggio è fatto dalla più vecchia alla più recente."] : [],
  };
}

// ───── E5. Riparametrazione proporzionale semplice ─────

export type RigaRiparametrata = { indice: number; punteggio: number; riparametrato: number };

/** Formula proporzionale: punteggio riparametrato = punteggio / punteggio più alto × massimo di riferimento. */
export function riparametra(campi: { punteggi: string[]; massimo: string }): Esito<{ righe: RigaRiparametrata[]; piuAlto: number; fattore: number | null }> {
  const errori: Record<string, string> = {};
  const m = leggiNumero(campi.massimo);
  if (!m.ok) errori.massimo = m.errore;
  else if (m.valore <= 0) errori.massimo = "Deve essere maggiore di zero";
  const valori: number[] = [];
  campi.punteggi.forEach((p, i) => {
    const l = leggiNumero(p);
    if (!l.ok) errori[`p${i}`] = l.errore;
    else valori.push(l.valore);
  });
  if (campi.punteggi.length < 2) errori.punteggi = "Inserisci almeno due punteggi";
  if (Object.keys(errori).length || !m.ok) return fallito(errori);
  const piuAlto = Math.max(...valori);
  if (piuAlto === 0) {
    return {
      ok: true,
      risultato: { righe: valori.map((p, i) => ({ indice: i + 1, punteggio: p, riparametrato: 0 })), piuAlto: 0, fattore: null },
      avvisi: ["Tutti i punteggi sono zero: la formula proporzionale non si può applicare (divisione per zero). I punteggi restano zero."],
    };
  }
  const fattore = m.valore / piuAlto;
  const avvisi: string[] = [];
  if (valori.some((v) => v > m.valore)) avvisi.push("Almeno un punteggio supera il massimo di riferimento: controlla i valori inseriti.");
  return { ok: true, risultato: { righe: valori.map((p, i) => ({ indice: i + 1, punteggio: p, riparametrato: p * fattore })), piuAlto, fattore }, avvisi };
}

// ───── E6. IVA ─────

export type RisultatoIva = { imponibile: number; aliquota: number; imposta: number; totale: number };

/** Imposta = imponibile × aliquota / 100 (arrotondata al centesimo); totale = imponibile + imposta. */
export function ivaDaImponibile(campi: { imponibile: string; aliquota: string }): Esito<RisultatoIva> {
  const { valori, errori } = leggiCampi(campi, { imponibile: { min: 0 }, aliquota: { min: 0, max: 100 } });
  if (Object.keys(errori).length) return fallito(errori);
  const imposta = arrotonda((valori.imponibile * valori.aliquota) / 100, 2);
  return { ok: true, risultato: { imponibile: valori.imponibile, aliquota: valori.aliquota, imposta, totale: arrotonda(valori.imponibile + imposta, 2) }, avvisi: [] };
}

/** Scorporo: imponibile = lordo / (1 + aliquota / 100), arrotondato al centesimo; imposta = lordo − imponibile. */
export function scorporoIva(campi: { lordo: string; aliquota: string }): Esito<RisultatoIva> {
  const { valori, errori } = leggiCampi(campi, { lordo: { min: 0 }, aliquota: { min: 0, max: 100 } });
  if (Object.keys(errori).length) return fallito(errori);
  const imponibile = arrotonda(valori.lordo / (1 + valori.aliquota / 100), 2);
  return { ok: true, risultato: { imponibile, aliquota: valori.aliquota, imposta: arrotonda(valori.lordo - imponibile, 2), totale: valori.lordo }, avvisi: [] };
}

// ───── E7. Ore e minuti ─────

export type OreMinuti = { ore: number; minuti: number };

/** Ore decimali → ore e minuti, con i minuti arrotondati all'unità (7,999 → 8 h 0 min, mai «7 h 60 min»). */
export function decimaliInOreMinuti(campi: { ore: string }): Esito<OreMinuti & { minutiEsatti: number }> {
  const l = leggiNumero(campi.ore);
  if (!l.ok) return fallito({ ore: l.errore });
  if (l.valore > 100_000) return fallito({ ore: "Valore troppo alto" });
  const minutiTotali = l.valore * 60;
  const arrot = Math.round(minutiTotali);
  return {
    ok: true,
    risultato: { ore: Math.floor(arrot / 60), minuti: arrot % 60, minutiEsatti: minutiTotali },
    avvisi: Math.abs(arrot - minutiTotali) > 1e-9 ? [`I minuti esatti sono ${formatta(minutiTotali, 4, { minimi: 0 })}: il risultato è arrotondato al minuto.`] : [],
  };
}

/** Ore e minuti → ore decimali (minuti / 60). */
export function oreMinutiInDecimali(campi: { ore: string; minuti: string }): Esito<{ decimali: number; minutiTotali: number }> {
  const { valori, errori } = leggiCampi({ ore: campi.ore.trim() === "" ? "0" : campi.ore, minuti: campi.minuti.trim() === "" ? "0" : campi.minuti }, { ore: { min: 0, max: 100_000 }, minuti: { min: 0 } });
  if (Object.keys(errori).length) return fallito(errori);
  if (!Number.isInteger(valori.ore)) return fallito({ ore: "Inserisci le ore intere (i decimali vanno nell'altra conversione)" });
  const avvisi = valori.minuti >= 60 ? ["I minuti sono 60 o più: sono stati sommati alle ore."] : [];
  const minutiTotali = valori.ore * 60 + valori.minuti;
  return { ok: true, risultato: { decimali: minutiTotali / 60, minutiTotali }, avvisi };
}

/** Minuti → ore decimali e ore e minuti. */
export function minutiInOre(campi: { minuti: string }): Esito<{ decimali: number } & OreMinuti> {
  const l = leggiNumero(campi.minuti);
  if (!l.ok) return fallito({ minuti: l.errore });
  if (l.valore > 6_000_000) return fallito({ minuti: "Valore troppo alto" });
  const arrot = Math.round(l.valore);
  return {
    ok: true,
    risultato: { decimali: l.valore / 60, ore: Math.floor(arrot / 60), minuti: arrot % 60 },
    avvisi: arrot !== l.valore ? ["Ore e minuti sono calcolati sul valore arrotondato al minuto."] : [],
  };
}

// ───── E8. Incidenza percentuale ─────

/** Incidenza = parte / totale × 100. */
export function incidenza(campi: { parte: string; totale: string }): Esito<{ percentuale: number }> {
  const { valori, errori } = leggiCampi(campi, { parte: { min: 0 }, totale: { min: 0 } });
  if (Object.keys(errori).length) return fallito(errori);
  if (valori.totale === 0) return fallito({ totale: "Il totale non può essere zero (divisione per zero)" });
  return {
    ok: true,
    risultato: { percentuale: (valori.parte / valori.totale) * 100 },
    avvisi: valori.parte > valori.totale ? ["La parte è maggiore del totale: l'incidenza supera il 100%."] : [],
  };
}

/** Calcolo inverso: parte = totale × percentuale / 100. */
export function parteDaPercentuale(campi: { percentuale: string; totale: string }): Esito<{ parte: number }> {
  const { valori, errori } = leggiCampi(campi, { percentuale: { min: 0, max: 100_000 }, totale: { min: 0 } });
  if (Object.keys(errori).length) return fallito(errori);
  return { ok: true, risultato: { parte: (valori.totale * valori.percentuale) / 100 }, avvisi: [] };
}
