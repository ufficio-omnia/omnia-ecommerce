// EDITORIAL FACTORY BIS (report 86-bis): miglioramento GRAFICO delle 4 pagine del primo lotto, già pubblicate solo con prosa ed elenchi.
// Modulo PURO, nessun modello e nessuna rete: tabelle, checklist e albero decisionale sono ricavati SOLO dal testo già approvato e
// pubblicato di ciascuna pagina (stesse norme, stessi articoli, stesse frasi rese in forma strutturata): nessun fatto nuovo, nessuna
// chiamata AI. La console li applica su clic di una persona come NUOVA versione di lavoro (bozza): la pagina online non cambia finché
// la nuova versione non è approvata e pubblicata con il workflow di sempre.
//
// Protezione: ogni miglioramento vale solo per la versione pubblicata da cui è stato scritto («versioneBase»). Se la pagina è cambiata
// nel frattempo, l'applicazione si rifiuta: il miglioramento va riscritto sul testo nuovo.
import type { Blocco } from "@/lib/seo/registro-tipi";
import type { Rappresentazione, SchemaScritto } from "./rappresentazioni";

export type OperazioneGrafica =
  /** sostituisce l'ELENCO che segue la prosa della sezione con un componente (tabella o checklist) */
  | { op: "sostituisci_elenco"; sezione: string; blocco: Blocco }
  /** l'elenco che segue la prosa della sezione diventa una checklist con le STESSE voci (titolo della sezione) */
  | { op: "elenco_in_checklist"; sezione: string }
  /** inserisce un componente dopo la sezione (e i suoi componenti) */
  | { op: "inserisci"; sezione: string; blocco: Blocco };

export type MiglioramentoGrafico = { url: string; versioneBase: number; rappresentazioni: Rappresentazione[]; schemi: SchemaScritto[]; operazioni: OperazioneGrafica[] };

