// Ambito di rendering del sito (FASE 08 BIS). Modulo puro.
//
// Il Master Registry (codice) resta la fonte delle sue pagine; i contenuti PUBBLICATI del CMS si aggiungono come schede in sola lettura,
// con gli stessi componenti, HUB, briciole, correlati e sitemap. Un URL ha una sola fonte: una scheda del CMS con l'URL di una pagina del
// registro viene SCARTATA (e segnalata), mai mostrata al posto della pagina del registro.
import { contenuto as contenutoRegistro } from "./contenuti";
import { REGISTRO } from "./registro";
import type { CategoriaGuida, ContenutoPagina, Cta, Fonte, IntentoRicerca, SchedaPagina } from "./registro-tipi";

export type Ambito = {
  registro: SchedaPagina[];
  contenutoDi: (id: string) => ContenutoPagina;
  /** id delle schede che vengono dal CMS (versione pubblicata). */
  cms: Map<string, { versione: number; contenutoId: string }>;
  /** Avvisi interni (es. CMS non raggiungibile, URL in conflitto con il registro): mai mostrati al pubblico. */
  avvisi: string[];
};

export const AMBITO_REGISTRO: Ambito = { registro: REGISTRO, contenutoDi: contenutoRegistro, cms: new Map(), avvisi: [] };

/** Versione pubblicata di un contenuto CMS, come la restituisce seo_cms_elenco_pubblicati / seo_cms_pubblicato. */
export type PubblicatoCms = {
  id: string;
  tipo: "guida" | "glossario";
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
  return {
    id: idSchedaCms(p),
    url: p.url,
    tipo: p.tipo,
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
    genitore: p.tipo === "guida" ? "guide" : "glossario",
    sezione: "risorse",
    etichetta: d.etichetta || d.h1,
    riassunto: d.riassunto || undefined,
    categoria: (d.categoria as CategoriaGuida | undefined) || undefined,
  };
}

/** Registro + contenuti CMS pubblicati (quelli in conflitto con un URL del registro sono scartati e segnalati). */
export function ambitoConCms(pubblicati: PubblicatoCms[], avvisi: string[] = []): Ambito {
  const urlRegistro = new Set(REGISTRO.map((s) => s.url));
  const validi = pubblicati.filter((p) => {
    if (urlRegistro.has(p.url)) {
      avvisi.push(`URL ${p.url} sia nel registro sia nel CMS: mostrata la pagina del registro (errore bloccante da correggere nella console).`);
      return false;
    }
    return true;
  });
  const schede = validi.map(schedaDaCms);
  const contenuti = new Map(validi.flatMap((p) => (p.dati.contenuto ? [[idSchedaCms(p), p.dati.contenuto] as const] : [])));
  return {
    registro: [...REGISTRO, ...schede],
    contenutoDi: (id) => contenuti.get(id) ?? contenutoRegistro(id),
    cms: new Map(validi.map((p) => [idSchedaCms(p), { versione: p.versione, contenutoId: p.id }])),
    avvisi,
  };
}
