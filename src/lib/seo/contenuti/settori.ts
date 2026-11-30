import type { ContenutoPagina } from "../registro-tipi";

// /settori — indice dell'Industry Hub. Le schede dei settori sotto l'introduzione le compone il componente dalle pagine figlie VISIBILI
// del registro: un settore non pubblicato non compare (niente collegamenti a pagine inesistenti).
export const contenuto: ContenutoPagina = {
  occhiello: "Settori",
  sottotitolo:
    "OMNIA AI è una specializzazione verticale: le gare di soft e hard facility management. Ogni settore ha le sue regole, i suoi criteri ricorrenti e i suoi errori tipici: qui li raccontiamo uno per uno.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Perché una pagina per ogni settore",
      paragrafi: [
        "Una gara di pulizia e una di vigilanza condividono il Codice dei contratti, ma non il modo in cui una commissione valuta l'offerta tecnica: cambiano l'organizzazione del servizio, il personale, le norme di settore, gli indicatori di qualità. Per questo non esiste un'offerta tecnica «universale», e diffidiamo dei testi che vanno bene per tutto.",
        "Nelle pagine dei settori trovi cosa chiedono di solito le gare, gli errori che vediamo più spesso nelle relazioni e come lavora OMNIA AI in quel contesto, con i riferimenti normativi verificati sulle fonti ufficiali.",
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Altri settori",
      variante: "nota",
      paragrafi: [
        "La relazione tecnica si genera anche per gare di altri settori, ma senza lo stesso livello di specializzazione. Altri ambiti, come la ristorazione collettiva, saranno descritti qui solo quando i servizi dedicati saranno disponibili.",
      ],
    },
    {
      tipo: "cta",
      titolo: "Il tuo settore non è in elenco?",
      testo: "Raccontaci la gara a cui stai lavorando: in demo valutiamo insieme se OMNIA AI fa al caso tuo.",
      azioni: ["demo", "contatti"],
    },
  ],
};
