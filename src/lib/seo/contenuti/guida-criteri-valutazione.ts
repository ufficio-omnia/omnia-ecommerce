import type { ContenutoPagina } from "../registro-tipi";

// /guide/criteri-valutazione-offerta-tecnica — come sono costruiti e come si attribuiscono i punteggi TECNICI (D/Q/T, coefficienti,
// sbarramento) e come si risponde a ciascun tipo. Fonti: art. 108 c. 4, 7, 8 D.Lgs. 36/2023 (Normattiva, 30/11/2026); Bando tipo ANAC
// n. 1/2023 agg. 148/2026, par. 16, 18.1, 18.2, 18.4. Il criterio di aggiudicazione è nella guida OEPV; i calcoli nella riparametrazione.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Criteri e punteggi",
  sottotitolo:
    "Come si legge la griglia di valutazione dell'offerta tecnica, che differenza c'è tra punteggi discrezionali, quantitativi e tabellari e come costruire la relazione per prendere i punti dove si trovano.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "I criteri di valutazione sono gli elementi su cui la commissione assegna i punti dell'offerta tecnica. Il disciplinare li elenca con il loro peso e spesso con sub-criteri; nel modello ANAC ogni sub-criterio è discrezionale (giudizio della commissione), quantitativo (formula) o tabellare (punti fissi se si offre ciò che è richiesto). La relazione va costruita su questa griglia, nello stesso ordine e con lo spazio proporzionato ai punti.",
      natura: "professionale",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Da dove vengono i criteri", ancora: "fonte" },
        { testo: "Tre tipi di punteggio", ancora: "tipi" },
        { testo: "Come la commissione attribuisce i coefficienti", ancora: "coefficienti" },
        { testo: "Soglia di sbarramento", ancora: "sbarramento" },
        { testo: "Dalla griglia all'indice della relazione", ancora: "metodo" },
        { testo: "Checklist", ancora: "checklist" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Da dove vengono i criteri",
      ancora: "fonte",
      natura: "normativa",
      paragrafi: [
        "Per l'art. 108 del Codice dei contratti, i documenti di gara indicano i singoli criteri di valutazione e la relativa ponderazione, anche con una forcella, e per ciascun criterio possono prevedere sub-criteri e sub-pesi o sub-punteggi (comma 7). I criteri devono essere oggettivi e connessi all'oggetto dell'appalto, e la stazione appaltante valorizza gli elementi qualitativi per garantire un confronto effettivo sui profili tecnici (comma 4).",
        "Il comma 7 prevede inoltre un maggior punteggio per le imprese con la certificazione della parità di genere; il Bando tipo ANAC ricorda anche di tener conto dei criteri premiali dei CAM quando per il servizio esiste un decreto. Quanti punti valgono e con quali modalità lo decide sempre il disciplinare della singola gara.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Tre tipi di punteggio (modello del Bando tipo ANAC, par. 18.1)",
      ancora: "tipi",
      natura: "professionale",
      intestazioni: ["Tipo", "Come si attribuisce", "Come si risponde nella relazione"],
      righe: [
        ["D – discrezionale", "La commissione esprime un giudizio e lo traduce in un coefficiente", "Descrizione concreta, verificabile e specifica del sito: chi, cosa, quando, come si controlla"],
        ["Q – quantitativo", "Un coefficiente calcolato con una formula su un valore offerto", "Un numero chiaro e sostenibile (per esempio ore, tempi, quantità), coerente con l'offerta economica"],
        ["T – tabellare", "Punti fissi attribuiti o non attribuiti in base a ciò che si offre", "Dichiarazione esplicita, nel punto previsto, con la prova richiesta (certificazione, impegno, dotazione)"],
      ],
    },
    {
      tipo: "prosa",
      titolo: "Come la commissione attribuisce i coefficienti",
      ancora: "coefficienti",
      natura: "professionale",
      paragrafi: [
        "Per i criteri discrezionali il modello ANAC (par. 18.2) prevede che ogni elemento riceva un coefficiente tra zero e uno, con il metodo indicato nel disciplinare: per esempio coefficienti attribuiti da ciascun commissario e poi mediati, oppure il confronto a coppie. Se si usa la scala da zero a uno, il disciplinare deve indicare i livelli di giudizio (per esempio «ottimo = 1; buono = 0,8; adeguato = 0,6»).",
        "Con il metodo aggregativo-compensatore (par. 18.4), il punteggio di ogni concorrente è la somma, criterio per criterio, del coefficiente moltiplicato per il punteggio massimo del criterio. In pratica ogni sub-criterio vale da solo: un capitolo eccellente non compensa un sub-criterio trascurato. L'art. 108, comma 8, chiede comunque metodologie che portino a un unico parametro numerico finale.",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Soglia di sbarramento",
      ancora: "sbarramento",
      natura: "professionale",
      paragrafi: [
        "Il disciplinare può prevedere, in modo facoltativo, una soglia minima di punteggio tecnico (complessiva o su alcuni criteri): chi non la raggiunge è escluso. Nel modello ANAC, quando è prevista anche la riparametrazione, il superamento della soglia si calcola prima della riparametrazione (par. 18.1).",
        "Se la soglia c'è, va letta con attenzione insieme alla griglia: una relazione equilibrata sui criteri che concorrono alla soglia vale più di un approfondimento isolato.",
      ],
    },
    {
      tipo: "flusso",
      titolo: "Dalla griglia all'indice della relazione",
      ancora: "metodo",
      natura: "professionale",
      fasi: [
        { titolo: "Trascrivi la griglia", testo: "Criteri, sub-criteri, punti, tipo D/Q/T, eventuale soglia" },
        { titolo: "Pesa lo spazio", testo: "Pagine o caratteri proporzionati ai punti, entro il limite del disciplinare" },
        { titolo: "Mappa le richieste", testo: "Per ogni sub-criterio, cosa chiede il disciplinare (par. 16 del modello ANAC) e cosa dice il capitolato" },
        { titolo: "Scrivi per evidenze", testo: "Dati, tabelle, responsabilità, indicatori: ciò che la commissione può verificare" },
        { titolo: "Controlla la coerenza", testo: "Numeri tecnici coerenti con l'offerta economica e con l'organizzazione reale" },
      ],
      didascalia: "Il metodo in cinque passaggi. È prassi professionale, non un obbligo di legge.",
    },
    {
      tipo: "tabella",
      titolo: "Esempio illustrativo di griglia",
      natura: "professionale",
      intro: "Griglia di fantasia per un servizio di pulizia, 80 punti tecnici.",
      intestazioni: ["Criterio", "Sub-criterio", "Tipo", "Punti"],
      righe: [
        ["1. Organizzazione del servizio", "1.1 Piano di lavoro per area e frequenze", "D", "18"],
        ["", "1.2 Gestione di assenze e sostituzioni", "D", "10"],
        ["2. Qualità", "2.1 Sistema di controllo con indicatori", "D", "14"],
        ["", "2.2 Tempi di intervento su chiamata", "Q", "8"],
        ["3. Sostenibilità", "3.1 Prodotti con etichetta ambientale oltre i minimi", "T", "6"],
        ["4. Personale", "4.1 Progetto di assorbimento e formazione", "D", "16"],
        ["", "4.2 Certificazione della parità di genere", "T", "8"],
      ],
      nota: "Nella relazione i capitoli seguono questa numerazione, e lo spazio di 1.1 è circa il doppio di 1.2.",
    },
    {
      tipo: "checklist",
      titolo: "Checklist prima di scrivere",
      ancora: "checklist",
      natura: "professionale",
      voci: [
        "Ho trascritto tutti i criteri e i sub-criteri con punti e tipo (D, Q, T)?",
        "So se c'è una soglia di sbarramento e su quali criteri si calcola?",
        "So se è prevista la riparametrazione e a che livello?",
        "Ho letto cosa il disciplinare chiede di descrivere per ogni sub-criterio?",
        "Ho verificato limite di pagine, formato e allegati ammessi?",
        "I valori dei criteri quantitativi sono sostenibili e coperti dall'offerta economica?",
        "Per ogni criterio tabellare ho la prova richiesta?",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Posso cambiare l'ordine dei criteri nella relazione?", risposta: "È sconsigliato: la commissione valuta criterio per criterio e cerca le risposte dove se le aspetta. Se il disciplinare impone un indice, va seguito." },
        { domanda: "Il punteggio tabellare si ottiene anche se l'impegno è scritto altrove?", risposta: "Dipende dal disciplinare. Per prudenza la dichiarazione va inserita nel punto previsto, con la prova richiesta." },
        { domanda: "La soglia di sbarramento è obbligatoria?", risposta: "No: nel modello ANAC è facoltativa. Se c'è, la fissa il disciplinare." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-oepv", testo: "Offerta economicamente più vantaggiosa" },
        { rif: "guida-riparametrazione", testo: "Riparametrazione dei punteggi" },
        { rif: "guida-offerta-tecnica", testo: "Come scrivere l'offerta tecnica" },
        { rif: "offerta-tecnica", testo: "La relazione tecnica in Word con OMNIA AI" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Dalla griglia all'indice, in automatico",
      testo: "OMNIA AI ricava criteri, sub-criteri e punteggi dal disciplinare e imposta l'indice della relazione sul loro peso. Provalo su una gara vera.",
      azioni: ["demo", "piani"],
    },
  ],
};
