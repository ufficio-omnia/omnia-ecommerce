import type { ContenutoPagina } from "../registro-tipi";

// /politica-editoriale — FASE 07 BIS: descrive SOLO procedure realmente in funzione, verificabili nel codice del sito:
// - responsabilità aziendale («A cura di OMNIA AI», nessuna firma individuale);
// - bozze che possono essere preparate con strumenti di intelligenza artificiale;
// - confronto delle affermazioni normative con le fonti ufficiali, con la data della verifica in pagina (registro delle fonti);
// - descrizioni del prodotto limitate alle funzioni verificate (catalogo delle funzionalità, controlli automatici);
// - pubblicazione solo con l'approvazione dell'azienda registrata con la data (lotti.ts); nessuna approvazione da sistemi di AI;
// - controlli automatici che bloccano promesse di risultato e collegamenti a pagine inesistenti.
// NON dichiara: revisioni umane separate, frequenze di aggiornamento, comitati, team legali, qualifiche, tempi di risposta.
export const contenuto: ContenutoPagina = {
  occhiello: "Politica editoriale",
  sottotitolo:
    "Come prepariamo e pubblichiamo i contenuti di omnia-ai.it: responsabilità di OMNIA AI, fonti ufficiali, uso dichiarato dell'intelligenza artificiale nelle bozze, approvazione prima della pubblicazione.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Chi risponde dei contenuti",
      paragrafi: [
        "Le guide, il glossario, le pagine di settore e gli strumenti gratuiti di omnia-ai.it sono a cura di OMNIA AI, che ne risponde come organizzazione. Per questo le pagine non riportano firme individuali: riportano la data di pubblicazione, la data dell'ultimo aggiornamento e le fonti ufficiali citate.",
      ],
    },
    {
      tipo: "passi",
      titolo: "Come nasce un contenuto",
      passi: [
        { titolo: "Una bozza, anche con l'aiuto dell'AI", testo: "La prima stesura può essere preparata con strumenti di intelligenza artificiale, partendo dall'esperienza nel settore e dalle fonti ufficiali." },
        { titolo: "Il confronto con le fonti", testo: "Le affermazioni normative sono confrontate con la fonte ufficiale citata; la pagina indica le fonti e la data della verifica." },
        { titolo: "Il prodotto per quello che fa", testo: "Le pagine descrivono solo funzioni di OMNIA AI disponibili oggi." },
        { titolo: "L'approvazione di OMNIA AI", testo: "Una pagina viene pubblicata solo dopo l'approvazione dell'azienda, registrata con la sua data. Uno strumento di intelligenza artificiale non approva mai un contenuto." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Livelli che teniamo distinti",
      intro: "Nelle gare d'appalto si confondono spesso. Nei nostri contenuti sono separati, e lo diciamo nel testo.",
      intestazioni: ["Livello", "Che cosa è", "Come lo trattiamo"],
      righe: [
        ["Legge e regolamenti", "Ciò che prevedono il Codice dei contratti e le altre disposizioni", "Citati con il riferimento e il collegamento alla fonte ufficiale"],
        ["Bandi tipo", "I modelli di disciplinare dell'ANAC", "Presentati come modelli, non come regole valide per ogni affidamento"],
        ["Atti della singola gara", "Ciò che decide la stazione appaltante nei documenti della procedura", "Mai presentati come un obbligo generale: rimandiamo alla documentazione della gara"],
        ["Contratti collettivi e prassi", "Gli accordi di settore e ciò che suggerisce l'esperienza di chi prepara offerte", "La prassi è indicata come suggerimento, non come obbligo"],
      ],
    },
    {
      tipo: "celle",
      titolo: "Le nostre regole",
      celle: [
        { titolo: "Fonti ufficiali", testo: "Normattiva, Gazzetta Ufficiale, EUR-Lex, ANAC, ministeri, enti di normazione." },
        { titolo: "Descrizioni, non interpretazioni", testo: "Riportiamo ciò che le fonti dicono. Le questioni interpretative non le risolviamo noi: rimandiamo agli atti di gara e a un professionista." },
        { titolo: "Esempi dichiarati", testo: "Tabelle e casi d'esempio usano dati inventati e lo dicono. Non usiamo documenti di gare reali o di clienti." },
        { titolo: "Nessuna promessa di risultato", testo: "Non scriviamo che un metodo o uno strumento garantisce un punteggio o l'aggiudicazione." },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Aggiornamenti e segnalazioni",
      paragrafi: [
        "La data in fondo a ogni pagina indica l'ultimo aggiornamento. Se trovi un errore o un riferimento superato puoi segnalarlo dalla pagina [Contatti](/contatti); quando una pagina viene corretta, la sua data di aggiornamento cambia.",
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Informazione, non consulenza",
      variante: "nota",
      paragrafi: [
        "I contenuti hanno finalità informativa e non costituiscono consulenza legale o fiscale. Per una gara specifica fa fede sempre la sua documentazione; per i dubbi interpretativi è opportuno rivolgersi a un professionista.",
      ],
    },
    {
      tipo: "cta",
      titolo: "Domande sui nostri contenuti?",
      testo: "Scrivici dalla pagina contatti.",
      azioni: ["contatti"],
    },
  ],
};
