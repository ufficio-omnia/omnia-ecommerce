// Ambito di rendering del sito (FASE 08 BIS). Modulo puro.
//
// Il Master Registry (codice) resta la fonte delle sue pagine; i contenuti PUBBLICATI del CMS si aggiungono come schede in sola lettura,
// con gli stessi componenti, HUB, briciole, correlati e sitemap. Un URL ha una sola fonte: una scheda del CMS con l'URL di una pagina del
// registro viene SCARTATA (e segnalata), mai mostrata al posto della pagina del registro.
// FASE 09 (trasferimento controllato): UNICA eccezione, una pagina del registro TRASFERITA (tipo «pagina_registro», trasferimento attivo,
// stesso contenuto): la scheda del registro resta (id, struttura, genitore, sezione) e i TESTI e i metadati editoriali vengono dalla
// versione pubblicata del CMS; la data di pubblicazione resta quella originale.
import { contenuto as contenutoRegistro } from "./contenuti";
import { correlatiDiTutti } from "./magazine";
import { REGISTRO } from "./registro";
import { senzaDidascalieDoppie, senzaSigle, senzaSigleIn, senzaTitoliDoppi } from "./sigle";
import type { CategoriaGuida, ContenutoPagina, Cta, Fonte, IntentoRicerca, SchedaPagina, TipoPagina } from "./registro-tipi";

/**
 * FASE 09 TER - figura pubblicabile di una pagina del CMS: un asset APPROVATO del Visual Design servito da /media/seo/<id> (solo se la
 * versione che lo contiene è pubblicata). SVG = componente deterministico; WebP = immagine con varianti per larghezza.
 */
export type FiguraPubblica = {
  id: string;
  tipo: "immagine" | "hero" | "illustrazione" | "infografica" | "diagramma" | "schema" | "tabella" | "confronto" | "checklist";
  testoAlternativo: string;
  didascalia?: string;
  larghezza?: number;
  altezza?: number;
  mime?: "image/webp" | "image/svg+xml";
  varianti?: number[];
  /** AUT-3: dimensioni della variante MOBILE verticale di un componente SVG (servita con <picture> sotto i 640 px). */
  mobile?: { larghezza: number; altezza: number };
};
/**
 * FASE 09 TER - composizione di una pagina (Editorial Layout Architect): SOLO riferimenti a blocchi e figure già validati, mai HTML o stile.
 * ordine = permutazione degli indici dei blocchi; colonne = coppie di blocchi affiancati su desktop (impilati su mobile);
 * figure = figura dopo il blocco di indice «dopo»; hero = figura di apertura.
 */
export type ComposizionePagina = { modello: string; ordine: number[]; colonne: [number, number][]; hero: string | null; figure: { id: string; dopo: number }[] };
/** Figure e composizione di una pagina del CMS, se presenti e coerenti. */
export type VisualiPagina = { figure: FiguraPubblica[]; composizione: ComposizionePagina | null };

export type Ambito = {
  registro: SchedaPagina[];
  contenutoDi: (id: string) => ContenutoPagina;
  /** FASE 09 TER: figure e composizione delle pagine del CMS (assente = nessuna figura, ordine del testo). */
  visualiDi?: (id: string) => VisualiPagina | null;
  /** id delle schede che vengono dal CMS (versione pubblicata). */
  cms: Map<string, { versione: number; contenutoId: string }>;
  /** Avvisi interni (es. CMS non raggiungibile, URL in conflitto con il registro): mai mostrati al pubblico. */
  avvisi: string[];
};

export const AMBITO_REGISTRO: Ambito = { registro: REGISTRO, contenutoDi: contenutoRegistro, cms: new Map(), avvisi: [] };

