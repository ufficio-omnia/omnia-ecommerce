import type { ContenutoPagina } from "../registro-tipi";

// /guide — indice del Knowledge Center. Le guide elencate le compone il componente dalle pagine figlie VISIBILI del registro.
export const contenuto: ContenutoPagina = {
  occhiello: "Guide",
  sottotitolo:
    "Guide professionali per chi prepara le gare d'appalto di servizi: scritte da chi redige offerte tecniche, con le norme verificate sulle fonti ufficiali e una distinzione chiara tra obblighi di legge, regole del singolo disciplinare e buona prassi.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Come sono scritte",
      paragrafi: [
        "Ogni guida separa tre livelli che nelle gare si confondono spesso: ciò che prevede il Codice dei contratti, ciò che decide la stazione appaltante nel disciplinare della singola gara, ciò che suggerisce l'esperienza professionale. Le norme sono citate con il collegamento alla fonte ufficiale e la data della verifica.",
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
