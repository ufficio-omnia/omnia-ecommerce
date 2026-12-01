// Rotte condivise degli HUB paginati e delle pagine foglia (registro o CMS) di omnia-ai.it (FASE 08 BIS). Solo server.
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { paginaMetadata } from "@/lib/omnia-ai-seo";
import { idSchedaCms, schedaDaCms } from "@/lib/seo/ambito";
import { ETICHETTE_CATEGORIE } from "@/lib/seo/categorie";
import { risolviFoglia } from "@/lib/seo/cms-pubblico";
import { metadataScheda } from "@/lib/seo/pagina-metadata";
import { leggiNumeroPagina, urlPagina } from "@/lib/seo/paginazione";
import { daIndicizzare, REGISTRO, scheda, visibile } from "@/lib/seo/registro";
import type { CategoriaGuida } from "@/lib/seo/registro-tipi";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function categoriaValida(c: string): c is CategoriaGuida {
  return Object.hasOwn(ETICHETTE_CATEGORIE, c);
}

/** Metadati di una pagina di un indice: canonical su SE STESSA, titolo con il numero di pagina, stesse regole di indicizzazione dell'HUB. */
export function metadataIndice(hubId: string, pagina: number, categoria?: CategoriaGuida): Metadata {
  const s = scheda(hubId);
  const base = categoria ? `${s.url}/categoria/${categoria}` : s.url;
  const titoloBase = categoria ? `${ETICHETTE_CATEGORIE[categoria]}: ${s.etichetta}` : s.title;
  const title = pagina > 1 ? `${titoloBase} – pagina ${pagina}` : titoloBase;
  const description = categoria ? `${s.etichetta} della categoria «${ETICHETTE_CATEGORIE[categoria]}»: ${s.description}`.slice(0, 160) : s.description;
  return { ...paginaMetadata({ title, description, path: urlPagina(base, pagina) }), ...(daIndicizzare(s) ? {} : { robots: { index: false, follow: false } }) };
}

/** Segmento «n» di /pagina/<n>: solo interi ≥ 2 (la pagina 1 è l'HUB stesso, /pagina/1 non esiste). */
export function numeroDa(segmento: string): number {
  const n = leggiNumeroPagina(segmento);
  if (n === null) notFound();
  return n;
}

export async function PaginaIndice({ hubId, pagina = 1, categoria }: { hubId: string; pagina?: number; categoria?: CategoriaGuida }) {
  const s = scheda(hubId);
  if (!visibile(s, process.env)) notFound();
  return <PaginaRegistro id={hubId} pagina={pagina} categoria={categoria} />;
}

/** Metadati di una foglia: scheda del registro, oppure versione PUBBLICATA del CMS (con il marcatore di versione per la verifica). */
export async function metadataFoglia(prefisso: "/guide/" | "/glossario/", slug: string): Promise<Metadata> {
  if (!SLUG.test(slug)) return {};
  const url = `${prefisso}${slug}`;
  const s = REGISTRO.find((x) => x.url === url);
  if (s) return metadataScheda(s.id);
  const e = await risolviFoglia(url);
  if (e.stato !== "pubblicato") return {};
  const sc = schedaDaCms(e.pubblicato);
  return {
    ...paginaMetadata({ title: sc.title, description: sc.description, path: sc.canonical }),
    ...(sc.indicizzabile ? {} : { robots: { index: false, follow: true } }),
    // marcatore pubblico e innocuo (identificativo e numero di versione): la console verifica che l'URL serva ESATTAMENTE la versione pubblicata
    other: { "omnia-cms-versione": `${e.pubblicato.id}:${e.pubblicato.versione}` },
  };
}

/** Foglia: registro (immutato) oppure CMS pubblicato; archiviato → 404 o 308 verso la pagina scelta; inesistente → 404. */
export async function PaginaFoglia({ prefisso, slug }: { prefisso: "/guide/" | "/glossario/"; slug: string }) {
  if (!SLUG.test(slug)) notFound();
  const url = `${prefisso}${slug}`;
  const s = REGISTRO.find((x) => x.url === url);
  if (s) return <PaginaRegistro id={s.id} />;
  const e = await risolviFoglia(url);
  if (e.stato === "archiviato" && e.esito === "redirect" && e.redirect) permanentRedirect(e.redirect);
  if (e.stato !== "pubblicato") notFound();
  return <PaginaRegistro id={idSchedaCms(e.pubblicato)} ambito={e.ambito} />;
}
