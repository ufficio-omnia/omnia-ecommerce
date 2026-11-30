import { dataRoma } from "./giorni-lavorativi";
import { giorniTra, type Periodo } from "./periodo";

// «Mese abbonamento» della scheda costi di un cliente: il periodo di fatturazione del suo abbonamento
// (da current_period_start a current_period_end), oppure uno dei precedenti. Calcoli puri, senza database.
//
// Il database conserva SOLO il periodo in corso: i mesi precedenti si ricostruiscono all'indietro con la
// regola di Stripe (stesso giorno e stessa ora del mese; nei mesi più corti l'ultimo giorno del mese).
// Il giorno di riferimento è il più alto tra quello d'inizio e quello di fine del periodo salvato: un
// abbonamento nato il 31 ha periodi «28 feb – 31 mar», e all'indietro deve tornare al 31 gennaio.

export const MESI_ABBONAMENTO_MAX_INDIETRO = 36;

export type RiferimentoAbbonamento = {
  // inizio e fine del periodo salvato (ISO). Fine assente = abbonamento creato a mano senza periodo.
  inizio: string;
  fine: string | null;
  attivo: boolean;
  // la prima attivazione del cliente (la riga di abbonamento più vecchia): prima non c'è nulla da vedere
  primaAttivazione: string;
};

export type MeseAbbonamento = {
  // 0 = mese in corso (o l'ultimo, se l'abbonamento è chiuso), -1 il precedente, …
  offset: number;
  daIso: string;
  aIso: string;
  inCorso: boolean;
  // c'è un mese prima di questo dentro la vita dell'abbonamento / un mese dopo che non sia nel futuro
  haPrecedente: boolean;
  haSuccessivo: boolean;
};

function giorniNelMese(anno: number, mese0: number): number {
  return new Date(Date.UTC(anno, mese0 + 1, 0)).getUTCDate();
}

// Lo stesso istante `mesi` mesi dopo (o prima) `base`, col giorno `giornoAncora` ridotto all'ultimo del mese.
export function spostaMesi(base: Date, mesi: number, giornoAncora: number): Date {
  const totale = base.getUTCFullYear() * 12 + base.getUTCMonth() + mesi;
  const anno = Math.floor(totale / 12);
  const mese0 = totale - anno * 12;
  const giorno = Math.min(giornoAncora, giorniNelMese(anno, mese0));
  return new Date(Date.UTC(anno, mese0, giorno, base.getUTCHours(), base.getUTCMinutes(), base.getUTCSeconds(), base.getUTCMilliseconds()));
}

// Offset richiesto dall'URL: 0, -1, -2… (mai nel futuro), entro il limite.
export function offsetDaTesto(testo: string | undefined): number {
  const n = Number(testo ?? "0");
  if (!Number.isInteger(n) || n > 0) return 0;
  return Math.max(n, -MESI_ABBONAMENTO_MAX_INDIETRO);
}

export function calcolaMeseAbbonamento(rif: RiferimentoAbbonamento, offsetRichiesto: number, adesso: Date): MeseAbbonamento {
  const inizio = new Date(rif.inizio);
  const fineSalvata = rif.fine ? new Date(rif.fine) : null;
  const giornoAncora = Math.max(inizio.getUTCDate(), fineSalvata && fineSalvata > inizio ? fineSalvata.getUTCDate() : 0);
  const prima = new Date(rif.primaAttivazione).getTime();

  // Il mese «di partenza» (k = 0 rispetto all'inizio salvato). Se l'abbonamento è attivo ma il periodo salvato è già
  // finito (abbonamento creato a mano, rinnovo non ancora registrato) si va avanti fino al mese che contiene adesso.
  const inizioK = (k: number) => (k === 0 ? inizio : spostaMesi(inizio, k, giornoAncora));
  const fineK = (k: number) => (k === 0 && fineSalvata && fineSalvata > inizio ? fineSalvata : spostaMesi(inizio, k + 1, giornoAncora));
  let corrente = 0;
  if (rif.attivo) {
    while (corrente < 600 && fineK(corrente).getTime() <= adesso.getTime()) corrente++;
  }

  // Non prima del mese che contiene la prima attivazione.
  let minimo = corrente;
  while (minimo > corrente - MESI_ABBONAMENTO_MAX_INDIETRO && inizioK(minimo).getTime() > prima) minimo--;

  const offset = Math.max(Math.min(offsetRichiesto, 0), minimo - corrente);
  const k = corrente + offset;
  const da = inizioK(k);
  const a = fineK(k);
  return {
    offset,
    daIso: da.toISOString(),
    aIso: a.toISOString(),
    inCorso: a.getTime() > adesso.getTime() && da.getTime() <= adesso.getTime(),
    haPrecedente: k > minimo,
    haSuccessivo: offset < 0,
  };
}

function giornoBreve(ymd: string): string {
  return ymd.split("-").reverse().join("/");
}

// Il mese abbonamento come Periodo della console: istanti esatti di Stripe (non mezzanotte di Roma) per le query,
// giorni di Roma per il ricavo da listino e le etichette. L'ultimo giorno è quello dell'istante di fine meno un attimo.
export function periodoDaMeseAbbonamento(mese: MeseAbbonamento, adesso: Date): Periodo {
  const da = dataRoma(new Date(mese.daIso));
  const a = dataRoma(new Date(new Date(mese.aIso).getTime() - 1));
  const quale = mese.offset === 0 ? (mese.inCorso ? "in corso" : "ultimo") : mese.offset === -1 ? "precedente" : `${-mese.offset} mesi fa`;
  return {
    preset: "abbonamento",
    etichetta: `Mese abbonamento ${giornoBreve(da)} – ${giornoBreve(a)} (${quale})`,
    da,
    a,
    daIso: mese.daIso,
    aIso: mese.aIso,
    giorni: giorniTra(da, a) + 1,
    inCorso: mese.inCorso || a >= dataRoma(adesso),
    meseAbbonamento: mese,
  };
}

// Le gare in omaggio che toccano il mese (giorni di Roma, estremi compresi). Un omaggio revocato prima
// dell'inizio del mese non conta; revocato durante il mese resta in elenco (segnato come revocato).
export function omaggiNelMese<T extends { dal: string; al: string; revocatoIl: string | null }>(omaggi: readonly T[], periodo: Pick<Periodo, "da" | "a" | "daIso">): T[] {
  return omaggi.filter((o) => o.dal <= periodo.a && o.al >= periodo.da && (!o.revocatoIl || o.revocatoIl > periodo.daIso));
}