/** Tipologie del CMS (FASE 09): ognuna con il proprio prefisso; «pagina_registro» = pagina del registro trasferita (stesso URL). */
export const TIPOLOGIE_CMS = {
  guida: { prefisso: "/guide/", genitore: "guide", tipoPagina: "guida", sezione: "risorse" },
  glossario: { prefisso: "/glossario/", genitore: "glossario", tipoPagina: "glossario", sezione: "risorse" },
  articolo: { prefisso: "/articoli/", genitore: undefined, tipoPagina: "guida", sezione: "risorse" },
  settore: { prefisso: "/settori/", genitore: "settori", tipoPagina: "settore", sezione: "settori" },
  landing: { prefisso: "/soluzioni/", genitore: undefined, tipoPagina: "soluzione", sezione: "soluzioni" },
  comparativa: { prefisso: "/confronti/", genitore: undefined, tipoPagina: "soluzione", sezione: "soluzioni" },
  approfondimento: { prefisso: "/approfondimenti/", genitore: undefined, tipoPagina: "guida", sezione: "risorse" },
  faq: { prefisso: "/domande-frequenti/", genitore: undefined, tipoPagina: "guida", sezione: "risorse" },
  caso_studio: { prefisso: "/casi-studio/", genitore: undefined, tipoPagina: "soluzione", sezione: "azienda" },
  // FASE 09 M5: OMNIA AI Magazine (HUB, archivio e categorie propri in magazine.ts; nessuna voce in menu o piè di pagina)
  magazine: { prefisso: "/magazine/", genitore: undefined, tipoPagina: "guida", sezione: "risorse" },
} as const satisfies Record<string, { prefisso: string; genitore: string | undefined; tipoPagina: TipoPagina; sezione: SchedaPagina["sezione"] }>;
export type TipologiaCms = keyof typeof TIPOLOGIE_CMS;
export type TipoContenutoCms = TipologiaCms | "pagina_registro";

/** Trasferimento ATTIVO di una pagina del registro (seo_trasferimenti_attivi): solo dati pubblicabili. */
export type TrasferitoCms = { url: string; contenutoId: string; pubblicataIl: string | null; aggiornataIl: string | null; genitore: string | null };

/** Versione pubblicata di un contenuto CMS, come la restituisce seo_cms_elenco_pubblicati / seo_cms_pubblicato. */
export type PubblicatoCms = {
  id: string;
  tipo: TipoContenutoCms;
  url: string;
  versione: number;
  pubblicatoIl: string;
  aggiornatoIl: string;
  dati: {
    title: string;
    description: string;
    h1: string;
    etichetta: string;
    riassunto?: string;
    keywordPrincipale: string;
    keywordSecondarie?: string[];
    intento?: IntentoRicerca;
    cluster?: string;
    categoria?: string;
    collegamenti?: string[];
    fonti?: Fonte[];
    indicizzabile?: boolean;
    cta?: Cta[];
    contenuto?: ContenutoPagina;
    immagini?: FiguraPubblica[];
    composizione?: ComposizionePagina;
  };
};

const giorno = (iso: string) => iso.slice(0, 10);
export const idSchedaCms = (p: Pick<PubblicatoCms, "tipo" | "url">) => `cms-${p.tipo}-${p.url.split("/").pop()}`;

/**
 * Collegamenti di un contenuto del CMS (17/12): il motore li scrive come PERCORSI («/guide/clausola-sociale»). Un percorso di una pagina
 * del registro diventa il suo id, così la pagina mostra titolo e descrizione (mai l'indirizzo come testo) e, se quella pagina non è
 * visibile, nessun collegamento (mai una 404). Gli altri percorsi restano com'erano.
 */
export const idCollegamento = (rif: string) => (rif.startsWith("/") ? (REGISTRO.find((s) => s.url === rif.replace(/(.)\/$/, "$1"))?.id ?? rif) : rif);

export function schedaDaCms(p: PubblicatoCms): SchedaPagina {
  const d = p.dati;
  const t = TIPOLOGIE_CMS[p.tipo === "pagina_registro" ? "guida" : p.tipo];
  return {
    id: idSchedaCms(p),
    url: p.url,
    tipo: t.tipoPagina,
    cluster: d.cluster ?? "vari",
    keywordPrincipale: d.keywordPrincipale,
    keywordSecondarie: d.keywordSecondarie ?? [],
    intento: d.intento ?? "informativo",
    title: d.title,
    description: senzaSigle(d.description),
    h1: d.h1,
    canonical: p.url,
    stato: "pubblicata",
    indicizzabile: d.indicizzabile !== false,
    responsabilita: "aziendale",
    pubblicataIl: giorno(p.pubblicatoIl),
    aggiornataIl: giorno(p.aggiornatoIl),
    fonti: d.fonti ?? [],
    collegamenti: [...new Set((d.collegamenti ?? []).filter((r) => r.startsWith("/") || REGISTRO.some((s) => s.id === r)).map(idCollegamento))],
    cta: (d.cta ?? []).slice(0, 2),
    funzionalita: [],
    priorita: "P2",
    versione: p.versione,
    genitore: t.genitore,
    sezione: t.sezione,
    etichetta: d.etichetta || d.h1,
    riassunto: d.riassunto ? senzaSigle(d.riassunto) : undefined,
    categoria: (d.categoria as CategoriaGuida | undefined) || undefined,
  };
}