export const MIGLIORAMENTI_GRAFICI: MiglioramentoGrafico[] = [
  {
    url: "/guide/soccorso-istruttorio-offerta-tecnica",
    versioneBase: 2,
    rappresentazioni: ["decisione", "checklist"],
    schemi: [
      {
        sezione: "Errore materiale: la rettifica prima dell'apertura",
        forma: "decisione",
        domanda: "Dove sta la carenza o l'errore?",
        rami: [
          { condizione: "Domanda, DGUE, documenti", esito: "Soccorso istruttorio: termine da 5 a 10 giorni (art. 101); senza risposta nel termine si è esclusi" },
          { condizione: "Offerta tecnica o economica", esito: "Nessun soccorso sanante; i chiarimenti non possono modificarne il contenuto (art. 101, commi 1 e 3)" },
          { condizione: "Errore materiale nell'offerta", esito: "Rettifica entro il giorno fissato per l'apertura, senza nuova offerta né modifica sostanziale (art. 101, comma 4)" },
          { condizione: "Identità incerta", esito: "Il concorrente non è identificabile con certezza: non sanabile (art. 101)" },
        ],
      },
    ],
    operazioni: [{ op: "elenco_in_checklist", sezione: "Lista di controllo prima dell'invio" }],
  },
  {
    url: "/guide/buste-di-gara",
    versioneBase: 3,
    rappresentazioni: ["tabella", "checklist"],
    schemi: [],
    operazioni: [
      {
        op: "sostituisci_elenco",
        sezione: "Le tre buste: a che cosa servono",
        blocco: {
          tipo: "tabella",
          titolo: "Matrice di coerenza delle tre buste",
          intestazioni: ["Busta", "Che cosa contiene", "Si può regolarizzare dopo l'invio?", "Attenzione a"],
          righe: [
            ["Amministrativa", "Documentazione sull'operatore e sulla partecipazione, secondo gli atti di gara", "Sì, con il soccorso istruttorio, nei casi e nei modi della norma e degli atti di gara", "Nessun elemento dell'offerta economica: verificare le clausole di esclusione per commistione"],
            ["Tecnica", "Proposta qualitativa e documenti prescritti dal bando, dall'invito o dal capitolato d'oneri", "No: il soccorso istruttorio non la copre e i chiarimenti non possono modificarne il contenuto (art. 101)", "Nessun prezzo, ribasso o dato da cui si possa desumere l'offerta economica"],
            ["Economica", "Offerta di prezzo, elementi economici richiesti e documenti prescritti", "No: il soccorso istruttorio non la copre e i chiarimenti non possono modificarne il contenuto (art. 101)", "Costi della manodopera e oneri aziendali di sicurezza, a pena di esclusione, salvo le eccezioni (art. 108, comma 9)"],
          ],
        },
      },
      {
        op: "inserisci",
        sezione: "Chi valuta le offerte: commissione e seggio di gara",
        blocco: {
          tipo: "tabella",
          titolo: "Chi esamina le offerte",
          intestazioni: ["Criterio di aggiudicazione", "Chi valuta", "Riferimento"],
          righe: [
            ["Offerta economicamente più vantaggiosa", "Commissione giudicatrice, nominata dopo la scadenza del termine per le offerte", "art. 93, comma 1"],
            ["Minor prezzo o costo", "Seggio di gara, anche monocratico, composto da personale della stazione appaltante", "art. 93, comma 7"],
          ],
        },
      },
      { op: "elenco_in_checklist", sezione: "Lista di controllo per tenere coerenti le buste" },
    ],
  },
  {
    url: "/confronti/software-gare-o-consulente",
    versioneBase: 3,
    rappresentazioni: ["tabella", "checklist"],
    schemi: [],
    operazioni: [
      {
        op: "sostituisci_elenco",
        sezione: "Il contesto: le piattaforme digitali sono dalla parte della stazione appaltante",
        blocco: {
          tipo: "tabella",
          titolo: "Piattaforma, software e consulente: chi fa che cosa",
          intestazioni: ["Strumento", "Di chi è", "Ruolo nella gara"],
          righe: [
            ["Piattaforma di approvvigionamento digitale", "Della stazione appaltante, che la usa per la procedura (art. 25)", "È il luogo in cui si svolge la procedura; i costi di gestione non sono a carico delle imprese"],
            ["Software per le gare dell'impresa", "Dell'operatore economico, che lo sceglie e lo paga volontariamente", "Strumento interno di supporto al lavoro dell'ufficio gare"],
            ["Consulente esterno", "Professionista scelto dall'operatore economico", "Affianca l'impresa nella preparazione, senza un ruolo nella procedura pubblica"],
          ],
        },
      },
      {
        op: "sostituisci_elenco",
        sezione: "Matrice decisionale: ufficio gare, consulente o software",
        blocco: {
          tipo: "tabella",
          titolo: "Matrice decisionale: ufficio gare, consulente o software",
          intestazioni: ["Soluzione", "Quando ha senso", "Che cosa fa"],
          righe: [
            ["Ufficio gare", "Sempre", "Decide se partecipare, fa le scelte strategiche sull'offerta, custodisce i dati aziendali e risponde delle dichiarazioni"],
            ["Consulente esterno", "Competenze specialistiche mancanti, gare complesse o occasionali", "Supporto specialistico e revisione esterna dell'offerta tecnica"],
            ["Software specialistico", "Volume di gare ricorrente", "Monitoraggio dei bandi, organizzazione dei documenti, struttura nella stesura delle offerte"],
            ["Combinazione", "Il caso più frequente", "Software per le attività ripetitive, consulente per le gare critiche, ufficio gare per il coordinamento e le decisioni finali"],
          ],
        },
      },
      {
        op: "inserisci",
        sezione: "Matrice decisionale: ufficio gare, consulente o software",
        blocco: { tipo: "checklist", titolo: "Da verificare sempre, qualunque sia la scelta", voci: ["Costi complessivi", "Tempi di avvio", "Funzioni dimostrabili", "Trattamento dei dati", "Assenza di promesse di risultato"] },
      },
    ],
  },
  {
    url: "/magazine/come-leggere-capitolato-pulizie",
    versioneBase: 6,
    rappresentazioni: ["tabella", "checklist"],
    schemi: [],
    operazioni: [
      { op: "elenco_in_checklist", sezione: "Contratto collettivo applicabile e stabilità occupazionale" },
      {
        op: "sostituisci_elenco",
        sezione: "Dal capitolato alla relazione tecnica: cosa approfondire",
        blocco: {
          tipo: "tabella",
          titolo: "Dal capitolato all'offerta: che cosa cercare e dove riportarlo",
          intestazioni: ["Che cosa cercare nel capitolato", "Riferimento", "Dove va nell'offerta"],
          righe: [
            ["Specifiche tecniche e clausole contrattuali dei CAM", "art. 57, comma 2", "Relazione tecnica: prodotti, attrezzature e modalità di esecuzione del servizio"],
            ["Contratto collettivo indicato dalla stazione appaltante", "art. 11, commi 2 e 3", "Offerta: lo stesso contratto o uno diverso con le stesse tutele, documentate"],
            ["Impegni sulla stabilità occupazionale", "art. 102, commi 1 e 2", "Offerta: le modalità con cui si adempie agli impegni, descritte"],
            ["Ripartizione dei punteggi", "art. 108, comma 4", "Peso dell'offerta tecnica: punteggio economico al massimo del 30 per cento nei contratti ad alta intensità di manodopera"],
            ["Costi della manodopera e oneri aziendali per la sicurezza", "art. 108, comma 9", "Offerta economica, a pena di esclusione"],
            ["Clausole di revisione prezzi", "art. 60, comma 1", "Definizione del prezzo e sostenibilità per tutta la durata del contratto"],
          ],
        },
      },
    ],
  },
];

