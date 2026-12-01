import type { ContenutoPagina } from "../registro-tipi";

// /guide/clausola-sociale — clausola sociale e cambio d'appalto nei servizi. Fonti verificate: art. 57 c. 1 e art. 11 D.Lgs. 36/2023
// (Normattiva, rilette il 30/11/2026); Bando tipo ANAC n. 1/2023 agg. 148/2026, par. 2.1, 9 e 16, riportato come MODELLO di disciplinare.
// FASE 07 (Q2): nessuna interpretazione giurisprudenziale e nessuna conclusione generale sull'obbligo di assumere tutto o parte del
// personale, sulle condizioni contrattuali o sulle deroghe. Distinzione costante: Codice / bando tipo / atti della singola gara / prassi.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Personale",
  sottotitolo:
    "Che cosa prevede l'articolo 57 del Codice sulle clausole sociali, che cosa riporta il modello di disciplinare ANAC e come preparare la parte dell'offerta tecnica dedicata al personale.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "L'articolo 57 del D.Lgs. 36/2023 prevede l'inserimento delle clausole sociali negli affidamenti rientranti nel relativo ambito di applicazione, anche al fine di promuovere la stabilità occupazionale del personale impiegato. Nella preparazione dell'offerta tecnica, l'impresa deve esaminare le prescrizioni della clausola sociale contenuta negli atti di gara, il contratto collettivo applicabile e le informazioni eventualmente disponibili sul personale uscente, sviluppando una proposta organizzativa coerente con gli obblighi applicabili.",
      natura: "normativa",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Che cosa dice il Codice", ancora: "codice" },
        { testo: "La clausola nel modello ANAC", ancora: "modello-anac" },
        { testo: "Che cosa verificare nella singola gara", ancora: "singola-gara" },
        { testo: "Il progetto di assorbimento nell'offerta tecnica", ancora: "progetto" },
        { testo: "Checklist", ancora: "checklist" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Che cosa dice il Codice",
      ancora: "codice",
      natura: "normativa",
      paragrafi: [
        "L'art. 57, comma 1, del D.Lgs. 36/2023 stabilisce che, per gli appalti di lavori e servizi diversi da quelli di natura intellettuale e per le concessioni, le stazioni appaltanti inseriscono nei bandi, negli avvisi e negli inviti specifiche clausole sociali, richieste come requisiti necessari dell'offerta. Tra le finalità: la stabilità occupazionale del personale impiegato, le pari opportunità e l'inclusione lavorativa, l'applicazione dei contratti collettivi di settore in conformità all'art. 11.",
        "L'art. 11 chiede alla stazione appaltante di indicare negli atti di gara il contratto collettivo applicabile; l'operatore può applicarne uno diverso purché garantisca le stesse tutele, con una dichiarazione di equivalenza che viene verificata (commi 2-4).",
      ],
    },
    {
      tipo: "prosa",
      titolo: "La clausola nel modello ANAC",
      ancora: "modello-anac",
      natura: "normativa",
      paragrafi: [
        "Il Bando tipo ANAC n. 1/2023 è il modello di disciplinare per le procedure aperte di servizi e forniture sopra soglia aggiudicate con l'offerta economicamente più vantaggiosa: non è una regola applicabile indistintamente a ogni affidamento, e la clausola che vale è quella scritta negli atti della singola gara.",
        "Nel paragrafo 9 il modello propone una clausola da inserire, tenuto conto della tipologia di intervento: ferma restando la necessaria armonizzazione con la propria organizzazione e con le esigenze del nuovo contratto, l'aggiudicatario garantisce la stabilità occupazionale assorbendo prioritariamente il personale già impiegato dall'uscente, con le tutele del contratto collettivo indicato. Se le condizioni di esecuzione sono cambiate, il personale da riassorbire si definisce con una verifica congiunta con appaltatore e sindacati.",
        "Lo stesso modello prevede che tra i documenti di gara ci sia l'elenco del personale da riassorbire (par. 2.1) con numero di addetti, qualifiche, livelli, anzianità e sede, e che il concorrente alleghi all'offerta tecnica un progetto di assorbimento sulle modalità concrete di applicazione della clausola, salvo che la stazione appaltante abbia scelto di collocarlo nella domanda di partecipazione (par. 16).",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Che cosa verificare nella singola gara",
      ancora: "singola-gara",
      natura: "normativa",
      paragrafi: [
        "Che cosa richiede la clausola in una gara lo stabilisce il testo inserito negli atti: le prescrizioni sul personale, il contratto collettivo indicato, le informazioni sul personale uscente messe a disposizione, l'eventuale progetto da presentare e dove collocarlo. Questa guida non trae conclusioni generali sull'obbligo di assumere tutto o parte del personale, sulle condizioni contrattuali o sulle deroghe: in caso di dubbio si può chiedere un chiarimento alla stazione appaltante e il parere di un professionista.",
      ],
    },
    {
      tipo: "prosa",
      titolo: "La conseguenza per l'offerta",
      natura: "professionale",
      paragrafi: [
        "L'articolo 57 configura le clausole sociali come requisiti necessari dell'offerta: non vanno ignorate. La proposta organizzativa deve essere coerente con gli obblighi applicabili nella gara e sostenibile, e le scelte su numero di addetti, ore e qualifiche vanno motivate.",
      ],
    },
    {
      tipo: "flusso",
      titolo: "Dal cambio d'appalto alla presa in carico",
      ancora: "progetto",
      natura: "professionale",
      fasi: [
        { titolo: "Leggi l'elenco del personale", testo: "Addetti, qualifiche, livelli, ore settimanali, sedi" },
        { titolo: "Confronta con il fabbisogno", testo: "Monte ore e turni del nuovo servizio" },
        { titolo: "Definisci l'assorbimento", testo: "Chi, con quale contratto e quali ore; eventuali differenze motivate" },
        { titolo: "Pianifica formazione e affiancamento", testo: "Procedure del nuovo contratto, sicurezza, sistemi" },
        { titolo: "Racconta il percorso nella relazione", testo: "Cronoprogramma, responsabili, garanzie di continuità" },
      ],
      didascalia: "Prassi professionale per il progetto di assorbimento. Gli obblighi effettivi sono quelli della singola gara.",
    },
    {
      tipo: "tabella",
      titolo: "Cosa scrivere nel progetto di assorbimento",
      natura: "professionale",
      intestazioni: ["Elemento", "Cosa si aspetta la commissione", "Errore da evitare"],
      righe: [
        ["Personale coinvolto", "Riferimento puntuale all'elenco allegato agli atti", "Numeri diversi da quelli dell'elenco senza spiegazione"],
        ["Contratto e tutele", "CCNL indicato negli atti o equivalenza delle tutele dichiarata", "Silenzio sul contratto applicato"],
        ["Organizzazione", "Come il personale entra nei nuovi turni e nelle nuove procedure", "Formule di stile («il personale sarà valorizzato»)"],
        ["Formazione", "Contenuti, durata, tempi di affiancamento", "Solo i corsi obbligatori per legge"],
        ["Continuità del servizio", "Piano dei primi giorni, referenti, gestione delle criticità", "Nessun cronoprogramma dell'avvio"],
      ],
    },
    {
      tipo: "checklist",
      titolo: "Checklist della clausola sociale",
      ancora: "checklist",
      natura: "professionale",
      voci: [
        "Ho trovato la clausola nel disciplinare e ne ho letto il testo esatto?",
        "Ho l'elenco del personale uscente e l'ho confrontato con il mio fabbisogno?",
        "So dove va il progetto di assorbimento: offerta tecnica o domanda di partecipazione?",
        "Il contratto collettivo che applico è quello indicato negli atti o ho preparato l'equivalenza delle tutele?",
        "Ore e addetti del progetto sono coerenti con l'offerta economica e con i costi della manodopera?",
        "Ho evitato dati personali dei lavoratori nella relazione (bastano qualifiche e numeri)?",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Devo assumere tutto il personale dell'uscente?", risposta: "Dipende dal testo della clausola sociale inserita negli atti della singola gara, dal contratto collettivo applicabile e dalle informazioni fornite sul personale uscente. Il modello di disciplinare ANAC prevede che l'aggiudicatario assorba prioritariamente il personale già impiegato, ferma restando l'armonizzazione con la propria organizzazione e con le esigenze del nuovo contratto; è un modello, non una regola valida per ogni affidamento. In caso di dubbio conviene chiedere un chiarimento alla stazione appaltante." },
        { domanda: "La clausola sociale vale anche per i servizi intellettuali?", risposta: "L'art. 57, comma 1, riguarda lavori e servizi diversi da quelli di natura intellettuale e le concessioni." },
        { domanda: "Posso applicare un contratto collettivo diverso da quello indicato?", risposta: "Sì, se garantisce le stesse tutele: l'art. 11 prevede una dichiarazione di equivalenza, che la stazione appaltante verifica." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "settore-pulizie-sanificazione", testo: "Gare di pulizia e sanificazione" },
        { rif: "settore-ausiliariato", testo: "Gare di ausiliariato" },
        { rif: "guida-offerta-tecnica", testo: "Come scrivere l'offerta tecnica" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Il progetto di assorbimento, senza ripartire da zero",
      testo: "Carica l'elenco del personale uscente con gli altri documenti: OMNIA AI ne tiene conto nella sezione sull'avvio del servizio.",
      azioni: ["demo"],
    },
  ],
};
