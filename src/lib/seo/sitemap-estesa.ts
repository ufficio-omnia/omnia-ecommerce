// Voci della sitemap oltre alle pagine fisse e al registro (FASE 08 BIS). Modulo puro.
// - sotto-HUB delle guide per categoria con almeno una guida visibile (registro + CMS pubblicato);
// - contenuti del CMS PUBBLICATI e indicizzabili (mai bozze, mai archiviati: l'indice pubblico non li contiene).
// Le pagine 2, 3… degli indici NON vanno in sitemap: si raggiungono dai collegamenti di paginazione (canonical su se stesse).
import { ambitoConCms, type PubblicatoCms } from "./ambito";
import { ETICHETTE_CATEGORIE } from "./categorie";
import { daIndicizzare, figlie, REGISTRO } from "./registro";
import type { CategoriaGuida } from "./registro-tipi";

const PRODUZIONE = { VERCEL: "1", VERCEL_ENV: "production" };

export function vociSitemapEstese(pubblicati: PubblicatoCms[]): { path: string; lastModified: string }[] {
  const ambito = ambitoConCms(pubblicati);
  const urlRegistro = new Set(REGISTRO.map((s) => s.url));
  const cms = ambito.registro.filter((s) => !urlRegistro.has(s.url) && daIndicizzare(s)).map((s) => ({ path: s.url, lastModified: s.aggiornataIl }));
  const guideHub = REGISTRO.find((s) => s.id === "guide");
  const categorie =
    guideHub && daIndicizzare(guideHub)
      ? (Object.keys(ETICHETTE_CATEGORIE) as CategoriaGuida[]).flatMap((c) => {
          const g = figlie("guide", PRODUZIONE, ambito.registro).filter((x) => x.categoria === c);
          return g.length ? [{ path: `/guide/categoria/${c}`, lastModified: g.map((x) => x.aggiornataIl).sort().at(-1)! }] : [];
        })
      : [];
  return [...categorie, ...cms];
}