/** Pagine del registro trasferibili al CMS: mai gli strumenti (codice) né gli HUB (indici generati). */
export const trasferibile = (s: Pick<SchedaPagina, "tipo">) => s.tipo !== "strumento" && s.tipo !== "hub";

/** Scheda del registro con i testi della versione pubblicata del CMS (pagina trasferita): struttura e data originale dal registro. */
export function schedaTrasferita(base: SchedaPagina, p: PubblicatoCms, t: TrasferitoCms): SchedaPagina {
  const d = p.dati;
  return {
    ...base,
    title: d.title,
    description: d.description,
    h1: d.h1,
    etichetta: d.etichetta || base.etichetta,
    riassunto: d.riassunto || base.riassunto,
    keywordPrincipale: d.keywordPrincipale || base.keywordPrincipale,
    keywordSecondarie: d.keywordSecondarie ?? base.keywordSecondarie,
    intento: d.intento ?? base.intento,
    fonti: d.fonti ?? base.fonti,
    collegamenti: (d.collegamenti ?? base.collegamenti).filter((r) => r.startsWith("/") || REGISTRO.some((s) => s.id === r)),
    cta: (d.cta ?? base.cta).slice(0, 2),
    indicizzabile: base.indicizzabile && d.indicizzabile !== false,
    pubblicataIl: t.pubblicataIl ?? base.pubblicataIl,
    // la prima versione è la copia fedele: la data di aggiornamento cambia solo quando il testo cambia davvero nel CMS
    aggiornataIl: p.versione > 1 ? giorno(p.aggiornatoIl) : (t.aggiornataIl ?? base.aggiornataIl),
  };
}

/**
 * Registro + contenuti CMS pubblicati. Quelli in conflitto con un URL del registro sono scartati e segnalati, TRANNE le pagine del
 * registro trasferite (tipo «pagina_registro» con trasferimento attivo sullo stesso contenuto), che sostituiscono i testi della scheda.
 * Una «pagina_registro» senza trasferimento attivo non compare mai (né negli indici, né come pagina).
 */
export function ambitoConCms(pubblicati: PubblicatoCms[], avvisi: string[] = [], trasferiti: TrasferitoCms[] = []): Ambito {
  const urlRegistro = new Set(REGISTRO.map((s) => s.url));
  const attivi = new Map(trasferiti.map((t) => [t.url, t]));
  const sostituite = new Map<string, { scheda: SchedaPagina; p: PubblicatoCms }>();
  const validi = pubblicati.filter((p) => {
    if (p.tipo === "pagina_registro") {
      const t = attivi.get(p.url);
      const base = REGISTRO.find((s) => s.url === p.url);
      if (t && base && trasferibile(base) && t.contenutoId === p.id) sostituite.set(base.id, { scheda: schedaTrasferita(base, p, t), p });
      return false;
    }
    if (urlRegistro.has(p.url)) {
      avvisi.push(`URL ${p.url} sia nel registro sia nel CMS: mostrata la pagina del registro (errore bloccante da correggere nella console).`);
      return false;
    }
    return true;
  });
  const schede = validi.map(schedaDaCms);
  // Magazine (FASE 09 M5): correlati deterministici per ogni articolo (le tipologie senza HUB non hanno «sorelle» nel registro)
  const perUrl = new Map(schede.map((x) => [x.url, x]));
  for (const [url, correlati] of correlatiDiTutti(validi)) {
    const sc = perUrl.get(url);
    if (sc) sc.correlati = correlati.map(idSchedaCms);
  }
  const contenuti = new Map<string, ContenutoPagina>(validi.flatMap((p) => (p.dati.contenuto ? [[idSchedaCms(p), senzaTitoliDoppi(senzaSigleIn(p.dati.contenuto))] as const] : [])));
  for (const [id, { p }] of sostituite) if (p.dati.contenuto) contenuti.set(id, senzaTitoliDoppi(senzaSigleIn(p.dati.contenuto)));
  const cms = new Map<string, { versione: number; contenutoId: string }>(validi.map((p) => [idSchedaCms(p), { versione: p.versione, contenutoId: p.id }]));
  for (const [id, { p }] of sostituite) cms.set(id, { versione: p.versione, contenutoId: p.id });
  const visuali = new Map<string, VisualiPagina>();
  for (const p of validi) {
    const v = visualiValidi({ ...p.dati, immagini: senzaDidascalieDoppie(p.dati.immagini, p.dati.contenuto?.blocchi) }, p.dati.contenuto?.blocchi.length ?? 0);
    if (v) visuali.set(idSchedaCms(p), v);
  }
  for (const [id, { p }] of sostituite) {
    const v = visualiValidi({ ...p.dati, immagini: senzaDidascalieDoppie(p.dati.immagini, p.dati.contenuto?.blocchi) }, p.dati.contenuto?.blocchi.length ?? 0);
    if (v) visuali.set(id, v);
  }
  return {
    registro: [...REGISTRO.map((s) => sostituite.get(s.id)?.scheda ?? s), ...schede],
    contenutoDi: (id) => contenuti.get(id) ?? contenutoRegistro(id),
    visualiDi: (id) => visuali.get(id) ?? null,
    cms,
    avvisi,
  };
}

