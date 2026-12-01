// Keyword Intelligence Engine 1.0 (FASE 04) — tipi. Modulo puro, solo lato server e script: non va mai importato da componenti client
// (lo controlla scripts/verifica-keyword-intelligence.ts). Nessun database: l'archivio vive in una cartella fuori dal repository.
//
// Distinzioni che il modello tiene separate di proposito:
// - concorrenza pubblicitaria (Google Ads) ≠ difficoltà SEO: qui c'è solo la prima, con il suo nome;
// - offerta per la parte superiore della pagina ≠ CPC effettivo: il CPC effettivo esiste solo se arriva da dati di campagna reali;
// - idea di Keyword Planner ≠ posizionamento organico: nessun campo di posizione viene ricavato dalle esportazioni;
// - volume di ricerca ≠ traffico acquisibile;
// - volume mancante ≠ domanda assente: «non disponibile» resta null, mai 0.

/** Una esportazione archiviata. Il file originale non viene mai modificato: la copia in archivio ha lo stesso checksum. */
export type FonteKeyword = {
  id: string; // es. "kp-2026-11-30-01"
  nomeFile: string; // nome originale del file
  fileArchivio: string; // percorso relativo nell'archivio (cartella originali/)
  provenienza: string; // es. "Google Ads – Keyword Planner, esportazione «Keyword Stats»"
  gruppoRicerca: string; // es. "Keyword commerciali generali"
  /** Come è stato associato il gruppo: dichiarato dal titolare, dedotto dall'ordine delle esportazioni, ecc. */
  associazioneGruppo: string;
  acquisitaIl: string; // AAAA-MM-GG
  periodo: { da: string; a: string } | null; // AAAA-MM, letto dal file
  periodoTesto: string | null; // la riga del periodo così come è nel file
  localita: string; // impostazione dichiarata (il file non la riporta)
  lingua: string;
  rete: string;
  righeDati: number; // righe di keyword (intestazioni escluse)
  checksumSha256: string;
  codifica: string;
  separatore: string;
  anomalie: string[];
};

export type Concorrenza = "bassa" | "media" | "alta" | "sconosciuta";

/** Volume: numero esatto oppure intervallo (Keyword Planner senza campagne attive mostra «1K–10K»). null = non disponibile. */
export type Volume = { tipo: "esatto"; valore: number } | { tipo: "intervallo"; min: number; max: number };

/** Una riga letta da una esportazione, con i valori già interpretati e la riga originale conservata. */
export type RigaKeyword = {
  fonteId: string;
  riga: number; // numero di riga nel file (1 = prima riga)
  keywordOriginale: string;
  valuta: string | null;
  volume: Volume | null;
  variazioneTrimestrale: number | null; // in punti percentuali; null se «--», «∞» o assente
  variazioneAnnuale: number | null;
  concorrenzaAds: Concorrenza;
  indiceConcorrenzaAds: number | null; // 0–100
  offertaMinPaginaSuperiore: number | null; // in valuta, offerta stimata (NON CPC effettivo)
  offertaMaxPaginaSuperiore: number | null;
  ricercheMensili: { mese: string; valore: number | null }[]; // mese AAAA-MM
  nellAccount: boolean | null;
  nelPiano: boolean | null;
  grezza: Record<string, string>;
};

export type IntentoKeyword = "commerciale" | "transazionale" | "informativo" | "navigazionale" | "comparativo";
export type Pertinenza = "alta" | "media" | "bassa" | "nessuna";
export type StatoValidazione =
  | "volume_verificato" // volume presente nell'esportazione
  | "volume_non_disponibile" // Keyword Planner non ha restituito un volume (non significa domanda zero)
  | "non_misurata"; // keyword della lista strategica non ancora passata da Keyword Planner

/** Rapporto tra una keyword e le altre del suo gruppo (D4). I volumi NON si sommano mai. */
export type RelazioneVariante =
  | "duplicato_identico"
  | "variante_ortografica"
  | "singolare_plurale"
  | "sinonimo"
  | "intento_equivalente"
  | "simile_intento_diverso";

export type KeywordMaster = {
  id: string; // stabile: derivato dalla forma normalizzata
  keyword: string; // forma rappresentativa (la prima vista, a parità quella con più volume)
  keywordNormalizzata: string;
  /** Varianti con i loro dati originali: volume proprio e righe di provenienza («fonte:riga»). */
  varianti: { keyword: string; fonti: string[]; relazione: RelazioneVariante; volume: Volume | null; righe: string[]; domandaDistinta: boolean }[];
  /** Righe di provenienza della forma rappresentativa. */
  righeRappresentativa: string[];
  fonti: string[]; // id delle fonti in cui compare
  periodo: { da: string; a: string } | null;
  volumeMedioMensile: Volume | null; // della forma rappresentativa, mai sommato alle varianti
  variazioneTrimestrale: number | null;
  variazioneAnnuale: number | null;
  concorrenzaAds: Concorrenza;
  indiceConcorrenzaAds: number | null;
  offertaMinPaginaSuperiore: number | null;
  offertaMaxPaginaSuperiore: number | null;
  cpcEffettivo: number | null; // solo da dati di campagna reali: dalle esportazioni di Keyword Planner resta null
  cluster: string;
  intento: IntentoKeyword;
  pertinenzaCommerciale: Pertinenza;
  opportunitaEditoriale: "pagina_esistente" | "pagina_pianificata" | "nuovo_contenuto" | "sezione_di_pagina" | "nessuna";
  settore: string | null;
  paginaAssociata: string | null; // URL di una pagina del registro, pubblica o pianificata
  priorita: "P1" | "P2" | "P3" | "P4";
  punteggio: number | null; // Keyword Opportunity Engine, 0–100, spiegabile
  componentiPunteggio: Record<string, number>;
  statoValidazione: StatoValidazione;
  motivazione: string[]; // regole che hanno deciso cluster, intento, pertinenza e pagina
  gruppoEquivalenza: string; // id del gruppo D4
  /** Keyword vicine ma con intenzione diversa (es. «offerta tecnica» / «esempio offerta tecnica»): restano schede separate. */
  similiIntentoDiverso: string[];
  dallaListaStrategica: boolean;
};
