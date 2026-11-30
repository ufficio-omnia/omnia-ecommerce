// Dati strutturati (Schema.org, JSON-LD) di omnia-ai.it, composti in un punto solo: la home, le pagine pubbliche di oggi e le future landing
// e il Magazine usano gli stessi costruttori, così l'identità dell'azienda resta identica ovunque (stessi @id, stesso nome, stessi dati).
//
// REGOLA: qui entrano SOLO dati accertati e già pubblicati sul sito (Condizioni, Privacy, piè di pagina, pagina Contatti). Niente indirizzo
// (la sede non è pubblicata), niente profili social non verificati, niente recensioni o valutazioni (non ce ne sono), niente prezzi (stanno
// nella console e cambiano: un prezzo scritto qui potrebbe contraddire /piani). La prova scripts/verifica-seo-omnia-ai.ts lo controlla.
//
// Modulo senza dipendenze di server: lo leggono anche gli script di verifica.
import { OMNIA_AI_BASE_URL } from "@/lib/zone";

export const OMNIA_AI_NOME = "OMNIA AI";

// Stessi nomi in Organization e WebSite: Google li usa per riconoscere "OMNIA AI" e le sue varianti come lo stesso sito.
export const OMNIA_AI_NOMI_ALTERNATIVI = ["OMNIA Intelligenza Artificiale", "Omnia AI"];

// Percorso pubblico dell'immagine del logo (file in public/site-omnia-ai/, servito con il prefisso).
export const OMNIA_AI_LOGO_URL = `${OMNIA_AI_BASE_URL}/site-omnia-ai/logo.png`;

// Dati societari accertati: sono gli stessi del piè di pagina («Omnia Consulting SRLS · P.IVA 02957590819»), delle Condizioni di abbonamento
// e della pagina Contatti (info@omniaitalia.com).
export const DATI_SOCIETARI = {
  ragioneSociale: "Omnia Consulting SRLS",
  partitaIva: "02957590819",
  email: "info@omniaitalia.com",
  sitoSocieta: "https://omniaitalia.com",
} as const;

export const ID_ORGANIZZAZIONE = `${OMNIA_AI_BASE_URL}/#organization`;
export const ID_SITO = `${OMNIA_AI_BASE_URL}/#website`;
export const ID_SOFTWARE = `${OMNIA_AI_BASE_URL}/#software`;

type Nodo = Record<string, unknown>;

/** URL assoluto di un percorso pubblico ("/piani" → "https://omnia-ai.it/piani"; "/" → "https://omnia-ai.it/"). */
export function urlAssoluto(percorso: string): string {
  if (!percorso.startsWith("/")) throw new Error(`percorso non pubblico: ${percorso}`);
  return `${OMNIA_AI_BASE_URL}${percorso}`;
}

export function nodoOrganizzazione(): Nodo {
  return {
    "@type": "Organization",
    "@id": ID_ORGANIZZAZIONE,
    name: OMNIA_AI_NOME,
    alternateName: OMNIA_AI_NOMI_ALTERNATIVI,
    legalName: DATI_SOCIETARI.ragioneSociale,
    vatID: DATI_SOCIETARI.partitaIva,
    email: DATI_SOCIETARI.email,
    url: OMNIA_AI_BASE_URL,
    logo: { "@type": "ImageObject", url: OMNIA_AI_LOGO_URL, width: 512, height: 512 },
    slogan: "TECH WHEN POSSIBLE. HUMAN WHEN IT MATTERS.",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: DATI_SOCIETARI.email,
      url: urlAssoluto("/contatti"),
      availableLanguage: ["it"],
    },
    // Altri profili ufficiali (LinkedIn, ecc.) si aggiungono qui SOLO dopo averne verificato l'esistenza e la titolarità.
    sameAs: [DATI_SOCIETARI.sitoSocieta],
  };
}

export function nodoSito(): Nodo {
  return {
    "@type": "WebSite",
    "@id": ID_SITO,
    name: OMNIA_AI_NOME,
    alternateName: OMNIA_AI_NOMI_ALTERNATIVI,
    url: urlAssoluto("/"),
    inLanguage: "it",
    publisher: { "@id": ID_ORGANIZZAZIONE },
  };
}

