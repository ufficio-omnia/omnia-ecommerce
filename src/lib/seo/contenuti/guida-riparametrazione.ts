import type { ContenutoPagina } from "../registro-tipi";

// /guide/riparametrazione-punteggi — il CALCOLO: prima e seconda riparametrazione, rapporto con la soglia di sbarramento, arrotondamento.
// Fonte: Bando tipo ANAC n. 1/2023 agg. delibera 148/2026, par. 18.1 e 18.4 (clausole facoltative). La riparametrazione NON è nel testo
// dell'art. 108 del Codice: dipende dal disciplinare. Esempi numerici di fantasia.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Criteri e punteggi",
  sottotitolo:
    "Che cos'è la riparametrazione dei punteggi tecnici, quando si applica, come si calcola la prima e la seconda e perché può cambiare la classifica rispetto ai punteggi grezzi.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "La riparametrazione riporta al massimo previsto il punteggio migliore ottenuto su un criterio (prima riparametrazione) o sull'intera offerta tecnica (seconda riparametrazione), e ricalcola gli altri in proporzione. Non è un obbligo di legge: si applica solo se il disciplinare la prevede, e nel modello ANAC è una clausola facoltativa.",
      natura: "normativa",
    },
    {
      tipo: "prosa",
      titolo: "A che cosa serve",
      natura: "professionale",
      paragrafi: [
        "Se su un criterio da 20 punti nessuna offerta convince del tutto la commissione, il migliore potrebbe prendere 14 punti e il criterio finirebbe per pesare meno di quanto voluto. La riparametrazione ristabilisce i pesi: chi ha fatto meglio su quel criterio riceve il punteggio pieno, gli altri un punteggio proporzionale decrescente. Il Bando tipo ANAC la presenta proprio così: «al fine di non alterare i pesi stabiliti tra i vari criteri».",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Prima e seconda riparametrazione (Bando tipo ANAC, par. 18.4)",
      natura: "normativa",
      intestazioni: ["", "Prima riparametrazione", "Seconda riparametrazione"],
      righe: [
        ["Quando", "Se nel singolo criterio (o sub-criterio, se il bando lo prevede) nessun concorrente ottiene il massimo", "Se nel punteggio tecnico complessivo nessun concorrente ottiene il massimo"],
        ["Cosa fa", "Il migliore sul criterio riceve il massimo previsto; gli altri un punteggio proporzionale", "Il migliore sul totale tecnico riceve il massimo; gli altri in proporzione"],
        ["È obbligatoria?", "No, clausola facoltativa del disciplinare", "No, clausola facoltativa del disciplinare"],
      ],
    },
    {
      tipo: "prosa",
      titolo: "La formula, in pratica",
      natura: "professionale",
      paragrafi: [
        "La regola del modello ANAC si traduce in una proporzione: punteggio riparametrato = punteggio ottenuto ÷ punteggio migliore sul criterio × punteggio massimo del criterio. Il bando tipo prevede poi l'arrotondamento alla seconda cifra decimale (per difetto se la terza cifra è da 0 a 4, per eccesso se è da 5 a 9). Formule diverse, se previste, le indica il disciplinare.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio illustrativo: un criterio da 20 punti",
      natura: "professionale",
      intro: "Dati di fantasia. Punteggi grezzi della commissione e risultato della prima riparametrazione.",
      intestazioni: ["Concorrente", "Punteggio grezzo", "Calcolo", "Riparametrato"],
      righe: [
        ["A", "14,00", "14 ÷ 14 × 20", "20,00"],
        ["B", "12,60", "12,6 ÷ 14 × 20", "18,00"],
        ["C", "8,40", "8,4 ÷ 14 × 20", "12,00"],
      ],
      nota: "Lo scarto tra A e C sale da 5,6 a 8 punti: la riparametrazione amplifica le differenze sui criteri in cui i punteggi grezzi sono bassi.",
    },
    {
      tipo: "prosa",
      titolo: "Rapporto con la soglia di sbarramento",
      natura: "normativa",
      paragrafi: [
        "Se il disciplinare prevede sia la soglia di sbarramento sia la riparametrazione, nel modello ANAC il superamento della soglia si calcola prima della riparametrazione (par. 18.1): un'offerta non può superare la soglia grazie al ricalcolo.",
      ],
    },
    {
      tipo: "elenco",
      titolo: "Cosa significa per chi scrive l'offerta",
      natura: "professionale",
      voci: [
        "Su un criterio dove tutti faticano, essere il migliore vale il punteggio pieno: conviene investire sui criteri difficili.",
        "Il punteggio relativo conta più di quello assoluto: guarda la griglia pensando ai concorrenti, non solo al massimo teorico.",
        "Con la soglia di sbarramento il punteggio grezzo resta decisivo: la riparametrazione non salva un'offerta sotto soglia.",
        "Leggi sempre il disciplinare: livello (criterio o sub-criterio), seconda riparametrazione sì o no, arrotondamenti.",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "La riparametrazione è prevista dal Codice?", risposta: "Il testo dell'art. 108 del D.Lgs. 36/2023 non la disciplina: è una clausola che il disciplinare può inserire, come fa il Bando tipo ANAC tra le clausole facoltative." },
        { domanda: "Si riparametra anche l'offerta economica?", risposta: "Il modello ANAC descrive la riparametrazione dei punteggi tecnici; l'offerta economica ha le sue formule (par. 18.3)." },
        { domanda: "Posso calcolarla prima di presentare l'offerta?", risposta: "Solo per simulare scenari: i punteggi grezzi li assegna la commissione e quelli degli altri concorrenti non si conoscono." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" },
        { rif: "guida-oepv", testo: "Offerta economicamente più vantaggiosa" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Prendi i punti dove valgono di più",
      testo: "OMNIA AI imposta la relazione sui criteri del disciplinare e sul loro peso. Vedila al lavoro su un tuo bando.",
      azioni: ["demo"],
    },
  ],
};
