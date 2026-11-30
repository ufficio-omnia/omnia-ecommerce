import type { ContenutoPagina } from "../registro-tipi";

// /guide/disciplinare-di-gara — come è fatto e come si legge un disciplinare (struttura del modello ANAC). Fonte: Bando tipo ANAC
// n. 1/2023 agg. delibera 148/2026 (indice, par. 2.1, 2.2, 11, 15.1, 16, 18). Distinzione costante: il modello è uno schema; valgono le
// clausole della singola gara. Nessuna prescrizione presentata come obbligo generale.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Documenti di gara",
  sottotitolo:
    "Che cos'è il disciplinare di gara, come è organizzato nel modello ANAC e quali sezioni deve leggere per prime chi prepara l'offerta tecnica, senza perdere scadenze, cause di esclusione e vincoli formali.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "Il disciplinare è il documento che stabilisce le regole della singola gara: chi può partecipare, con quali requisiti, come si presenta l'offerta, con quali criteri si assegnano i punti e come si svolge la procedura. Molte stazioni appaltanti lo costruiscono sul Bando tipo ANAC, ma ciò che conta è il testo della gara: una regola valida in un disciplinare non vale automaticamente negli altri.",
      natura: "professionale",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Il disciplinare tra i documenti di gara", ancora: "documenti" },
        { testo: "Come è organizzato", ancora: "struttura" },
        { testo: "Cosa leggere per primo", ancora: "priorita" },
        { testo: "Chiarimenti e sopralluogo", ancora: "chiarimenti" },
        { testo: "Errori frequenti", ancora: "errori" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Il disciplinare tra i documenti di gara",
      ancora: "documenti",
      natura: "normativa",
      paragrafi: [
        "Nel modello ANAC la documentazione di gara comprende, tra l'altro, il bando, il disciplinare, il capitolato speciale, lo schema di contratto, il progetto del servizio, lo schema di domanda di partecipazione e il DGUE, oltre a eventuali allegati come il DUVRI, il modello di offerta economica e, se c'è la clausola sociale, l'elenco del personale da riassorbire (par. 2.1).",
        "Il bando annuncia la gara; il capitolato descrive il servizio da eseguire; il disciplinare spiega come partecipare e come si viene valutati. Per chi scrive l'offerta tecnica i tre documenti vanno letti insieme: i criteri stanno nel disciplinare, i contenuti da proporre nel capitolato.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Come è organizzato (modello del Bando tipo ANAC)",
      ancora: "struttura",
      natura: "professionale",
      intro: "Sezioni principali dello schema di disciplinare per le procedure aperte di servizi e forniture sopra soglia con OEPV. La numerazione della singola gara può essere diversa.",
      intestazioni: ["Paragrafi", "Contenuto", "Perché interessa all'offerta tecnica"],
      righe: [
        ["2", "Documentazione, chiarimenti, comunicazioni", "Elenco dei documenti da caricare e termini per i quesiti"],
        ["3", "Oggetto, importo, lotti, durata", "Perimetro del servizio da progettare"],
        ["4–8", "Soggetti ammessi, requisiti, avvalimento, subappalto", "Coerenza tra struttura proposta e requisiti dichiarati"],
        ["9", "Requisiti e condizioni di esecuzione (es. clausola sociale)", "Progetto di assorbimento e organizzazione del personale"],
        ["11", "Sopralluogo (facoltativo)", "Se obbligatorio, la mancata effettuazione rende l'offerta inammissibile"],
        ["13–15", "Presentazione dell'offerta, soccorso istruttorio, domanda", "Firma, formati, dichiarazioni (anche sull'uso dell'IA, par. 15.1)"],
        ["16", "Offerta tecnica", "Documenti richiesti, elementi da descrivere per ogni criterio, eventuali limiti di formato"],
        ["17–18", "Offerta economica, criteri e metodi di calcolo", "Griglia dei punti, formule, soglie, riparametrazione"],
        ["19–25", "Commissione, operazioni di gara, anomalia, aggiudicazione", "Tempi e verifiche dopo la consegna"],
      ],
    },
    {
      tipo: "flusso",
      titolo: "Cosa leggere per primo",
      ancora: "priorita",
      natura: "professionale",
      fasi: [
        { titolo: "Scadenze e modalità", testo: "Termine, piattaforma, firma, formati" },
        { titolo: "Cause di esclusione", testo: "Requisiti, sopralluogo, garanzie, contributo ANAC" },
        { titolo: "Offerta tecnica", testo: "Cosa descrivere per ogni criterio, limiti di pagine e formato" },
        { titolo: "Griglia dei punti", testo: "Criteri D/Q/T, soglie, riparametrazione" },
        { titolo: "Capitolato", testo: "Prestazioni, frequenze, penali, personale" },
      ],
      didascalia: "Ordine di lettura consigliato dall'esperienza: non sostituisce la lettura integrale.",
    },
    {
      tipo: "prosa",
      titolo: "Chiarimenti e sopralluogo",
      ancora: "chiarimenti",
      natura: "professionale",
      paragrafi: [
        "Nel modello ANAC i chiarimenti si chiedono per iscritto sulla piattaforma entro il termine fissato dal disciplinare, e le risposte sono pubblicate in forma anonima prima della scadenza (par. 2.2). Le risposte integrano gli atti: vanno lette tutte, anche quelle a quesiti di altri concorrenti.",
        "Il sopralluogo è facoltativo nel modello: quando il disciplinare lo rende obbligatorio, il mancato sopralluogo determina l'inammissibilità dell'offerta (par. 11). Va pianificato subito, non a ridosso della scadenza.",
      ],
    },
    {
      tipo: "elenco",
      titolo: "Errori frequenti",
      ancora: "errori",
      natura: "professionale",
      voci: [
        "Leggere solo il bando e il capitolato, saltando le regole del disciplinare sull'offerta tecnica.",
        "Trattare una prescrizione del disciplinare (un limite di pagine, un indice obbligatorio) come se valesse per tutte le gare, o viceversa.",
        "Ignorare le risposte ai chiarimenti pubblicate dopo il primo download degli atti.",
        "Scoprire il sopralluogo obbligatorio quando i termini sono scaduti.",
        "Non verificare dove vanno le dichiarazioni (domanda, DGUE, offerta tecnica) e duplicarle o dimenticarle.",
      ],
    },
    {
      tipo: "checklist",
      titolo: "Checklist del disciplinare",
      natura: "professionale",
      voci: [
        "Scadenza (data e ora) e piattaforma annotate",
        "Requisiti di partecipazione confrontati con quelli dell'impresa",
        "Sopralluogo: obbligatorio? prenotato?",
        "Contenuto richiesto dell'offerta tecnica per ogni criterio",
        "Limiti di pagine, caratteri, formato e allegati ammessi",
        "Criteri D/Q/T, soglia di sbarramento, riparametrazione",
        "Clausola sociale ed elenco del personale",
        "Dichiarazioni richieste nella domanda (compresa quella sull'uso dell'IA, se prevista)",
        "Chiarimenti pubblicati: tutti letti",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Il disciplinare prevale sul capitolato?", risposta: "Sono documenti con funzioni diverse: il disciplinare regola la procedura, il capitolato l'esecuzione. In caso di contrasto tra documenti conviene chiedere un chiarimento alla stazione appaltante prima della scadenza." },
        { domanda: "Le stazioni appaltanti devono usare il bando tipo ANAC?", risposta: "I bandi tipo sono modelli di riferimento; se e come una gara se ne discosta lo dice la stazione appaltante. Per chi partecipa vale il testo della singola gara." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-capitolato", testo: "Il capitolato speciale d'appalto" },
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" },
        { rif: "analisi-documenti-gara", testo: "Analisi dei documenti di gara con OMNIA AI" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Fai leggere il disciplinare due volte",
      testo: "OMNIA AI ricava dal disciplinare scadenze, criteri, punteggi e vincoli formali: tu li verifichi sull'originale in pochi minuti.",
      azioni: ["demo", "piani"],
    },
  ],
};
