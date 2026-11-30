import type { ContenutoPagina } from "../registro-tipi";

// /guide/cam-gare-pulizie — CAM nelle gare di pulizia. Fonti verificate: art. 57 c. 2 D.Lgs. 36/2023 (Normattiva, 30/11/2026); DM 29
// gennaio 2021, n. 51 e correttivo del 24/09/2021 tra i CAM vigenti (MASE, verificato in FASE 03 BIS); Bando tipo ANAC par. 16 e 18.1.
// PRUDENZA: i singoli criteri del DM NON sono riportati (il testo del decreto non è stato riletto in questa fase): la guida spiega come
// lavorare sui CAM e rimanda al decreto per i contenuti.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Sostenibilità",
  sottotitolo:
    "Come funzionano i criteri ambientali minimi nelle gare di pulizia e sanificazione: che cosa è obbligatorio per la stazione appaltante, che cosa vale punti e come dimostrare la conformità nell'offerta tecnica.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "I criteri ambientali minimi (CAM) sono requisiti ambientali definiti con decreto del Ministero dell'ambiente per specifiche categorie di appalti. Per l'art. 57 del Codice la stazione appaltante deve inserire negli atti almeno le specifiche tecniche e le clausole contrattuali dei CAM; i criteri premianti si considerano nell'offerta economicamente più vantaggiosa. Per le pulizie il riferimento è il DM 29 gennaio 2021, n. 51, con le successive modifiche.",
      natura: "normativa",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "La regola del Codice", ancora: "codice" },
        { testo: "Il decreto per le pulizie", ancora: "decreto" },
        { testo: "Obbligatorio o premiante?", ancora: "tipi" },
        { testo: "Come dimostrare la conformità", ancora: "prove" },
        { testo: "Checklist", ancora: "checklist" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "La regola del Codice",
      ancora: "codice",
      natura: "normativa",
      paragrafi: [
        "L'art. 57, comma 2, del D.Lgs. 36/2023 prevede che le stazioni appaltanti inseriscano nella documentazione progettuale e di gara almeno le specifiche tecniche e le clausole contrattuali contenute nei criteri ambientali minimi, definiti con decreto del Ministero dell'ambiente e della sicurezza energetica. Gli stessi criteri, in particolare quelli premianti, sono tenuti in considerazione nei documenti di gara per l'offerta economicamente più vantaggiosa (art. 108, commi 4 e 5).",
        "Il Bando tipo ANAC lo riflette in due punti: nella scelta dei criteri tecnici la stazione appaltante tiene conto dei criteri premiali dei CAM vigenti (par. 18.1) e, se prevede criteri premiali CAM, specifica nell'offerta tecnica gli elementi da descrivere (par. 16).",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Il decreto per le pulizie",
      ancora: "decreto",
      natura: "normativa",
      paragrafi: [
        "Per il servizio di pulizia e sanificazione i CAM sono quelli del DM 29 gennaio 2021, n. 51 (Gazzetta Ufficiale n. 42 del 19 febbraio 2021), modificato dal decreto correttivo del 24 settembre 2021: il Ministero dell'ambiente lo indica tra i CAM vigenti. Il decreto riguarda anche la fornitura di prodotti detergenti.",
        "Questa guida non riassume i singoli criteri: vanno letti nel decreto, nella versione vigente alla data della gara, e confrontati con i rinvii del disciplinare. È lì che si trovano i requisiti puntuali e i mezzi di verifica.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Obbligatorio o premiante?",
      ancora: "tipi",
      natura: "normativa",
      intestazioni: ["Tipo", "Cosa significa per la gara", "Cosa fare nell'offerta"],
      righe: [
        ["Specifiche tecniche", "La stazione appaltante deve inserirle negli atti (art. 57, c. 2): sono requisiti minimi", "Dimostrare la conformità, con i mezzi di prova indicati"],
        ["Clausole contrattuali", "Obblighi da rispettare durante l'esecuzione (art. 57, c. 2)", "Spiegare come si rispettano e si documentano nel corso del contratto"],
        ["Criteri premianti", "Si considerano nell'OEPV: valgono punti se il disciplinare li prevede", "Offrire ciò che è premiato, nel punto previsto, con le prove richieste"],
      ],
    },
    {
      tipo: "flusso",
      titolo: "Come dimostrare la conformità",
      ancora: "prove",
      natura: "professionale",
      fasi: [
        { titolo: "Individua i rinvii", testo: "Quali criteri del DM richiama il disciplinare, con che punteggio" },
        { titolo: "Costruisci la matrice", testo: "Criterio → prodotto, attrezzatura o procedura → prova" },
        { titolo: "Raccogli le prove", testo: "Schede tecniche, etichette, certificazioni effettivamente possedute" },
        { titolo: "Scrivi per verifiche", testo: "Tabelle con prodotto, uso, conformità e documento allegato" },
        { titolo: "Pianifica i controlli", testo: "Come dimostrerai la conformità durante l'esecuzione" },
      ],
      didascalia: "Prassi professionale: i mezzi di prova validi sono quelli indicati dal decreto e dal disciplinare.",
    },
    {
      tipo: "checklist",
      titolo: "Checklist CAM per le pulizie",
      ancora: "checklist",
      natura: "professionale",
      voci: [
        "Ho letto la versione vigente del DM 51/2021 e le modifiche?",
        "So quali criteri il disciplinare rende premianti e con quanti punti?",
        "Ogni prodotto citato ha la prova di conformità richiesta?",
        "Cito solo certificazioni ed etichette che l'impresa possiede davvero?",
        "Ho spiegato come documenterò il rispetto delle clausole contrattuali durante il servizio?",
        "Il costo di prodotti e attrezzature conformi è coperto dall'offerta economica?",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "I CAM sono obbligatori?", risposta: "Per la stazione appaltante sì, nel senso dell'art. 57, comma 2: deve inserire almeno specifiche tecniche e clausole contrattuali. Per l'impresa diventano requisiti da rispettare nella misura in cui sono negli atti di gara." },
        { domanda: "I criteri premianti danno sempre punti?", risposta: "Solo se il disciplinare li ha trasformati in criteri di valutazione: il punteggio e le modalità sono quelli della singola gara." },
        { domanda: "Esistono CAM per altri servizi?", risposta: "Sì, per diverse categorie di appalti (per esempio la ristorazione collettiva). L'elenco aggiornato è sul sito del Ministero dell'ambiente." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "settore-pulizie-sanificazione", testo: "Gare di pulizia e sanificazione" },
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "CAM e relazione, nello stesso flusso",
      testo: "OMNIA AI scrive la bozza partendo dai documenti di gara, compresi i rinvii ai CAM, e può impostare le tabelle sui temi ambientali: le prove restano quelle che possiedi davvero.",
      azioni: ["demo"],
    },
  ],
};