const TIPI_FIGURA = new Set<FiguraPubblica["tipo"]>(["immagine", "hero", "illustrazione", "infografica", "diagramma", "schema", "tabella", "confronto", "checklist"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/**
 * Difesa in profondità sul SITO (la console ha già validato): figure con id UUID, tipo e testo alternativo; composizione = permutazione
 * esatta dei blocchi, colonne tra blocchi consecutivi e non ripetuti, figure solo tra quelle della versione. Qualcosa non torna → si
 * mostra il testo nell'ordine originale, senza composizione (mai una pagina rotta).
 */
export function visualiValidi(d: Pick<PubblicatoCms["dati"], "immagini" | "composizione">, nBlocchi: number): VisualiPagina | null {
  const figure: FiguraPubblica[] = (Array.isArray(d.immagini) ? d.immagini : [])
    .filter((f) => f && UUID.test(f.id) && TIPI_FIGURA.has(f.tipo) && typeof f.testoAlternativo === "string" && f.testoAlternativo.trim().length >= 5)
    .slice(0, 8)
    .map((f) => ({
      id: f.id,
      tipo: f.tipo,
      testoAlternativo: f.testoAlternativo.slice(0, 300),
      didascalia: typeof f.didascalia === "string" ? f.didascalia.slice(0, 300) : undefined,
      larghezza: Number.isInteger(f.larghezza) ? f.larghezza : undefined,
      altezza: Number.isInteger(f.altezza) ? f.altezza : undefined,
      mime: f.mime === "image/svg+xml" ? "image/svg+xml" : "image/webp",
      varianti: (Array.isArray(f.varianti) ? f.varianti : []).filter((w) => Number.isInteger(w) && w >= 16 && w <= 4096).slice(0, 6),
      ...(f.mobile && Number.isInteger(f.mobile.larghezza) && Number.isInteger(f.mobile.altezza) && f.mobile.larghezza >= 16 && f.mobile.larghezza <= 4096 && f.mobile.altezza >= 16 && f.mobile.altezza <= 8192
        ? { mobile: { larghezza: f.mobile.larghezza, altezza: f.mobile.altezza } }
        : {}),
    }));
  if (!figure.length && !d.composizione) return null;
  const ids = new Set(figure.map((f) => f.id));
  const c = d.composizione;
  let composizione: ComposizionePagina | null = null;
  if (c && Array.isArray(c.ordine) && c.ordine.length === nBlocchi && new Set(c.ordine).size === nBlocchi && c.ordine.every((i) => Number.isInteger(i) && i >= 0 && i < nBlocchi)) {
    const usati = new Set<number>();
    const colonne = (Array.isArray(c.colonne) ? c.colonne : []).filter((x): x is [number, number] => {
      const ok = Array.isArray(x) && x.length === 2 && x.every((i) => Number.isInteger(i) && i >= 0 && i < nBlocchi && !usati.has(i)) && c.ordine.indexOf(x[1]) === c.ordine.indexOf(x[0]) + 1;
      if (ok) x.forEach((i) => usati.add(i));
      return ok;
    });
    const hero = typeof c.hero === "string" && figure.find((f) => f.id === c.hero)?.tipo === "hero" ? c.hero : null;
    composizione = {
      modello: typeof c.modello === "string" ? c.modello.slice(0, 40) : "guida",
      ordine: c.ordine,
      colonne,
      hero,
      figure: (Array.isArray(c.figure) ? c.figure : []).filter((f) => f && ids.has(f.id) && f.id !== hero && Number.isInteger(f.dopo) && f.dopo >= 0 && f.dopo < nBlocchi).slice(0, 8),
    };
  }
  return { figure, composizione };
}