// Funzioni elencate nel SoftwareApplication: solo quelle che l'abbonamento comprende e che la home già descrive (sezione «Compreso
// nell'abbonamento»). Una funzione nuova si aggiunge qui solo quando è disponibile ai clienti.
export const FUNZIONI_SOFTWARE = [
  "Analisi dei documenti di gara: criteri, sotto-criteri, punteggi, scadenze e limite di pagine",
  "Offerta tecnica (relazione tecnica) in Word, organizzata per criterio di valutazione",
  "Tabelle, cronoprogrammi, organigrammi, schemi di processo e indicatori (KPI) nel documento",
  "Assistente per domande sui documenti di gara, con i riferimenti delle risposte",
] as const;

export function nodoSoftware(): Nodo {
  return {
    "@type": "SoftwareApplication",
    "@id": ID_SOFTWARE,
    name: OMNIA_AI_NOME,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: "it",
    url: urlAssoluto("/"),
    description:
      "OMNIA AI è il software di intelligenza artificiale per gare d'appalto: analizza bando, disciplinare e capitolato e genera l'offerta tecnica (relazione tecnica) già impaginata in Word, per gare di soft e hard facility management; per le gare di servizi di pulizia costruisce anche il piano di lavoro in Excel.",
    featureList: [...FUNZIONI_SOFTWARE],
    publisher: { "@id": ID_ORGANIZZAZIONE },
    provider: { "@id": ID_ORGANIZZAZIONE },
  };
}

export type VoceBriciola = { nome: string; percorso: string };

/** Percorso di navigazione: la home è sempre la prima voce, la pagina corrente l'ultima. */
export function nodoBriciole(voci: VoceBriciola[], percorsoPagina: string): Nodo {
  const tutte: VoceBriciola[] = [{ nome: "Home", percorso: "/" }, ...voci];
  return {
    "@type": "BreadcrumbList",
    "@id": `${urlAssoluto(percorsoPagina)}#breadcrumb`,
    itemListElement: tutte.map((v, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: v.nome,
      item: urlAssoluto(v.percorso),
    })),
  };
}

export type TipoPagina = "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage" | "FAQPage";

/** Nodo della singola pagina, legato al sito e (se c'è) alle sue briciole. */
export function nodoPagina({
  percorso,
  titolo,
  descrizione,
  tipo = "WebPage",
  conBriciole = true,
}: {
  percorso: string;
  titolo: string;
  descrizione: string;
  tipo?: TipoPagina;
  conBriciole?: boolean;
}): Nodo {
  return {
    "@type": tipo,
    "@id": `${urlAssoluto(percorso)}#webpage`,
    url: urlAssoluto(percorso),
    name: titolo,
    description: descrizione,
    inLanguage: "it",
    isPartOf: { "@id": ID_SITO },
    about: { "@id": ID_SOFTWARE },
    publisher: { "@id": ID_ORGANIZZAZIONE },
    ...(conBriciole ? { breadcrumb: { "@id": `${urlAssoluto(percorso)}#breadcrumb` } } : {}),
  };
}

/**
 * Pronto per il Magazine (non ancora usato): un articolo firmato da una persona reale, pubblicato dall'organizzazione. Le date sono quelle
 * vere di pubblicazione e di ultima revisione (AAAA-MM-GG), mai la data di oggi calcolata al volo.
 */
export function nodoArticolo({
  percorso,
  titolo,
  descrizione,
  autore,
  pubblicatoIl,
  aggiornatoIl,
}: {
  percorso: string;
  titolo: string;
  descrizione: string;
  autore: { nome: string; ruolo?: string };
  pubblicatoIl: string;
  aggiornatoIl?: string;
}): Nodo {
  const data = /^\d{4}-\d{2}-\d{2}$/;
  if (!data.test(pubblicatoIl) || (aggiornatoIl !== undefined && !data.test(aggiornatoIl))) {
    throw new Error("date dell'articolo nel formato AAAA-MM-GG");
  }
  return {
    "@type": "Article",
    "@id": `${urlAssoluto(percorso)}#article`,
    headline: titolo,
    description: descrizione,
    inLanguage: "it",
    mainEntityOfPage: { "@id": `${urlAssoluto(percorso)}#webpage` },
    author: { "@type": "Person", name: autore.nome, ...(autore.ruolo ? { jobTitle: autore.ruolo } : {}) },
    publisher: { "@id": ID_ORGANIZZAZIONE },
    datePublished: pubblicatoIl,
    dateModified: aggiornatoIl ?? pubblicatoIl,
  };
}

