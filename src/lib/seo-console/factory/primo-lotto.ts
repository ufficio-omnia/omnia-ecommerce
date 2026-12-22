// EDITORIAL FACTORY (report 85 §6): PROPOSTA dei primi lotti, dalla selezione dell'allegato A del report 83 (34 pagine nuove + 12
// miglioramenti), ricontrollata il 20/12/2026 sulle opportunità rilevate (sola lettura): pertinenza, intento, sovrapposizioni con le 60
// pagine online, vincolo V1. È solo una PROPOSTA: nessun lotto nasce da qui senza il clic e la conferma di una persona nella console,
// e ogni opportunità collegata deve essere approvata («pianificata») da una persona.
import type { Genere } from "./regole";
import { rappresentazioniDa, type Rappresentazione } from "../visual/rappresentazioni";

export type VocePiano = {
  url: string;
  genere: Genere;
  titolo: string;
  keyword: string;
  priorita: number;
  /** Chiave per ritrovare l'opportunità rilevata: URL proposto, altrimenti la keyword esatta. */
  cercaKeyword?: string;
  visual: string;
  nota?: string;
};
export type LottoProposto = { chiave: "pilota" | "lotto-2" | "lotto-3" | "commerciale"; titolo: string; composizione: "pilota" | "editoriale" | "commerciale"; obiettivo: string; voci: VocePiano[] };

const g = (url: string, titolo: string, keyword: string, priorita: number, visual: string, extra: Partial<VocePiano> = {}): VocePiano => ({ url, genere: "guida", titolo, keyword, priorita, visual, ...extra });
const gl = (url: string, titolo: string, keyword: string, priorita = 3): VocePiano => ({ url, genere: "glossario", titolo, keyword, priorita, visual: "nessuno (voce breve)" });

