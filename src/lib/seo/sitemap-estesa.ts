// Voci della sitemap oltre alle pagine fisse e al registro (FASE 08 BIS). Modulo puro.
// - sotto-HUB delle guide per categoria con almeno una guida visibile (registro + CMS pubblicato);
// - contenuti del CMS PUBBLICATI e indicizzabili (mai bozze, mai archiviati: l'indice pubblico non li contiene).
// Le pagine 2, 3… degli indici NON vanno in sitemap: si raggiungono dai collegamenti di paginazione (canonical su se stesse).
import { TIPOLOGIE_CMS, ambitoConCms, type PubblicatoCms } from "./ambito";
import { ETICHETTE_CATEGORIE } from "./categorie";
import { vociSitemapMagazine } from "./magazine";
import { daIndicizzare, figlie, REGISTRO, vociSitemapRegistro } from "./registro";
import type { CategoriaGuida } from "./registro-tipi";

const PRODUZIONE = { VERCEL: "1", VERCEL_ENV: "production" };

/**
 * 86-bis: ORIGINE di ogni URL della sitemap, perché la console conti dalla STESSA fonte della sitemap pubblica, senza doppi conteggi:
 * pagine fisse del sito, pagine del registro, sotto-HUB delle guide per categoria, indici delle tipologie del CMS (HUB dinamici, solo con
 * almeno un contenuto), categorie del Magazine, contenuti del CMS.
 */
export type OrigineSitemap = "fissa" | "registro" | "categoria_guide" | "indice_cms" | "categoria_magazine" | "cms";
export type VoceSitemap = { path: string; lastModified: string; origine: OrigineSitemap };

export function vociSitemapEstese(pubblicati: PubblicatoCms[]): { path: string; lastModified: string }[] {
  return vociSitemapEsteseConOrigine(pubblicati).map(({ path, lastModified }) => ({ path, lastModified }));
}

/** Tutta la sitemap di omnia-ai.it (pagine fisse passate da src/app/sitemap.ts), con l'origine: la usano la sitemap e la console. */
export function vociSitemapOmniaAi(pubblicati: PubblicatoCms[], fisse: { path: string; lastModified: string }[]): VoceSitemap[] {
  return [
    ...fisse.map((f) => ({ path: f.path, lastModified: f.lastModified, origine: "fissa" as const })),
    ...vociSitemapRegistro().map((v) => ({ path: v.url, lastModified: v.lastModified, origine: "registro" as const })),
    ...vociSitemapEsteseConOrigine(pubblicati),
  ];
}

export function vociSitemapEsteseConOrigine(pubblicati: PubblicatoCms[]): VoceSitemap[] {
  const ambito = ambitoConCms(pubblicati);
  const urlRegistro = new Set(REGISTRO.map((s) => s.url));
  const cms = ambito.registro.filter((s) => !urlRegistro.has(s.url) && daIndicizzare(s)).map((s) => ({ path: s.url, lastModified: s.aggiornataIl, origine: "cms" as const }));
  const guideHub = REGISTRO.find((s) => s.id === "guide");
  const categorie =
    guideHub && daIndicizzare(guideHub)
      ? (Object.keys(ETICHETTE_CATEGORIE) as CategoriaGuida[]).flatMap((c) => {
          const g = figlie("guide", PRODUZIONE, ambito.registro).filter((x) => x.categoria === c);
          return g.length ? [{ path: `/guide/categoria/${c}`, lastModified: g.map((x) => x.aggiornataIl).sort().at(-1)!, origine: "categoria_guide" as const }] : [];
        })
      : [];
  // indici delle tipologie nuove del CMS (FASE 09): solo se hanno almeno un contenuto indicizzabile (altrimenti la pagina è un 404)
  const indici = (Object.entries(TIPOLOGIE_CMS) as [string, { prefisso: string; genitore: string | undefined }][])
    .filter(([, t]) => t.genitore === undefined)
    .flatMap(([, t]) => {
      const date = cms.filter((v) => v.path.startsWith(t.prefisso)).map((v) => v.lastModified);
      return date.length ? [{ path: t.prefisso.slice(0, -1), lastModified: date.sort().at(-1)!, origine: "indice_cms" as const }] : [];
    });
  // Magazine (FASE 09 M5): sotto-archivi per categoria con almeno un articolo indicizzabile (l'HUB /magazine è tra gli «indici»)
  return [...categorie, ...indici, ...vociSitemapMagazine(pubblicati).map((v) => ({ ...v, origine: "categoria_magazine" as const })), ...cms];
}
