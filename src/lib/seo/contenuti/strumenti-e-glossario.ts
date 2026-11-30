import type { ContenutoPagina } from "../registro-tipi";

// Indici e strumento CPV (FASE 05). Testi verificati: struttura del CPV dal Reg. (CE) 213/2008 e dal dataset ufficiale; nessuna
// promessa di funzioni non attive; ricerca gare citata solo come collegamento (compare solo se la pagina è visibile).

export const strumenti: ContenutoPagina = {
  occhiello: "Strumenti gratuiti",
  sottotitolo: "Strumenti professionali gratuiti per chi prepara le gare d'appalto: senza registrazione, senza caricare documenti, con metodo e limiti dichiarati.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Come sono fatti",
      natura: "funzionalita",
      paragrafi: [
        "Ogni strumento usa dati ufficiali o formule dichiarate, funziona nel browser e non richiede di caricare documenti riservati. I risultati sono un supporto: nelle gare valgono sempre il disciplinare e gli atti della singola procedura.",
      ],
    },
    { tipo: "cta", titolo: "Dagli strumenti all'offerta", testo: "Quando passi dalla ricerca alla relazione tecnica, OMNIA AI legge i documenti della gara e imposta la bozza sui criteri.", azioni: ["demo", "piani"] },
  ],
};

export const strumentoCpv: ContenutoPagina = {
  occhiello: "Strumento gratuito",
  sottotitolo:
    "Cerca tra i 9.454 codici del vocabolario comune per gli appalti pubblici (CPV 2008) per codice, anche parziale, o per parole della descrizione ufficiale in italiano. Gratis e senza registrazione.",
  blocchi: [
    { tipo: "strumento", strumento: "codici-cpv" },
    {
      tipo: "risposta",
      titolo: "Che cos'è il CPV",
      natura: "normativa",
      testo:
        "Il CPV (Common Procurement Vocabulary) è la classificazione europea dell'oggetto degli appalti pubblici: ogni voce ha un codice numerico e una descrizione nelle lingue dell'Unione. La versione in vigore è quella del Regolamento (CE) n. 213/2008.",
    },
    {
      tipo: "tabella",
      titolo: "Come è organizzato un codice",
      ancora: "struttura",
      natura: "normativa",
      intestazioni: ["Cifre", "Livello", "Esempio dal vocabolario"],
      righe: [
        ["Prime 2", "Divisione", "79000000 – Servizi per le imprese: servizi giuridici, di marketing, di consulenza, di reclutamento, di stampa e di sicurezza"],
        ["Prime 3", "Gruppo", "79700000 – Servizi di investigazione e sicurezza"],
        ["Prime 4", "Classe", "79710000 – Servizi di sicurezza"],
        ["Prime 5", "Categoria", "79713000 – Servizi di guardia"],
        ["Ultime 3", "Ulteriore dettaglio", "fino all'ottava cifra"],
      ],
      nota: "Le descrizioni sono quelle ufficiali. La nona cifra, dopo il trattino, è una cifra di controllo: la fonte usata non la fornisce e lo strumento mostra le prime otto.",
    },
    {
      tipo: "passi",
      titolo: "Come usarlo",
      natura: "funzionalita",
      passi: [
        { titolo: "Parti da una parola o da un codice", testo: "Scrivi «pulizia edifici» o le prime cifre, come «9091». La ricerca non distingue maiuscole e accenti." },
        { titolo: "Risali o scendi nella gerarchia", testo: "Apri una voce per vedere il percorso dalla divisione, le voci più specifiche e quelle dello stesso ramo." },
        { titolo: "Copia il codice", testo: "Un clic copia il codice di 8 cifre, da completare con la cifra di controllo dove richiesta." },
        { titolo: "Condividi la ricerca", testo: "La ricerca resta nell'indirizzo della pagina: puoi inviarla a un collega." },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Come individuare i codici pertinenti",
      ancora: "pertinenza",
      natura: "professionale",
      paragrafi: [
        "I codici CPV di una gara li sceglie la stazione appaltante e compaiono nel bando. Per chi cerca opportunità conviene lavorare su più livelli: la classe o la categoria intercettano più gare della singola sottocategoria, ma portano anche gare non pertinenti, da scartare leggendo l'oggetto.",
        "Lo stesso servizio può essere classificato in modi diversi: un appalto di facility management può usare codici di gestione degli edifici, di pulizia e di manutenzione degli impianti. Gli esempi per settore dello strumento sono punti di partenza, non un'indicazione per una gara specifica.",
      ],
    },
    {
      tipo: "elenco",
      titolo: "Errori frequenti",
      natura: "professionale",
      voci: [
        "Cercare solo il codice più specifico e perdere le gare classificate un livello sopra.",
        "Dare per scontato che il codice CPV basti a capire l'oggetto: va letto il bando.",
        "Copiare un codice senza la cifra di controllo dove il modulo la richiede.",
        "Usare codici del vocabolario precedente al 2008.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sui codici CPV",
      natura: "normativa",
      voci: [
        { domanda: "Da dove vengono i dati?", risposta: "Dal vocabolario CPV 2008 pubblicato dall'Ufficio delle pubblicazioni dell'Unione europea (dataset ufficiale EU Vocabularies), estratto il 30 novembre 2026: 9.454 voci con le descrizioni ufficiali in italiano, non modificate." },
        { domanda: "Perché i codici hanno 8 cifre e non 9?", risposta: "La nona cifra è una cifra di controllo. La fonte usata non la fornisce e lo strumento non la calcola: per i moduli che la richiedono va verificata sulla piattaforma di gara o sul Regolamento (CE) n. 213/2008." },
        { domanda: "Serve registrarsi?", risposta: "No. Lo strumento è gratuito, non chiede dati e non usa l'intelligenza artificiale: la ricerca avviene nel tuo browser." },
        { domanda: "Il vocabolario supplementare è incluso?", risposta: "No: lo strumento contiene il vocabolario principale." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "glossario-codice-cpv", testo: "Che cos'è il codice CPV (glossario)" },
        { rif: "guida-disciplinare", testo: "Come leggere il disciplinare" },
        { rif: "software-gare-appalto", testo: "Il software per l'ufficio gare" },
      ],
    },
    { tipo: "cta", titolo: "Trovato il codice? Ora la gara", testo: "Quando hai individuato la gara giusta, OMNIA AI legge i documenti e imposta la relazione tecnica sui criteri.", azioni: ["demo", "piani"] },
  ],
};

export const glossario: ContenutoPagina = {
  occhiello: "Glossario",
  sottotitolo: "I termini delle gare d'appalto spiegati per chi prepara le offerte: definizione dalla fonte ufficiale, significato pratico e collegamento alle guide.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Come sono scritte le voci",
      natura: "professionale",
      paragrafi: [
        "Ogni voce riporta la definizione dalla fonte primaria quando esiste (Codice dei contratti, bando tipo ANAC, regolamenti europei), poi il suo significato operativo per l'ufficio gare. Per gli approfondimenti rimanda alle guide, senza duplicarle.",
      ],
    },
    { tipo: "cta", titolo: "Dalle definizioni alla tua gara", testo: "OMNIA AI legge bando, disciplinare e capitolato e ti mostra criteri, punteggi e vincoli in una schermata.", azioni: ["demo"] },
  ],
};
