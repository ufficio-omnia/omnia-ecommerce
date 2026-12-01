import type { ContenutoPagina } from "../registro-tipi";

// /guide/ufficio-gare — organizzazione, attività e strumenti dell'ufficio gare di un'impresa di servizi. Contenuto professionale (prassi),
// nessun dato di stipendio o di mercato. Unico riferimento normativo: il RUP della stazione appaltante (art. 15 D.Lgs. 36/2023,
// «responsabile unico del progetto», Normattiva 30/11/2026), per distinguere i ruoli.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Organizzazione",
  sottotitolo:
    "Che cosa fa l'ufficio gare di un'impresa di servizi, come si organizza il lavoro dalla ricerca del bando alla consegna dell'offerta e quali strumenti aiutano davvero.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "L'ufficio gare è la funzione che individua le gare, decide se partecipare, prepara documentazione amministrativa, offerta tecnica ed economica e le presenta sulla piattaforma entro la scadenza. In un'impresa di servizi lavora con la direzione, l'amministrazione e chi gestisce i cantieri, perché ciò che si promette in gara va poi eseguito.",
      natura: "professionale",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Le attività, in sequenza", ancora: "attivita" },
        { testo: "Ruoli e competenze", ancora: "ruoli" },
        { testo: "Decidere se partecipare", ancora: "decisione" },
        { testo: "Strumenti", ancora: "strumenti" },
        { testo: "Errori organizzativi frequenti", ancora: "errori" },
      ],
    },
    {
      tipo: "flusso",
      titolo: "Le attività, in sequenza",
      ancora: "attivita",
      natura: "professionale",
      fasi: [
        { titolo: "Ricerca", testo: "Bandi coerenti con settori, territori e requisiti" },
        { titolo: "Valutazione", testo: "Requisiti, rischi, margini: partecipare o no" },
        { titolo: "Analisi degli atti", testo: "Disciplinare, capitolato, chiarimenti, sopralluogo" },
        { titolo: "Amministrativa", testo: "Domanda, DGUE, garanzie, dichiarazioni" },
        { titolo: "Offerta tecnica", testo: "Relazione sui criteri, allegati" },
        { titolo: "Offerta economica", testo: "Costi della manodopera e della sicurezza, coerenza con la tecnica" },
        { titolo: "Presentazione", testo: "Firma digitale e caricamento sulla piattaforma" },
        { titolo: "Dopo la gara", testo: "Esiti, accesso agli atti, avvio del servizio" },
      ],
      didascalia: "Il ciclo di una gara visto dall'impresa. I tempi dipendono dalla procedura e dal termine di presentazione.",
    },
    {
      tipo: "tabella",
      titolo: "Ruoli e competenze",
      ancora: "ruoli",
      natura: "professionale",
      intro: "Nelle imprese piccole più ruoli coincidono nella stessa persona; conta che ogni attività abbia un responsabile.",
      intestazioni: ["Ruolo", "Attività", "Competenze"],
      righe: [
        ["Responsabile dell'ufficio gare", "Pianificazione, decisione di partecipare, controllo finale", "Codice dei contratti, gestione delle scadenze, sintesi"],
        ["Addetto alla documentazione amministrativa", "Domanda, DGUE, garanzie, requisiti", "Requisiti di partecipazione, piattaforme telematiche"],
        ["Redattore dell'offerta tecnica", "Relazione, tabelle, schemi, impaginazione", "Progettazione del servizio, scrittura, lettura dei criteri"],
        ["Referente tecnico od operativo", "Dati reali su personale, mezzi, procedure", "Conoscenza dei cantieri e dei costi"],
        ["Amministrazione", "Offerta economica, costi della manodopera", "Contratti collettivi, costo del lavoro"],
      ],
    },
    {
      tipo: "prosa",
      titolo: "Da non confondere con il RUP",
      natura: "normativa",
      paragrafi: [
        "Il RUP sta dall'altra parte: per l'art. 15 del D.Lgs. 36/2023 è il responsabile unico del progetto nominato dalla stazione appaltante per programmazione, progettazione, affidamento ed esecuzione di ogni procedura. L'ufficio gare dell'impresa è invece l'operatore economico che partecipa. I quesiti di chiarimento si rivolgono alla stazione appaltante con le modalità previste dal disciplinare.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Decidere se partecipare",
      ancora: "decisione",
      natura: "professionale",
      intestazioni: ["Domanda", "Se la risposta è no"],
      righe: [
        ["Abbiamo tutti i requisiti, anche con avvalimento o raggruppamento?", "Non partecipare o cercare un partner per tempo"],
        ["Il servizio è nel nostro settore e nel nostro territorio?", "Valutare il costo di avvio e i rischi di esecuzione"],
        ["Il prezzo a base d'asta copre costi della manodopera e margine?", "Stimare il rischio di anomalia e di perdita"],
        ["C'è tempo per un'offerta tecnica di qualità?", "Meglio una gara in meno che una relazione improvvisata"],
        ["Conosciamo l'ente o il gestore uscente?", "Prevedere un sopralluogo accurato e chiarimenti mirati"],
      ],
    },
    {
      tipo: "tabella",
      titolo: "Strumenti",
      ancora: "strumenti",
      natura: "professionale",
      intestazioni: ["Bisogno", "Strumento tipico"],
      righe: [
        ["Non perdere scadenze", "Calendario condiviso delle gare con responsabili e stati"],
        ["Ritrovare requisiti e criteri", "Matrice dei requisiti per gara, aggiornata con i chiarimenti"],
        ["Riutilizzare ciò che funziona", "Archivio ordinato di relazioni passate, certificazioni, CV, schede prodotto"],
        ["Scrivere più in fretta senza perdere qualità", "Software specializzati per l'offerta tecnica, con verifica umana"],
        ["Lavorare in più persone", "Accessi personali, non credenziali condivise"],
      ],
    },
    {
      tipo: "elenco",
      titolo: "Errori organizzativi frequenti",
      ancora: "errori",
      natura: "professionale",
      voci: [
        "Decidere di partecipare troppo tardi, lasciando all'offerta tecnica gli ultimi giorni.",
        "Scrivere la relazione senza il referente operativo: impegni non eseguibili, numeri sbagliati.",
        "Tenere requisiti e scadenze in fogli diversi non aggiornati dopo i chiarimenti.",
        "Riciclare relazioni di altre gare senza adattarle alla nuova griglia.",
        "Lasciare il caricamento sulla piattaforma all'ultima ora.",
      ],
    },
    {
      tipo: "faq",
      natura: "professionale",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Serve un ufficio gare interno o basta un consulente?", risposta: "Dipende dal numero di gare: con poche gare l'anno un consulente può bastare; con un flusso costante un presidio interno, anche piccolo, controlla meglio scadenze e qualità." },
        { domanda: "Quante gare può seguire una persona?", risposta: "Non esiste un numero valido per tutti: dipende da complessità delle gare, tempi e strumenti. Conviene misurare le ore per gara e pianificare su quelle." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "software-gare-appalto", testo: "Il software per l'ufficio gare" },
        { rif: "guida-disciplinare", testo: "Come leggere il disciplinare" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Un ufficio gare più veloce, senza perdere il controllo",
      testo: "OMNIA AI analizza i documenti, scrive la bozza della relazione e lascia a te la verifica. Il titolare può invitare fino a tre collaboratori.",
      azioni: ["demo", "piani"],
    },
  ],
};
