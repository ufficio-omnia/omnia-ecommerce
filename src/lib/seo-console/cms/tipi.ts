// CMS interno dei contenuti SEO (FASE 08 BIS): tipi. Modulo puro.
//
// Architettura IBRIDA (confermata dal titolare): le pagine del Master Registry restano nel repository; i nuovi contenuti nascono nel CMS.
// Un URL ha UNA sola fonte di verità (registro OPPURE CMS): un doppione è un errore bloccante.
//
// Modello delle versioni (requisito essenziale della FASE 08 BIS):
// - identificativo stabile del contenuto (id) e URL stabile una volta pubblicato;
// - versioni IMMUTABILI numerate; la versione di LAVORO (ultima) è distinta dalla versione PUBBLICATA (quella online);
// - l'approvazione lega UNA versione e la sua IMPRONTA (sha256 dei dati): si pubblica esattamente quella; qualsiasi modifica crea una
//   nuova versione e fa decadere l'approvazione;
// - concorrenza ottimistica: ogni scrittura dichiara la «revisione» letta; se nel frattempo è cambiata, l'operazione viene rifiutata.
import { createHash } from "node:crypto";
import type { ComposizionePagina, FiguraPubblica } from "@/lib/seo/ambito";
import type { ContenutoPagina, Cta, Fonte, IntentoRicerca } from "@/lib/seo/registro-tipi";
import type { Rappresentazione, SchemaScritto } from "../visual/rappresentazioni";

export const STATI_CMS = ["pianificato", "bozza", "verifica", "in_approvazione", "approvato", "pubblicato", "da_aggiornare", "archiviato"] as const;
export type StatoCms = (typeof STATI_CMS)[number];

export const ETICHETTE_STATO: Record<StatoCms, string> = {
  pianificato: "Pianificato",
  bozza: "Bozza",
  verifica: "Verifica",
  in_approvazione: "In approvazione",
  approvato: "Approvato",
  pubblicato: "Pubblicato",
  da_aggiornare: "Da aggiornare",
  archiviato: "Archiviato",
};

/**
 * Tipi pubblicabili dal CMS e loro percorsi (insieme CONTROLLATO: nessuna collisione con rotte commerciali, legali o amministrative).
 * FASE 09: dieci tipologie (il Magazine dalla M5), ognuna con il proprio prefisso (stessi prefissi dei vincoli SQL della proposta 0149 e delle rotte del sito).
 * «pagina_registro» NON è qui: è una pagina del Master Registry trasferita al CMS, nasce solo dal trasferimento controllato.
 */
export const TIPI_CMS = {
  guida: { prefisso: "/guide/", hub: "guide", etichetta: "Guida" },
  glossario: { prefisso: "/glossario/", hub: "glossario", etichetta: "Voce di glossario" },
  articolo: { prefisso: "/articoli/", hub: "articoli", etichetta: "Articolo" },
  settore: { prefisso: "/settori/", hub: "settori", etichetta: "Pagina di settore" },
  landing: { prefisso: "/soluzioni/", hub: "soluzioni", etichetta: "Landing page" },
  comparativa: { prefisso: "/confronti/", hub: "confronti", etichetta: "Pagina comparativa" },
  approfondimento: { prefisso: "/approfondimenti/", hub: "approfondimenti", etichetta: "Approfondimento normativo" },
  faq: { prefisso: "/domande-frequenti/", hub: "domande-frequenti", etichetta: "Domande frequenti" },
  caso_studio: { prefisso: "/casi-studio/", hub: "casi-studio", etichetta: "Caso studio" },
  // FASE 09 M5: OMNIA AI Magazine (categoria obbligatoria, archivio paginato, nessuna voce in menu; distinto dalla Newsletter)
  magazine: { prefisso: "/magazine/", hub: "magazine", etichetta: "Articolo del Magazine" },
} as const;
export type TipoCms = keyof typeof TIPI_CMS;
/** Tipo di un contenuto nell'archivio: una tipologia creabile oppure una pagina del registro trasferita. */
export type TipoContenuto = TipoCms | "pagina_registro";
export const ETICHETTA_PAGINA_REGISTRO = "Pagina del registro (trasferita)";
export const etichettaTipo = (t: TipoContenuto) => (t === "pagina_registro" ? ETICHETTA_PAGINA_REGISTRO : TIPI_CMS[t].etichetta);
/** Percorso dell'indice di un contenuto (per i redirect suggeriti all'archiviazione). */
export const hubDi = (t: TipoContenuto, url: string) => (t === "pagina_registro" ? "/" : `/${TIPI_CMS[t].hub}`) || url;
/** Segmenti riservati alla paginazione e alle categorie degli HUB: mai uno slug del CMS. */
export const SLUG_RISERVATI = ["pagina", "categoria"] as const;
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Chi compie un'azione. Un agente AI è sempre un attore distinto e non può approvare, pubblicare, ripubblicare, ripristinare né archiviare
 * (regole in workflow.ts e, a regime, nelle funzioni SQL). In pagina la responsabilità resta «A cura di OMNIA AI».
 */
