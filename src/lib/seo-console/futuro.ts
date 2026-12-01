// Contratti delle sezioni FUTURE della console SEO & GEO (FASE 08): motore multiagente, GEO Intelligence, Competitor Intelligence.
// Solo tipi e regole: NESSUNA chiamata a modelli AI, nessuno scraping, nessun job attivo. Separati da Titanium, Tender Intelligence e
// Newsletter (nessun import da quei moduli).
import type { StatoCms } from "./cms/tipi";

// ───── Motore multiagente SEO & GEO ─────

export const AGENTI = [
  { id: "strategia", nome: "SEO Strategy Agent", produce: "priorità per cluster e tappa, con motivazioni" },
  { id: "keyword", nome: "Keyword Research Agent", produce: "proposte di keyword DA MISURARE (mai volumi inventati)" },
  { id: "concorrenti", nome: "Competitor Research Agent", produce: "famiglie di contenuti osservate su sitemap pubbliche" },
  { id: "pianificazione", nome: "Content Planner Agent", produce: "schede di contenuto in stato «pianificato»" },
  { id: "ricerca-tecnica", nome: "Technical Research Agent", produce: "note tecniche con fonte" },
  { id: "scrittura", nome: "Professional Content Writer", produce: "bozze strutturate (blocchi dell'editor)" },
  { id: "visual", nome: "Visual Content Agent", produce: "proposte di tabelle e schemi (nessuna immagine pubblicata da sola)" },
  { id: "geo", nome: "GEO Optimization Agent", produce: "risposte sintetiche e struttura citabile" },
  { id: "collegamenti", nome: "Internal Linking Agent", produce: "proposte di collegamenti interni verso pagine esistenti" },
  { id: "fonti", nome: "Source Verification Agent", produce: "confronto frase per frase con le fonti ufficiali (controllo documentale)" },
  { id: "qualita", nome: "Editorial Quality Agent", produce: "rilievi editoriali" },
  { id: "qa", nome: "SEO QA Agent", produce: "esito dei controlli SEO (gli stessi del workflow)" },
] as const;
export type IdAgente = (typeof AGENTI)[number]["id"];

export const STATI_JOB = ["in_coda", "in_esecuzione", "completato", "fallito", "annullato", "in_attesa_di_revisione"] as const;
export type StatoJob = (typeof STATI_JOB)[number];

export type Job = {
  id: string;
  agente: IdAgente;
  contenutoId: string | null;
  ingresso: Record<string, unknown>; // dati dichiarati, mai documenti riservati dei clienti
  uscita: Record<string, unknown> | null;
  stato: StatoJob;
  tentativi: number;
  errore: string | null;
  costoStimatoUsd: number;
  costoEffettivoUsd: number | null;
  versioneAgente: string;
  creatoDa: string; // amministratore che ha avviato il job
  creatoIl: string;
};

/** Gli agenti scrivono SOLO in questi stati del CMS: mai approvato, pubblicato o archiviato (regola ripetuta dal workflow). */
export const STATI_SCRIVIBILI_DA_AGENTE: StatoCms[] = ["pianificato", "bozza", "verifica", "da_aggiornare"];

/** Budget: nessun job parte se supera il tetto per job o il tetto mensile; i tetti sono decisioni del titolare (oggi zero: motore spento). */
export const BUDGET = { perJobUsd: 0, mensileUsd: 0, attivo: false } as const;

// ───── GEO Intelligence ─────
// Misure REALI: una risposta osservata, con data, motore, modello e testo, salvata così com'è. Indicatori STIMATI: sempre etichettati
// come tali. Nessun «punteggio GEO universale».
export type OsservazioneGeo = {
  id: string;
  prompt: string;
  motore: string; // es. assistente o motore di ricerca con risposta generata
  modello: string | null;
  il: string;
  testoRisposta: string;
  citaOmnia: boolean;
  urlCitati: string[];
  concorrentiCitati: string[];
  contesto: string;
  misura: "osservata"; // mai «stimata» per un'osservazione
};

// ───── Competitor Intelligence ─────
// Solo dati pubblici osservabili (sitemap e pagine pubbliche), letti con moderazione e rispettando robots.txt; nessun traffico, fatturato
// o posizionamento inventato; URL pubblici ≠ URL indicizzati.
export type Concorrente = { id: string; nome: string; domini: string[]; note: string; rilevatoIl: string };
export type RilevazioneConcorrente = { concorrenteId: string; fonte: "sitemap pubblica" | "pagina pubblica"; url: string; famiglia: string | null; rilevatoIl: string };

export const CONCORRENTI_NOTI: Concorrente[] = [{ id: "cato", nome: "CATO", domini: ["get-cato.com"], note: "concorrente strategico già individuato (FASE 03 BIS)", rilevatoIl: "2026-11-30" }];
