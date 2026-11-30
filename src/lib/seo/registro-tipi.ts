// Tipi del Master Registry SEO di omnia-ai.it (FASE 03, 30/11/2026). Modulo puro, senza dipendenze di server.
//
// Il registro è la fonte unica delle pagine editoriali e commerciali: metadati, sitemap, briciole, collegamenti interni, navigazione e
// controlli automatici leggono tutti da qui. Prima versione STATICA (file nel repository, revisionati come il codice): regge senza
// cambiamenti strutturali qualche centinaio di schede; oltre (Magazine, archivio Tender Weekly) le stesse interfacce potranno essere
// alimentate dal database senza toccare pagine, sitemap e controlli.

/** Stati editoriali. Solo «pubblicata» è visibile al pubblico e indicizzabile; gli altri esistono solo in anteprima locale. */
export type StatoEditoriale = "bozza" | "in_revisione" | "approvata" | "pubblicata";

export type TipoPagina =
  | "funzionalita" // landing di una funzione del prodotto
  | "soluzione" // landing per un bisogno (software, confronto)
  | "settore" // pagina di un settore (Industry Hub)
  | "hub" // indice di una sezione (/settori, /guide)
  | "guida" // guida professionale (Knowledge Center)
  | "istituzionale"; // chi siamo

export type IntentoRicerca = "commerciale" | "transazionale" | "informativo" | "navigazionale" | "comparativo";

/** Sezioni della navigazione (piè di pagina, in futuro menu): una sezione compare solo quando ha almeno una pagina visibile. */
export type SezioneNavigazione = "soluzioni" | "settori" | "risorse" | "azienda";

export type Fonte = {
  /** Come la si cita nel testo: «D.Lgs. 31 marzo 2023, n. 36, art. 108». */
  titolo: string;
  /** URL della fonte PRIMARIA (Normattiva, Gazzetta Ufficiale, ministero, ANAC, ente normatore). */
  url: string;
  /** Data in cui la fonte è stata verificata (AAAA-MM-GG). */
  verificataIl: string;
};

export type Persona = { nome: string; ruolo: string };

export type Cta = "demo" | "piani" | "abbonati" | "contatti" | "ricerca-gare";

export type SchedaPagina = {
  id: string;
  /** Percorso pubblico, sempre con la barra iniziale e senza quella finale. */
  url: string;
  tipo: TipoPagina;
  /** Gruppo tematico: le pagine dello stesso cluster si collegano tra loro. */
  cluster: string;
  keywordPrincipale: string;
  keywordSecondarie: string[];
  intento: IntentoRicerca;
  title: string;
  description: string;
  h1: string;
  /** Canonical: di norma uguale a url; diverso solo se la pagina rimanda a un'altra di riferimento. */
  canonical: string;
  stato: StatoEditoriale;
  /** Una pagina pubblicata può comunque essere esclusa dall'indice (es. pagine di servizio). */
  indicizzabile: boolean;
  /** null finché non c'è una persona reale indicata dall'azienda: una pagina senza autore e revisore non si pubblica. */
  autore: Persona | null;
  revisore: Persona | null;
  pubblicataIl: string | null;
  aggiornataIl: string;
  fonti: Fonte[];
  /** Pagine collegate (id del registro o percorsi pubblici esistenti, es. "/piani"). */
  collegamenti: string[];
  cta: Cta[];
  /** Funzionalità del prodotto descritte nella pagina (id del catalogo in funzionalita.ts). */
  funzionalita: string[];
  priorita: "P1" | "P2" | "P3";
  versione: number;
  /** Pagina madre per le briciole (id del registro); assente = figlia diretta della home. */
  genitore?: string;
  sezione: SezioneNavigazione;
  /** Etichetta breve per briciole, menu e schede di collegamento. */
  etichetta: string;
};

/** Voce prevista nell'architettura ma senza pagina: settori o sezioni da aprire solo dopo la verifica del supporto. */
export type VocePianificata = {
  id: string;
  urlPrevisto: string;
  tipo: TipoPagina;
  motivo: string;
  funzionalitaDaVerificare: string[];
};

// ───── Contenuto delle pagine: blocchi tipizzati, resi da un solo componente con le classi grafiche del sito ─────
// Nel testo, i collegamenti si scrivono [testo](/percorso) e vengono controllati dalla verifica (devono esistere).

export type Blocco =
  | { tipo: "prosa"; titolo?: string; ancora?: string; paragrafi: string[] }
  | { tipo: "elenco"; titolo?: string; ancora?: string; intro?: string; voci: string[] }
  | { tipo: "passi"; titolo: string; ancora?: string; intro?: string; passi: { titolo: string; testo: string }[] }
  | { tipo: "celle"; titolo: string; ancora?: string; intro?: string; celle: { titolo: string; testo: string }[] }
  | { tipo: "tabella"; titolo: string; ancora?: string; intro?: string; intestazioni: string[]; righe: string[][]; nota?: string }
  | { tipo: "riquadro"; titolo: string; variante: "limiti" | "nota"; paragrafi: string[] }
  | { tipo: "approfondimento"; titolo: string; paragrafi: string[] }
  | { tipo: "faq"; titolo: string; voci: { domanda: string; risposta: string }[] }
  | { tipo: "cta"; titolo: string; testo: string; azioni: Cta[] };

export type ContenutoPagina = {
  occhiello: string;
  sottotitolo: string;
  blocchi: Blocco[];
};
