import type { ContenutoPagina } from "../registro-tipi";

// /guide — Knowledge Center (FASE 05). L'elenco delle guide, la ricerca e le categorie li compone il componente dalle pagine figlie
// VISIBILI del registro; percorsi tematici e collegamenti mostrano solo destinazioni pubblicate (nessun link a pagine inesistenti).
// Regge centinaia di guide: elenco nell'HTML del server, filtri nel browser.
export const contenuto: ContenutoPagina = {
  occhiello: "Knowledge Center",
  sottotitolo:
    "Guide professionali per chi prepara le gare d'appalto di servizi: scritte da chi redige offerte tecniche, con le norme verificate sulle fonti ufficiali e una distinzione chiara tra obblighi di legge, regole del singolo disciplinare e buona prassi.",
  blocchi: [
    {
      tipo: "percorsi",
      titolo: "Percorsi tematici",
      percorsi: [
        { titolo: "Prima gara: dalle regole all'offerta", tappe: ["guida-disciplinare", "guida-capitolato", "guida-criteri-valutazione", "guida-offerta-tecnica"] },
        { titolo: "Punteggi senza sorprese", tappe: ["guida-oepv", "guida-criteri-valutazione", "guida-riparametrazione"] },
        { titolo: "Gare di pulizie", tappe: ["guida-cam-pulizie", "guida-clausola-sociale", "settore-pulizie-sanificazione"] },
        { titolo: "Scrivere meglio", tappe: ["guida-offerta-tecnica", "guida-esempio-offerta-tecnica"] },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Strumenti gratuiti",
      voci: [
        { rif: "strumento-codici-cpv", testo: "Ricerca codici CPV" },
        { rif: "glossario", testo: "Glossario degli appalti" },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Dalla teoria al lavoro di tutti i giorni",
      voci: [
        { rif: "software-gare-appalto", testo: "Il software per l'ufficio gare" },
        { rif: "offerta-tecnica", testo: "La relazione tecnica in Word con OMNIA AI" },
        { rif: "analisi-documenti-gara", testo: "Analisi dei documenti di gara" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Come sono scritte",
      natura: "professionale",
      paragrafi: [
        "Ogni guida separa tre livelli che nelle gare si confondono spesso: ciò che prevede il Codice dei contratti, ciò che decide la stazione appaltante nel disciplinare della singola gara, ciò che suggerisce l'esperienza professionale. Le norme sono citate con il collegamento alla fonte ufficiale e la data della verifica; gli esempi sono di fantasia e dichiarati come tali.",
        "Le guide hanno finalità informativa e non costituiscono consulenza legale: fa fede sempre la documentazione della gara.",
      ],
    },
    {
      tipo: "cta",
      titolo: "Dalla teoria alla tua gara",
      testo: "Vuoi vedere come questi principi diventano una relazione tecnica? Portaci un bando in demo.",
      azioni: ["demo"],
    },
  ],
};
