// Voci della barra laterale, nell'ordine di priorità del lavoro. `pronto: false`
// = sezione prevista ma non ancora costruita: appare spenta, con "presto", e
// non è un link. Ogni blocco che la realizza porta la voce a `pronto: true`.

export type VoceNavigazione = { href: string; etichetta: string; pronto: boolean };
export type GruppoNavigazione = { titolo: string | null; voci: VoceNavigazione[] };

export const NAVIGAZIONE: GruppoNavigazione[] = [
  {
    titolo: null,
    voci: [{ href: "/", etichetta: "Panoramica", pronto: true }],
  },
  {
    titolo: "Da fare",
    voci: [
      { href: "/bonifici", etichetta: "Bonifici", pronto: true },
      { href: "/fatturazione", etichetta: "Da fatturare", pronto: true },
    ],
  },
  {
    titolo: "Numeri",
    voci: [
      { href: "/costi", etichetta: "Costi e margini", pronto: true },
      { href: "/ricavi", etichetta: "Ricavi", pronto: true },
      { href: "/abbonamenti", etichetta: "Abbonamenti", pronto: true },
      { href: "/crediti", etichetta: "Crediti", pronto: true },
      { href: "/demo", etichetta: "DEMO e Google Ads", pronto: true },
    ],
  },
  {
    titolo: "Anagrafiche",
    voci: [
      { href: "/ordini", etichetta: "Ordini", pronto: true },
      { href: "/utenti", etichetta: "Utenti", pronto: true },
      { href: "/prodotti", etichetta: "Prodotti e sconti", pronto: true },
    ],
  },
  {
    titolo: "Crescita",
    voci: [{ href: "/seo-geo", etichetta: "SEO & GEO", pronto: true }],
  },
  {
    titolo: "Comunicazioni",
    voci: [
      { href: "/newsletter", etichetta: "Newsletter & Comunicazioni", pronto: true },
      { href: "/gestione-demo", etichetta: "Gestione Demo", pronto: true },
      { href: "/anteprima-gratuita", etichetta: "Anteprima gratuita", pronto: true },
    ],
  },
  {
    titolo: "Sistema",
    voci: [
      { href: "/prezzi", etichetta: "Piani e prezzi", pronto: true },
      { href: "/piano-lavoro", etichetta: "Piano di lavoro e pacchetti", pronto: true },
      { href: "/copertina", etichetta: "Copertina", pronto: true },
      { href: "/knowledge-base", etichetta: "Knowledge base AI", pronto: true },
      { href: "/tender-intelligence", etichetta: "Tender Intelligence", pronto: true },
      { href: "/accessi-dati", etichetta: "Accessi ai dati", pronto: true },
      { href: "/impostazioni", etichetta: "Impostazioni", pronto: true },
    ],
  },
];
