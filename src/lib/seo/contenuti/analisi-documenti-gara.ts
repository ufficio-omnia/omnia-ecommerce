import type { ContenutoPagina } from "../registro-tipi";

// /analisi-documenti-gara — la lettura dei documenti come funzione a sé. Tutto ciò che si descrive è già nella pagina pubblica
// «Come funziona» e su /piani («Estrazione automatica dei criteri»).
export const contenuto: ContenutoPagina = {
  occhiello: "Analisi dei documenti di gara",
  sottotitolo:
    "Carichi bando, disciplinare, capitolato e allegati: OMNIA AI ricava scadenze, criteri, punteggi e vincoli formali e ti dice dove li ha trovati. Tu verifichi in una schermata, prima di scrivere una riga.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Il costo nascosto della lettura",
      paragrafi: [
        "Ogni gara comincia con la lettura: decine o centinaia di pagine in cui le informazioni decisive sono disperse tra disciplinare, capitolato, allegati e chiarimenti. Un limite di pagine scritto in una nota, una formattazione richiesta in un allegato, un sotto-criterio con un peso diverso da quello del titolo: dettagli che, se sfuggono, si pagano in punteggio o in esclusione.",
        "OMNIA AI fa una prima lettura sistematica e la mette in ordine. Non sostituisce la tua: ogni dato porta con sé il riferimento al documento da cui proviene, così controlli il punto esatto invece di cercarlo.",
      ],
    },
    {
      tipo: "schermata",
      schermata: "datiGara",
      titolo: "Il risultato dell'analisi, in una schermata",
      testo: "Scadenza, importo, formattazione richiesta, limite di pagine, criteri con i punteggi e requisiti chiave. Interfaccia reale, dati sostituiti per riservatezza.",
      dettagli: ["vincoli", "criteri"],
    },
    {
      tipo: "celle",
      titolo: "Cosa ricava dai documenti",
      celle: [
        { titolo: "Scadenze e proroghe", testo: "Termine di presentazione delle offerte e, quando i documenti la riportano, la proroga dei termini. Se l'ora non è indicata non viene presunta: resta da completare." },
        { titolo: "Criteri e punteggi", testo: "Criteri, sotto-criteri e punteggi massimi in una tabella, nell'ordine del disciplinare: la base per impostare l'indice dell'offerta." },
        { titolo: "Vincoli di formattazione", testo: "Limite di pagine o facciate, formato, carattere e altre regole formali richieste per la relazione tecnica." },
        { titolo: "Requisiti chiave", testo: "Importo e requisiti ricavati dai documenti, da verificare con la documentazione amministrativa." },
      ],
    },
    {
      tipo: "passi",
      titolo: "Come lavora l'analisi",
      passi: [
        { titolo: "Divide i documenti in passaggi brevi", testo: "Articoli, paragrafi e righe di tabella, ciascuno con la propria fonte, invece di un unico blocco di testo." },
        { titolo: "Cerca i passaggi pertinenti", testo: "Per ogni informazione o domanda individua i passaggi che contano, invece di rileggere tutto da capo." },
        { titolo: "Ti mostra il risultato in una schermata", testo: "Dati estratti, criteri e vincoli pronti da controllare; ciò che manca resta in evidenza." },
        { titolo: "Risponde alle tue domande sul bando", testo: "Le risposte dell'assistente riportano articolo, paragrafo o tabella di provenienza: un supporto per verificarle, non un sostituto del controllo." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempi di domande che puoi fare",
      intro: "Domande tipiche di un ufficio gare. Le risposte dipendono dai documenti della singola gara: gli esempi sono illustrativi.",
      intestazioni: ["Domanda", "Perché è utile"],
      righe: [
        ["Il limite di pagine comprende copertina e indice?", "Evita di superare il limite per un dettaglio di conteggio"],
        ["Quali criteri premiano le certificazioni ambientali dei prodotti?", "Indirizza la sezione sulla sostenibilità verso ciò che porta punteggio"],
        ["Il capitolato fissa un monte ore minimo?", "Un vincolo inderogabile da rispettare nell'offerta tecnica ed economica"],
        ["Sono previsti sopralluoghi obbligatori?", "Un adempimento da pianificare subito, non a ridosso della scadenza"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Una fonte, sempre",
      variante: "limiti",
      paragrafi: [
        "Le informazioni estratte sono un supporto: vanno sempre confrontate con i documenti originali e con gli eventuali chiarimenti pubblicati dalla stazione appaltante dopo il caricamento. Se un documento è una scansione di bassa qualità o manca, l'estrazione può essere incompleta: per questo ogni dato porta il suo riferimento.",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Dall'analisi all'offerta",
      paragrafi: [
        "L'analisi non è fine a se stessa: criteri, punteggi e vincoli diventano la struttura della relazione tecnica. È lo stesso flusso descritto nella pagina [Offerta tecnica](/offerta-tecnica); se vuoi approfondire il metodo, la [guida all'offerta tecnica](/guide/offerta-tecnica-gara-appalto) spiega come si legge una griglia di valutazione anche senza strumenti.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sull'analisi dei documenti",
      voci: [
        { domanda: "Che formati posso caricare?", risposta: "PDF e Word, cioè i formati in cui le stazioni appaltanti pubblicano bando, disciplinare, capitolato e allegati." },
        { domanda: "Posso fidarmi dei dati estratti senza controllarli?", risposta: "No: sono un punto di partenza da verificare. Per questo ogni dato e ogni risposta indicano il documento e il passaggio da cui provengono." },
        { domanda: "Cosa succede se la stazione appaltante pubblica un chiarimento?", risposta: "I chiarimenti possono cambiare requisiti, criteri e scadenze: caricali nella gara insieme agli altri documenti e verifica di nuovo i dati estratti prima di generare o rielaborare i criteri interessati. Una proroga dei termini indicata nei documenti viene riconosciuta come tale." },
        { domanda: "L'analisi consuma una gara del piano?", risposta: "Sì: la gara si consuma quando avvii l'analisi dei documenti. Da quel momento generazioni e rielaborazioni sulla stessa gara sono comprese." },
      ],
    },
    {
      tipo: "cta",
      titolo: "Mettila alla prova su un bando vero",
      testo: "In demo carichiamo i documenti di una gara che ti interessa e verifichiamo insieme cosa ne esce.",
      azioni: ["demo", "piani"],
    },
  ],
};
