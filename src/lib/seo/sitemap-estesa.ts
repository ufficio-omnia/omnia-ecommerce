// Voci della sitemap oltre alle pagine fisse e al registro (FASE 08 BIS). Modulo puro.
// - sotto-HUB delle guide per categoria con almeno una guida visibile (registro + CMS pubblicato);
// - contenuti del CMS PUBBLICATI e indicizzabili (mai bozze, mai archiviati: l'indice pubblico non li contiene).
// Le pagine 2, 3… degli indici NON vanno in sitemap: si raggiungono dai collegamenti di paginazione (canonical su se stesse).
import { TIPOLOGIE_CMS, ambitoConCms, type PubblicatoCms } from "./ambito";
import { ETICHETTE_CATEGORIE } from "./categorie";
import { vociSitemapMagazine } from "./magazine";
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
  // indici delle tipologie nuove del CMS (FASE 09): solo se hanno almeno un contenuto indicizzabile (altrimenti la pagina è un 404)
  const indici = (Object.entries(TIPOLOGIE_CMS) as [string, { prefisso: string; genitore: string | undefined }][])
    .filter(([, t]) => t.genitore === undefined)
    .flatMap(([, t]) => {
      const date = cms.filter((v) => v.path.startsWith(t.prefisso)).map((v) => v.lastModified);
      return date.length ? [{ path: t.prefisso.slice(0, -1), lastModified: date.sort().at(-1)! }] : [];
    });
  // Magazine (FASE 09 M5): sotto-archivi per categoria con almeno un articolo indicizzabile (l'HUB /magazine è tra gli «indici»)
  return [...categorie, ...indici, ...vociSitemapMagazine(pubblicati), ...cms];
}
