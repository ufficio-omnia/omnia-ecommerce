// Keyword Opportunity Engine 1.0 — punteggio spiegabile e configurabile (E).
//
// Il punteggio (0–100) è una media pesata di fattori dichiarati; ogni keyword porta i valori dei singoli fattori, così si vede perché
// è in alto o in basso. NON contiene difficoltà SEO, backlink o autorevolezza: quei dati arriveranno da strumenti dedicati e avranno
// fattori propri. Un volume mancante NON vale zero: il fattore «domanda» viene escluso dalla media e la keyword resta «da validare».
import type { Classificazione } from "./classifica";
import type { MetaCluster } from "./piano-contenuti";
import type { IntentoKeyword, Pertinenza, Volume } from "./tipi";

export type Pesi = {
  domanda: number;
  pertinenza: number;
  intento: number;
  specializzazione: number;
  funzionalita: number;
  copertura: number;
  originalita: number;
  conversione: number;
  revisioneNormativa: number;
  cannibalizzazione: number;
  complessita: number;
};

/** Pesi predefiniti (somma 100). Modificabili senza toccare il resto del motore. */
export const PESI_PREDEFINITI: Pesi = {
  domanda: 20,
  pertinenza: 20,
  intento: 12,
  specializzazione: 10,
  funzionalita: 8,
  copertura: 5,
  originalita: 6,
  conversione: 9,
  revisioneNormativa: 3,
  cannibalizzazione: 4,
  complessita: 3,
};

/** Volume rappresentativo per il fattore domanda: esatto, oppure media geometrica dell'intervallo. */
export function volumeIndicativo(v: Volume | null): number | null {
  if (!v) return null;
  if (v.tipo === "esatto") return v.valore;
  return Math.round(Math.sqrt(Math.max(1, v.min) * v.max));
}

/** Domanda su scala logaritmica: 10 → 0,25; 100 → 0,5; 1.000 → 0,75; 10.000 e oltre → 1. */
export function fattoreDomanda(v: Volume | null): number | null {
  const n = volumeIndicativo(v);
  if (n === null) return null;
  return Math.min(1, Math.log10(n + 1) / 4);
}

const PERTINENZA: Record<Pertinenza, number> = { alta: 1, media: 0.6, bassa: 0.2, nessuna: 0 };
const INTENTO: Record<IntentoKeyword, number> = { transazionale: 1, commerciale: 0.9, comparativo: 0.8, informativo: 0.5, navigazionale: 0.15 };

export type StatoFunzionalita = "verificata" | "da_verificare" | "non_disponibile";

export type Contesto = {
  classificazione: Classificazione;
  cluster: MetaCluster | undefined;
  volume: Volume | null;
  statoPagina: "pubblicata" | "in_revisione" | "pianificata" | "bloccata" | null;
  statoFunzionalita: (id: string) => StatoFunzionalita | undefined;
  /** true se la pagina di destinazione ha già una keyword principale con intenzione diversa (rischio di cannibalizzazione). */
  rischioCannibalizzazione: boolean;
};

export type Esito = { punteggio: number; componenti: Record<string, number>; domandaMisurata: boolean };

export function punteggio(c: Contesto, pesi: Pesi = PESI_PREDEFINITI): Esito {
  const meta = c.cluster;
  const funz = meta?.funzionalita ?? [];
  const statoF = funz.map((f) => c.statoFunzionalita(f));
  const fattoreFunzionalita = funz.length === 0 ? 0.6 : statoF.some((s) => s === "verificata") ? 1 : statoF.some((s) => s === "da_verificare") ? 0.5 : 0;
  const copertura = c.statoPagina === null ? 0.3 : c.statoPagina === "pianificata" ? 1 : c.statoPagina === "in_revisione" ? 0.8 : c.statoPagina === "bloccata" ? 0.3 : 0.6;
  const componenti: Record<string, number | null> = {
    domanda: fattoreDomanda(c.volume),
    pertinenza: PERTINENZA[c.classificazione.pertinenza],
    intento: INTENTO[c.classificazione.intento],
    specializzazione: c.classificazione.settore ? 1 : meta?.presidio === "core" ? 0.8 : meta?.presidio === "supporto" ? 0.5 : 0.1,
    funzionalita: fattoreFunzionalita,
    copertura,
    originalita: meta?.originalita ?? 0,
    conversione: meta?.conversione ?? 0,
    revisioneNormativa: meta?.revisioneNormativa ? 0.4 : 1,
    cannibalizzazione: c.rischioCannibalizzazione ? 0.3 : 1,
    complessita: meta?.facilita ?? 0,
  };
  let somma = 0;
  let pesoUsato = 0;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(componenti)) {
    if (v === null) continue; // volume non disponibile: escluso, non azzerato
    const p = pesi[k as keyof Pesi];
    somma += v * p;
    pesoUsato += p;
    out[k] = Math.round(v * 100) / 100;
  }
  // Un cluster escluso dalla strategia non può salire in classifica per il solo volume.
  const tetto = meta?.presidio === "escluso" ? 30 : 100;
  return { punteggio: Math.min(tetto, Math.round((somma / pesoUsato) * 100)), componenti: out, domandaMisurata: componenti.domanda !== null };
}

export function priorita(p: number, pertinenza: Pertinenza, domandaMisurata: boolean): "P1" | "P2" | "P3" | "P4" {
  let r: "P1" | "P2" | "P3" | "P4" = p >= 70 && pertinenza === "alta" ? "P1" : p >= 58 ? "P2" : p >= 45 ? "P3" : "P4";
  // Senza volume misurato non si va oltre P3: serve prima la conferma della domanda (la keyword resta nell'elenco «da validare»).
  if (!domandaMisurata && (r === "P1" || r === "P2")) r = "P3";
  return r;
}
