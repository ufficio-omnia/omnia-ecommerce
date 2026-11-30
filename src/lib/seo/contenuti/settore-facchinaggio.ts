import type { ContenutoPagina } from "../registro-tipi";

// /settori/facchinaggio — pagina di settore. Norme citate solo se verificate (D.M. 221/2003, D.Lgs. 36/2023); nessuna soglia delle
// fasce di classificazione riportata a memoria.
export const contenuto: ContenutoPagina = {
  occhiello: "Facchinaggio",
  sottotitolo:
    "Traslochi di uffici, movimentazione di arredi e archivi, facchinaggio interno: servizi a richiesta, con picchi imprevedibili. La commissione vuole capire come pianifichi, con quali squadre e mezzi, e come proteggi persone, beni ed edifici.",
  blocchi: [
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "Come sono fatte le gare di facchinaggio",
      paragrafi: [
        "Gli appalti di facchinaggio degli enti pubblici combinano spesso attività diverse: facchinaggio interno (spostamento di arredi e attrezzature tra stanze e piani), traslochi tra sedi, movimentazione e riordino di archivi e magazzini, allestimenti per eventi, carico e scarico di forniture, smaltimento di beni dismessi. A differenza dei servizi a canone, gran parte del lavoro arriva su richiesta e non è programmabile con largo anticipo.",
        "Per questo la commissione guarda poco alle dichiarazioni generali e molto al metodo: come vengono raccolte e pianificate le richieste, come si dimensionano squadre e mezzi, come si evita di bloccare l'attività degli uffici, come si tiene traccia dei beni spostati. Un trasloco gestito male si vede subito: arredi danneggiati, archivi in disordine, uffici fermi per giorni.",
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Requisiti dell'impresa e regole del Codice",
      paragrafi: [
        "Le imprese che svolgono attività di facchinaggio sono disciplinate dal D.M. 30 giugno 2003, n. 221, che stabilisce i requisiti per l'iscrizione al registro delle imprese o all'albo delle imprese artigiane e le fasce di classificazione in base al volume d'affari. Negli atti di gara la stazione appaltante può richiedere una fascia minima: è un requisito di partecipazione, da verificare sui documenti della singola gara.",
        "Quando sono servizi ad alta intensità di manodopera (contratti in cui il costo della manodopera è pari o superiore al 50% dei corrispettivi, secondo l'allegato I.1 del Codice), per l'articolo 108 del D.Lgs. 36/2023 si aggiudicano con l'offerta economicamente più vantaggiosa e con un tetto al punteggio economico entro il 30%. L'articolo 11 chiede di indicare negli atti di gara il contratto collettivo applicabile, e l'articolo 41 i costi della manodopera, che con quelli della sicurezza sono scorporati dall'importo assoggettato al ribasso, ferma restando la possibilità per l'operatore di dimostrare che il ribasso complessivo deriva da una più efficiente organizzazione aziendale. La sicurezza nella movimentazione manuale dei carichi rientra negli obblighi generali di tutela della salute dei lavoratori: nell'offerta va tradotta in attrezzature, formazione e organizzazione delle squadre.",
      ],
    },
    {
      tipo: "passi",
      natura: "professionale",
      titolo: "Il ciclo di un intervento, come la commissione vuole leggerlo",
      intro: "Il cuore della relazione è un processo chiaro, dalla richiesta alla chiusura.",
      passi: [
        { titolo: "Richiesta e sopralluogo", testo: "Canale unico per le richieste, sopralluogo per gli interventi più complessi, stima di volumi, tempi, squadre e mezzi necessari." },
        { titolo: "Pianificazione per lotti e finestre orarie", testo: "Traslochi suddivisi per piano o ufficio, finestre concordate per non fermare l'attività (sere, giorni di chiusura), cronoprogramma condiviso con il referente dell'ente." },
        { titolo: "Preparazione e imballaggio", testo: "Materiali di imballaggio adatti a documenti, apparecchiature e arredi, etichettatura per destinazione, protezione di pavimenti, porte, ascensori e scale." },
        { titolo: "Movimentazione", testo: "Squadre dimensionate sull'intervento, capo squadra responsabile, attrezzature per ridurre la movimentazione manuale (carrelli, sollevatori, montacarichi dove disponibili), mezzi adeguati ai percorsi." },
        { titolo: "Tracciabilità dei beni", testo: "Inventario di partenza e di arrivo, verbale di consegna, gestione di eventuali danni con procedure concordate." },
        { titolo: "Chiusura e smaltimento", testo: "Ricollocazione nelle nuove postazioni, ritiro degli imballaggi, avvio al riuso o allo smaltimento dei beni dismessi secondo le indicazioni dell'ente e le regole applicabili." },
      ],
    },
    {
      tipo: "tabella",
      natura: "professionale",
      titolo: "Criteri ricorrenti: cosa si aspetta la commissione",
      intro: "Esempi illustrativi di criteri frequenti. Criteri, sotto-criteri e pesi li stabilisce il disciplinare di ogni gara.",
      intestazioni: ["Criterio tipico", "Cosa si aspetta la commissione", "Come impostarlo nella relazione"],
      righe: [
        ["Organizzazione e pianificazione", "Un metodo, non disponibilità generica", "Processo dalla richiesta alla chiusura, con tempi di risposta e responsabilità"],
        ["Gestione delle urgenze e dei picchi", "Capacità di rispondere senza scoprire altri servizi", "Squadre aggiuntive attivabili, preavvisi, priorità concordate con l'ente"],
        ["Mezzi e attrezzature", "Dotazione adeguata ai volumi e agli edifici", "Elenco con quantità e uso previsto, coerente con i percorsi e i vincoli delle sedi"],
        ["Sicurezza e formazione", "Riduzione dei rischi per addetti, dipendenti dell'ente e visitatori", "Formazione sulla movimentazione dei carichi, attrezzature di ausilio, gestione delle interferenze"],
        ["Tutela dei beni e degli edifici", "Nessun danno, archivi integri", "Imballaggi, protezioni, inventario e verbali, procedura per la gestione dei danni"],
        ["Sostenibilità", "Meno rifiuti, più riuso", "Imballaggi riutilizzabili, avvio a riuso dei beni dismessi, rendicontazione all'ente"],
      ],
    },
    {
      tipo: "celle",
      natura: "professionale",
      titolo: "Archivi e magazzini: un capitolo a parte",
      intro: "Quando il capitolato comprende la movimentazione di archivi, la commissione si aspetta attenzioni specifiche.",
      celle: [
        { titolo: "Ordine e corrispondenza", testo: "Ogni faldone deve arrivare nella posizione prevista: etichettatura, elenchi di consistenza e controllo a campione all'arrivo." },
        { titolo: "Riservatezza dei documenti", testo: "Gli archivi degli enti contengono dati personali e atti riservati: personale formato, contenitori chiusi, nessuna sosta incustodita." },
        { titolo: "Pesi e scaffalature", testo: "Carichi elevati e spazi ristretti: attrezzature di ausilio e organizzazione delle squadre pesano più del numero di addetti." },
        { titolo: "Continuità di accesso", testo: "Per gli archivi correnti, finestre di trasferimento che lascino consultabili i documenti più usati." },
      ],
    },
    {
      tipo: "elenco",
      natura: "professionale",
      titolo: "Errori frequenti nelle relazioni di facchinaggio",
      voci: [
        "Dichiarare «massima disponibilità» senza spiegare come si raccolgono, si pianificano e si chiudono le richieste.",
        "Elencare mezzi e attrezzature senza collegarli ai volumi, agli edifici e ai percorsi descritti nel capitolato.",
        "Non distinguere il facchinaggio ordinario dai traslochi complessi, che richiedono sopralluogo e cronoprogramma.",
        "Trascurare la tracciabilità dei beni e la gestione dei danni, che per l'ente sono il rischio principale.",
        "Parlare di sicurezza solo in termini di obblighi generali, senza attrezzature e formazione concrete.",
        "Ignorare le interferenze con l'attività degli uffici e con il pubblico.",
      ],
    },
    {
      tipo: "prosa",
      natura: "funzionalita",
      titolo: "Come lavora OMNIA AI su una gara di facchinaggio",
      paragrafi: [
        "Nel facchinaggio la commissione premia la capacità di pianificare: chi riceve la richiesta, in quanto tempo si fa il sopralluogo, come si organizza un trasloco per lotti senza fermare gli uffici, come si protegge ciò che si sposta. OMNIA AI parte da questo: dal capitolato ricava sedi, tipologie di intervento, tempi di risposta e livelli di servizio, e li trasforma in un processo dalla richiesta alla chiusura, con un cronoprogramma tipo per un trasloco a lotti e le tabelle di mezzi e attrezzature da completare.",
        "Squadre, mezzi in disponibilità e fascia di classificazione dell'impresa sono dati che conosce solo l'azienda: la bozza li lascia in evidenza, da compilare, invece di inventarli. Criteri, punteggi e limite di pagine li verifichi prima della stesura nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
      ],
    },
    {
      tipo: "riquadro",
      natura: "professionale",
      titolo: "Prima di firmare",
      variante: "limiti",
      paragrafi: [
        "Le indicazioni normative di questa pagina sono informative e riferite alle fonti citate in fondo: requisiti di partecipazione, fascia di classificazione richiesta e prescrizioni operative vanno verificati sui documenti della singola gara.",
        "Tempi di intervento, numero di squadre e mezzi dichiarati diventano impegni contrattuali: meglio un dimensionamento prudente e dimostrabile che una promessa che l'impresa non riesce a mantenere nei picchi di lavoro.",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti sulle gare di facchinaggio",
      voci: [
        {
          domanda: "Serve un'iscrizione particolare per partecipare?",
          risposta:
            "Le imprese di facchinaggio sono disciplinate dal D.M. 221/2003, che regola l'iscrizione al registro delle imprese o all'albo delle imprese artigiane e le fasce di classificazione per volume d'affari. La fascia richiesta, se prevista, è indicata negli atti di gara.",
        },
        {
          domanda: "Come si descrive un servizio che lavora su richiesta?",
          risposta:
            "Con il processo: canale di richiesta, tempi di risposta per tipo di intervento, sopralluogo quando serve, pianificazione condivisa, verbale di chiusura. La commissione deve poter immaginare come verrà gestita una richiesta concreta.",
        },
        {
          domanda: "Quanto spazio dare a mezzi e attrezzature?",
          risposta:
            "Quanto ne merita il criterio nel disciplinare. Più dell'elenco conta il collegamento tra dotazione, volumi ed edifici: perché quel mezzo, per quale intervento, con quale squadra.",
        },
        {
          domanda: "Come si gestiscono i traslochi senza fermare gli uffici?",
          risposta:
            "Dividendo il lavoro in lotti con finestre orarie concordate, preparando prima imballaggi ed etichette e ricollocando subito le postazioni. Il cronoprogramma condiviso con l'ente è lo strumento che lo rende credibile.",
        },
        {
          domanda: "OMNIA AI lavora anche su gare che uniscono facchinaggio e altri servizi?",
          risposta:
            "Sì: la relazione segue la griglia del disciplinare. Quando il facchinaggio è parte di un appalto più ampio, la pagina sul [facility management](/settori/facility-management) spiega cosa cambia nell'impostazione.",
        },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Una gara di facchinaggio o traslochi in arrivo?",
      testo: "Un trasloco per lotti, un servizio di facchinaggio a chiamata: in demo vediamo come i tempi e le sedi del tuo capitolato diventano processo, cronoprogramma e tabelle da completare.",
      azioni: ["demo", "piani"],
    },
  ],
};