export const LOTTI_PROPOSTI: LottoProposto[] = [
  {
    chiave: "pilota",
    titolo: "Lotto pilota: 5 pagine rappresentative",
    composizione: "pilota",
    obiettivo: "Collaudo reale della fabbrica su un campione di tutte le tipologie: guida normativa, guida operativa, confronto commerciale, Magazine, glossario.",
    voci: [
      g("/guide/soccorso-istruttorio-offerta-tecnica", "Soccorso istruttorio e offerta tecnica: cosa si può sanare e cosa no", "soccorso istruttorio offerta tecnica", 1, "albero decisionale"),
      g("/guide/buste-di-gara", "Le buste di gara: amministrativa, tecnica ed economica", "busta amministrativa tecnica economica", 1, "matrice di coerenza"),
      { url: "/confronti/software-gare-o-consulente", genere: "nuova_pagina", titolo: "Software per le gare o consulente esterno: come decidere", keyword: "software gare d'appalto o consulente", priorita: 1, cercaKeyword: "software gare d'appalto o consulente", visual: "confronto", nota: "intento di acquisto: nessuna promessa di risultato, nessun prezzo di terzi" },
      { url: "/magazine/come-leggere-capitolato-pulizie", genere: "magazine", titolo: "Come leggere il capitolato di una gara di pulizie", keyword: "capitolato pulizie", priorita: 2, visual: "matrice", nota: "sostiene /settori/pulizie-sanificazione; distinto dalla guida generale al capitolato" },
      gl("/glossario/fvoe", "FVOE e PassOE: il fascicolo virtuale dell'operatore economico", "fvoe passoe", 2),
    ],
  },
  {
    chiave: "lotto-2",
    titolo: "Lotto 2: 10 guide ad alto valore",
    composizione: "editoriale",
    obiettivo: "Le guide P1 e P2 più vicine al lavoro dell'ufficio gare nei servizi ad alta intensità di manodopera.",
    voci: [
      g("/guide/offerta-anomala-giustificativi", "Offerta anomala e giustificativi nei servizi ad alta intensità di manodopera", "offerta anomala giustificazioni", 1, "processo + tabella"),
      g("/guide/accordo-quadro", "Accordo quadro: come cambia l'offerta tecnica", "accordo quadro", 1, "timeline"),
      g("/guide/contratti-collettivi-appalti-servizi", "Contratti collettivi negli appalti di servizi", "ccnl appalti pubblici", 1, "tabella", { cercaKeyword: "ccnl appalti pubblici" }),
      g("/guide/separazione-offerta-tecnica-economica", "Separazione tra offerta tecnica e offerta economica", "separazione offerta tecnica offerta economica", 1, "albero decisionale"),
      g("/guide/revisione-prezzi-appalti-servizi", "Revisione dei prezzi negli appalti di servizi pluriennali", "revisione prezzi appalti servizi", 2, "albero decisionale"),
      g("/guide/requisiti-partecipazione-gare-servizi", "Requisiti di partecipazione nelle gare di servizi", "requisiti di partecipazione gara servizi", 2, "matrice"),
      g("/guide/correttivo-codice-contratti-servizi", "Correttivo 209/2024: cosa cambia per l'offerta tecnica nei servizi", "correttivo appalti 209/2024", 2, "timeline", { nota: "normativa: solo fatti approvati con fonte ufficiale" }),
      g("/guide/costi-manodopera-offerta-economica", "Costi della manodopera e oneri di sicurezza nell'offerta economica", "costi della manodopera offerta economica", 2, "tabella"),
      g("/guide/avvalimento-gare-servizi", "Avvalimento nelle gare di servizi", "avvalimento appalti", 2, "processo"),
      g("/guide/commissione-giudicatrice", "Commissione giudicatrice: come valuta l'offerta tecnica", "commissione giudicatrice offerta tecnica", 2, "processo"),
    ],
  },
  {
    chiave: "lotto-3",
    titolo: "Lotto 3: 17 pagine fino al completamento delle 32",
    composizione: "editoriale",
    obiettivo: "Guide operative, confronti e glossario che completano i cluster; la n. 19 solo se esiste un aggiornamento ufficiale verificato.",
    voci: [
      { url: "/soluzioni/riservatezza-documenti-ai", genere: "nuova_pagina", titolo: "Riservatezza dei documenti aziendali quando si usa l'AI per le gare", keyword: "sicurezza dati software gare appalto ai", priorita: 1, cercaKeyword: "sicurezza dati software gare appalto ai", visual: "schema", nota: "TESTO DA CONFERMARE DAL TITOLARE (privacy): la bozza non si approva senza la sua conferma" },
      g("/guide/rapporto-situazione-personale-gara", "Rapporto sulla situazione del personale in gara", "rapporto situazione del personale gara", 2, "checklist"),
      g("/guide/costo-partecipazione-gara-appalto", "Quanto costa partecipare a una gara d'appalto", "costo partecipazione gara d'appalto", 2, "tabella senza cifre non verificate", { nota: "nessuna cifra inventata" }),
      { url: "/confronti/accordo-quadro-sistema-dinamico-acquisizione", genere: "nuova_pagina", titolo: "Accordo quadro e sistema dinamico di acquisizione a confronto", keyword: "accordo quadro sistema dinamico di acquisizione", priorita: 2, visual: "confronto", nota: "distinta dalla guida all'accordo quadro (confronto vs approfondimento), collegate" },
      g("/guide/caricamento-offerta-piattaforma-telematica", "Caricare l'offerta su una piattaforma telematica", "come caricare offerta piattaforma telematica", 2, "checklist + processo"),
      g("/guide/firma-digitale-offerta-tecnica", "Firma digitale dell'offerta tecnica e file .p7m", "file p7m", 2, "processo"),
      g("/guide/decisione-partecipazione-gara", "Partecipare o no: valutare una gara prima di scrivere la relazione", "valutazione partecipazione gara d'appalto", 2, "matrice"),
      g("/guide/codice-contratti-pubblici-servizi", "Gli articoli del Codice dei contratti per l'offerta tecnica", "codice appalti articoli offerta tecnica", 2, "tabella"),
      g("/guide/matrice-requisiti-gara", "Matrice dei requisiti di gara: dal disciplinare alla relazione", "matrice requisiti gara d'appalto", 3, "tabella"),
      g("/guide/tasso-di-successo-gare-appalto", "Tasso di successo nelle gare: come misurarlo", "tasso di successo gare d'appalto", 3, "processo", { nota: "solo metodo di misura, nessuna statistica inventata" }),
      gl("/glossario/attestazione-soa", "Attestazione SOA", "attestazione soa", 2),
      gl("/glossario/cig", "CIG, codice identificativo di gara", "cig codice identificativo gara"),
      gl("/glossario/criteri-ambientali-minimi", "Criteri ambientali minimi (CAM)", "criteri ambientali minimi"),
      gl("/glossario/garanzia-provvisoria", "Garanzia provvisoria", "garanzia provvisoria"),
      { ...gl("/glossario/miglioria-e-variante", "Miglioria e variante: la differenza", "differenza tra miglioria e variante"), visual: "confronto" },
      gl("/glossario/accordo-bonario", "Accordo bonario", "accordo bonario appalti"),
      { url: "/magazine/novita-codice-appalti", genere: "magazine", titolo: "Novità sugli appalti: aggiornamento ufficiale del mese", keyword: "nuovo codice appalti", priorita: 3, cercaKeyword: "nuovo codice appalti", visual: "da decidere", nota: "SOLO se al momento del lotto esiste un aggiornamento ufficiale verificato: altrimenti va esclusa" },
    ],
  },
  {
    chiave: "commerciale",
    titolo: "Lotto commerciale: miglioramento delle pagine esistenti",
    composizione: "commerciale",
    obiettivo: "Revisioni A1 delle pagine del registro: il risultato è una PROPOSTA privata; l'applicazione al codice e il rilascio restano controllati.",
    voci: [
      ["/software-gare-appalto", "Software per gare d'appalto", "software gare appalto", 1],
      ["/analisi-documenti-gara", "Analisi dei documenti di gara", "analisi documenti di gara", 2],
      ["/settori/pulizie-sanificazione", "Gare di pulizia e sanificazione", "gara appalto pulizie", 2],
      ["/guide/criteri-valutazione-offerta-tecnica", "Criteri di valutazione dell'offerta tecnica", "criteri di aggiudicazione", 2],
      ["/guide/cam-gare-pulizie", "CAM nelle gare di pulizia", "cam pulizie", 2],
      ["/guide/capitolato-speciale-appalto", "Capitolato speciale d'appalto", "capitolato speciale d'appalto", 2],
      ["/guide/clausola-sociale", "Clausola sociale", "clausola sociale appalti", 2],
      ["/guide/disciplinare-di-gara", "Disciplinare di gara", "disciplinare di gara", 2],
      ["/guide/ufficio-gare", "Ufficio gare", "ufficio gare", 2],
      ["/guide/esempio-offerta-tecnica", "Esempio di offerta tecnica", "fac simile offerta tecnica", 3],
      ["/glossario/sopralluogo", "Sopralluogo", "sopralluogo", 3],
    ].map(([url, titolo, keyword, priorita]) => ({ url: url as string, genere: "revisione_registro" as const, titolo: titolo as string, keyword: keyword as string, priorita: priorita as number, visual: "invariato (revisione del testo)" })),
  },
];

