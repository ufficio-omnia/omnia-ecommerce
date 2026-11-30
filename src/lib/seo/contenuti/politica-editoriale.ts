import type { ContenutoPagina } from "../registro-tipi";

// /politica-editoriale — come vengono scritti, verificati e aggiornati i contenuti di omnia-ai.it. FASE 07: modello istituzionale, i
// contenuti sono «A cura di OMNIA AI»; nessun responsabile individuale pubblicato. Descrive SOLO il processo che esiste davvero (registro
// interno delle verifiche, approvazione aziendale per lotti, fonti ufficiali, date): nessun comitato, redazione, team legale o
// certificazione, nessuna frequenza di revisione o tempo di risposta non confermati. Le segnalazioni passano dalla pagina Contatti.
export const contenuto: ContenutoPagina = {
  occhiello: "Politica editoriale",
  sottotitolo:
    "Come scriviamo, verifichiamo e aggiorniamo i contenuti di omnia-ai.it: responsabilità di OMNIA AI, fonti ufficiali, uso dichiarato dell'intelligenza artificiale nelle bozze, correzioni.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Chi risponde dei contenuti",
      paragrafi: [
        "Le guide, il glossario, le pagine di settore e gli strumenti gratuiti di omnia-ai.it sono a cura di OMNIA AI, che ne risponde come organizzazione. Per questo le pagine non riportano firme individuali: riportano la data di pubblicazione, la data dell'ultimo aggiornamento e le fonti ufficiali consultate.",
      ],
    },
    {
      tipo: "passi",
      titolo: "Come nasce un contenuto",
      passi: [
        { titolo: "Un'esigenza reale", testo: "Ogni pagina risponde a una domanda concreta di chi prepara le gare. Non pubblichiamo pagine per aumentare il numero di indirizzi del sito." },
        { titolo: "Una bozza, anche con l'aiuto dell'AI", testo: "La prima stesura può essere preparata con strumenti di intelligenza artificiale, partendo dall'esperienza nel settore e dalle fonti ufficiali." },
        { titolo: "Le verifiche", testo: "Prima della pubblicazione distinguiamo e registriamo internamente la verifica commerciale (coerenza con il prodotto), quella tecnico-professionale (correttezza del metodo) e quella normativa (corrispondenza delle affermazioni con la fonte ufficiale citata)." },
        { titolo: "L'approvazione di OMNIA AI", testo: "Nessuna pagina è pubblicata senza l'approvazione dell'azienda, registrata con la sua data. Uno strumento di intelligenza artificiale non approva mai un contenuto." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Livelli che teniamo distinti",
      intro: "Nelle gare d'appalto si confondono spesso. Nei nostri contenuti sono separati, e lo diciamo nel testo.",
      intestazioni: ["Livello", "Che cosa è", "Come lo trattiamo"],
      righe: [
        ["Legge e regolamenti", "Ciò che prevedono il Codice dei contratti e le altre disposizioni", "Citati con articolo e comma, con il collegamento alla fonte ufficiale e la data della verifica"],
        ["Bandi tipo", "I modelli di disciplinare dell'ANAC", "Presentati come modelli, non come regole valide per ogni affidamento"],
        ["Atti della singola gara", "Ciò che decide la stazione appaltante nei documenti della procedura", "Mai presentati come un obbligo generale: rimandiamo sempre alla documentazione della gara"],
        ["Contratti collettivi e prassi", "Gli accordi di settore e ciò che suggerisce l'esperienza di chi prepara offerte", "La prassi è indicata come suggerimento, con il motivo per cui la consigliamo"],
      ],
    },
    {
      tipo: "celle",
      titolo: "Le nostre regole",
      celle: [
        { titolo: "Fonti ufficiali", testo: "Normattiva, Gazzetta Ufficiale, EUR-Lex, ANAC, ministeri, enti di normazione. Le fonti secondarie servono solo a trovare quelle ufficiali." },
        { titolo: "Descrizioni, non interpretazioni", testo: "Riportiamo ciò che le fonti dicono. Le questioni interpretative controverse non le risolviamo noi: rimandiamo agli atti di gara e a un professionista." },
        { titolo: "Esempi dichiarati", testo: "Tabelle, indicatori e casi d'esempio usano dati inventati e lo dicono. Non usiamo documenti di gare reali o di clienti." },
        { titolo: "Nessuna promessa di risultato", testo: "Non scriviamo che un metodo o uno strumento garantisce un punteggio o l'aggiudicazione." },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Aggiornamenti e correzioni",
      paragrafi: [
        "Aggiorniamo i contenuti quando cambiano le norme o le prassi che descrivono. La data in fondo a ogni pagina indica l'ultimo aggiornamento.",
        "Se trovi un errore o un riferimento superato, scrivici dalla pagina [Contatti](/contatti): verifichiamo la segnalazione e, se è fondata, correggiamo la pagina aggiornandone la data.",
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
