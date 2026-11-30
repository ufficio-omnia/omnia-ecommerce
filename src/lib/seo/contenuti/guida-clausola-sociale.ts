import type { ContenutoPagina } from "../registro-tipi";

// /guide/clausola-sociale — clausola sociale e cambio d'appalto nei servizi. Fonti verificate: art. 57 c. 1 e art. 11 D.Lgs. 36/2023
// (Normattiva, 30/11/2026); Bando tipo ANAC n. 1/2023 agg. 148/2026, par. 2.1, 9 e 16; Consiglio di Stato, sez. V, n. 807/2024 e
// n. 8928/2025 (verificate in FASE 03 BIS). Distinzione costante: obbligo del Codice / testo della singola gara / prassi.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Personale",
  sottotitolo:
    "Che cosa prevede la clausola sociale nei cambi d'appalto di servizi, perché l'assorbimento del personale è prioritario ma non automatico e come raccontarlo bene nell'offerta tecnica.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "Negli appalti di servizi non intellettuali il Codice dei contratti obbliga la stazione appaltante a inserire clausole sociali, tra cui quelle sulla stabilità occupazionale del personale (art. 57). Nel modello ANAC l'impresa che subentra assorbe prioritariamente il personale dell'uscente, in modo armonizzabile con la propria organizzazione: è una priorità, non un obbligo di assumere tutti alle stesse condizioni. Le regole concrete sono quelle del disciplinare della singola gara.",
      natura: "normativa",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Che cosa dice il Codice", ancora: "codice" },
        { testo: "La clausola nel modello ANAC", ancora: "modello-anac" },
        { testo: "Prioritario, non automatico", ancora: "prioritario" },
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
        "Il Bando tipo ANAC n. 1/2023 (paragrafo 9) propone una clausola da inserire, tenuto conto della tipologia di intervento: ferma restando la necessaria armonizzazione con la propria organizzazione e con le esigenze del nuovo contratto, l'aggiudicatario garantisce la stabilità occupazionale assorbendo prioritariamente il personale già impiegato dall'uscente, con le tutele del contratto collettivo indicato. Se le condizioni di esecuzione sono cambiate, il personale da riassorbire si definisce con una verifica congiunta con appaltatore e sindacati.",
        "Lo stesso modello prevede che tra i documenti di gara ci sia l'elenco del personale da riassorbire (par. 2.1) con numero di addetti, qualifiche, livelli, anzianità e sede, e che il concorrente alleghi all'offerta tecnica un progetto di assorbimento sulle modalità concrete di applicazione della clausola, salvo che la stazione appaltante abbia scelto di collocarlo nella domanda di partecipazione (par. 16).",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Prioritario, non automatico",
      ancora: "prioritario",
      natura: "normativa",
      interpretazione: true,
      paragrafi: [
        "La giurisprudenza amministrativa legge la clausola come un obbligo di assorbimento prioritario compatibile con l'organizzazione dell'impresa subentrante, non come un obbligo di assumere tutto il personale alle stesse condizioni (tra le altre: Consiglio di Stato, sez. V, sentenze n. 807/2024 e n. 8928/2025). La formulazione esatta, e quindi la portata dell'obbligo nella singola gara, dipende dal testo del disciplinare.",
        "Per chi prepara l'offerta la conseguenza pratica è doppia: non si può ignorare la clausola (è un requisito dell'offerta), ma l'organizzazione proposta deve essere sostenibile, e le scelte su numero di addetti, ore e qualifiche vanno motivate.",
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
      interpretazione: true,
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Devo assumere tutto il personale dell'uscente?", risposta: "Secondo il modello ANAC e la giurisprudenza citata l'assorbimento è prioritario e da armonizzare con la tua organizzazione, non automatico e integrale. Fa fede il testo della clausola nella singola gara: in caso di dubbio conviene chiedere un chiarimento alla stazione appaltante." },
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
