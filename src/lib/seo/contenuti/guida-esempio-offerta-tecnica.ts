import type { ContenutoPagina } from "../registro-tipi";

// /guide/esempio-offerta-tecnica — esempio COMMENTATO, originale e dichiarato illustrativo (gara di fantasia). Nessun documento di
// clienti, nessun contenuto della knowledge base OMNIA. Non duplica la guida pilastro: qui si mostra un caso; il metodo sta là.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Offerta tecnica",
  sottotitolo:
    "Un esempio commentato di offerta tecnica per una gara di pulizie di fantasia: dalla griglia di valutazione all'indice, fino a un paragrafo scritto in due versioni, quella generica e quella che prende punti.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "Un buon esempio di offerta tecnica non è un testo da copiare: è un modo di ragionare. Si parte dalla griglia dei criteri, si costruisce l'indice con lo spazio proporzionato ai punti e si scrive per evidenze verificabili. Qui lo mostriamo su una gara inventata, con il commento del consulente accanto a ogni scelta.",
      natura: "professionale",
    },
    {
      tipo: "riquadro",
      natura: "professionale",
      titolo: "Esempio illustrativo",
      variante: "nota",
      paragrafi: [
        "La gara, l'ente, i numeri e i testi di questa pagina sono di fantasia e servono solo a spiegare il metodo. Non riproducono offerte reali né documenti di clienti. In una gara vera valgono il disciplinare e il capitolato di quella procedura.",
      ],
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "La gara di esempio", ancora: "gara" },
        { testo: "Dalla griglia all'indice", ancora: "indice-esempio" },
        { testo: "Un paragrafo, due versioni", ancora: "paragrafo" },
        { testo: "Il commento del consulente", ancora: "commento" },
        { testo: "Fac simile: perché non basta", ancora: "facsimile" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "La gara di esempio",
      ancora: "gara",
      natura: "professionale",
      paragrafi: [
        "Comune immaginario di 40.000 abitanti, servizio di pulizia di 12 sedi (uffici, biblioteca, due scuole) per tre anni. Aggiudicazione con l'offerta economicamente più vantaggiosa: 80 punti alla qualità, 20 al prezzo. Relazione tecnica di massimo 30 facciate, carattere 11, interlinea 1,15. Clausola sociale con 18 addetti dell'uscente.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Dalla griglia all'indice",
      ancora: "indice-esempio",
      natura: "professionale",
      intestazioni: ["Sub-criterio (fittizio)", "Punti", "Tipo", "Facciate", "Capitolo della relazione"],
      righe: [
        ["1.1 Piano di lavoro per sede e frequenze", "18", "D", "7", "1.1 Organizzazione per aree omogenee e calendario"],
        ["1.2 Assenze e sostituzioni", "10", "D", "4", "1.2 Squadra di riserva e tempi di subentro"],
        ["2.1 Controllo qualità con indicatori", "14", "D", "5", "2.1 Sistema di controllo e KPI"],
        ["2.2 Tempo di intervento su chiamata", "8", "Q", "1", "2.2 Interventi straordinari: tempo offerto"],
        ["3.1 Prodotti con etichetta ambientale", "6", "T", "2", "3.1 Prodotti e attrezzature (tabella di conformità)"],
        ["4.1 Assorbimento e formazione", "16", "D", "6", "4.1 Progetto di assorbimento e piano formativo"],
        ["4.2 Certificazione parità di genere", "8", "T", "1", "4.2 Certificazione posseduta (allegato)"],
      ],
      nota: "Le facciate seguono i punti (circa una facciata ogni 2,5–3 punti discrezionali); i criteri tabellari occupano poco spazio ma vanno dichiarati con precisione.",
    },
    {
      tipo: "tabella",
      titolo: "Un paragrafo, due versioni (sub-criterio 1.2)",
      ancora: "paragrafo",
      natura: "professionale",
      intestazioni: ["Versione generica", "Versione che prende punti"],
      righe: [
        [
          "«L'impresa garantisce la sostituzione tempestiva del personale assente, grazie a una consolidata esperienza e a personale qualificato, assicurando la continuità del servizio.»",
          "«Le assenze sono coperte da una squadra di riserva di 3 addetti già formati sulle 12 sedi. Il capo commessa riceve la segnalazione entro le 7.00 e attiva il sostituto, che entra in servizio entro 60 minuti (il capitolato chiede 120). Ogni subentro è registrato nel rapporto giornaliero inviato al referente del Comune; l'indicatore “presidi coperti” ha obiettivo 100% ed è riportato nel rendiconto mensile.»",
        ],
      ],
    },
    {
      tipo: "elenco",
      titolo: "Il commento del consulente",
      ancora: "commento",
      natura: "professionale",
      voci: [
        "Numeri, non aggettivi: «3 addetti», «entro 60 minuti» sono verificabili; «tempestiva» e «consolidata» no.",
        "Il riferimento al capitolato (120 minuti) mostra che si offre di più del dovuto, senza dichiararlo come miglioria generica.",
        "Responsabilità e flusso (chi, quando, come) permettono alla commissione di immaginare il servizio.",
        "L'indicatore collega il sub-criterio 1.2 al sistema di controllo del criterio 2.1: la relazione è coerente.",
        "Ogni impegno ha un costo: 3 addetti di riserva devono stare nell'offerta economica.",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Fac simile e modelli: perché non bastano",
      ancora: "facsimile",
      natura: "professionale",
      paragrafi: [
        "Un fac simile di offerta tecnica può aiutare a capire la struttura, ma non risponde alla griglia di una gara diversa. Le commissioni riconoscono i testi riciclati: stesse frasi, nessun riferimento alle sedi, criteri trattati fuori ordine. Il metodo completo per costruire una relazione da zero è nella [guida all'offerta tecnica](/guide/offerta-tecnica-gara-appalto).",
      ],
    },
    {
      tipo: "faq",
      natura: "professionale",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Posso usare questo esempio come modello?", risposta: "Come esempio di metodo sì; come testo no. Ogni gara ha la sua griglia e il suo capitolato, e la relazione deve rispondere a quelli." },
        { domanda: "Quante pagine deve avere un'offerta tecnica?", risposta: "Quelle consentite dal disciplinare, distribuite in base ai punti. Non esiste un numero giusto in assoluto." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-offerta-tecnica", testo: "Come scrivere l'offerta tecnica (metodo completo)" },
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" },
        { rif: "guida-clausola-sociale", testo: "Clausola sociale e cambio d'appalto" },
        { rif: "offerta-tecnica", testo: "La relazione tecnica in Word con OMNIA AI" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Vuoi vedere il metodo su una tua gara?",
      testo: "In demo partiamo da un tuo disciplinare: griglia, indice e una bozza di criterio, come in questo esempio ma sui tuoi documenti.",
      azioni: ["demo"],
    },
  ],
};
