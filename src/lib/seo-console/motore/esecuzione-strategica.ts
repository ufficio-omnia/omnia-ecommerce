// AUT-5 BIS — esecuzione PROTETTA delle due elaborazioni strategiche a pagamento (analisi strategica del Growth Engine e analisi AI di
// un concorrente). Usa SOLO i meccanismi già esistenti della migrazione 0149, nessuna migrazione nuova:
// - seo_job_crea prenota il costo massimo stimato sotto blocco (tetti per job, mensile, budget e categoria «strategia»);
// - seo_job_esito con costo NULLO conserva la prenotazione (la spesa somma coalesce(effettivo, stimato)); con un numero la sostituisce;
// - seo_job_annulla libera la prenotazione: si usa SOLO quando è certo che la richiesta non è partita.
// Regole: un costo ignoto non diventa mai zero; nessun nuovo tentativo automatico; un job incerto (in coda, in esecuzione o fallito senza
// costo) BLOCCA ogni nuova elaborazione strategica finché il titolare non lo riconcilia; una risposta incompleta non produce opportunità.
// Modulo puro: il database arriva come «porta» (nel collaudo simulato è finta), il tempo come funzione.
import { ErroreModello, type EsitoModello } from "./fornitori";

/** Limite della funzione su Vercel per le pagine delle due elaborazioni (export const maxDuration). Mai oltre. */
export const LIMITE_FUNZIONE_S = 800;
/** Limite PRUDENZIALE complessivo dall'inizio dell'azione: autorizzazione, dossier, prenotazione, chiamata, streaming, validazione, registrazione. */
export const LIMITE_PRUDENZIALE_MS = 750_000;
/** Tempo riservato a validazione e registrazione dopo la fine dello streaming. */
export const MARGINE_REGISTRAZIONE_MS = 30_000;
/** Scadenza ASSOLUTA della richiesta al modello: inizio dell'azione + 720 s (i ping dello streaming non la spostano). */
export const scadenzaRichiesta = (inizioAzioneMs: number) => inizioAzioneMs + LIMITE_PRUDENZIALE_MS - MARGINE_REGISTRAZIONE_MS;

/** Agenti della categoria di spesa «strategia» (seo_categoria_agente della 0149). */
export const AGENTI_STRATEGICI = ["strategia", "concorrenti", "scoperta-concorrenti"] as const;
const GRATUITI = ["simulato", "deterministico"];

export type JobStrategico = { id: string; agente: string; stato: string; fornitore: string; costo_effettivo_usd: number | string | null; costo_stimato_usd?: number | string | null; creato_il?: string };

/**
 * AUT-2: agenti a pagamento della PRODUZIONE EDITORIALE (motore, ricerca specialistica, immagini del Visual). Un loro job dall'esito o dal
 * costo non chiuso blocca ogni nuova richiesta editoriale a pagamento, come per le elaborazioni strategiche (famiglie separate).
 */
export const AGENTI_EDITORIALI = ["pianificazione", "scrittura", "geo", "ricerca", "ricerca-notizie", "visual", "immagini"] as const;

/** Job a pagamento della famiglia indicata (predefinita: strategica) il cui costo NON è chiuso: in coda, in esecuzione, oppure fallito senza costo registrato. */
export function jobIncerti(jobs: JobStrategico[], agenti: readonly string[] = AGENTI_STRATEGICI): JobStrategico[] {
  return jobs.filter(
    (j) =>
      !GRATUITI.includes(j.fornitore) &&
      agenti.includes(j.agente) &&
      (j.stato === "in_coda" || j.stato === "in_esecuzione" || (j.stato === "fallito" && (j.costo_effettivo_usd === null || j.costo_effettivo_usd === undefined))),
  );
}

export function messaggioJobIncerti(j: JobStrategico[]): string {
  const elenco = j.slice(0, 3).map((x) => `${x.agente} ${x.id.slice(0, 8)} («${x.stato}»${x.creato_il ? `, ${x.creato_il.slice(0, 16).replace("T", " ")}` : ""})`).join("; ");
  return `Elaborazione ferma: ${j.length} job strategico${j.length === 1 ? "" : "i"} con esito o costo NON chiuso (${elenco}). La prenotazione resta conteggiata nella spesa. Nessun nuovo tentativo: la riconciliazione richiede dati Anthropic consolidati o una conferma del fornitore (un addebito non ancora visibile non prova lo zero) e un'autorizzazione separata del titolare (report 80 TER). Nessuna chiamata, nessun costo.`;
}

export function messaggioJobIncertiEditoriali(j: JobStrategico[]): string {
  const elenco = j.slice(0, 3).map((x) => `${x.agente} ${x.id.slice(0, 8)} («${x.stato}»${x.creato_il ? `, ${x.creato_il.slice(0, 16).replace("T", " ")}` : ""})`).join("; ");
  return `Produzione editoriale ferma: ${j.length} job a pagamento con esito o costo NON chiuso (${elenco}). La prenotazione resta conteggiata nella spesa. Nessun nuovo tentativo: un job in corso va lasciato finire; uno dall'esito incerto va riconciliato con i dati consolidati del fornitore e un'autorizzazione del titolare. Nessuna chiamata, nessun costo.`;
}

/** Costo da registrare dopo un errore: il numero solo se NOTO (anche zero certo); null se incerto. Un errore inatteso è incerto. */
export const costoDaErrore = (e: unknown): number | null => (e instanceof ErroreModello ? e.costoUsd : null);

