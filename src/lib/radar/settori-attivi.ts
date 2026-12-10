// Fase B5 (D-B5-13, approvata il 19/11/2026): l'interruttore dei quattro settori della MANUTENZIONE, «con l'elenco dei settori accesi».
//
//   RADAR_SETTORI_MANUTENZIONE=tutti                                         → i quattro settori
//   RADAR_SETTORI_MANUTENZIONE=manutenzione_elettrica,manutenzione_edile     → solo quelli (anche con i nomi brevi: elettrica, idraulica,
//                                                                              edile, integrata)
//   assente, vuota o qualunque altro valore                                  → SPENTO (di base)
//
// Spento, per un settore della manutenzione:
//   - il motore (settori.ts) non lo valuta affatto: nessuna riga, nessun effetto sui sette settori di prima (né D-B5-03 né R-7), quindi
//     connettori, archivio, riclassificazione e interfaccia restano esattamente quelli di prima;
//   - TED non cerca i suoi codici «ricerca» né le parole nuove;
//   - l'interfaccia (filtri, profilo, console) non lo mostra.
// Acceso: tutto il contrario. La PVL non usa MAI i codici della manutenzione (D-B5-18, «nessun uso nuovo» finché non arriva la fornitura
// ufficiale), qualunque sia l'interruttore.
//
// Nessuna guardia d'ambiente come in interruttori-b4.ts, di proposito: la classificazione la calcolano anche gli script lanciati dal computer
// (riclassifica-settori.ts) e deve dare lo stesso risultato del deploy che usa la stessa variabile. La variabile si crea su Vercel e si
// passa agli script solo con l'autorizzazione dell'utente.
import { SETTORI_MANUTENZIONE, type SettoreManutenzione } from "./manutenzione";

export const NOME_INTERRUTTORE_MANUTENZIONE = "RADAR_SETTORI_MANUTENZIONE";

export function settoriManutenzioneDa(valore: string | undefined | null): SettoreManutenzione[] {
  const v = (valore ?? "").trim().toLowerCase();
  if (!v) return [];
  if (v === "tutti") return SETTORI_MANUTENZIONE.map((s) => s.id);
  const voci = new Set(v.split(",").map((x) => x.trim()).filter(Boolean));
  return SETTORI_MANUTENZIONE.filter((s) => voci.has(s.id) || voci.has(s.id.replace("manutenzione_", ""))).map((s) => s.id);
}

/** I settori della manutenzione accesi, letti dall'ambiente a ogni chiamata (così le prove possono cambiarlo). */
export function settoriManutenzioneAttivi(env: Record<string, string | undefined> = process.env): SettoreManutenzione[] {
  return settoriManutenzioneDa(env[NOME_INTERRUTTORE_MANUTENZIONE]);
}
