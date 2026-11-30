import type { ContenutoPagina } from "../registro-tipi";

// /chi-siamo — SOLO dati accertati e già pubblicati: ragione sociale, P.IVA, email, PEC (Condizioni e informative), esperienza «da oltre
// dieci anni» dei professionisti (formula già usata in home, NON l'età della società). Nessun nome, qualifica, cliente, certificazione
// o partnership: mancano conferme dell'azienda e non si pubblicano segnaposto (vedi il report della FASE 03).
export const contenuto: ContenutoPagina = {
  occhiello: "Chi siamo",
  sottotitolo:
    "OMNIA AI è sviluppata da Omnia Consulting SRLS, società di consulenza per le gare d'appalto. Nasce dal lavoro di professionisti che da oltre dieci anni preparano offerte tecniche per gare di soft e hard facility management.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Da consulenti a costruttori di uno strumento",
      paragrafi: [
        "Prima di essere un software, OMNIA AI è un metodo: quello con cui da anni prepariamo offerte tecniche per gare di pulizia e sanificazione, facchinaggio, ausiliariato, portierato, vigilanza e manutenzioni. Leggere la griglia di valutazione prima di scrivere, proporzionare ogni sezione al suo peso, parlare del cantiere e non del settore, rendere verificabili gli impegni.",
        "Abbiamo costruito OMNIA AI per rendere quel metodo disponibile a ogni ufficio gare, anche quando i tempi sono stretti e le gare tante. La tecnologia fa il lavoro ripetitivo; le persone restano dove serve giudizio.",
      ],
    },
    {
      tipo: "celle",
      titolo: "Come lavoriamo",
      celle: [
        { titolo: "Tech when possible", testo: "Lettura dei documenti, prima stesura, tabelle e impaginazione: tutto ciò che può essere accelerato senza perdere qualità." },
        { titolo: "Human when it matters", testo: "Le scelte organizzative, gli impegni dell'azienda e la verifica finale restano alle persone. Quando la posta è alta, c'è la revisione dei nostri consulenti." },
        { titolo: "Specializzazione verticale", testo: "Pochi settori conosciuti a fondo, invece di una piattaforma buona per tutto. Fuori da questi ambiti lo diciamo prima." },
        { titolo: "Nessuna promessa facile", testo: "Non promettiamo punteggi né aggiudicazioni: nessuno può farlo onestamente. Promettiamo un metodo e un documento di qualità." },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Riservatezza, prima di tutto",
      paragrafi: [
        "I documenti di gara sono il materiale più delicato che un'impresa ci affida. Ogni gara vive in uno spazio riservato dell'azienda, i documenti non vengono usati per addestrare modelli e il nostro personale vi accede solo nei casi indicati e registrati, come la revisione che richiedi tu. Tutti i dettagli sono nella pagina [Riservatezza e trattamento dei dati](/riservatezza).",
      ],
    },
    {
      tipo: "tabella",
      titolo: "I dati della società",
      intestazioni: ["", ""],
      righe: [
        ["Società", "Omnia Consulting SRLS"],
        ["Partita IVA", "02957590819"],
        ["Email", "info@omniaitalia.com"],
        ["PEC", "omnia26@legalmail.it"],
        ["Sito della società", "omniaitalia.com"],
      ],
    },
    {
      tipo: "prosa",
      titolo: "La visione del prodotto",
      paragrafi: [
        "Vogliamo che preparare un'offerta tecnica significhi dedicare il tempo alle scelte che contano, non alla ricerca di un vincolo formale in un allegato o alla formattazione dell'ultima ora. Per questo sviluppiamo OMNIA AI insieme a chi lo usa, settore per settore, e pubblichiamo solo ciò che è davvero disponibile.",
      ],
    },
    {
      tipo: "cta",
      titolo: "Parliamone",
      testo: "Per domande sul prodotto, richieste commerciali o per affidarci la redazione completa di un'offerta, scrivici o prenota una demo.",
      azioni: ["contatti", "demo"],
    },
  ],
};
