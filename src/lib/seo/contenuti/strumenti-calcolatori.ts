import type { Blocco, ContenutoPagina } from "../registro-tipi";

// OMNIA AI Free Tools (FASE 07): sette calcolatori gratuiti. Ogni pagina segue lo stesso standard: strumento, che cosa calcola, come si
// usa, formula, esempio, limiti, domande frequenti, strumenti e guide collegati, chiamata all'azione non invasiva.
// Regole dei testi: nessuna regola di gara, fiscale o procedurale decisa dallo strumento; nessuna promessa di funzioni non attive; esempi
// numerici dichiarati illustrativi; nessun riferimento normativo nei blocchi di descrizione dello strumento.

const CHIUSURA: Blocco = {
  tipo: "cta",
  titolo: "Porta il tuo ufficio gare a un livello superiore",
  testo: "Scopri OMNIA AI, la piattaforma specialistica per l'analisi dei documenti di gara e la preparazione delle offerte tecniche.",
  azioni: ["scopri", "demo"],
};

const PRIVACY: Blocco = {
  tipo: "riquadro",
  titolo: "I tuoi valori restano tuoi",
  variante: "nota",
  natura: "funzionalita",
  paragrafi: ["Il calcolo avviene nel browser. I numeri che inserisci non vengono inviati, salvati o usati per statistiche, e non serve registrarsi."],
};