export type Attore = { tipo: "amministratore"; id: string; email: string } | { tipo: "agente"; agente: string };
export const descriviAttore = (a: Attore) => (a.tipo === "amministratore" ? `amministratore ${a.email}` : `agente ${a.agente}`);

/**
 * Immagine o figura di una versione (FASE 09 TER: ATTIVA tramite il Visual Design). «id» = asset APPROVATO in seo_visual_asset: il sito lo
 * serve solo se questa versione è pubblicata (seo_visual_pubblico). Nessun caricamento libero, nessun bucket.
 */
export type ImmagineCms = FiguraPubblica & { provenienza: string; diritti: "proprieta" | "licenza" | "pubblico_dominio" };

/** Dati di UNA versione: tutto ciò che compare in pagina e nei metadati. Canonical = URL (derivato, non modificabile a mano). */
export type DatiVersione = {
  title: string;
  description: string;
  h1: string;
  /** Testo del collegamento negli HUB e nei correlati. */
  etichetta: string;
  riassunto: string;
  keywordPrincipale: string;
  keywordSecondarie: string[];
  intento: IntentoRicerca;
  cluster: string;
  /** Categoria del Knowledge Center (solo guide), per i sotto-HUB per categoria. */
  categoria?: string;
  /** Collegamenti interni scelti a mano: id del registro o URL del sito. */
  collegamenti: string[];
  fonti: Fonte[];
  indicizzabile: boolean;
  /** Chiamate all'azione dell'intestazione (al massimo due). */
  cta: Cta[];
  contenuto: ContenutoPagina;
  immagini?: ImmagineCms[];
  /** FASE 09 TER: composizione della pagina (Editorial Layout Architect), validata e resa SOLO con componenti del sito. */
  composizione?: ComposizionePagina;
  /** Solo casi studio: riferimento all'autorizzazione scritta del cliente (data e documento). Senza, il caso studio non si pubblica. */
  autorizzazione?: string;
  /** 86-bis: rappresentazioni grafiche PREVISTE dal piano della pagina (il controllo qualità verifica che siano state prodotte). */
  rappresentazioni?: Rappresentazione[];
  /** 86-bis: alberi decisionali e timeline scritti dallo scrittore, da cui il piano visivo genera le figure SVG deterministiche. */
  schemi?: SchemaScritto[];
};

export type EsitoArchiviazione = "404" | "redirect";

export type ContenutoCms = {
  id: string;
  url: string;
  tipo: TipoContenuto;
  stato: StatoCms;
  versioneLavoro: number;
  versioneApprovata: number | null;
  improntaApprovata: string | null;
  versionePubblicata: number | null;
  pubblicatoIl: string | null;
  archiviatoIl: string | null;
  esitoArchiviazione: EsitoArchiviazione | null;
  redirectA: string | null;
  revisione: number;
  priorita: "P1" | "P2" | "P3";
  dataPrevista: string | null;
  collaudo: boolean;
  creatoIl: string;
  aggiornatoIl: string;
  creatoDa: string;
};

