import type { ContenutoPagina } from "../registro-tipi";

// Indici e strumento CPV (FASE 05). Testi verificati: struttura del CPV dal Reg. (CE) 213/2008 e dal dataset ufficiale; nessuna
// promessa di funzioni non attive; ricerca gare citata solo come collegamento (compare solo se la pagina è visibile).

export const strumenti: ContenutoPagina = {
  occhiello: "OMNIA AI Free Tools",
  sottotitolo: "Piccoli strumenti, grandi semplificazioni: ricerca dei codici CPV e calcolatori per le attività quotidiane del tuo ufficio gare. Gratuiti, nessuna registrazione, accesso immediato.",
  blocchi: [
    {
      tipo: "celle",
      titolo: "Come sono fatti",
      natura: "funzionalita",
      celle: [
        { titolo: "Nel tuo browser", testo: "I calcoli avvengono sul tuo dispositivo: i valori che inserisci non vengono inviati né salvati." },
        { titolo: "Senza documenti", testo: "Nessun caricamento di file e nessun dato riservato: inserisci solo i numeri che ti servono." },
        { titolo: "Formule visibili", testo: "Ogni strumento mostra la formula applicata, un esempio e i suoi limiti. Nelle gare valgono sempre gli atti della singola procedura." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Dalle formule al metodo",
      voci: [
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione dell'offerta tecnica" },
        { rif: "guida-riparametrazione", testo: "Riparametrazione dei punteggi" },
        { rif: "guida-disciplinare", testo: "Come leggere il disciplinare" },
        { rif: "glossario", testo: "Il glossario delle gare d'appalto" },
      ],
    },
    {
      tipo: "cta",
      titolo: "Porta il tuo ufficio gare a un livello superiore",
      testo: "Scopri OMNIA AI, la piattaforma specialistica per l'analisi dei documenti di gara e la preparazione delle offerte tecniche.",
      azioni: ["scopri", "demo"],
    },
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
      nota: "Le descrizioni sono quelle ufficiali. La nona cifra, dopo il trattino, è la cifra di controllo pubblicata nell'Allegato I del Regolamento (per esempio 90910000-9, Servizi di pulizia).",
    },
    {
      tipo: "passi",
      titolo: "Come usarlo",
      natura: "funzionalita",
      passi: [
        { titolo: "Parti da una parola o da un codice", testo: "Scrivi «pulizia edifici», le prime cifre come «9091» o un codice completo come «90910000-9»: se la cifra di controllo non coincide con quella ufficiale, lo strumento te lo segnala." },
        { titolo: "Risali o scendi nella gerarchia", testo: "Apri una voce per vedere il percorso dalla divisione, le voci più specifiche, quelle dello stesso ramo e il collegamento al testo ufficiale." },
        { titolo: "Copia il codice completo", testo: "Un clic copia il codice con la cifra di controllo, come pubblicato nell'Allegato I." },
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
      tipo: "riquadro",
      titolo: "Limiti",
      variante: "limiti",
      natura: "professionale",
      paragrafi: [
        "Lo strumento contiene il vocabolario principale del CPV e non indica quali codici usare in una gara: i codici di una procedura li sceglie la stazione appaltante e compaiono negli atti. Il vocabolario supplementare non è incluso.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sui codici CPV",
      natura: "normativa",
      voci: [
        { domanda: "Da dove vengono i dati?", risposta: "Dall'Allegato I (vocabolario principale) del Regolamento (CE) n. 213/2008, pubblicato su EUR-Lex: 9.454 voci con il codice completo e la descrizione ufficiale in italiano, non modificate. Il percorso tra le voci segue la struttura descritta nello stesso Regolamento: divisione, gruppo, classe, categoria e, nelle ultime tre cifre, gradi ulteriori di precisione. Dati estratti il 30 novembre 2026; fonte © Unione europea, EUR-Lex." },
        { domanda: "Che cos'è la cifra dopo il trattino?", risposta: "È la cifra di controllo del codice. Lo strumento mostra quella pubblicata nell'Allegato I e non la calcola: se cerchi un codice completo con una cifra diversa, te lo segnala." },
        { domanda: "Perché alcune voci hanno una nota?", risposta: "L'Allegato I accompagna 48 voci con note riferite alla direttiva 2004/18/CE, oggi abrogata. Le riportiamo così come sono, con questa precisazione." },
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