export const calcoloRibasso: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Calcola l'importo del ribasso e l'importo risultante da una percentuale, oppure la percentuale di ribasso confrontando due importi. Formule visibili, nessuna registrazione.",
  blocchi: [
    { tipo: "strumento", strumento: "calcolo-ribasso" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Dato un importo e una percentuale di ribasso, restituisce l'importo del ribasso e quello che resta. Al contrario, dati un importo iniziale e uno finale, restituisce la percentuale di ribasso. È aritmetica: lo strumento non sa quali voci della base di gara si possono ribassare.",
    },
    {
      tipo: "prosa",
      titolo: "Le formule",
      ancora: "formule",
      natura: "professionale",
      paragrafi: [
        "Importo del ribasso = importo iniziale × percentuale ÷ 100. Importo risultante = importo iniziale − importo del ribasso.",
        "Percentuale di ribasso = (importo iniziale − importo finale) ÷ importo iniziale × 100. Gli importi sono mostrati arrotondati al centesimo, la percentuale fino a tre decimali.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio pratico",
      intro: "Valori illustrativi, non riferiti a una gara reale.",
      natura: "professionale",
      intestazioni: ["Dato", "Valore"],
      righe: [
        ["Importo iniziale", "200.000,00 €"],
        ["Ribasso", "8,5 %"],
        ["Importo del ribasso", "17.000,00 €"],
        ["Importo risultante", "183.000,00 €"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: [
        "Lo strumento non determina quali componenti della base di gara siano soggette a ribasso: costi della manodopera, oneri della sicurezza e altre voci vanno trattati come indicano gli atti della singola gara.",
        "Non valuta la congruità dell'offerta e non simula il punteggio economico.",
      ],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "Posso inserire importi con i punti delle migliaia?", risposta: "Sì: «1.250.000,50» e «1250000,50» sono letti allo stesso modo. La virgola separa i decimali." },
        { domanda: "Che cosa succede se l'importo finale supera quello iniziale?", risposta: "Lo strumento lo segnala: il risultato è una percentuale negativa, cioè un aumento e non un ribasso." },
        { domanda: "Il risultato vale come offerta economica?", risposta: "No. È un calcolo di supporto: l'offerta economica si compila secondo il modello e le regole della gara." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-oepv", testo: "Come funziona l'offerta economicamente più vantaggiosa" },
        { rif: "strumento-calcolo-punteggio-gara", testo: "Calcolo del punteggio di gara (esempio lineare)" },
      ],
    },
    CHIUSURA,
  ],
};

export const calcoloPunteggioGara: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Un esempio di calcolo del punteggio tecnico, economico e complessivo con attribuzione lineare: inserisci i punteggi massimi e i coefficienti, il risultato è immediato.",
  blocchi: [
    { tipo: "strumento", strumento: "calcolo-punteggio-gara" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Moltiplica ogni coefficiente, da 0 a 1, per il punteggio massimo corrispondente e somma i risultati. Il coefficiente economico si può inserire a mano o ricavare, come esempio, dal rapporto tra il ribasso dell'offerta e il ribasso più alto. È un esempio matematico: il metodo che conta è quello del disciplinare.",
    },
    {
      tipo: "prosa",
      titolo: "La formula",
      ancora: "formula",
      natura: "professionale",
      paragrafi: [
        "Punteggio tecnico = coefficiente tecnico × punteggio tecnico massimo. Punteggio economico = coefficiente economico × punteggio economico massimo. Punteggio complessivo = somma dei due.",
        "Esempio di coefficiente economico lineare: ribasso dell'offerta ÷ ribasso più alto tra le offerte. I disciplinari possono prevedere formule diverse (per esempio non lineari, con soglie o con interpolazioni particolari): in quel caso il risultato di questo strumento non è applicabile.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio pratico",
      intro: "Valori illustrativi, non riferiti a una gara reale.",
      natura: "professionale",
      intestazioni: ["Dato", "Valore"],
      righe: [
        ["Punteggi massimi", "tecnico 70, economico 30"],
        ["Coefficiente tecnico", "0,80 → 56 punti"],
        ["Ribassi: offerta e più alto", "12 e 15 → coefficiente 0,80 → 24 punti"],
        ["Punteggio complessivo", "80 su 100"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: [
        "Il risultato non rappresenta necessariamente il metodo previsto dal disciplinare: criteri, sub-criteri, formule, soglie di sbarramento e riparametrazioni sono quelli degli atti della singola gara.",
        "Lo strumento non legge documenti, non estrae criteri e non confronta le offerte dei concorrenti.",
      ],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "Da dove prendo i coefficienti?", risposta: "Il coefficiente tecnico deriva dalla valutazione della commissione secondo il metodo del disciplinare; qui lo inserisci tu per fare un'ipotesi. Lo stesso vale per quello economico." },
        { domanda: "Perché lo strumento mi avvisa se i massimi non sommano 100?", risposta: "Molte gare ripartiscono 100 punti, ma non tutte: l'avviso serve solo a ricontrollare i valori, il calcolo procede comunque." },
        { domanda: "Posso simulare più offerte insieme?", risposta: "No: lo strumento calcola un'offerta alla volta. Per riportare più punteggi allo stesso massimo c'è il calcolatore di riparametrazione." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione dell'offerta tecnica" },
        { rif: "guida-oepv", testo: "Offerta economicamente più vantaggiosa" },
        { rif: "strumento-calcolo-riparametrazione", testo: "Calcolo della riparametrazione" },
      ],
    },
    CHIUSURA,
  ],
};

export const calcoloScadenze: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Aggiungi o togli giorni a una data e conta i giorni tra due date, di calendario o dal lunedì al venerdì. È un calcolo di calendario: non certifica la scadenza legale di una gara.",
  blocchi: [
    { tipo: "strumento", strumento: "calcolo-scadenze" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Sposta una data in avanti o indietro di un numero di giorni, oppure conta i giorni tra due date. Puoi scegliere giorni di calendario o dal lunedì al venerdì e decidere se contare il giorno di partenza. Non tiene conto di festività, sospensioni o proroghe.",
    },
    {
      tipo: "passi",
      titolo: "Come si conta",
      ancora: "conteggio",
      natura: "professionale",
      passi: [
        { titolo: "Giorni di calendario", testo: "Contano tutti i giorni, festivi compresi. Senza la casella «conta il giorno di partenza», 10 giorni dal 1° marzo portano all'11 marzo; con la casella, al 10 marzo." },
        { titolo: "Dal lunedì al venerdì", testo: "Sabato e domenica si saltano. Le festività nazionali e locali non sono escluse: se servono, vanno tolte a mano." },
        { titolo: "Giorni tra due date", testo: "Di norma si esclude la data iniziale e si include quella finale; con la casella si contano entrambe." },
        { titolo: "Date e fusi orari", testo: "Le date sono giorni del calendario, senza orario: cambi di mese, di anno, anni bisestili e ora legale non spostano il risultato." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempi pratici",
      intro: "Esempi illustrativi di calcolo di calendario.",
      natura: "professionale",
      intestazioni: ["Calcolo", "Risultato"],
      righe: [
        ["15/01/2027 + 35 giorni di calendario", "venerdì 19 febbraio 2027"],
        ["28/02/2028 + 1 giorno (anno bisestile)", "martedì 29 febbraio 2028"],
        ["Venerdì 31/12/2027 + 1 giorno dal lunedì al venerdì", "lunedì 3 gennaio 2028"],
        ["Giorni tra 01/03/2027 e 31/03/2027", "30 (31 contando entrambe le date)"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: [
        "Lo strumento non determina termini legali e non applica festività, proroghe, sospensioni o regole procedurali. Il termine di una gara è quello indicato negli atti, con data e ora.",
        "Se la data risultante cade di sabato o domenica lo strumento lo segnala, ma non sposta la data: come si tratta un termine in un giorno non lavorativo lo dicono gli atti di gara.",
      ],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "Posso usarlo per calcolare la scadenza di presentazione delle offerte?", risposta: "Solo come verifica di calendario. La scadenza valida è quella scritta nel bando o nel disciplinare, con il suo orario, ed eventualmente modificata dalla stazione appaltante." },
        { domanda: "Le festività sono escluse nei giorni dal lunedì al venerdì?", risposta: "No: lo strumento esclude solo sabato e domenica. Festività nazionali, patronali o chiusure vanno considerate a parte." },
        { domanda: "Che cosa significa «conta il giorno di partenza»?", risposta: "Con la casella attiva la data di partenza è il giorno 1 del conteggio; senza, il conteggio comincia dal giorno successivo (o precedente, se togli giorni)." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-disciplinare", testo: "Come leggere il disciplinare di gara" },
        { rif: "glossario-chiarimenti", testo: "Chiarimenti: che cosa sono (glossario)" },
      ],
    },
    CHIUSURA,
  ],
};

export const calcoloRiparametrazione: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Riporta più punteggi a un massimo di riferimento con la formula proporzionale semplice: l'offerta migliore riceve il massimo, le altre in proporzione. Formula e tabella dei risultati visibili.",
  blocchi: [
    { tipo: "strumento", strumento: "calcolo-riparametrazione" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Divide ogni punteggio per il punteggio più alto inserito e lo moltiplica per il massimo di riferimento. Se tutti i punteggi sono zero la formula non si applica e lo strumento lo dice. Se e come riparametrare dipende dagli atti di gara.",
    },
    {
      tipo: "prosa",
      titolo: "La formula",
      ancora: "formula",
      natura: "professionale",
      paragrafi: [
        "Punteggio riparametrato = punteggio dell'offerta ÷ punteggio più alto × massimo di riferimento.",
        "È la forma proporzionale più semplice. Un disciplinare può prevedere riparametrazioni diverse: per singolo criterio o sub-criterio, sul punteggio tecnico complessivo, in due passaggi, oppure nessuna riparametrazione. Lo strumento applica solo la formula mostrata.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio pratico",
      intro: "Valori illustrativi, con massimo di riferimento 70.",
      natura: "professionale",
      intestazioni: ["Offerta", "Punteggio", "Riparametrato"],
      righe: [
        ["1", "56", "70"],
        ["2", "49", "61,25"],
        ["3", "42", "52,5"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: [
        "La formula non è universalmente applicabile alle gare: l'eventuale riparametrazione e il metodo sono stabiliti dagli atti della singola procedura.",
        "Lo strumento non gestisce simulazioni su più criteri, non legge le formule dai documenti e non elabora strategie di punteggio.",
      ],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "Che cosa succede se tutti i punteggi sono zero?", risposta: "La divisione per zero non è possibile: lo strumento lascia i punteggi a zero e lo segnala." },
        { domanda: "Quanti punteggi posso inserire?", risposta: "Da due a trenta. Le righe vuote sono ignorate." },
        { domanda: "Che cosa fa la soglia di sbarramento?", risposta: "Esclude le offerte tecniche sotto un punteggio minimo, se il disciplinare la prevede; lo strumento non la applica. Se ne parla nella voce del glossario dedicata." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-riparametrazione", testo: "Riparametrazione dei punteggi: la guida" },
        { rif: "glossario-soglia-di-sbarramento", testo: "Soglia di sbarramento (glossario)" },
        { rif: "strumento-calcolo-punteggio-gara", testo: "Calcolo del punteggio di gara" },
      ],
    },
    CHIUSURA,
  ],
};

export const calcoloIva: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Calcola IVA e totale partendo dall'imponibile, oppure scorpora l'IVA da un importo lordo. L'aliquota la inserisci tu: lo strumento non la sceglie e non fornisce consulenza fiscale.",
  blocchi: [
    { tipo: "strumento", strumento: "calcolo-iva" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Con l'imponibile e un'aliquota restituisce l'imposta e il totale. Con un importo IVA compresa e un'aliquota restituisce imponibile e imposta (scorporo). Gli importi sono arrotondati al centesimo.",
    },
    {
      tipo: "prosa",
      titolo: "Le formule",
      ancora: "formule",
      natura: "professionale",
      paragrafi: [
        "IVA = imponibile × aliquota ÷ 100, arrotondata al centesimo. Totale = imponibile + IVA.",
        "Scorporo: imponibile = importo lordo ÷ (1 + aliquota ÷ 100), arrotondato al centesimo; IVA = importo lordo − imponibile. Per effetto degli arrotondamenti, aggiungere e poi scorporare l'IVA può dare una differenza di un centesimo.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio pratico",
      intro: "Valori illustrativi; l'aliquota dell'esempio non indica quella applicabile a una prestazione.",
      natura: "professionale",
      intestazioni: ["Calcolo", "Imponibile", "IVA", "Totale"],
      righe: [
        ["Aggiunta, aliquota 10", "1.000,00 €", "100,00 €", "1.100,00 €"],
        ["Scorporo, aliquota 10", "1.000,00 €", "100,00 €", "1.100,00 €"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: [
        "Lo strumento non determina l'aliquota applicabile a una specifica prestazione, non valuta esenzioni, regimi speciali o meccanismi come lo split payment, e non fornisce consulenza fiscale. Per questi aspetti rivolgiti al tuo consulente.",
      ],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "Perché non ci sono aliquote già impostate?", risposta: "Perché l'aliquota dipende dalla prestazione e dal regime fiscale: proporne una potrebbe far sembrare corretta una scelta che lo strumento non può verificare." },
        { domanda: "Posso inserire un'aliquota con decimali?", risposta: "Sì, per esempio per verifiche su aliquote medie: scrivi i decimali con la virgola." },
        { domanda: "Gli importi sono salvati?", risposta: "No: il calcolo avviene nel browser e nessun valore viene inviato o conservato." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "strumento-calcolo-ribasso", testo: "Calcolo del ribasso percentuale" },
        { rif: "strumento-calcolo-incidenza-percentuale", testo: "Calcolo dell'incidenza percentuale" },
      ],
    },
    CHIUSURA,
  ],
};

export const conversioneOreMinuti: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Converti ore decimali in ore e minuti e viceversa, o minuti in ore, con l'arrotondamento dichiarato. Utile quando un foglio di calcolo mostra 7,75 ore e serve leggere 7 ore e 45 minuti.",
  blocchi: [
    { tipo: "strumento", strumento: "conversione-ore-minuti" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Trasforma la parte decimale di un'ora in minuti (0,5 ore sono 30 minuti, non 50), le ore e i minuti in ore decimali e i minuti in ore. I minuti sono arrotondati all'unità e lo strumento avvisa quando c'è un arrotondamento.",
    },
    {
      tipo: "prosa",
      titolo: "Le formule",
      ancora: "formule",
      natura: "professionale",
      paragrafi: [
        "Da decimali a ore e minuti: minuti = parte decimale × 60, arrotondati al minuto; se l'arrotondamento arriva a 60 minuti si passa all'ora successiva.",
        "Da ore e minuti a decimali: ore decimali = ore + minuti ÷ 60. Alcuni valori hanno decimali infiniti (20 minuti = 0,333… ore): il risultato principale è arrotondato a due decimali e viene mostrato anche un valore più preciso.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Tabella di conversione",
      intro: "Valori illustrativi di uso frequente.",
      natura: "professionale",
      intestazioni: ["Minuti", "Ore decimali"],
      righe: [
        ["15", "0,25"],
        ["20", "0,33 (0,3333…)"],
        ["30", "0,50"],
        ["45", "0,75"],
        ["50", "0,83 (0,8333…)"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: ["È un convertitore di unità: non calcola monte ore, produttività, turni, organici o costi del personale."],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "Perché 1,5 ore non sono 1 ora e 50 minuti?", risposta: "Perché la parte decimale è una frazione di ora: 0,5 × 60 = 30 minuti. Quindi 1,5 ore sono 1 ora e 30 minuti." },
        { domanda: "Posso inserire più di 59 minuti?", risposta: "Sì: nella conversione da ore e minuti i minuti in eccesso sono sommati alle ore, e lo strumento lo segnala." },
        { domanda: "Quanti decimali usa?", risposta: "Due nel risultato principale, arrotondati; quattro nel valore più preciso." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "strumento-calcolo-scadenze", testo: "Calcolo di giorni e date" },
        { rif: "strumento-calcolo-incidenza-percentuale", testo: "Calcolo dell'incidenza percentuale" },
      ],
    },
    CHIUSURA,
  ],
};

export const calcoloIncidenza: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo: "Calcola quanto pesa una parte sul totale, in percentuale, oppure quale parte corrisponde a una percentuale del totale. Divisione per zero e arrotondamenti gestiti.",
  blocchi: [
    { tipo: "strumento", strumento: "calcolo-incidenza-percentuale" },
    {
      tipo: "risposta",
      titolo: "Che cosa calcola",
      natura: "funzionalita",
      testo: "Divide il valore parziale per il valore complessivo e moltiplica per cento. Al contrario, moltiplica il totale per la percentuale e divide per cento. Funziona con qualunque unità, purché parte e totale siano nella stessa.",
    },
    {
      tipo: "prosa",
      titolo: "Le formule",
      ancora: "formule",
      natura: "professionale",
      paragrafi: [
        "Incidenza percentuale = valore parziale ÷ valore complessivo × 100, arrotondata a due decimali nel risultato.",
        "Calcolo inverso: valore parziale = valore complessivo × percentuale ÷ 100. Con un totale pari a zero l'incidenza non si può calcolare e lo strumento lo segnala.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio pratico",
      intro: "Valori illustrativi.",
      natura: "professionale",
      intestazioni: ["Parte", "Totale", "Incidenza"],
      righe: [
        ["35.000", "100.000", "35 %"],
        ["1.250", "8.000", "15,63 %"],
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: ["Lo strumento fa una proporzione: non è un'analisi economica della gara e non valuta la composizione o la congruità di un'offerta."],
    },
    PRIVACY,
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      natura: "professionale",
      voci: [
        { domanda: "La parte può essere maggiore del totale?", risposta: "Sì: l'incidenza supera cento e lo strumento lo segnala, perché spesso indica un errore di inserimento." },
        { domanda: "Come sono arrotondati i risultati?", risposta: "A due decimali, con l'arrotondamento commerciale (da 5 in su si arrotonda per eccesso). La formula mostra anche il valore con quattro decimali." },
        { domanda: "Posso usare unità diverse dagli euro?", risposta: "Sì: ore, metri quadri, persone. L'importante è che parte e totale siano nella stessa unità." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "strumento-calcolo-ribasso", testo: "Calcolo del ribasso percentuale" },
        { rif: "strumento-calcolo-iva", testo: "Calcolo e scorporo dell'IVA" },
      ],
    },
    CHIUSURA,
  ],
};
