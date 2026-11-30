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
  | "istituzionale" // chi siamo
  | "glossario" // voce del glossario specialistico (FASE 05)
  | "strumento"; // strumento gratuito deterministico (FASE 05)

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


export type Cta = "demo" | "piani" | "abbonati" | "contatti" | "ricerca-gare";

/**
 * Chi risponde del contenuto (FASE 04). I requisiti di pubblicazione dipendono dal tipo di responsabilità, non sono uguali per tutti:
 * - «aziendale»: pagine commerciali (prodotto, funzionalità). Ne risponde l'organizzazione OMNIA AI, con un'approvazione aziendale
 *   registrata; nessuna firma di persona fisica richiesta. Restano obbligatori i controlli di veridicità (funzionalità verificate).
 * - «editoriale»: pagine informative e istituzionali (chi siamo, politica editoriale, indici): serve un autore reale.
 * - «autore_revisore»: guide professionali, con autore e revisore identificabili.
 * - «verifica_qualificata»: contenuti normativi (settori, guide sul Codice): autore e revisore con profilo pubblicabile e data di revisione.
 * - «autorizzazione_cliente»: casi studio, solo con l'autorizzazione scritta del cliente registrata.
 */
export type Responsabilita = "aziendale" | "editoriale" | "autore_revisore" | "verifica_qualificata" | "autorizzazione_cliente";

/** Approvazione registrata: chi l'ha data (ruolo, mai un nome inventato), quando e dove è documentata. */
export type Approvazione = { da: string; il: string; riferimento: string };

/**
 * Revisione per ambito (FASE 06): chi ha rivisto la pagina, in quale ambito, quando e dove è documentato. «da» è l'id di un profilo
 * reale di autori.ts che può firmare quell'ambito. Gli ambiti richiesti dipendono dalla natura dei blocchi della pagina (vedi verifica).
 */
export type Revisione = { ambito: "commerciale" | "tecnica" | "normativa" | "legale"; da: string; il: string; riferimento: string };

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
  /** Tipo di responsabilità editoriale: decide cosa serve per pubblicare (vedi Responsabilita). */
  responsabilita: Responsabilita;
  /** Pagine «aziendale»: approvazione dell'azienda alla pubblicazione. */
  approvazioneAziendale?: Approvazione;
  /** Pagine «autorizzazione_cliente»: autorizzazione scritta del cliente. */
  autorizzazioneCliente?: Approvazione;
  /** Revisioni registrate per ambito (FASE 06). */
  revisioni?: Revisione[];
  /**
   * id di un profilo in autori.ts; null finché non c'è una persona reale indicata dall'azienda, con il suo consenso. Obbligatorio per
   * le responsabilità diverse da «aziendale».
   */
  autore: string | null;
  revisore: string | null;
  /** Data (AAAA-MM-GG) dell'ultima revisione professionale del contenuto, fatta dal revisore. */
  revisionataIl: string | null;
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
  /** Riassunto per le schede degli indici e di «Per approfondire» (se manca si usa la description, scritta per i motori di ricerca). */
  riassunto?: string;
  /** Categoria nel Knowledge Center (filtri dell'indice delle guide). Una categoria compare solo se ha almeno una guida visibile. */
  categoria?: CategoriaGuida;
};

export type CategoriaGuida = "offerta-tecnica" | "criteri-punteggi" | "documenti-di-gara" | "personale" | "sostenibilita" | "organizzazione";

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

/**
 * Natura del contenuto di un blocco (FASE 05). Distingue ciò che è commerciale da ciò che è professionale, normativo o una descrizione
 * del prodotto: i blocchi «normativa» e «professionale» richiedono una verifica qualificata prima della pubblicazione, qualunque sia la
 * responsabilità della pagina (nessun aggiramento per semplice riclassificazione).
 */
export type Natura = "commerciale" | "professionale" | "normativa" | "funzionalita";

