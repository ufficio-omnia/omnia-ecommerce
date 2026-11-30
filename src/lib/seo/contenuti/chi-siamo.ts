import type { ContenutoPagina } from "../registro-tipi";

// /chi-siamo — SOLO dati accertati e già pubblicati: ragione sociale, P.IVA, email, PEC (Condizioni e informative), esperienza «da oltre
// dieci anni» dei professionisti (formula già usata in home, NON l'età della società). Nessun nome, qualifica, cliente, certificazione
// o partnership: mancano le conferme dell'azienda (scheda in SEO_GEO_GROWTH_ENGINE/scheda-autori-revisori.md). Le persone si aggiungono
// dai profili di src/lib/seo/autori.ts, con il loro consenso; finché mancano, la pagina NON va pubblicata (dipendenza del Lotto A).
export const contenuto: ContenutoPagina = {
  occhiello: "Chi siamo",
  sottotitolo:
    "OMNIA AI è sviluppata da Omnia Consulting SRLS, società di consulenza per le gare d'appalto. Nasce dal lavoro di professionisti che da oltre dieci anni preparano offerte tecniche per gare di soft e hard facility management.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Da consulenti a costruttori di uno strumento",
      paragrafi: [
        "Prima di essere un software, OMNIA AI è un metodo: quello con cui prepariamo offerte tecniche per gare di pulizia e sanificazione, facchinaggio, ausiliariato, portierato, vigilanza e manutenzioni. Leggere la griglia di valutazione prima di scrivere, proporzionare ogni sezione al suo peso, parlare del cantiere e non del settore, rendere verificabili gli impegni.",
        "Abbiamo costruito OMNIA AI per rendere quel metodo disponibile a ogni ufficio gare, anche quando i tempi sono stretti e le gare tante. La tecnologia fa il lavoro ripetitivo; le persone restano dove serve giudizio, e la [revisione dei nostri consulenti](/revisione-offerta-tecnica) è disponibile quando la posta in gioco è alta.",
      ],
    },
    {
      tipo: "celle",
      titolo: "Come lavoriamo",
      celle: [
        { titolo: "La tecnologia dove fa risparmiare tempo", testo: "Lettura dei documenti, prima stesura, tabelle e impaginazione: ciò che può essere accelerato senza perdere qualità." },
        { titolo: "Le persone dove serve giudizio", testo: "Scelte organizzative, impegni dell'azienda e verifica finale restano a chi conosce il servizio e firma l'offerta." },
        { titolo: "Pochi settori, conosciuti a fondo", testo: "Una specializzazione verticale invece di una piattaforma buona per tutto. Fuori da questi ambiti lo diciamo prima." },
        { titolo: "Nessuna promessa facile", testo: "Non promettiamo punteggi né aggiudicazioni: dipendono dalla commissione e dalle offerte concorrenti. Promettiamo un metodo e un documento curato." },
      ],
    },
    {
      tipo: "sicurezza",
      titolo: "Riservatezza dei documenti",
    },
    {
      tipo: "tabella",
      titolo: "I dati della società",
      intestazioni: ["", ""],
      righe: [
        ["Società", "Omnia Consulting SRLS"],
        ["Partita IVA", "02957590819"],
        ["Email", "info@omniaitalia.com"],
        ["PEC", "omnia26@legalmail.it"],
        ["Sito della società", "omniaitalia.com"],
      ],
    },
    {
      tipo: "cta",
      titolo: "Parliamone",
      testo: "Per domande sul prodotto, richieste commerciali o per affidarci la redazione completa di un'offerta, scrivici o prenota una demo.",
      azioni: ["contatti", "demo"],
    },
  ],
};
