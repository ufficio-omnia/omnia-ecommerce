import type { ContenutoPagina } from "../registro-tipi";

// /settori/pulizie-sanificazione — pagina di settore (Industry Hub). Norme citate solo se verificate su fonte primaria il 30/11/2026
// (D.Lgs. 36/2023 artt. 11, 41, 57, 108, 110; DM 51/2021 CAM pulizie; UNI EN 13549:2003). Distinzione costante tra obbligo di legge,
// scelta del singolo disciplinare e prassi professionale. Nessun numero di resa, punteggio o percentuale inventato.
export const contenuto: ContenutoPagina = {
  occhiello: "Pulizie e sanificazione",
  sottotitolo:
    "Uffici, scuole, strutture sanitarie, archivi, spazi comuni: le gare di pulizia sono molto diverse tra loro. Ciò che le accomuna è una commissione che vuole capire come lavorerai, con quante ore, con quali prodotti e come controllerai il risultato.",
  blocchi: [
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Che cosa caratterizza un appalto di pulizia",
      paragrafi: [
        "Il servizio di pulizia è il caso tipico di appalto ad alta intensità di manodopera (contratti in cui il costo della manodopera è pari o superiore al 50% dei corrispettivi, secondo l'allegato I.1 del Codice). Per questa categoria il Codice dei contratti (D.Lgs. 36/2023, art. 108, comma 2) impone l'aggiudicazione con l'offerta economicamente più vantaggiosa sulla base del miglior rapporto qualità/prezzo, e il comma 4 prevede che la stazione appaltante fissi un tetto al punteggio economico entro il 30%. Ne deriva che la parte tecnica pesa molto: è lì che la gara si decide.",
        "Il capitolato descrive di norma gli edifici per aree omogenee (uffici, servizi igienici, corridoi, aree sanitarie, spazi esterni), le prestazioni richieste per ciascuna e le frequenze minime: giornaliere, settimanali, periodiche, straordinarie. Spesso indica anche il personale da assorbire per effetto della clausola sociale e il contratto collettivo di riferimento, che il Codice chiede di indicare nei documenti di gara (art. 11).",
        "La commissione, quindi, non valuta una dichiarazione di intenti ma un progetto di servizio: come le frequenze diventano turni, come i turni diventano ore e persone, come le persone vengono formate e controllate, quali prodotti e attrezzature usano e con quale impatto ambientale.",
      ],
    },
    {
      tipo: "celle",
      natura: "normativa",
      titolo: "Le criticità operative che la relazione deve affrontare",
      intro: "Sono i punti in cui le commissioni misurano la concretezza della proposta.",
      celle: [
        {
          titolo: "Edifici occupati",
          testo: "Lavorare negli orari di apertura senza interferire con utenti, pazienti o studenti richiede fasce orarie, percorsi e segnaletica pensati sede per sede.",
        },
        {
          titolo: "Aree a rischio diverso",
          testo: "Un servizio igienico, un ambulatorio e un archivio non si puliscono allo stesso modo: metodi, prodotti e codici colore devono cambiare per evitare contaminazioni.",
        },
        {
          titolo: "Assenze e picchi",
          testo: "Ferie, malattie, eventi e interventi straordinari mettono alla prova il servizio: la commissione vuole sapere chi sostituisce chi e in quanto tempo.",
        },
        {
          titolo: "Personale da assorbire",
          testo: "Con la clausola sociale il cambio di appalto coinvolge lavoratori già presenti: va spiegato come vengono inseriti, formati e organizzati.",
        },
      ],
    },
    {
      tipo: "tabella",
      natura: "normativa",
      titolo: "Criteri ricorrenti e come impostarli",
      intro:
        "I criteri e i punteggi li decide il singolo disciplinare. Questi sono gli ambiti che ricorrono più spesso nelle gare di pulizia e il modo professionale di trattarli.",
      intestazioni: ["Ambito di valutazione", "Che cosa cerca la commissione", "Come impostarlo"],
      righe: [
        [
          "Organizzazione del servizio",
          "Un modello operativo credibile per ogni sede e area omogenea",
          "Tabelle per area con prestazioni, frequenze e fasce orarie; responsabile di commessa e catena di comunicazione con l'ente",
        ],
        [
          "Monte ore e dimensionamento",
          "Coerenza tra superfici, frequenze, ore offerte e persone impiegate",
          "Un ragionamento esplicito dalle superfici alle ore, senza scendere sotto quanto il capitolato indica come minimo",
        ],
        [
          "Sistema di controllo qualità",
          "Come misuri il risultato, non solo come lo prometti",
          "Ispezioni a campione, livelli di qualità accettabili, registrazione delle non conformità e azioni correttive; riferimento alla UNI EN 13549 se richiamata",
        ],
        [
          "Prodotti, attrezzature e CAM",
          "Rispetto dei criteri ambientali minimi e scelte che vanno oltre",
          "Elenco ragionato di prodotti e macchinari, sistemi di dosaggio, gestione dei rifiuti, formazione ambientale",
        ],
        [
          "Personale e formazione",
          "Competenze, continuità del gruppo di lavoro, sicurezza",
          "Piano formativo per argomenti e destinatari, inserimento del personale assorbito, gestione delle sostituzioni",
        ],
        [
          "Migliorie",
          "Elementi aggiuntivi utili all'ente e verificabili",
          "Proposte misurabili e collegate ai bisogni descritti nel capitolato, senza costi nascosti o impegni generici",
        ],
      ],
      nota: "Il peso di ciascun ambito, i sotto-criteri e le eventuali soglie di sbarramento sono fissati solo dal disciplinare della singola gara.",
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Criteri ambientali minimi: cosa dice la norma e cosa sceglie la stazione appaltante",
      paragrafi: [
        "Per i servizi di pulizia i criteri ambientali minimi sono quelli del DM 29 gennaio 2021, n. 51 (Gazzetta Ufficiale n. 42 del 19 febbraio 2021), modificato dal decreto correttivo del 24 settembre 2021, che il Ministero dell'ambiente indica ancora tra i CAM vigenti. Il Codice (art. 57, comma 2) obbliga la stazione appaltante a inserire nei documenti di gara almeno le specifiche tecniche e le clausole contrattuali dei CAM; i criteri premianti, invece, vengono considerati nell'attribuzione del punteggio tecnico.",
        "In pratica: il rispetto delle specifiche minime è un obbligo che l'offerta deve dimostrare, mentre ciò che va oltre (prodotti con requisiti superiori, sistemi di dosaggio, riduzione degli imballaggi, formazione specifica) è il terreno dove si conquistano punti, nei limiti di ciò che il disciplinare premia. Una relazione efficace tiene separati i due piani e rimanda alle schede tecniche e alle certificazioni dei prodotti, che la commissione può verificare.",
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Monte ore, costo del lavoro e coerenza dell'offerta",
      paragrafi: [
        "Il Codice chiede alla stazione appaltante di indicare nei documenti di gara i costi della manodopera, che con quelli della sicurezza sono scorporati dall'importo assoggettato al ribasso, ferma restando la possibilità per l'operatore di dimostrare che il ribasso complessivo deriva da una più efficiente organizzazione aziendale (art. 41, comma 14), e prende come riferimento le tabelle del costo medio del lavoro pubblicate dal Ministero del lavoro (art. 41, comma 13). Se l'offerta appare anormalmente bassa, l'art. 110 consente di chiedere spiegazioni e non ammette giustificazioni sui minimi salariali inderogabili.",
        "Per la relazione tecnica la conseguenza è semplice: le ore e le persone dichiarate devono reggere il confronto con l'offerta economica e con le tabelle ministeriali. Un piano di lavoro dettagliato nella relazione e un costo del lavoro incompatibile nell'offerta economica sono un segnale che le commissioni notano.",
        "Per costruire il dimensionamento, OMNIA AI propone anche il [servizio del piano di lavoro](/piano-di-lavoro-pulizie): un Excel con aree, frequenze, monte ore, organico e attrezzature, nelle condizioni indicate nella pagina dei piani. È una base di partenza da verificare con i dati reali dell'impresa, non un preventivo.",
      ],
    },
    {
      tipo: "elenco",
      natura: "normativa",
      titolo: "Gli errori più frequenti nelle relazioni tecniche di pulizia",
      voci: [
        "Descrivere le procedure di pulizia in modo generico, uguale per uffici e aree sanitarie.",
        "Dichiarare frequenze diverse da quelle del capitolato o non distinguere le prestazioni a richiesta da quelle programmate.",
        "Promettere un controllo qualità senza indicare chi controlla, quante volte, su quale campione e cosa succede quando il risultato non è sufficiente.",
        "Elencare prodotti senza dimostrarne la conformità ai CAM o citare certificazioni non possedute.",
        "Trattare la clausola sociale con una frase di stile, senza spiegare come il personale uscente viene inserito e formato.",
        "Superare il limite di pagine con allegati o tabelle che il disciplinare non consente di aggiungere.",
      ],
    },
    {
      tipo: "passi",
      natura: "funzionalita",
      titolo: "Come lavora OMNIA AI su una gara di pulizia",
      passi: [
        {
          titolo: "Legge capitolato e disciplinare",
          testo: "Ricava aree, prestazioni, frequenze, criteri e punteggi, limite di pagine e formattazione, con l'indicazione del punto del documento da cui provengono. Il dettaglio è nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
        },
        {
          titolo: "Imposta la relazione sui criteri",
          testo: "L'indice segue la griglia di valutazione; per ogni criterio la bozza parte dai passaggi pertinenti del capitolato e dai dati della tua impresa.",
        },
        {
          titolo: "Costruisce tabelle e schemi",
          testo: "Tabelle per area omogenea, cronoprogrammi, organigramma di commessa, flussi del controllo qualità e quadri di indicatori: gli elementi che la commissione cerca e confronta.",
        },
        {
          titolo: "Compone il Word finale",
          testo: "Un documento impaginato e modificabile, che completi con i dati che solo la tua impresa conosce e verifichi prima della consegna. Le rielaborazioni sulla stessa gara sono comprese nell'abbonamento.",
        },
      ],
    },
    {
      tipo: "riquadro",
      natura: "funzionalita",
      titolo: "Limiti e condizioni",
      variante: "limiti",
      paragrafi: [
        "Le indicazioni normative di questa pagina hanno finalità informativa: per ogni gara fanno fede il disciplinare, il capitolato e la versione vigente delle norme richiamate. OMNIA AI non verifica il possesso dei requisiti né garantisce punteggi o aggiudicazioni.",
        "Ore, persone, prodotti e certificazioni indicati nella relazione devono corrispondere a ciò che l'impresa può effettivamente garantire: la verifica finale resta a chi firma l'offerta. Per un controllo esperto prima della consegna puoi richiedere la [revisione dei consulenti](/revisione-offerta-tecnica), servizio a pagamento.",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti sulle gare di pulizia",
      voci: [
        {
          domanda: "Nelle gare di pulizia si può aggiudicare al prezzo più basso?",
          risposta:
            "Per i servizi ad alta intensità di manodopera il Codice dei contratti (art. 108, comma 2) prevede l'offerta economicamente più vantaggiosa sulla base del miglior rapporto qualità/prezzo, e il comma 4 chiede alla stazione appaltante di fissare un tetto massimo al punteggio economico entro il limite del 30%. Per questo la qualità della parte tecnica è determinante.",
        },
        {
          domanda: "I criteri ambientali minimi sono obbligatori?",
          risposta:
            "Sì per le specifiche tecniche e le clausole contrattuali, che la stazione appaltante deve inserire nei documenti di gara (art. 57 del Codice). I criteri premianti, invece, incidono sul punteggio secondo quanto stabilito dal disciplinare. Per le pulizie il riferimento è il DM 29 gennaio 2021, n. 51 e successive modifiche.",
        },
        {
          domanda: "Che cosa si intende per controllo qualità secondo la UNI EN 13549?",
          risposta:
            "La UNI EN 13549:2003 contiene requisiti di base e raccomandazioni per i sistemi di misurazione della qualità dei servizi di pulizia. Quando il capitolato la richiama, la relazione deve spiegare come il controllo viene pianificato, eseguito, registrato e seguito da azioni correttive.",
        },
        {
          domanda: "OMNIA AI calcola il monte ore della gara?",
          risposta:
            "Il servizio del piano di lavoro ricava dai documenti aree, frequenze e superfici e propone un dimensionamento in Excel con formule attive, nelle condizioni indicate nella pagina dei piani. È una base da verificare con le rese e l'organizzazione reali della tua impresa.",
        },
        {
          domanda: "Come gestisce OMNIA AI la clausola sociale?",
          risposta:
            "Per questi servizi il Codice chiede di inserire negli atti clausole sociali come requisiti necessari dell'offerta (art. 57). Nel modello del Bando tipo ANAC l'aggiudicatario assorbe prioritariamente il personale dell'uscente, ferma restando l'armonizzazione con la propria organizzazione: come si applica nella singola gara lo dice il disciplinare. Se gli atti di gara riportano i dati del personale uscente, come prevede il bando tipo ANAC, caricali con gli altri documenti: la bozza della relazione ne terrà conto nella sezione sull'avvio e sull'inserimento del personale. Numeri, impegni e progetto di assorbimento li verifica e li completa l'impresa.",
        },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Hai un capitolato di pulizia sul tavolo?",
      testo: "Portalo in demo: ricostruiamo insieme aree omogenee, frequenze e griglia di valutazione, e vedi come diventano relazione in Word e, dove serve, [piano di lavoro](/piano-di-lavoro-pulizie).",
      azioni: ["demo", "piani"],
    },
  ],
};