/** Porta verso il database (implementata nelle azioni con le funzioni della 0149; finta nel collaudo simulato). */
export type PortaJob = {
  /** Job strategici con stato non definitivo (in_coda, in_esecuzione, fallito); null = lettura non riuscita (si blocca). */
  aperti(): Promise<JobStrategico[] | null>;
  /** seo_job_crea: id del job oppure il motivo del rifiuto (tetti, budget, interruttore, motore spento). */
  crea(): Promise<{ id: string } | { errore: string }>;
  /** seo_job_esito; costo null = invariato (prenotazione mantenuta). true = registrato. */
  esito(id: string, stato: "in_esecuzione" | "completato" | "fallito", uscita: Record<string, unknown> | null, errore: string | null, costo: number | null): Promise<boolean>;
  /** seo_job_annulla della pipeline: libera la prenotazione (solo se la richiesta NON è partita). */
  annulla(): Promise<boolean>;
};

export type EsitoChiamata = { ok: true; id: string; uscita: unknown; costoUsd: number; dettaglio: string } | { ok: false; messaggio: string; id?: string; costoUsd: number | null };

/**
 * Esecuzione protetta di UNA chiamata: blocco dei job incerti → prenotazione → controllo di concorrenza → «in_esecuzione» → chiamata
 * unica (nessun nuovo tentativo) → esito con costo noto oppure INCERTO. Il fornitore simulato (solo collaudo locale) costa zero.
 */
export async function eseguiChiamataProtetta(
  porta: PortaJob,
  o: { simulato: boolean; inizioAzioneMs: number; chiama: (scadenzaMs: number) => Promise<EsitoModello>; simulata: () => unknown },
): Promise<EsitoChiamata> {
  if (!o.simulato) {
    const prima = await porta.aperti();
    if (!prima) return { ok: false, messaggio: "Impossibile verificare i job strategici precedenti: nessuna chiamata, nessun costo.", costoUsd: 0 };
    const incerti = jobIncerti(prima);
    if (incerti.length) return { ok: false, messaggio: messaggioJobIncerti(incerti), costoUsd: 0 };
  }
  const creato = await porta.crea();
  if ("errore" in creato) return { ok: false, messaggio: `Analisi rifiutata dal database: ${creato.errore}. Nessuna chiamata.`, costoUsd: 0 };
  const id = creato.id;
  if (!o.simulato) {
    // due clic quasi simultanei superano entrambi il primo controllo: dopo la prenotazione, se esiste un ALTRO job strategico aperto, questo
    // si annulla (nessuna richiesta partita). Nel caso peggiore si annullano entrambi: mai due chiamate.
    const dopo = await porta.aperti();
    const altri = dopo ? jobIncerti(dopo).filter((j) => j.id !== id) : null;
    if (!altri || altri.length) {
      await porta.annulla();
      return { ok: false, id, messaggio: altri ? "Un'altra elaborazione strategica è in corso: questa è stata annullata prima della chiamata. Nessun costo." : "Impossibile verificare le elaborazioni in corso: job annullato prima della chiamata. Nessun costo.", costoUsd: 0 };
    }
    if (!(await porta.esito(id, "in_esecuzione", null, null, null))) {
      await porta.annulla();
      return { ok: false, id, messaggio: "Impossibile segnare il job «in esecuzione»: annullato prima della chiamata. Nessun costo.", costoUsd: 0 };
    }
  }
  try {
    if (o.simulato) return { ok: true, id, uscita: o.simulata(), costoUsd: 0, dettaglio: "uscita simulata deterministica" };
    const r = await o.chiama(scadenzaRichiesta(o.inizioAzioneMs));
    return { ok: true, id, uscita: r.uscita, costoUsd: r.costoUsd, dettaglio: r.dettaglio };
  } catch (e) {
    const costo = o.simulato ? 0 : costoDaErrore(e);
    const testo = String((e as Error)?.message ?? e).slice(0, 300);
    const registrato = await porta.esito(id, "fallito", null, testo, costo);
    const quanto = costo === null ? " Costo INCERTO: la prenotazione resta conteggiata e blocca nuove elaborazioni fino alla riconciliazione del titolare." : costo > 0 ? ` Costo: ${costo.toFixed(4)} USD.` : " Nessun costo.";
    return { ok: false, id, messaggio: `Analisi non riuscita: ${testo.slice(0, 200)}.${quanto}${registrato ? "" : " Esito NON registrato: il job resta «in esecuzione» con la prenotazione."} Nessun nuovo tentativo automatico.`, costoUsd: costo };
  }
}

/**
 * Chiusura dopo una risposta valida: registrazione delle proposte (`registra` → null se riuscita, altrimenti il motivo), poi esito con il
 * costo NOTO. Se la registrazione fallisce il job resta «fallito» ma con il costo reale (mai una prenotazione appesa).
 */
export async function chiudiJob(porta: PortaJob, id: string, uscita: Record<string, unknown>, costo: number, registra: () => Promise<string | null>): Promise<{ ok: boolean; messaggio: string | null }> {
  let errore: string | null;
  try {
    errore = await registra();
  } catch (e) {
    errore = String((e as Error)?.message ?? e).slice(0, 200);
  }
  if (errore) {
    const ok = await porta.esito(id, "fallito", { ...uscita, erroreRegistrazione: errore }, `registrazione non riuscita: ${errore}`.slice(0, 300), costo);
    return { ok: false, messaggio: `Registrazione delle proposte non riuscita (${errore}). Costo reale ${costo.toFixed(4)} USD ${ok ? "registrato" : "NON registrato: il job resta «in esecuzione» con la prenotazione"}. Nessun nuovo tentativo automatico.` };
  }
  const ok = await porta.esito(id, "completato", uscita, null, costo);
  return { ok, messaggio: ok ? null : "Esito non registrato: il job resta «in esecuzione» con la prenotazione (da riconciliare)." };
}
