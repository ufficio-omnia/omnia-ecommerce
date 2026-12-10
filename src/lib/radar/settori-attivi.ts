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
// Acceso: tutto il contrario. La PVL cerca la manutenzione solo se è acceso ANCHE il suo interruttore proprio, RADAR_PVL_MANUTENZIONE (in
// fondo al file): decisione dell'utente del 10/12/2026 «apri anche la PVL ai codici della manutenzione», che supera la D-B5-18 «nessun uso
// nuovo»; vedi fonti/pvl-calcoli.ts.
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

// ───── La PVL della manutenzione: interruttore PROPRIO (10/12/2026, richiesta del coordinamento sulla decisione dell'utente) ─────
//
//   RADAR_PVL_MANUTENZIONE=attivo    → la PVL cerca i codici «ricerca» dei settori della manutenzione accesi, SENZA 45453000 e 45453100
//                                      («lavori di riparazione e ripristino», «lavori di riparazione»: i più generici, volume non stimato)
//   RADAR_PVL_MANUTENZIONE=completo  → anche quei due (gli stessi codici di TED)
//   assente o qualunque altro valore → SPENTO: la PVL identica a prima della B5 (niente «1», «true», maiuscole o spazi)
//
// Vale SOLO insieme a RADAR_SETTORI_MANUTENZIONE: da solo non accende nulla. Serve a spegnere la sola PVL della manutenzione (togliere la
// variabile e rifare il deploy) se il volume degli avvisi si avvicina alla soglia che sospende la PVL per tutti i settori
// (AVVISI_ANOMALI_PER_GIORNO, importa-pvl-calcoli.ts), lasciando accesi TED, le piattaforme regionali e la classificazione.
export const NOME_INTERRUTTORE_PVL_MANUTENZIONE = "RADAR_PVL_MANUTENZIONE";

/** Le due variabili della manutenzione: le prove dello stato spento le tolgono entrambe (scripts/lib/interruttore-manutenzione-spento.ts). */
export const INTERRUTTORI_MANUTENZIONE = [NOME_INTERRUTTORE_MANUTENZIONE, NOME_INTERRUTTORE_PVL_MANUTENZIONE] as const;

export type ModoPvlManutenzione = "spento" | "attivo" | "completo";

/** Il modo della PVL per la manutenzione: «spento» se la variabile non vale esattamente «attivo» o «completo», o se nessun settore è acceso. */
export function modoPvlManutenzione(env: Record<string, string | undefined> = process.env): ModoPvlManutenzione {
  const v = env[NOME_INTERRUTTORE_PVL_MANUTENZIONE];
  if (v !== "attivo" && v !== "completo") return "spento";
  return settoriManutenzioneAttivi(env).length > 0 ? v : "spento";
}
