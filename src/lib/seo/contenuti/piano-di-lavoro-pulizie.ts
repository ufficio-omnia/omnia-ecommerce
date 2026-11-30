import type { ContenutoPagina } from "../registro-tipi";

// /piano-di-lavoro-pulizie — stessi contenuti dei testi pubblici approvati (src/lib/piano-lavoro-testi.ts: home, FAQ, «Come funziona»).
// La vendita è legata a un interruttore nel database non letto qui: la pagina resta in revisione finché l'azienda non la conferma.
// Nessun prezzo scritto: rimanda alla pagina dei piani, che lo legge dalla console.
export const contenuto: ContenutoPagina = {
  occhiello: "Servizi di pulizia",
  sottotitolo:
    "Per le gare di servizi di pulizia, dagli stessi documenti da cui nasce la relazione tecnica OMNIA AI costruisce un Excel con formule attive: monte ore, organico e attrezzature, il punto di partenza per dimensionare il servizio.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Il dimensionamento, prima della relazione",
      paragrafi: [
        "Nelle gare di pulizia la relazione tecnica e l'offerta economica poggiano sugli stessi numeri: superfici, frequenze, rese orarie, monte ore, organico. Se i numeri non tornano, non torna nulla: un monte ore sottostimato espone alla verifica di anomalia, uno sovrastimato rende l'offerta poco competitiva, e una relazione che descrive un'organizzazione diversa da quella calcolata è un segnale che le commissioni notano.",
        "Il piano di lavoro serve a tenere insieme questi numeri. OMNIA AI lo imposta dai documenti di gara, con le formule a vista, perché tu possa verificarlo e adattarlo alla tua organizzazione.",
      ],
    },
    {
      tipo: "elenco",
      titolo: "Cosa contiene l'Excel",
      voci: [
        "Monte ore per sede e per tipologia di ambiente",
        "Organico per livello contrattuale",
        "Quadratura con il monte ore dichiarato dal bando",
        "Macchinari e attrezzature, con prezzi standard di mercato da sostituire con quelli dei tuoi fornitori",
        "Formule attive: cambi un valore e tutti i fogli si aggiornano",
      ],
    },
    {
      tipo: "passi",
      titolo: "Come nasce",
      passi: [
        { titolo: "Legge superfici, frequenze e personale", testo: "Dai documenti ricava sedi, metrature per tipologia di ambiente, frequenze degli interventi, monte ore dichiarato e personale uscente. Per ogni dato indica la fonte; ciò che manca resta in evidenza, da compilare." },
        { titolo: "Calcola con formule attive", testo: "Le rese sono ipotesi di settore da validare. Monte ore per sede, organico per livello e quadratura con il monte ore del bando si calcolano nel foglio, non nel testo." },
        { titolo: "Dimensiona macchinari e attrezzature", testo: "Propone le dotazioni necessarie con prezzi standard di mercato, da sostituire con quelli dei tuoi fornitori." },
        { titolo: "Lo scarichi e lo fai tuo", testo: "Un file Excel modificabile, una generazione per gara (una seconda se i documenti indicano una proroga dei termini)." },
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Un dimensionamento di partenza, non un preventivo",
      variante: "limiti",
      paragrafi: [
        "Le rese orarie sono ipotesi da validare con la tua esperienza e con le caratteristiche delle sedi; i prezzi dei macchinari sono riferimenti di mercato. Il costo della manodopera e le scelte organizzative restano decisioni dell'azienda, da verificare anche alla luce delle regole del Codice dei contratti sul costo del lavoro e sulla congruità dell'offerta.",
        "Il piano di lavoro non tiene conto di gare, clienti o stazioni appaltanti diversi da quella che stai preparando: nel file c'è solo la tua gara.",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Insieme alla relazione tecnica",
      paragrafi: [
        "Il piano di lavoro e la relazione tecnica nascono dagli stessi documenti: è più semplice mantenere coerenti organizzazione descritta e numeri calcolati. Cosa valutano le commissioni nelle gare di pulizia è spiegato nella pagina del settore [Pulizie e sanificazione](/settori/pulizie-sanificazione); il flusso della relazione nella pagina [Offerta tecnica](/offerta-tecnica).",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sul piano di lavoro",
      voci: [
        { domanda: "È compreso nell'abbonamento?", risposta: "Con Professional ed Enterprise è compreso nelle gare del piano; con Starter, e per le gare acquistate con i crediti, si compra dentro la singola gara. Il prezzo è nella pagina dei piani." },
        { domanda: "Vale per tutte le gare?", risposta: "È pensato per le gare di servizi di pulizia, dove superfici e frequenze determinano il monte ore." },
        { domanda: "Posso modificare le rese orarie?", risposta: "Sì: le rese sono ipotesi nel foglio, con formule attive. Cambi un valore e monte ore e organico si ricalcolano." },
        { domanda: "Quante volte posso generarlo?", risposta: "Una generazione per gara; una seconda se i documenti indicano una proroga dei termini." },
      ],
    },
    {
      tipo: "cta",
      titolo: "Vedi piano di lavoro e relazione su una tua gara",
      testo: "Condizioni e prezzo sono nella pagina dei piani; in demo ti mostriamo il risultato su un bando di pulizia che ti interessa.",
      azioni: ["piani", "demo"],
    },
  ],
};