/** Contenuto con i dati della versione di LAVORO (e, se diversa, di quella pubblicata). */
export type ContenutoConDati = { contenuto: ContenutoCms; lavoro: DatiVersione; pubblicata: DatiVersione | null };

export type Versione = { numero: number; il: string; da: string; motivo: string; impronta: string; derivataDa: number | null; dati: DatiVersione };
export type Evento = { il: string; da: string; azione: string; versione: number | null; daStato: string | null; aStato: string | null; nota: string | null };
export type Pubblicazione = {
  id: number;
  operazione: "pubblicazione" | "ripubblicazione" | "archiviazione";
  versione: number | null;
  url: string;
  il: string;
  da: string;
  cache: "da_invalidare" | "invalidata" | "errore";
  verifica: "da_verificare" | "ok" | "errore";
  dettaglio: string | null;
};

/** Serializzazione canonica (chiavi ordinate): stessa impronta per gli stessi dati, a prescindere dall'ordine delle proprietà. */
export function serializzaCanonica(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(serializzaCanonica).join(",")}]`;
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${serializzaCanonica(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(x);
}

export const impronta = (d: DatiVersione) => createHash("sha256").update(serializzaCanonica(d)).digest("hex");

export const urlDi = (tipo: TipoCms, slug: string) => `${TIPI_CMS[tipo].prefisso}${slug}`;
export const slugDi = (url: string) => url.split("/").pop() ?? "";
export const urlValido = (tipo: TipoCms, url: string) =>
  url.startsWith(TIPI_CMS[tipo].prefisso) && SLUG.test(slugDi(url)) && url.split("/").length === 3 && !(SLUG_RISERVATI as readonly string[]).includes(slugDi(url)) && url.length <= 120;

/** È online? Pubblicato almeno una volta e non archiviato. */
export const online = (c: ContenutoCms) => c.versionePubblicata !== null && c.archiviatoIl === null;

/**
 * Il sito pubblico mostra i contenuti del CMS? Stessa regola di cmsPubblicoAttivo (src/lib/seo/cms-pubblico.ts, verificata uguale dalla
 * batteria). FASE 08 RELEASE: in produzione resta SPENTO finché il titolare non autorizza l'attivazione; con il CMS pubblico spento la
 * console NON pubblica e NON dichiara «online» nessun contenuto del CMS.
 */
export const pubblicazioneSulSitoAttiva = (env: Record<string, string | undefined> = process.env) => env.SEO_CMS_PUBBLICO === "1";
/** Davvero visibile sul sito: pubblicato, non archiviato E con il CMS pubblico acceso. */
export const onlineSulSito = (c: ContenutoCms, attiva = pubblicazioneSulSitoAttiva()) => online(c) && attiva;
export const MESSAGGIO_PUBBLICAZIONE_SPENTA =
  "Pubblicazione sul sito disattivata: il CMS pubblico non è attivo (SEO_CMS_PUBBLICO). Bozze, editor, anteprime, versioni e approvazioni restano disponibili; la pubblicazione sarà attivata con un'autorizzazione separata.";

export function datiVuoti(tipo: TipoCms, h1: string): DatiVersione {
  return {
    title: h1,
    description: "",
    h1,
    etichetta: h1,
    riassunto: "",
    keywordPrincipale: "",
    keywordSecondarie: [],
    intento: "informativo",
    cluster: "vari",
    collegamenti: [],
    fonti: [],
    indicizzabile: true,
    cta: ["demo"],
    contenuto: {
      occhiello: TIPI_CMS[tipo].etichetta,
      sottotitolo: "",
      blocchi: [{ tipo: "cta", titolo: "Scopri OMNIA AI", testo: "La piattaforma per l'ufficio gare.", azioni: ["demo"] }],
    },
  };
}