export const miglioramentoPer = (url: string) => MIGLIORAMENTI_GRAFICI.find((m) => m.url === url) ?? null;

const titoloDi = (b: Blocco | undefined) => (b && b.tipo === "prosa" ? (b.titolo ?? "") : null);
const COMPONENTI = new Set(["elenco", "tabella", "passi", "flusso", "checklist"]);

/**
 * Applica le operazioni ai blocchi. Restituisce i nuovi blocchi e la mappa «indice vecchio → indice nuovo» (per riposizionare le figure
 * «dopo:N»), oppure l'errore se una sezione o un elenco atteso non c'è (testo cambiato: nessuna modifica).
 */
export function applicaOperazioni(blocchi: Blocco[], operazioni: OperazioneGrafica[]): { ok: true; blocchi: Blocco[]; nuovoIndice: (vecchio: number) => number } | { ok: false; errore: string } {
  // lavoro su coppie [indice originale | null, blocco] per non perdere la corrispondenza
  let righe: { orig: number | null; b: Blocco }[] = blocchi.map((b, i) => ({ orig: i, b }));
  for (const o of operazioni) {
    const s = righe.findIndex((r) => titoloDi(r.b) === o.sezione);
    if (s < 0) return { ok: false, errore: `sezione «${o.sezione}» non trovata` };
    if (o.op === "inserisci") {
      let dopo = s;
      while (dopo + 1 < righe.length && COMPONENTI.has(righe[dopo + 1].b.tipo)) dopo++;
      righe = [...righe.slice(0, dopo + 1), { orig: null, b: o.blocco }, ...righe.slice(dopo + 1)];
      continue;
    }
    const el = righe[s + 1];
    if (!el || el.b.tipo !== "elenco") return { ok: false, errore: `dopo la sezione «${o.sezione}» non c'è l'elenco atteso` };
    const nuovo: Blocco = o.op === "sostituisci_elenco" ? o.blocco : { tipo: "checklist", titolo: o.sezione, voci: (el.b as { voci: string[] }).voci };
    righe = [...righe.slice(0, s + 1), { orig: el.orig, b: nuovo }, ...righe.slice(s + 2)];
  }
  const mappa = new Map<number, number>();
  righe.forEach((r, i) => r.orig !== null && mappa.set(r.orig, i));
  return { ok: true, blocchi: righe.map((r) => r.b), nuovoIndice: (v) => mappa.get(v) ?? v };
}
