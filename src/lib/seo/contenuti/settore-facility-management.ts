import type { ContenutoPagina } from "../registro-tipi";

// /settori/facility-management — pagina di settore. Norme citate solo se verificate su fonte primaria (registro.ts, FONTI).
// Si distingue sempre tra obbligo di legge, scelta del singolo disciplinare e suggerimento professionale.
export const contenuto: ContenutoPagina = {
  occhiello: "Facility management",
  sottotitolo:
    "Gestione integrata, multiservizi, global service: quando un solo appalto riunisce pulizie, manutenzioni, presidi e servizi di supporto, la commissione non valuta i singoli servizi ma la capacità di governarli insieme.",
  blocchi: [
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "Cosa rende diverse le gare di facility management",
      paragrafi: [
        "In un appalto di servizio singolo la domanda è «come svolgi il servizio». In un appalto di facility management la domanda diventa «come coordini servizi diversi, svolti spesso da squadre e talvolta da imprese diverse, perché l'ente abbia un solo interlocutore e un livello di servizio costante». Il perimetro può comprendere pulizie, manutenzioni edili e impiantistiche, presidi di portineria, facchinaggio, gestione del verde, servizi di supporto agli uffici: ognuno con le sue frequenze, i suoi tempi di intervento e le sue figure professionali.",
        "Per questo i disciplinari di gestione integrata premiano soprattutto il modello organizzativo: la struttura di governo del contratto, gli strumenti di pianificazione e controllo, la capacità di misurare il servizio e di correggerlo. Un'offerta che descrive bene ogni singolo servizio ma non spiega come si tengono insieme lascia scoperta proprio la parte che giustifica l'affidamento unitario.",
      ],
    },
    {
      tipo: "celle",
      natura: "professionale",
      titolo: "Le criticità operative che la commissione conosce",
      intro: "Sono i problemi che l'ente ha già vissuto con gli appalti precedenti: un'offerta credibile dimostra di conoscerli.",
      celle: [
        { titolo: "Interlocutori frammentati", testo: "Richieste che rimbalzano tra referenti di servizi diversi, nessuno che risponda dell'insieme. Serve un punto unico di contatto con poteri decisionali reali." },
        { titolo: "Anagrafica incompleta", testo: "Edifici, superfici, impianti e dotazioni non censiti o non aggiornati rendono impossibile pianificare e misurare. Il censimento iniziale è spesso il primo lavoro da fare." },
        { titolo: "Interventi a guasto che diventano la regola", testo: "Se la manutenzione programmata non è pianificata e verificata, il contratto scivola verso la sola rincorsa delle emergenze, con costi e disservizi crescenti." },
        { titolo: "Passaggio di consegne", testo: "Il subentro a un gestore uscente è il momento più delicato: continuità dei servizi, presa in carico del personale, documentazione degli impianti, accessi e chiavi." },
      ],
    },
    {
      tipo: "passi",
      natura: "normativa",
      titolo: "Il modello organizzativo che un'offerta di facility management deve descrivere",
      intro: "È la spina dorsale della relazione. Il disciplinare decide quanto peso dare a ciascun elemento; questi sono quelli che ricorrono più spesso.",
      passi: [
        { titolo: "Governo del contratto", testo: "Una struttura di coordinamento (spesso chiamata cabina di regia) con un referente unico per l'ente, responsabili per ciascun servizio, riunioni periodiche e un sistema chiaro di escalation per le criticità." },
        { titolo: "Conoscenza del patrimonio", testo: "Censimento e anagrafica di edifici, spazi e impianti, con le modalità di aggiornamento: è la base su cui si pianificano frequenze, interventi e consumi." },
        { titolo: "Pianificazione e richieste di intervento", testo: "Un sistema informativo di gestione (in letteratura CAFM, Computer Aided Facility Management) per il piano delle attività programmate, la raccolta delle richieste, l'assegnazione, la chiusura e lo storico degli interventi." },
        { titolo: "Livelli di servizio e controllo", testo: "Tempi di presa in carico e di risoluzione per priorità, indicatori di prestazione, verifiche in contraddittorio con l'ente e azioni correttive. Le penali le fissa il capitolato: l'offerta spiega come si evita di incorrervi." },
        { titolo: "Reportistica", testo: "Rapporti periodici leggibili dall'ente: attività svolte, interventi aperti e chiusi, rispetto degli SLA, criticità e proposte. È la prova concreta che il coordinamento funziona." },
        { titolo: "Continuità e subentro", testo: "Piano di avvio con tempi e responsabilità, presa in carico del personale secondo la clausola sociale prevista dagli atti di gara, piano di uscita a fine contratto." },
      ],
    },
    {
      tipo: "tabella",
      natura: "professionale",
      titolo: "Criteri ricorrenti: cosa si aspetta la commissione",
      intro: "Esempi illustrativi di criteri frequenti nei disciplinari di gestione integrata. Pesi, formulazioni e sotto-criteri cambiano da gara a gara: fa fede sempre il disciplinare.",
      intestazioni: ["Criterio tipico", "Cosa si aspetta la commissione", "Come impostarlo nella relazione"],
      righe: [
        ["Modello organizzativo e di coordinamento", "Un solo responsabile per l'ente, ruoli chiari, tempi di risposta", "Organigramma del contratto, matrice delle responsabilità, flusso di escalation"],
        ["Sistema informativo di gestione", "Tracciabilità delle richieste e degli interventi, accesso dell'ente ai dati", "Funzioni effettivamente disponibili, chi le usa, quali report produce e con che frequenza"],
        ["Manutenzione programmata", "Un piano concreto, non un elenco di buone intenzioni", "Cronoprogramma per impianto o servizio, frequenze, verifiche di esecuzione"],
        ["Livelli di servizio e KPI", "Indicatori misurabili e coerenti con il capitolato", "Quadro degli indicatori con formula, soglia, fonte del dato e periodicità"],
        ["Avvio e subentro", "Continuità dal primo giorno, nessun vuoto di servizio", "Piano di avvio per fasi, presa in carico del personale, censimento iniziale"],
        ["Sostenibilità", "Impegni verificabili su consumi, materiali e rifiuti", "Misure collegate ai criteri ambientali applicabili ai singoli servizi, con modalità di rendicontazione"],
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Personale, contratti collettivi e regole del Codice",
      paragrafi: [
        "Alcuni punti sono obblighi di legge, non scelte dell'offerta. Il Codice dei contratti pubblici (D.Lgs. 36/2023) all'articolo 11 chiede alla stazione appaltante di indicare negli atti di gara il contratto collettivo applicabile; dopo il correttivo è possibile indicarne un secondo per le prestazioni secondarie che valgono almeno il 30% dell'importo, situazione frequente proprio negli appalti multiservizio. L'operatore può applicare un contratto diverso solo se garantisce tutele equivalenti.",
        "Quando il costo della manodopera è pari o superiore al 50% dei corrispettivi (contratti ad alta intensità di manodopera, allegato I.1 del Codice), l'articolo 108 impone l'offerta economicamente più vantaggiosa e prevede un tetto al punteggio economico entro il 30%: il peso dell'offerta tecnica è quindi alto. L'articolo 41 chiede di individuare negli atti di gara i costi della manodopera, che con quelli della sicurezza sono scorporati dall'importo assoggettato al ribasso, ferma restando la possibilità per l'operatore di dimostrare che il ribasso complessivo deriva da una più efficiente organizzazione aziendale; l'articolo 57 rende obbligatorie le clausole sociali per la stabilità occupazionale e i criteri ambientali minimi applicabili. Il modo in cui l'offerta gestisce il personale in subentro e la sua formazione va scritto in coerenza con queste regole e con quanto previsto dal singolo disciplinare.",
        "Sul piano volontario, alcuni operatori adottano un sistema di gestione del facility management conforme alla UNI EN ISO 41001 (edizione vigente 2018+A1:2024). È un elemento che il disciplinare può valorizzare, non un requisito di legge: va citato solo se l'azienda è effettivamente certificata.",
      ],
    },
    {
      tipo: "elenco",
      natura: "professionale",
      titolo: "Errori frequenti nelle relazioni di facility management",
      voci: [
        "Descrivere ogni servizio come se fosse un appalto a sé, senza spiegare chi coordina, con quali strumenti e con quale frequenza.",
        "Citare un sistema informativo senza dire cosa fa, chi lo usa e quali dati riceve l'ente.",
        "Indicatori di prestazione senza formula, soglia o fonte del dato: alla commissione non dicono nulla di misurabile.",
        "Un piano di manutenzione generico, non riferito agli impianti e agli edifici descritti nel capitolato.",
        "Ignorare il passaggio di consegne e la presa in carico del personale uscente, che per l'ente è il rischio principale.",
        "Usare lo spazio disponibile in modo sproporzionato rispetto ai punteggi: pagine sul servizio minore, poche righe sul coordinamento che vale di più.",
      ],
    },
    {
      tipo: "prosa",
      natura: "funzionalita",
      titolo: "Come lavora OMNIA AI su una gara di facility management",
      paragrafi: [
        "In una gara multiservizio il rischio è perdersi tra i servizi e dimenticare il coordinamento, che spesso è proprio il criterio con più punti. OMNIA AI parte dalla griglia di valutazione ricavata dai documenti (la vedi nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara)) e tiene separati i capitoli dei singoli servizi da quelli trasversali: governo del contratto, sistema informativo, reportistica, subentro.",
      ],
    },
    {
      tipo: "tabella",
      natura: "funzionalita",
      titolo: "Dal capitolato alla relazione: cosa costruisce OMNIA AI",
      intro: "Corrispondenza tipica tra ciò che il capitolato descrive e ciò che OMNIA AI propone nella bozza. Esempio illustrativo: i contenuti reali dipendono dai documenti della singola gara.",
      intestazioni: ["Nel capitolato", "Nella bozza della relazione", "Cosa completa la tua azienda"],
      righe: [
        ["Elenco di edifici e servizi richiesti", "Struttura per servizio, con il richiamo agli edifici e alle prestazioni del capitolato", "Organizzazione reale per sede e figure disponibili"],
        ["Livelli di servizio e penali", "Quadro di indicatori con frequenza, soglia e azione correttiva", "Strumenti di rilevazione effettivamente in uso"],
        ["Richieste di intervento e manutenzione", "Schema di processo dalla segnalazione alla chiusura, cronoprogramma della manutenzione programmata", "Tempi di intervento che l'azienda può sostenere"],
        ["Governo del contratto", "Organigramma del contratto con il referente unico e i responsabili di servizio", "Nomi, qualifiche ed esperienza delle persone"],
        ["Avvio e subentro", "Cronoprogramma della fase di avvio e del passaggio di consegne", "Personale da assorbire e accordi con il gestore uscente"],
      ],
    },
    {
      tipo: "riquadro",
      natura: "professionale",
      titolo: "Cosa resta a te",
      variante: "limiti",
      paragrafi: [
        "Le informazioni normative di questa pagina hanno finalità informativa e sono riferite alle fonti indicate in fondo: per ogni gara fanno fede il disciplinare, il capitolato e gli eventuali chiarimenti della stazione appaltante. I criteri della tabella sono esempi ricorrenti, non una griglia universale.",
        "In una gara di facility management la relazione promette un'organizzazione: nomi delle figure, sistema informativo realmente in uso, certificazioni possedute e tempi di intervento devono essere quelli che l'azienda è in grado di sostenere per tutta la durata del contratto, perché saranno verificati in esecuzione.",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti sulle gare di facility management",
      voci: [
        {
          domanda: "Che differenza c'è tra un appalto multiservizio e uno di facility management?",
          risposta:
            "Le definizioni usate negli atti di gara non sono uniformi. In generale si parla di multiservizio quando più servizi sono affidati insieme, di facility management o gestione integrata quando l'ente chiede anche il governo complessivo: coordinamento, pianificazione, sistema informativo, reportistica. Quello che conta è il perimetro descritto nel capitolato.",
        },
        {
          domanda: "Il sistema informativo di gestione è obbligatorio?",
          risposta:
            "Non per legge: è il capitolato a richiederlo o il disciplinare a premiarlo. Quando è previsto, la commissione si aspetta di capire cosa fa concretamente, chi lo usa e quali dati l'ente può consultare.",
        },
        {
          domanda: "Quanto conta la certificazione UNI EN ISO 41001?",
          risposta:
            "Dipende dal disciplinare: può essere premiata tra i criteri tecnici o non essere considerata. È volontaria e va dichiarata solo se l'azienda la possiede davvero.",
        },
        {
          domanda: "Come si gestisce il personale del gestore uscente?",
          risposta:
            "Il Codice rende obbligatorie le clausole sociali per la stabilità occupazionale; le modalità concrete le fissano gli atti di gara. L'offerta deve spiegare come avverrà la presa in carico, la formazione e l'inserimento nella nuova organizzazione.",
        },
        {
          domanda: "OMNIA AI gestisce gare con molti servizi diversi?",
          risposta:
            "Sì: la relazione segue la griglia del disciplinare, qualunque sia il numero di servizi, e tratta coordinamento e singoli servizi con lo spazio proporzionato ai punteggi. La specializzazione dichiarata riguarda il soft e l'hard facility management.",
        },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Una gara multiservizio da preparare?",
      testo: "Mostraci il perimetro dei servizi: in demo vediamo come la griglia del tuo disciplinare diventa una relazione che tiene insieme servizi, governo del contratto e indicatori.",
      azioni: ["demo", "piani"],
    },
  ],
};
