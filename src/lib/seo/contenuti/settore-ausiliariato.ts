import type { ContenutoPagina } from "../registro-tipi";

// /settori/ausiliariato — pagina di settore (Industry Hub), distinta da pulizie e sanificazione: il servizio ausiliario è supporto
// alberghiero, logistico e alla persona dentro organizzazioni dell'ente. Norme citate solo se verificate il 30/11/2026 (D.Lgs. 36/2023
// artt. 11, 57, 108). Nessun obbligo normativo specifico di settore affermato senza fonte primaria; nessun numero inventato.
export const contenuto: ContenutoPagina = {
  occhiello: "Ausiliariato",
  sottotitolo:
    "Supporto alberghiero e logistico nelle strutture sanitarie e nelle RSA, servizi ausiliari nelle scuole e negli uffici: un lavoro fatto accanto al personale dell'ente, spesso a contatto con persone fragili. L'offerta tecnica deve dimostrare di saperlo organizzare.",
  blocchi: [
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Un servizio di supporto, non solo di pulizia",
      paragrafi: [
        "Nelle gare di ausiliariato la pulizia può essere una componente, ma raramente è il cuore del servizio. L'operatore ausiliario trasporta materiali e documenti (e, quando il capitolato lo prevede, campioni secondo le procedure dell'ente), distribuisce pasti e biancheria, riordina ambienti di degenza e di soggiorno, accompagna utenti nei percorsi interni, supporta il personale dell'ente in attività che non richiedono una qualifica sanitaria. Non esiste una definizione di legge dell'ausiliariato: le mansioni le fissano il capitolato e il contratto collettivo applicato, e il profilo dell'operatore socio-sanitario (Accordo Stato-Regioni del 22 febbraio 2001) comprende attività di assistenza diretta alla persona: quando il capitolato chiede attività di questo tipo, conviene verificare quale qualifica prevede per il personale e, nel dubbio, chiedere un chiarimento alla stazione appaltante.",
        "Questo cambia la natura della relazione tecnica. La commissione non chiede soltanto quante ore e con quali prodotti, ma come gli operatori si integrano nei reparti, chi coordina le richieste, come si garantisce la continuità sulle ventiquattro ore e come si tutelano la riservatezza e la dignità delle persone assistite.",
        "Le mansioni esatte, i confini con il personale sanitario o scolastico e il contratto collettivo di riferimento li stabiliscono il capitolato e i documenti di gara (il Codice chiede di indicare il CCNL applicabile, art. 11). Il primo compito della relazione è leggere con precisione quei confini e rispettarli.",
      ],
    },
    {
      tipo: "celle",
      natura: "professionale",
      titolo: "Dove si lavora e che cosa cambia",
      celle: [
        {
          titolo: "Strutture sanitarie e ospedaliere",
          testo: "Percorsi pulito-sporco, trasporti interni di materiali, supporto ai reparti, rapporto quotidiano con coordinatori infermieristici: organizzazione e comunicazione contano quanto l'esecuzione.",
        },
        {
          titolo: "RSA e strutture residenziali",
          testo: "Supporto alberghiero, distribuzione dei pasti, riordino degli spazi di vita: il servizio si svolge nella casa degli ospiti e richiede attenzione alla relazione e alla privacy.",
        },
        {
          titolo: "Scuole",
          testo: "Accoglienza, sorveglianza degli spazi comuni, supporto logistico e piccoli interventi di riordino, con orari legati al calendario scolastico e ai periodi di sospensione.",
        },
        {
          titolo: "Uffici e sedi istituzionali",
          testo: "Movimentazione di posta e documenti, allestimento di sale, supporto agli sportelli: prestazioni a chiamata che vanno pianificate e tracciate.",
        },
      ],
    },
    {
      tipo: "tabella",
      natura: "professionale",
      titolo: "Criteri ricorrenti e come impostarli",
      intro:
        "I criteri, i pesi e i sotto-criteri sono fissati dal singolo disciplinare. Questi sono gli ambiti che ricorrono più spesso nelle gare di ausiliariato e il modo professionale di affrontarli.",
      intestazioni: ["Ambito di valutazione", "Che cosa cerca la commissione", "Come impostarlo"],
      righe: [
        [
          "Organizzazione e turnazione",
          "Copertura certa delle fasce orarie richieste, anche notturne e festive",
          "Schema dei turni per presidio, sostituzioni programmate e d'urgenza, reperibilità del coordinatore",
        ],
        [
          "Integrazione con l'ente",
          "Chi riceve le richieste, come le smista, come si evitano sovrapposizioni con il personale interno",
          "Referenti per reparto o plesso, canali di richiesta tracciati, riunioni periodiche di verifica",
        ],
        [
          "Mansioni e procedure",
          "Istruzioni operative chiare per ogni attività prevista dal capitolato",
          "Procedure per trasporti interni, distribuzione pasti e materiali, gestione della biancheria, percorsi e orari",
        ],
        [
          "Formazione del personale",
          "Competenze adeguate al contesto, soprattutto in ambito sanitario",
          "Piano formativo per argomento e destinatari: rischi del luogo di lavoro, movimentazione, igiene, relazione con l'utenza fragile, riservatezza",
        ],
        [
          "Qualità e monitoraggio",
          "Indicatori misurabili e una gestione strutturata dei reclami",
          "KPI su tempi di risposta alle richieste, puntualità, copertura dei turni; registro delle segnalazioni e azioni correttive",
        ],
        [
          "Clausola sociale e continuità",
          "Come viene assorbito e valorizzato il personale già impiegato",
          "Piano di passaggio di consegne, affiancamento, formazione iniziale, stabilità del gruppo di lavoro",
        ],
      ],
      nota: "Il peso di ciascun ambito e le eventuali soglie minime di punteggio tecnico dipendono esclusivamente dal disciplinare della gara.",
    },
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "Persone fragili, riservatezza e dignità",
      paragrafi: [
        "In una struttura sanitaria o residenziale l'operatore ausiliario entra negli spazi di vita di persone malate, anziane o non autosufficienti. Le commissioni apprezzano le relazioni che trattano questo aspetto in modo concreto: regole di comportamento negli ambienti di degenza, rispetto dei momenti di cura e di riposo, linguaggio e modalità di relazione, gestione delle informazioni che l'operatore può venire a conoscere.",
        "Sono suggerimenti professionali, non prescrizioni generali: il livello di dettaglio e gli eventuali codici di comportamento richiesti li stabilisce il capitolato. Ciò che conta è che la relazione descriva comportamenti verificabili, non dichiarazioni di sensibilità.",
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Dimensionamento e costo del lavoro",
      paragrafi: [
        "Anche l'ausiliariato è spesso un servizio ad alta intensità di manodopera (contratti in cui il costo della manodopera è pari o superiore al 50% dei corrispettivi, secondo l'allegato I.1 del Codice): per questi contratti il Codice (art. 108, commi 2 e 4) impone l'offerta economicamente più vantaggiosa e chiede alla stazione appaltante di fissare un tetto massimo al punteggio economico entro il limite del 30%, e la clausola sociale è un requisito necessario dell'offerta (art. 57). Il dimensionamento è quindi al centro della valutazione.",
        "Diversamente dalle pulizie, qui il fabbisogno di personale non si ricava dalle superfici ma dalle fasce orarie da presidiare, dal numero di reparti o plessi, dai picchi di attività (pasti, cambi turno, ingressi e uscite) e dalle prestazioni a chiamata. La relazione deve rendere esplicito questo ragionamento e restare coerente con le ore e il costo del lavoro indicati nell'offerta economica.",
      ],
    },
    {
      tipo: "elenco",
      natura: "professionale",
      titolo: "Gli errori più frequenti nelle relazioni di ausiliariato",
      voci: [
        "Riutilizzare una relazione di pulizie cambiando il titolo, senza descrivere trasporti, supporto ai reparti e rapporto con l'utenza.",
        "Attribuire agli operatori attività che il capitolato riserva al personale sanitario o scolastico dell'ente.",
        "Presentare una turnazione che non copre tutte le fasce orarie richieste o non spiega le sostituzioni notturne e festive.",
        "Indicare un piano formativo generico, senza contenuti legati al contesto (sanitario, residenziale, scolastico).",
        "Promettere tempi di risposta alle richieste senza indicare come vengono misurati e registrati.",
      ],
    },
    {
      tipo: "passi",
      natura: "funzionalita",
      titolo: "Come lavora OMNIA AI su una gara di ausiliariato",
      passi: [
        {
          titolo: "Individua mansioni e confini",
          testo: "Dal capitolato ricava presidi, fasce orarie, attività richieste e attività escluse, insieme a criteri, punteggi e limite di pagine. Vedi la pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
        },
        {
          titolo: "Struttura la relazione sui criteri",
          testo: "L'indice segue la griglia di valutazione; ogni criterio viene sviluppato partendo dai passaggi pertinenti del capitolato e dai dati della tua impresa.",
        },
        {
          titolo: "Produce turni, schemi e indicatori",
          testo: "Schemi di turnazione per presidio, organigramma di commessa, flussi di gestione delle richieste e quadri di KPI, inseriti nel documento dove servono.",
        },
        {
          titolo: "Consegna il Word da completare",
          testo: "Un documento impaginato e modificabile, che completi e verifichi prima della consegna. Le rielaborazioni sulla stessa gara sono comprese nell'abbonamento.",
        },
      ],
    },
    {
      tipo: "riquadro",
      natura: "normativa",
      titolo: "Limiti e condizioni",
      variante: "limiti",
      paragrafi: [
        "Questa pagina ha finalità informativa: mansioni, requisiti e contratto collettivo applicabile li stabiliscono i documenti della singola gara. OMNIA AI non verifica i requisiti di partecipazione né garantisce punteggi o aggiudicazioni.",
        "Turni, organico e procedure descritti nella relazione devono corrispondere a ciò che l'impresa può garantire: la verifica finale resta a chi firma. Se l'ausiliariato è parte di un appalto più ampio, vedi anche la pagina sul [facility management](/settori/facility-management); per le componenti di pulizia, quella su [pulizie e sanificazione](/settori/pulizie-sanificazione).",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti sulle gare di ausiliariato",
      voci: [
        {
          domanda: "Che differenza c'è tra una gara di ausiliariato e una di pulizie?",
          risposta:
            "La pulizia può essere una componente, ma l'ausiliariato riguarda soprattutto supporto logistico, alberghiero e alla persona: trasporti interni, distribuzione di pasti e materiali, supporto ai reparti o ai plessi. Cambiano organizzazione, formazione e dimensionamento, che dipende dalle fasce orarie da presidiare più che dalle superfici.",
        },
        {
          domanda: "Gli operatori ausiliari possono svolgere attività sanitarie?",
          risposta:
            "Le attività consentite le definisce il capitolato, che distingue ciò che spetta all'appaltatore da ciò che resta al personale dell'ente. La relazione deve rispettare quei confini: proporre mansioni che il capitolato non prevede è un errore che le commissioni notano.",
        },
        {
          domanda: "Come si dimostra la continuità del servizio sulle 24 ore?",
          risposta:
            "Con uno schema di turnazione per presidio, regole di sostituzione programmate e d'urgenza, un coordinatore reperibile e indicatori che misurano la copertura effettiva dei turni. OMNIA AI propone questi elementi in forma di tabelle e schemi da adattare alla tua organizzazione.",
        },
        {
          domanda: "La clausola sociale vale anche per l'ausiliariato?",
          risposta:
            "Il Codice dei contratti (art. 57) rende le clausole sociali obbligatorie negli affidamenti di servizi diversi da quelli intellettuali. Il modo in cui si applicano, e il personale coinvolto, li indicano i documenti della gara.",
        },
        {
          domanda: "OMNIA AI conosce i reparti e i plessi della mia gara?",
          risposta:
            "Li ricava dai documenti che carichi: se il capitolato descrive sedi, reparti e orari, la bozza li riprende per nome. Informazioni non presenti nei documenti, come gli accordi informali con l'ente uscente, vanno aggiunte da te.",
        },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Una gara di ausiliariato da preparare?",
      testo: "Reparti, fasce orarie e mansioni cambiano da ente a ente: in demo partiamo dal tuo capitolato e vediamo come diventano turni, organizzazione e relazione in Word.",
      azioni: ["demo", "piani"],
    },
  ],
};
