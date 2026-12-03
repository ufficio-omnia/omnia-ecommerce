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
import type { CategoriaGuida, ContenutoPagina, Cta, Fonte, IntentoRicerca, SchedaPagina, TipoPagina } from "./registro-tipi";

export type Ambito = {
  registro: SchedaPagina[];
  contenutoDi: (id: string) => ContenutoPagina;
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
  };
};

const giorno = (iso: string) => iso.slice(0, 10);
export const idSchedaCms = (p: Pick<PubblicatoCms, "tipo" | "url">) => `cms-${p.tipo}-${p.url.split("/").pop()}`;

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
    description: d.description,
    h1: d.h1,
    canonical: p.url,
    stato: "pubblicata",
    indicizzabile: d.indicizzabile !== false,
    responsabilita: "aziendale",
    pubblicataIl: giorno(p.pubblicatoIl),
    aggiornataIl: giorno(p.aggiornatoIl),
    fonti: d.fonti ?? [],
    collegamenti: (d.collegamenti ?? []).filter((r) => r.startsWith("/") || REGISTRO.some((s) => s.id === r)),
    cta: (d.cta ?? []).slice(0, 2),
    funzionalita: [],
    priorita: "P2",
    versione: p.versione,
    genitore: t.genitore,
    sezione: t.sezione,
    etichetta: d.etichetta || d.h1,
    riassunto: d.riassunto || undefined,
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
  const contenuti = new Map<string, ContenutoPagina>(validi.flatMap((p) => (p.dati.contenuto ? [[idSchedaCms(p), p.dati.contenuto] as const] : [])));
  for (const [id, { p }] of sostituite) if (p.dati.contenuto) contenuti.set(id, p.dati.contenuto);
  const cms = new Map<string, { versione: number; contenutoId: string }>(validi.map((p) => [idSchedaCms(p), { versione: p.versione, contenutoId: p.id }]));
  for (const [id, { p }] of sostituite) cms.set(id, { versione: p.versione, contenutoId: p.id });
  return {
    registro: [...REGISTRO.map((s) => sostituite.get(s.id)?.scheda ?? s), ...schede],
    contenutoDi: (id) => contenuti.get(id) ?? contenutoRegistro(id),
    cms,
    avvisi,
  };
}
