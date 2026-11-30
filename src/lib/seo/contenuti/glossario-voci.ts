import type { ContenutoPagina } from "../registro-tipi";

// Glossario specialistico (FASE 05): prime 10 voci, in revisione. Ogni voce: definizione breve (dalla fonte primaria quando esiste),
// contesto operativo per chi prepara le gare, collegamenti alla guida che approfondisce (mai duplicarla). Fonti verificate il 30/11/2026:
// D.Lgs. 36/2023 allegato I.1 artt. 1-2, artt. 15, 23, 108 (Normattiva); Bando tipo ANAC 1/2023 agg. 148/2026 par. 2.2, 11, 18.1;
// Reg. (CE) 213/2008 e dataset CPV dell'Ufficio pubblicazioni UE.

// Ogni voce chiude con un invito breve e non invasivo (regola delle pagine del registro: una chiamata all'azione in chiusura).
const voce = (c: ContenutoPagina): ContenutoPagina => ({
  ...c,
  blocchi: [
    ...c.blocchi,
    { tipo: "cta", titolo: "Dalle definizioni alla tua gara", testo: "OMNIA AI legge i documenti della gara e ti mostra criteri, punteggi e vincoli in una schermata.", azioni: ["demo"] },
  ],
});

export const GLOSSARIO: Record<string, ContenutoPagina> = {
  "glossario-stazione-appaltante": voce({
    occhiello: "Glossario",
    sottotitolo: "Chi è la stazione appaltante e perché è l'interlocutore di ogni passaggio della gara.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "Per il Codice dei contratti pubblici la stazione appaltante è qualsiasi soggetto, pubblico o privato, che affida contratti di appalto di lavori, servizi e forniture e che è comunque tenuto, nella scelta del contraente, al rispetto del Codice (D.Lgs. 36/2023, allegato I.1, art. 1)." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["È l'ente che bandisce la gara: pubblica gli atti, risponde ai chiarimenti, nomina la commissione e aggiudica. Per l'impresa è il destinatario di quesiti, dichiarazioni e offerta, attraverso la piattaforma indicata nel disciplinare. Al suo interno opera il RUP, il responsabile unico del progetto."] },
      { tipo: "collegamenti", titolo: "Voci e guide collegate", voci: [{ rif: "glossario-operatore-economico", testo: "Operatore economico" }, { rif: "glossario-rup", testo: "RUP" }, { rif: "guida-disciplinare", testo: "Il disciplinare di gara" }] },
    ],
  }),
  "glossario-operatore-economico": voce({
    occhiello: "Glossario",
    sottotitolo: "Chi può partecipare a una gara pubblica e con quale nome lo chiama il Codice.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "L'operatore economico è qualsiasi persona o ente, anche senza scopo di lucro, che, a prescindere dalla forma giuridica e dalla natura pubblica o privata, può offrire sul mercato prestazioni di lavori, servizi o forniture corrispondenti a quelli oggetto della procedura (D.Lgs. 36/2023, allegato I.1, art. 1)." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["È l'impresa che partecipa, da sola o in forma associata (raggruppamenti, consorzi, reti). Nei disciplinari il termine compare in ogni requisito e dichiarazione; nell'offerta tecnica conviene invece usare la ragione sociale dell'impresa, perché la relazione descrive ciò che quella specifica azienda farà."] },
      { tipo: "collegamenti", titolo: "Voci e guide collegate", voci: [{ rif: "glossario-stazione-appaltante", testo: "Stazione appaltante" }, { rif: "guida-ufficio-gare", testo: "L'ufficio gare" }] },
    ],
  }),
  "glossario-codice-cpv": voce({
    occhiello: "Glossario",
    sottotitolo: "Il vocabolario comune europeo che classifica l'oggetto degli appalti.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "Il CPV (Common Procurement Vocabulary, vocabolario comune per gli appalti pubblici) è la classificazione europea che descrive l'oggetto di un appalto con un codice numerico e una descrizione nelle lingue dell'Unione. La versione in vigore è quella del Regolamento (CE) n. 213/2008 (CPV 2008)." },
      { tipo: "tabella", titolo: "Come si legge un codice", natura: "normativa", intestazioni: ["Cifre", "Livello", "Esempio"], righe: [["Prime 2", "Divisione", "90000000 – Servizi fognari, di raccolta dei rifiuti, di pulizia e ambientali"], ["Prime 3", "Gruppo", "90900000 – Servizi di pulizia e disinfestazione"], ["Prime 4", "Classe", "90910000 – Servizi di pulizia"], ["Prime 5", "Categoria", "90911000 – Servizi di pulizia di alloggi, edifici e finestre"], ["Ultime 3", "Ulteriore dettaglio", "90911200 – Servizi di pulizia di edifici"]], nota: "La nona cifra, dopo il trattino, è una cifra di controllo." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["I codici CPV si trovano nel bando e servono a capire l'oggetto della gara e a filtrare le opportunità. Li sceglie la stazione appaltante: per l'impresa sono un indizio, non una garanzia di pertinenza, perché lo stesso servizio può essere classificato con codici diversi."] },
      { tipo: "collegamenti", titolo: "Strumenti collegati", voci: [{ rif: "strumento-codici-cpv", testo: "Ricerca codici CPV" }] },
    ],
  }),
  "glossario-oepv": voce({
    occhiello: "Glossario",
    sottotitolo: "La sigla che indica il criterio qualità/prezzo nelle gare.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "OEPV è la sigla di «offerta economicamente più vantaggiosa»: il criterio di aggiudicazione dell'art. 108 del D.Lgs. 36/2023, individuato sulla base del miglior rapporto qualità/prezzo oppure dell'elemento prezzo o costo. Per i servizi ad alta intensità di manodopera è obbligatoria nella forma qualità/prezzo, con un tetto al punteggio economico entro il 30%." },
      { tipo: "collegamenti", titolo: "Per approfondire", voci: [{ rif: "guida-oepv", testo: "Guida all'offerta economicamente più vantaggiosa" }, { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" }] },
    ],
  }),
  "glossario-rup": voce({
    occhiello: "Glossario",
    sottotitolo: "Il responsabile unico del progetto nominato dalla stazione appaltante.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "Il RUP è il responsabile unico del progetto: la stazione appaltante lo nomina nel primo atto di avvio dell'intervento, per le fasi di programmazione, progettazione, affidamento ed esecuzione di ciascuna procedura (D.Lgs. 36/2023, art. 15). Con il Codice del 2023 la sigla non indica più il «responsabile unico del procedimento»." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["Il nome del RUP si legge nel bando o nel disciplinare. Per l'impresa è un riferimento della procedura, ma i quesiti si inviano con le modalità previste dagli atti (di solito la piattaforma telematica), non per canali informali."] },
      { tipo: "collegamenti", titolo: "Voci collegate", voci: [{ rif: "glossario-stazione-appaltante", testo: "Stazione appaltante" }, { rif: "glossario-chiarimenti", testo: "Chiarimenti" }] },
    ],
  }),
  "glossario-bdncp": voce({
    occhiello: "Glossario",
    sottotitolo: "La banca dati che sostiene la digitalizzazione dei contratti pubblici.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "La BDNCP è la Banca dati nazionale dei contratti pubblici, di cui l'ANAC è titolare in via esclusiva: abilita l'ecosistema nazionale di e-procurement ed è interoperabile con le piattaforme di approvvigionamento digitale usate dalle stazioni appaltanti (D.Lgs. 36/2023, art. 23)." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["Per chi partecipa alle gare la BDNCP è l'infrastruttura dietro le piattaforme: dati delle procedure, verifiche dei requisiti, pubblicità. Le modalità operative le stabiliscono i provvedimenti dell'ANAC e le istruzioni della singola piattaforma."] },
      { tipo: "collegamenti", titolo: "Voci collegate", voci: [{ rif: "glossario-stazione-appaltante", testo: "Stazione appaltante" }, { rif: "glossario-rup", testo: "RUP" }] },
    ],
  }),
  "glossario-alta-intensita-manodopera": voce({
    occhiello: "Glossario",
    sottotitolo: "Quando un appalto è «ad alta intensità di manodopera» e perché conta.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "Sono contratti ad alta intensità di manodopera quelli nei quali il costo della manodopera è pari o superiore al 50 per cento dell'importo complessivo dei corrispettivi (D.Lgs. 36/2023, allegato I.1, art. 2)." },
      { tipo: "prosa", titolo: "Perché conta", natura: "normativa", paragrafi: ["Per questi contratti il Codice esclude il minor prezzo, impone l'offerta economicamente più vantaggiosa con il miglior rapporto qualità/prezzo e chiede di fissare un tetto al punteggio economico entro il 30% (art. 108, commi 2, 3 e 4). È spesso il caso di pulizie, vigilanza, portierato, ausiliariato e facchinaggio: lo stabilisce la stazione appaltante sui costi della singola gara."] },
      { tipo: "collegamenti", titolo: "Per approfondire", voci: [{ rif: "guida-oepv", testo: "Offerta economicamente più vantaggiosa" }, { rif: "settori", testo: "Le gare per settore" }] },
    ],
  }),
  "glossario-soglia-di-sbarramento": voce({
    occhiello: "Glossario",
    sottotitolo: "Il punteggio tecnico minimo sotto il quale un'offerta è esclusa.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "La soglia di sbarramento è il punteggio tecnico minimo, complessivo o su alcuni criteri, sotto il quale il concorrente è escluso. Non è imposta dal Codice: nel Bando tipo ANAC è una clausola facoltativa e, se c'è anche la riparametrazione, si verifica prima di riparametrare (par. 18.1)." },
      { tipo: "collegamenti", titolo: "Per approfondire", voci: [{ rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" }, { rif: "guida-riparametrazione", testo: "Riparametrazione dei punteggi" }] },
    ],
  }),
  "glossario-sopralluogo": voce({
    occhiello: "Glossario",
    sottotitolo: "La visita ai luoghi del servizio prima di presentare l'offerta.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "Il sopralluogo è la visita ai luoghi in cui si svolgerà il servizio. Nel Bando tipo ANAC è facoltativo: quando il disciplinare lo rende obbligatorio, ne indica le ragioni e la sua mancata effettuazione determina l'inammissibilità dell'offerta; può svolgersi di persona o a distanza (par. 11)." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["Va prenotato appena si decide di partecipare. Oltre a essere un adempimento è una fonte preziosa per l'offerta tecnica: accessi, superfici, criticità, orari reali dei luoghi. Conviene annotare tutto con foto e misure, nei limiti consentiti dall'ente."] },
      { tipo: "collegamenti", titolo: "Voci e guide collegate", voci: [{ rif: "guida-disciplinare", testo: "Il disciplinare di gara" }, { rif: "glossario-chiarimenti", testo: "Chiarimenti" }] },
    ],
  }),
  "glossario-chiarimenti": voce({
    occhiello: "Glossario",
    sottotitolo: "Le domande scritte alla stazione appaltante e le risposte che integrano gli atti.",
    blocchi: [
      { tipo: "risposta", titolo: "Definizione", natura: "normativa", testo: "I chiarimenti sono i quesiti scritti che i concorrenti inviano alla stazione appaltante sulla procedura, entro il termine fissato dal disciplinare. Nel Bando tipo ANAC le risposte sono pubblicate sulla piattaforma in forma anonima prima della scadenza delle offerte (par. 2.2)." },
      { tipo: "prosa", titolo: "Nella pratica", natura: "professionale", paragrafi: ["Le risposte valgono per tutti i concorrenti e possono cambiare requisiti, criteri o scadenze: vanno lette tutte, anche quelle a domande di altri. Una domanda ben posta, breve e con il riferimento all'articolo, ottiene risposte più utili."] },
      { tipo: "collegamenti", titolo: "Voci e guide collegate", voci: [{ rif: "guida-disciplinare", testo: "Il disciplinare di gara" }, { rif: "analisi-documenti-gara", testo: "Analisi dei documenti di gara" }] },
    ],
  }),
};
