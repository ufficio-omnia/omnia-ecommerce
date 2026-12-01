import type { ContenutoPagina } from "../registro-tipi";

// /guide/offerta-economicamente-piu-vantaggiosa — guida sul CRITERIO DI AGGIUDICAZIONE (quando si applica, come pesa tecnica ed
// economica). Il «come si valutano i criteri tecnici» sta in /guide/criteri-valutazione-offerta-tecnica; il calcolo della
// riparametrazione in /guide/riparametrazione-punteggi: nessuna sovrapposizione. Norme verificate su Normattiva il 30/11/2026 (art. 108
// D.Lgs. 36/2023, testo vigente) e sul Bando tipo ANAC n. 1/2023 agg. delibera 148/2026 (par. 18).
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Criteri e punteggi",
  sottotitolo:
    "Che cos'è l'offerta economicamente più vantaggiosa, quando la stazione appaltante deve usarla, quanto può pesare il prezzo e che cosa cambia per chi prepara l'offerta tecnica.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "L'offerta economicamente più vantaggiosa (OEPV) è il criterio con cui la stazione appaltante sceglie l'offerta migliore combinando qualità e prezzo. Per i servizi ad alta intensità di manodopera, come pulizie e vigilanza, il Codice dei contratti la rende obbligatoria nella forma del miglior rapporto qualità/prezzo e chiede di fissare un tetto al punteggio economico entro il 30%. La ripartizione effettiva la stabilisce il disciplinare della singola gara: per esempio, in una gara con 100 punti e il tetto economico fissato a 30, alla parte tecnica vanno almeno 70 punti.",
      natura: "normativa",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Che cosa dice il Codice", ancora: "codice" },
        { testo: "Quando è obbligatoria", ancora: "quando" },
        { testo: "Il tetto al punteggio economico", ancora: "tetto" },
        { testo: "Come si legge la tabella dei punteggi", ancora: "tabella" },
        { testo: "Cosa cambia per l'offerta tecnica", ancora: "offerta-tecnica" },
        { testo: "Errori frequenti", ancora: "errori" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Che cosa dice il Codice",
      ancora: "codice",
      natura: "normativa",
      paragrafi: [
        "L'articolo 108 del D.Lgs. 31 marzo 2023, n. 36 stabilisce che le stazioni appaltanti aggiudicano sulla base dell'offerta economicamente più vantaggiosa, individuata in due modi: sulla base del miglior rapporto qualità/prezzo, oppure sulla base dell'elemento prezzo o del costo, con un criterio di comparazione costo/efficacia come il costo del ciclo di vita (comma 1).",
        "Il comma 4 chiede che i documenti di gara fissino criteri pertinenti alla natura, all'oggetto e alle caratteristiche del contratto, e che l'offerta con il miglior rapporto qualità/prezzo sia valutata su criteri oggettivi, di impatto economico, sociale e ambientale, connessi all'oggetto dell'appalto. Il comma 7 aggiunge che i documenti di gara indicano i singoli criteri con la relativa ponderazione e possono prevedere sub-criteri e sub-punteggi.",
        "Il comma 5 consente anche un prezzo o costo fisso: in quel caso gli operatori competono solo sulla qualità. Il comma 3, invece, ammette il minor prezzo per servizi e forniture standardizzati o con condizioni definite dal mercato, ma esclude espressamente i servizi ad alta intensità di manodopera.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Quando l'OEPV con il miglior rapporto qualità/prezzo è obbligatoria",
      ancora: "quando",
      natura: "normativa",
      intro: "Casi dell'art. 108, comma 2, del D.Lgs. 36/2023 (testo vigente consultato il 30/11/2026). L'elenco è sintetizzato: fa fede il testo della norma.",
      intestazioni: ["Lettera", "Contratti"],
      righe: [
        ["a)", "Servizi sociali e di ristorazione ospedaliera, assistenziale e scolastica; servizi ad alta intensità di manodopera (definiti dall'allegato I.1)"],
        ["b)", "Servizi di ingegneria e architettura e altri servizi tecnici e intellettuali di importo pari o superiore a 140.000 euro"],
        ["c)", "Servizi e forniture pari o superiori a 140.000 euro con notevole contenuto tecnologico o carattere innovativo"],
        ["d)", "Dialogo competitivo e partenariato per l'innovazione"],
        ["e)", "Appalto integrato"],
        ["f)", "Lavori con notevole contenuto tecnologico o carattere innovativo"],
        ["f-bis)", "Servizi di trasporto per uscite didattiche e viaggi di istruzione delle scuole"],
      ],
    },
    {
      tipo: "prosa",
      titolo: "Il tetto al punteggio economico",
      ancora: "tetto",
      natura: "normativa",
      paragrafi: [
        "Per i contratti ad alta intensità di manodopera l'art. 108, comma 4, dispone che la stazione appaltante stabilisca un tetto massimo per il punteggio economico entro il limite del 30 per cento. Il Bando tipo ANAC n. 1/2023 riporta la stessa regola nella tabella dei punteggi (paragrafo 18).",
        "In pratica, su 100 punti l'offerta economica non può valere più di 30: la ripartizione esatta (per esempio 80/20 o 70/30) la sceglie la stazione appaltante e si legge nel disciplinare. Per i beni e servizi informatici impiegati in un contesto connesso agli interessi nazionali strategici il limite è più basso (10 per cento).",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Come si legge la tabella dei punteggi",
      ancora: "tabella",
      natura: "professionale",
      paragrafi: [
        "Il disciplinare costruito sul bando tipo ANAC riporta una tabella con il punteggio massimo dell'offerta tecnica e di quella economica (totale 100) e, subito dopo, la tabella dei criteri tecnici con i sub-criteri. Per ogni sub-criterio indica se il punteggio è discrezionale (D, attribuito dalla commissione), quantitativo (Q, attribuito con una formula) o tabellare (T, attribuito o no in base a ciò che si offre).",
        "Per l'offerta economica il disciplinare indica la formula (per esempio la bilineare o la quadratica descritte nel bando tipo) e se il punteggio si calcola sul ribasso medio o sulle singole voci. Come si attribuiscono i punti tecnici e come funziona la riparametrazione è spiegato nelle guide dedicate: [criteri di valutazione](/guide/criteri-valutazione-offerta-tecnica) e [riparametrazione](/guide/riparametrazione-punteggi).",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio illustrativo: lo stesso scarto, due esiti diversi",
      natura: "professionale",
      intro: "Dati di fantasia, con un tetto economico di 20 punti su 100. Le formule reali le stabilisce il disciplinare.",
      intestazioni: ["Concorrente", "Punteggio tecnico (su 80)", "Punteggio economico (su 20)", "Totale"],
      righe: [
        ["A – ribasso più alto, relazione generica", "52,0", "20,0", "72,0"],
        ["B – ribasso medio, relazione costruita sui criteri", "68,5", "14,0", "82,5"],
      ],
      nota: "Con un tetto economico basso, qualche punto tecnico in più vale più di un ribasso aggressivo: ecco perché nei servizi ad alta intensità di manodopera la relazione tecnica decide spesso la gara.",
    },
    {
      tipo: "prosa",
      titolo: "Cosa cambia per chi prepara l'offerta tecnica",
      ancora: "offerta-tecnica",
      natura: "professionale",
      paragrafi: [
        "Se il prezzo pesa al massimo 30 punti, la differenza la fanno i criteri tecnici. Il lavoro parte dalla tabella dei criteri: si stima il valore di ogni sub-criterio, si distribuisce lo spazio della relazione in proporzione al peso, si curano per primi i criteri tabellari (punti certi se si offre ciò che è richiesto) e quelli quantitativi (dove conta un numero dichiarato e sostenibile).",
        "Anche l'offerta economica deve restare coerente con quella tecnica: il comma 9 dell'art. 108 chiede di indicare, a pena di esclusione, i costi della manodopera e gli oneri aziendali per la sicurezza (salvo le eccezioni previste), e un monte ore promesso nella relazione deve trovare copertura nei costi. Il metodo completo è nella [guida all'offerta tecnica](/guide/offerta-tecnica-gara-appalto).",
      ],
    },
    {
      tipo: "elenco",
      titolo: "Errori frequenti",
      ancora: "errori",
      natura: "professionale",
      voci: [
        "Confondere il tetto massimo del punteggio economico (un limite fissato dalla stazione appaltante) con il peso effettivo, che si legge nel disciplinare.",
        "Puntare tutto sul ribasso in un appalto dove il prezzo vale 20 o 30 punti su 100.",
        "Ignorare i criteri tabellari: sono i punti più facili da ottenere e i più dolorosi da perdere.",
        "Promettere nella relazione impegni che l'offerta economica non copre.",
        "Dare per scontato il minor prezzo: per i servizi ad alta intensità di manodopera il Codice lo esclude.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sull'OEPV",
      natura: "normativa",
      voci: [
        { domanda: "L'OEPV è sempre obbligatoria nelle gare di servizi?", risposta: "No. È obbligatoria nei casi dell'art. 108, comma 2, tra cui i servizi ad alta intensità di manodopera. Negli altri casi la stazione appaltante sceglie il criterio, e il minor prezzo è ammesso solo per servizi e forniture standardizzati o con condizioni definite dal mercato (comma 3)." },
        { domanda: "Il punteggio economico può valere 40 punti in una gara di pulizie?", risposta: "Se il servizio è ad alta intensità di manodopera, no: l'art. 108, comma 4, impone un tetto entro il 30 per cento. La ripartizione esatta la fissa il disciplinare." },
        { domanda: "Che cosa sono i criteri D, Q e T?", risposta: "Sono le tre tipologie di punteggio del bando tipo ANAC: discrezionali (giudizio della commissione), quantitativi (formula) e tabellari (attribuiti o no in base a ciò che si offre). Le spieghiamo nella guida ai criteri di valutazione." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Strumenti e approfondimenti",
      voci: [
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi dell'offerta tecnica" },
        { rif: "guida-riparametrazione", testo: "Riparametrazione dei punteggi" },
        { rif: "analisi-documenti-gara", testo: "Ricavare criteri e punteggi dal disciplinare con OMNIA AI" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Hai un disciplinare da leggere?",
      testo: "In demo ricaviamo dal tuo disciplinare criteri, sub-criteri e punteggi e impostiamo l'indice della relazione sul loro peso.",
      azioni: ["demo"],
    },
  ],
};