/** Grafo completo di una pagina pubblica interna: pagina + briciole + organizzazione e sito (così ogni pagina è autosufficiente). */
export function grafoPaginaPubblica(args: {
  percorso: string;
  titolo: string;
  descrizione: string;
  nomeBriciola: string;
  tipo?: TipoPagina;
}): Nodo {
  return {
    "@context": "https://schema.org",
    "@graph": [
      nodoPagina({ percorso: args.percorso, titolo: args.titolo, descrizione: args.descrizione, tipo: args.tipo }),
      nodoBriciole([{ nome: args.nomeBriciola, percorso: args.percorso }], args.percorso),
      nodoOrganizzazione(),
      nodoSito(),
    ],
  };
}

/** Domande frequenti VISIBILI nella pagina (mai domande nascoste o diverse dal testo mostrato). */
export function nodoFaq(percorso: string, voci: { domanda: string; risposta: string }[]): Nodo {
  return {
    "@type": "FAQPage",
    "@id": `${urlAssoluto(percorso)}#faq`,
    mainEntity: voci.map((v) => ({ "@type": "Question", name: v.domanda, acceptedAnswer: { "@type": "Answer", text: v.risposta } })),
  };
}

/** Grafo di una pagina del Master Registry: pagina, briciole su più livelli, FAQ visibili, organizzazione e sito. */
export function grafoPaginaRegistro(args: {
  percorso: string;
  titolo: string;
  descrizione: string;
  briciole: VoceBriciola[];
  tipo: TipoPagina;
  faq?: { domanda: string; risposta: string }[];
  aggiornataIl: string;
  /** Guide e articoli: nodo Article, solo con un autore reale e una data di pubblicazione. */
  articolo?: boolean;
  autore?: { nome: string; ruolo: string; url: string };
  revisore?: { nome: string; ruolo: string; url: string };
  revisionataIl?: string;
  pubblicataIl?: string;
  /** Pagine con responsabilità aziendale: author e publisher = l'organizzazione. */
  curataDaOrganizzazione?: boolean;
}): Nodo {
  const persona = (p: { nome: string; ruolo: string; url: string }) => ({ "@type": "Person", name: p.nome, jobTitle: p.ruolo, url: urlAssoluto(p.url), worksFor: { "@id": ID_ORGANIZZAZIONE } });
  const pagina = {
    ...nodoPagina({ percorso: args.percorso, titolo: args.titolo, descrizione: args.descrizione, tipo: args.tipo }),
    dateModified: args.aggiornataIl,
    ...(args.pubblicataIl ? { datePublished: args.pubblicataIl } : {}),
    // Pagine commerciali: ne risponde l'organizzazione (stesso @id del nodo Organization del grafo).
    ...(args.curataDaOrganizzazione ? { author: { "@id": ID_ORGANIZZAZIONE }, publisher: { "@id": ID_ORGANIZZAZIONE } } : {}),
    ...(args.revisore ? { reviewedBy: persona(args.revisore), ...(args.revisionataIl ? { lastReviewed: args.revisionataIl } : {}) } : {}),
  };
  const articolo =
    args.articolo && args.autore && args.pubblicataIl
      ? [
          {
            ...nodoArticolo({
              percorso: args.percorso,
              titolo: args.titolo,
              descrizione: args.descrizione,
              autore: { nome: args.autore.nome, ruolo: args.autore.ruolo },
              pubblicatoIl: args.pubblicataIl,
              aggiornatoIl: args.aggiornataIl,
            }),
            author: persona(args.autore),
          },
        ]
      : [];
  return {
    "@context": "https://schema.org",
    "@graph": [
      pagina,
      ...articolo,
      nodoBriciole(args.briciole.filter((b) => b.percorso !== "/"), args.percorso),
      ...(args.faq && args.faq.length > 0 ? [nodoFaq(args.percorso, args.faq)] : []),
      nodoOrganizzazione(),
      nodoSito(),
    ],
  };
}

/** Grafo della home: organizzazione, prodotto e sito, collegati da @id (stessi @id di sempre). */
export function grafoHome(): Nodo {
  return {
    "@context": "https://schema.org",
    "@graph": [nodoOrganizzazione(), nodoSoftware(), nodoSito()],
  };
}

/** Serializzazione sicura per <script type="application/ld+json">: "<" diventa <, nessuna stringa può chiudere il tag. */
export function serializzaJsonLd(dati: Nodo): string {
  return JSON.stringify(dati).replace(/</g, "\\u003c");
}