/**
 * `interpretazione: true` (FASE 06) segna un blocco normativo che contiene un'interpretazione giuridica controversa (non una semplice
 * descrizione verificabile nella fonte): solo questi blocchi richiedono la revisione «legale».
 */
export type Blocco = BloccoBase & { natura?: Natura; interpretazione?: boolean };

type BloccoBase =
  | { tipo: "prosa"; titolo?: string; ancora?: string; paragrafi: string[] }
  | { tipo: "elenco"; titolo?: string; ancora?: string; intro?: string; voci: string[] }
  | { tipo: "passi"; titolo: string; ancora?: string; intro?: string; passi: { titolo: string; testo: string }[] }
  | { tipo: "celle"; titolo: string; ancora?: string; intro?: string; celle: { titolo: string; testo: string }[] }
  | { tipo: "tabella"; titolo: string; ancora?: string; intro?: string; intestazioni: string[]; righe: string[][]; nota?: string }
  | { tipo: "riquadro"; titolo: string; variante: "limiti" | "nota"; paragrafi: string[] }
  | { tipo: "approfondimento"; titolo: string; paragrafi: string[] }
  | { tipo: "faq"; titolo: string; voci: { domanda: string; risposta: string }[] }
  | { tipo: "cta"; titolo: string; testo: string; azioni: Cta[] }
  // ───── Blocchi visivi e di servizio (FASE 03 BIS) ─────
  /** Schermata VERA dell'area riservata, resa anonima (componente della home): dashboard o pagina della gara, con i dettagli. */
  | { tipo: "schermata"; schermata: "dashboard" | "datiGara"; titolo: string; testo: string; dettagli?: ("gare" | "vincoli" | "criteri")[] }
  /** Anteprima illustrativa di una pagina della relazione in Word (componente della home, dichiarata come illustrativa). */
  | { tipo: "anteprima-relazione"; titolo: string; testo: string }
  /** Indice cliccabile verso le ancore dei blocchi della stessa pagina. */
  | { tipo: "indice"; titolo: string; voci: { testo: string; ancora: string }[] }
  /** Invito contestuale a metà pagina: una frase e un pulsante. */
  | { tipo: "invito"; testo: string; azione: Cta; etichetta: string }
  /** Piani in breve: nomi e gare incluse dalla costante dei piani (mai prezzi scritti a mano: stanno su /piani). */
  | { tipo: "piani"; titolo: string; intro?: string }
  /** Sicurezza e dati: i fatti della pagina Riservatezza, da una sola fonte (sicurezza-dati.ts). */
  | { tipo: "sicurezza"; titolo: string }
  // ───── Knowledge Center e strumenti (FASE 05) ─────
  /** Risposta sintetica iniziale: due o tre frasi che rispondono subito alla domanda della pagina (utile anche ai motori generativi). */
  | { tipo: "risposta"; titolo: string; testo: string }
  /** Diagramma di flusso semplice, in HTML e CSS (nessuna immagine): fasi in sequenza con una didascalia. */
  | { tipo: "flusso"; titolo: string; ancora?: string; fasi: { titolo: string; testo?: string }[]; didascalia?: string }
  /** Lista di controllo stampabile. */
  | { tipo: "checklist"; titolo: string; ancora?: string; intro?: string; voci: string[] }
  /** Strumento gratuito interattivo (componente client, dati statici, nessuna AI). */
  | { tipo: "strumento"; strumento: "codici-cpv" }
  /** Percorsi tematici: sequenze di pagine del registro (id). Si vedono solo le tappe pubblicate; un percorso con meno di due tappe sparisce. */
  | { tipo: "percorsi"; titolo: string; percorsi: { titolo: string; tappe: string[] }[] }
  /** Collegamenti a pagine del registro (id) o pubbliche (percorso): compaiono solo se la destinazione è visibile; il blocco sparisce se vuoto. */
  | { tipo: "collegamenti"; titolo: string; voci: { rif: string; testo: string }[] };

export type ContenutoPagina = {
  occhiello: string;
  sottotitolo: string;
  blocchi: Blocco[];
};
