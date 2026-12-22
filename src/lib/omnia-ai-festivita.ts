// Tema natalizio della dashboard di OMNIA AI (richiesta del titolare, 22/12/2026): neve, luci e la scritta «BUONE FESTE»
// nell'area riservata, che si tolgono DA SOLE il 3 gennaio 2027. Nessun interruttore, nessuna variabile su Vercel: decide solo
// l'orologio, sul server a ogni pagina (dopo la fine non si disegna più niente) e nel browser per chi tiene la pagina aperta
// a cavallo della mezzanotte (le decorazioni spariscono all'istante, senza ricaricare).
//
// Le date sono istanti precisi con il fuso italiano scritto per esteso (+01:00, ora solare in dicembre e gennaio), così il
// risultato non dipende dal fuso del server (Vercel gira in UTC) né da quello del computer del cliente.

// da quando: subito, per queste feste (il rilascio è di dicembre 2026)
export const INIZIO_TEMA_NATALIZIO = new Date("2026-12-01T00:00:00+01:00");
// fino a quando, esclusa: dalla mezzanotte italiana del 3 gennaio 2027 il tema non c'è più
export const FINE_TEMA_NATALIZIO = new Date("2027-01-03T00:00:00+01:00");

export const SCRITTA_AUGURI = "BUONE FESTE";

// vero solo tra l'inizio (compreso) e la fine (esclusa); una data non valida non accende mai il tema
export function temaNatalizioAttivo(adesso: Date = new Date()): boolean {
  const t = adesso.getTime();
  if (!Number.isFinite(t)) return false;
  return t >= INIZIO_TEMA_NATALIZIO.getTime() && t < FINE_TEMA_NATALIZIO.getTime();
}

// setTimeout accetta al massimo 2^31-1 ms (circa 24,8 giorni): oltre, il browser lo farebbe scattare SUBITO
export const ATTESA_MASSIMA_TIMER_MS = 2_147_483_647;

// quanto aspettare, dal momento dato, prima di ricontrollare se il tema deve sparire: fino alla fine, ma mai oltre il limite
// del timer (allo scatto si ricontrolla e, se serve, si riparte); null se è già finito
export function attesaFinoAllaFine(adesso: Date = new Date()): number | null {
  const resto = FINE_TEMA_NATALIZIO.getTime() - adesso.getTime();
  if (!Number.isFinite(resto) || resto <= 0) return null;
  return Math.min(resto, ATTESA_MASSIMA_TIMER_MS);
}

// I fiocchi di neve: posizioni, misure e tempi FISSI (stessi sul server e nel browser, quindi niente differenze
// all'idratazione, che con Math.random ci sarebbero). Un generatore pseudo-casuale con seme li sparpaglia in modo naturale.
export type Fiocco = {
  sinistra: number; // % della larghezza
  misura: number; // px
  durata: number; // s per attraversare lo schermo
  ritardo: number; // s (negativo: alla prima apertura la neve è già in volo, non parte tutta dall'alto)
  oscillazione: number; // px di deriva laterale
  opacita: number; // 0–1
  stella: boolean; // fiocco disegnato (❄) invece del puntino
};

export const NUMERO_FIOCCHI = 36;

export function fiocchiDiNeve(numero: number = NUMERO_FIOCCHI, seme = 20261225): Fiocco[] {
  let s = seme >>> 0;
  const caso = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const arrotonda = (n: number, cifre = 2) => Math.round(n * 10 ** cifre) / 10 ** cifre;
  return Array.from({ length: numero }, (_, i) => {
    const durata = arrotonda(11 + caso() * 13);
    const stella = i % 4 === 0;
    return {
      // una fascia per fiocco, con un po' di disordine dentro: coprono tutta la larghezza senza ammucchiarsi
      sinistra: arrotonda(((i + caso()) / numero) * 100),
      misura: arrotonda(stella ? 10 + caso() * 6 : 3 + caso() * 4),
      durata,
      ritardo: arrotonda(-caso() * durata),
      oscillazione: arrotonda(12 + caso() * 28),
      opacita: arrotonda(0.35 + caso() * 0.45),
      stella,
    };
  });
}

// Le lampadine della ghirlanda in cima alla pagina: tante quante bastano per lo schermo più largo (quelle in più restano
// fuori dal riquadro), colori a giro e accensione sfalsata.
export const COLORI_LUCI = ["rosso", "oro", "verde", "viola"] as const;
export type ColoreLuce = (typeof COLORI_LUCI)[number];
export const NUMERO_LUCI = 48;

export function luciGhirlanda(numero: number = NUMERO_LUCI): { colore: ColoreLuce; ritardo: number }[] {
  return Array.from({ length: numero }, (_, i) => ({
    colore: COLORI_LUCI[i % COLORI_LUCI.length],
    ritardo: Math.round(((i * 7) % 11) * 0.23 * 100) / 100,
  }));
}
