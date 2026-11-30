import type { ContenutoPagina } from "../registro-tipi";

// /analisi-documenti-gara — la lettura dei documenti come funzione a sé. Tutto ciò che si descrive è già nella pagina pubblica
// «Come funziona» e su /piani («Estrazione automatica dei criteri»).
export const contenuto: ContenutoPagina = {
  occhiello: "Analisi dei documenti di gara",
  sottotitolo:
    "Carichi bando, disciplinare, capitolato e allegati: OMNIA AI ricava scadenze, criteri, punteggi e vincoli formali e te li mostra in una schermata. Tu li verifichi sui documenti originali, prima di scrivere una riga.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Il costo nascosto della lettura",
      paragrafi: [
        "Ogni gara comincia con la lettura: decine o centinaia di pagine in cui le informazioni decisive sono disperse tra disciplinare, capitolato, allegati e chiarimenti. Un limite di pagine scritto in una nota, una formattazione richiesta in un allegato, un sotto-criterio con un peso diverso da quello del titolo: dettagli che, se sfuggono, si pagano in punteggio o in esclusione.",
        "OMNIA AI fa una prima lettura sistematica e la mette in ordine. Non sostituisce la tua: ti dà un quadro ordinato da controllare, e quando il testo dei documenti indica articolo, paragrafo o sezione, l'assistente li riporta nelle risposte, così vai al punto invece di cercarlo.",
      ],
    },
    {
      tipo: "schermata",
      schermata: "datiGara",
      titolo: "Il risultato dell'analisi, in una schermata",
      testo: "Scadenza, importo, formattazione richiesta, limite di pagine, criteri con i punteggi e requisiti chiave. Interfaccia reale con dati di esempio: nessun cliente e nessuna gara reali.",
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
        { titolo: "Divide i documenti in passaggi brevi", testo: "Il testo di PDF e Word viene diviso in passaggi brevi, invece di restare un unico blocco: così l'assistente può ritrovare quelli che servono." },
        { titolo: "Cerca i passaggi pertinenti", testo: "Per ogni informazione o domanda individua i passaggi che contano, invece di rileggere tutto da capo." },
        { titolo: "Ti mostra il risultato in una schermata", testo: "Dati estratti, criteri e vincoli pronti da controllare; ciò che manca resta in evidenza." },
        { titolo: "Risponde alle tue domande sul bando", testo: "L'assistente risponde usando i passaggi dei documenti caricati e dice quando un'informazione non c'è; se il testo indica articolo o paragrafo, li riporta. È un supporto per la verifica, non un sostituto del controllo." },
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
      titolo: "Limiti da conoscere",
      variante: "limiti",
      paragrafi: [
        "Le informazioni estratte sono un supporto: vanno sempre confrontate con i documenti originali e con gli eventuali chiarimenti pubblicati dalla stazione appaltante dopo il caricamento. L'estrazione può essere incompleta o contenere errori, in particolare se un documento manca o è una scansione poco leggibile.",
        "L'analisi automatica dei criteri legge i documenti in PDF: serve almeno un PDF nella gara. Gli altri formati caricati restano consultabili dall'assistente ma non entrano nell'analisi automatica. Ogni file può pesare al massimo 25 MB. Quando la stazione appaltante pubblica il PDF originale, conviene caricare quello invece di una scansione.",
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
        { domanda: "Che formati posso caricare?", risposta: "L'analisi automatica di criteri, punteggi e vincoli legge i PDF, il formato in cui di solito sono pubblicati bando, disciplinare e capitolato. All'assistente puoi far consultare anche Word (.docx), Excel (.xlsx e .xls), CSV, testo e immagini; un vecchio file .doc va prima risalvato come .docx. Ogni file può pesare fino a 25 MB e ne puoi caricare più di uno alla volta." },
        { domanda: "E se il PDF è una scansione?", risposta: "L'analisi automatica può leggerlo, ma il risultato dipende dalla qualità dell'immagine: con pagine storte, sfocate o timbri sul testo alcuni dati possono mancare o essere letti male. L'assistente, invece, cerca nel testo contenuto nel PDF, che in una scansione può mancare del tutto. Quando esiste, carica il PDF originale pubblicato dalla stazione appaltante e controlla con più attenzione i dati estratti." },
        { domanda: "Posso fidarmi dei dati estratti senza controllarli?", risposta: "No: sono un punto di partenza da verificare sui documenti originali, come qualunque lettura fatta da un'altra persona dell'ufficio." },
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
