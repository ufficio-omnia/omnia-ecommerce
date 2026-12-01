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

/** Raggruppamento tematico delle pagine (non decide da solo menu e piè di pagina: vedi NavigazioneGlobale). */
export type SezioneNavigazione = "soluzioni" | "settori" | "risorse" | "azienda";

export type Fonte = {
  /** Come la si cita nel testo: «D.Lgs. 31 marzo 2023, n. 36, art. 108». */
  titolo: string;
  /** URL della fonte PRIMARIA (Normattiva, Gazzetta Ufficiale, ministero, ANAC, ente normatore). */
  url: string;
  /** Data in cui la fonte è stata verificata (AAAA-MM-GG). */
  verificataIl: string;
};


export type Cta = "demo" | "piani" | "abbonati" | "contatti" | "ricerca-gare" | "scopri" | "accedi";

/**
 * Chi risponde del contenuto (FASE 07: responsabilità editoriale ESCLUSIVAMENTE aziendale, requisito definitivo del titolare).
 * - «aziendale»: tutte le pagine. Ne risponde l'organizzazione OMNIA AI («A cura di OMNIA AI»): nessun nome, foto, biografia o profilo
 *   personale pubblicato, nessuna pagina /autori. I controlli di qualità restano tutti (verifiche per ambito, fonti, date, registro).
 * - «autorizzazione_cliente»: casi studio, solo con l'autorizzazione scritta del cliente registrata.
 */
export type Responsabilita = "aziendale" | "autorizzazione_cliente";

/**
 * Ruoli interni che possono registrare un'approvazione o una verifica. Sono RUOLI, mai nomi, e restano nel registro interno (non sono
 * pubblicati). Un sistema di intelligenza artificiale non è mai un ruolo ammesso (vedi responsabilita.ts).
 */
export type RuoloInterno = "Titolare di OMNIA AI" | "Professionista legale incaricato";

/** Approvazione registrata: chi l'ha data (ruolo), quando e dove è documentata. */
export type Approvazione = { da: RuoloInterno; il: string; riferimento: string };

/**
 * Ambiti di verifica, tenuti distinti nel registro interno:
 * - «commerciale»: coerenza con il prodotto, i prezzi e le offerte reali;
 * - «tecnica»: correttezza professionale del metodo;
 * - «normativa»: corrispondenza delle affermazioni DESCRITTIVE con la fonte ufficiale (non è un parere giuridico);
 * - «legale»: valutazione di un'interpretazione giuridica; solo con un parere scritto di un professionista incaricato, mai simulata.
 */
export type AmbitoVerifica = "commerciale" | "tecnica" | "normativa" | "legale";

/** Revisione UMANA registrata per ambito: chi (ruolo), quando e dove è documentata. Solo revisioni effettivamente svolte. */
export type Revisione = { ambito: AmbitoVerifica; da: RuoloInterno; il: string; riferimento: string };

/**
 * Controllo documentale (FASE 07 BIS): confronto delle affermazioni normative con le fonti ufficiali citate, fatto durante la preparazione
 * dei contenuti (anche con strumenti assistiti) e documentato nei report. NON è una revisione umana né un parere: copre l'ambito
 * «normativa» descrittivo solo insieme all'approvazione aziendale, mai l'ambito «legale».
 */
export type ControlloDocumentale = { ambito: "normativa"; il: string; riferimento: string };

/** Voce del piè di pagina: colonna e posizione. La selezione è ESPLICITA (nessuna pagina entra nel piè di pagina da sola). */
export type ColonnaPiede = "piattaforma" | "soluzioni" | "risorse" | "azienda";

/**
 * Navigazione globale governata dal registro (FASE 07). Assente = la pagina NON compare né nel menu né nel piè di pagina: si raggiunge
 * dal suo indice (genitore), dalle briciole e dai collegamenti contestuali. Menu e piè di pagina hanno un tetto fisso (verifica).
 */
export type NavigazioneGlobale = {
  /** Voce del menu principale (header), con la sua posizione. */
  menu?: { ordine: number; etichetta?: string };
  /** Voce del piè di pagina, con colonna e posizione. */
  piede?: { colonna: ColonnaPiede; ordine: number; etichetta?: string };
};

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
  /** Approvazione aziendale alla pubblicazione (registrata qui o, per i lotti, in lotti.ts). */
  approvazioneAziendale?: Approvazione;
  /** Pagine «autorizzazione_cliente»: autorizzazione scritta del cliente. */
  autorizzazioneCliente?: Approvazione;
  /** Revisioni umane registrate per ambito, oltre a quelle dell'approvazione del lotto (lotti.ts). */
  revisioni?: Revisione[];
  /** Controlli documentali delle fonti (non revisioni umane). */
  controlli?: ControlloDocumentale[];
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
  /** Pagina madre (HUB) per briciole e indici (id del registro); assente = figlia diretta della home. */
  genitore?: string;
  /** Raggruppamento tematico di primo livello (soluzioni, settori, risorse, azienda): usato da indici e simulazioni, non dal menu. */
  sezione: SezioneNavigazione;
  /** Presenza ESPLICITA in menu e piè di pagina (FASE 07). */
  navigazione?: NavigazioneGlobale;
  /** Contenuti correlati scelti a mano (id del registro), mostrati in fondo alla pagina; si vedono solo quelli visibili. */
  correlati?: string[];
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
  | { tipo: "strumento"; strumento: IdStrumento }
  /** Percorsi tematici: sequenze di pagine del registro (id). Si vedono solo le tappe pubblicate; un percorso con meno di due tappe sparisce. */
  | { tipo: "percorsi"; titolo: string; percorsi: { titolo: string; tappe: string[] }[] }
  /** Collegamenti a pagine del registro (id) o pubbliche (percorso): compaiono solo se la destinazione è visibile; il blocco sparisce se vuoto. */
  | { tipo: "collegamenti"; titolo: string; voci: { rif: string; testo: string }[] };

/** Strumenti gratuiti (FASE 07): solo consultazione, conversione e calcolo manuale nel browser. Nessun caricamento, nessuna AI. */
export type IdStrumento =
  | "codici-cpv"
  | "calcolo-ribasso"
  | "calcolo-punteggio-gara"
  | "calcolo-scadenze"
  | "calcolo-riparametrazione"
  | "calcolo-iva"
  | "conversione-ore-minuti"
  | "calcolo-incidenza-percentuale";

export type ContenutoPagina = {
  occhiello: string;
  sottotitolo: string;
  blocchi: Blocco[];
};
