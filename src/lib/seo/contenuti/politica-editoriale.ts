import type { ContenutoPagina } from "../registro-tipi";

// /politica-editoriale — come vengono scritti, verificati e aggiornati i contenuti informativi e commerciali di omnia-ai.it.
// Descrive il processo VERO: bozze anche assistite da strumenti di intelligenza artificiale, revisione e approvazione di una persona
// reale prima della pubblicazione, fonti primarie, esempi di fantasia. La frequenza di revisione periodica va confermata dal titolare
// (vedi il prospetto delle decisioni nel dossier SEO_GEO_GROWTH_ENGINE): qui resta formulata senza numeri.
export const contenuto: ContenutoPagina = {
  occhiello: "Politica editoriale",
  sottotitolo:
    "Chi scrive le pagine di omnia-ai.it, come verifichiamo norme e affermazioni, come usiamo l'intelligenza artificiale nella redazione e come correggiamo e aggiorniamo i contenuti.",
  blocchi: [
    {
      tipo: "passi",
      titolo: "Come nasce un contenuto",
      passi: [
        { titolo: "Un'esigenza reale", testo: "Ogni pagina risponde a una domanda concreta di chi prepara le gare. Non pubblichiamo pagine per aumentare il numero di indirizzi del sito." },
        { titolo: "Una bozza, anche con l'aiuto dell'AI", testo: "La prima stesura può essere preparata con strumenti di intelligenza artificiale, partendo dall'esperienza dei nostri consulenti e dalle fonti ufficiali." },
        { titolo: "La verifica delle fonti", testo: "Ogni riferimento normativo è controllato sulla fonte primaria ufficiale e la pagina indica la data della verifica." },
        { titolo: "La revisione di una persona", testo: "Un professionista con esperienza nelle gare d'appalto rilegge il contenuto, corregge ciò che non lo convince e lo approva. Nessuna pagina viene pubblicata senza questa approvazione." },
        { titolo: "La pubblicazione firmata", testo: "Le pagine riportano chi le ha scritte, chi le ha riviste e quando sono state aggiornate l'ultima volta." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Tre livelli che teniamo sempre distinti",
      intro: "Nelle gare d'appalto si confondono spesso. Nei nostri contenuti sono sempre separati, e lo diciamo esplicitamente nel testo.",
      intestazioni: ["Livello", "Che cosa è", "Come lo trattiamo"],
      righe: [
        ["Norma", "Ciò che prevedono il Codice dei contratti e le altre disposizioni di legge", "Citata con articolo e comma, con il collegamento alla fonte ufficiale e la data della verifica"],
        ["Disciplinare della gara", "Ciò che decide la stazione appaltante nei documenti della singola procedura", "Mai presentato come un obbligo generale: rimandiamo sempre alla documentazione della gara"],
        ["Prassi professionale", "Ciò che suggerisce l'esperienza di chi prepara offerte tecniche", "Indicato come suggerimento, con il motivo per cui lo consigliamo"],
      ],
    },
    {
      tipo: "celle",
      titolo: "Le nostre regole",
      celle: [
        { titolo: "Fonti primarie", testo: "Normattiva, Gazzetta Ufficiale, ANAC, ministeri, enti di normazione. Le fonti secondarie servono solo a trovare quelle primarie." },
        { titolo: "Esempi di fantasia, dichiarati", testo: "Tabelle, indicatori e casi d'esempio usano dati inventati e lo dicono. Non usiamo mai documenti di gare reali o di clienti." },
        { titolo: "Nessuna promessa di risultato", testo: "Non scriviamo che un metodo o uno strumento garantisce un punteggio o l'aggiudicazione: dipendono dalla commissione e dalle offerte concorrenti." },
        { titolo: "Prodotto e informazione separati", testo: "Le guide devono essere utili anche a chi non usa OMNIA AI. Il prodotto è citato dove serve e sempre per ciò che fa davvero oggi." },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Aggiornamenti e correzioni",
      paragrafi: [
        "Rivediamo i contenuti quando cambiano le norme o le prassi che descrivono e, in ogni caso, periodicamente. La data in fondo a ogni pagina indica l'ultimo aggiornamento.",
        "Se trovi un errore o un riferimento superato, scrivici a info@omniaitalia.com: verifichiamo la segnalazione e, se è fondata, correggiamo la pagina aggiornandone la data.",
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Informazione, non consulenza",
      variante: "nota",
      paragrafi: [
        "I contenuti hanno finalità informativa e non costituiscono consulenza legale. Per una gara specifica fa fede sempre la sua documentazione; per i dubbi interpretativi è opportuno rivolgersi a un professionista.",
      ],
    },
    {
      tipo: "cta",
      titolo: "Domande sui nostri contenuti?",
      testo: "Scrivici: ogni segnalazione viene letta da una persona.",
      azioni: ["contatti"],
    },
  ],
};