/**
 * 86-bis: due guide del lotto 2 originale SOSPESE per sovrapposizione (cannibalizzazione) con pagine già online: non entrano in nessun
 * lotto finché una persona non decide un intento distinto o l'unione con la pagina esistente. Al loro posto, nel lotto 2, due guide del
 * lotto 3 senza sovrapposizioni (revisione dei prezzi, requisiti di partecipazione).
 */
export const SOSPESE_SOVRAPPOSIZIONE: VocePiano[] = [
      g("/guide/come-scegliere-software-gare", "Come scegliere un software per le gare d'appalto", "come scegliere software gare d'appalto", 1, "checklist + matrice", { cercaKeyword: "come scegliere software gare d'appalto", nota: "86-bis: SOVRAPPOSIZIONE 0,68 con /confronti/software-gare-o-consulente e 0,45 con /software-gare-appalto: decidere intento distinto o unione prima di avviarla (prima: distinta da /software-gare-appalto (transazionale): checklist di scelta, nessun confronto con marchi)" }),
      g("/guide/intelligenza-artificiale-gare-appalto", "Intelligenza artificiale nelle gare d'appalto: cosa può fare e cosa va verificato", "intelligenza artificiale gare d'appalto", 2, "matrice (cosa fa / cosa no)", { cercaKeyword: "intelligenza artificiale gare d'appalto", nota: "86-bis: SOVRAPPOSIZIONE con il title della home («Intelligenza artificiale per gare d'appalto») e con /ai-specialistica-vs-ai-generica: decidere intento distinto prima di avviarla (prima: UNICA pagina per 4 keyword equivalenti; non ripete il confronto di /ai-specialistica-vs-ai-generica, lo collega)" }),
];

/** Il 12° miglioramento dell'allegato A (la home) NON segue il percorso A1: è una pagina applicativa, si cambia solo nel codice. */
export const FUORI_A1 = [{ url: "/", motivo: "la home è una pagina applicativa (non del registro): il posizionamento «intelligenza artificiale per gare d'appalto» va scritto nel codice con un rilascio dedicato; l'H1 resta senza «OMNIA AI»" }];

export const totaliProposta = () => {
  const nuove = LOTTI_PROPOSTI.filter((l) => l.chiave !== "commerciale").reduce((s, l) => s + l.voci.length, 0);
  const miglioramenti = LOTTI_PROPOSTI.find((l) => l.chiave === "commerciale")!.voci.length + FUORI_A1.length;
  return { nuove, miglioramenti, interventi: nuove + miglioramenti };
};

/** 86-bis: rappresentazioni grafiche previste per una pagina delle proposte (dall'indicazione «visual» del piano). */
export const rappresentazioniDellaProposta = (url: string): Rappresentazione[] => rappresentazioniDa(LOTTI_PROPOSTI.flatMap((l) => l.voci).find((v) => v.url === url)?.visual);
