// Rotte condivise degli HUB paginati e delle pagine foglia (registro o CMS) di omnia-ai.it (FASE 08 BIS). Solo server.
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { paginaMetadata } from "@/lib/omnia-ai-seo";
import { idSchedaCms, schedaDaCms, schedaTrasferita, trasferibile } from "@/lib/seo/ambito";
import { ETICHETTE_CATEGORIE } from "@/lib/seo/categorie";
import { ambitoPaginaRegistro, risolviFoglia } from "@/lib/seo/cms-pubblico";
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

/**
 * Metadati di una pagina del registro: quelli del codice oppure, se la pagina è TRASFERITA al CMS e attiva (FASE 09), title e description
 * della versione pubblicata, con il marcatore di versione (stesso URL, stessa canonical, stesse regole di indicizzazione del registro).
 */
export async function metadataRegistro(id: string): Promise<Metadata> {
  const base = scheda(id);
  if (!trasferibile(base)) return metadataScheda(id);
  const { trasferita } = await ambitoPaginaRegistro(base.url);
  if (!trasferita) return metadataScheda(id);
  const sc = schedaTrasferita(base, trasferita, { url: base.url, contenutoId: trasferita.id, pubblicataIl: null, aggiornataIl: null, genitore: null });
  return {
    ...paginaMetadata({ title: sc.title, description: sc.description, path: base.canonical }),
    ...(daIndicizzare(sc) ? {} : { robots: { index: false, follow: false } }),
    other: { "omnia-cms-versione": `${trasferita.id}:${trasferita.versione}` },
  };
}

/** Metadati di una foglia: scheda del registro, oppure versione PUBBLICATA del CMS (con il marcatore di versione per la verifica). */
export async function metadataFoglia(prefisso: string, slug: string): Promise<Metadata> {
  if (!SLUG.test(slug)) return {};
  const url = `${prefisso}${slug}`;
  const s = REGISTRO.find((x) => x.url === url);
  if (s) return metadataRegistro(s.id);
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

/** Foglia (qualsiasi tipologia del CMS): registro (o la sua versione trasferita) oppure CMS pubblicato; archiviato → 404 o 308 verso la pagina scelta; inesistente → 404. */
export async function PaginaFoglia({ prefisso, slug }: { prefisso: string; slug: string }) {
  if (!SLUG.test(slug)) notFound();
  const url = `${prefisso}${slug}`;
  const s = REGISTRO.find((x) => x.url === url);
  if (s) return <PaginaRegistro id={s.id} />;
  const e = await risolviFoglia(url);
  if (e.stato === "archiviato" && e.esito === "redirect" && e.redirect) permanentRedirect(e.redirect);
  if (e.stato !== "pubblicato") notFound();
  return <PaginaRegistro id={idSchedaCms(e.pubblicato)} ambito={e.ambito} />;
}
