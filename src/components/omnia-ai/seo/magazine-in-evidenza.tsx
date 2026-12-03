// «Dal Magazine» nell'HUB pubblico delle Guide (FASE 09 BIS): il percorso HTML verso l'OMNIA AI Magazine, così non è raggiungibile solo
// dalla sitemap. Compare SOLO con almeno un articolo pubblicato e indicizzabile (CMS pubblico acceso): altrimenti nulla, nessun link a una
// pagina 404. Nessuna voce in header o footer. Una sola lettura dell'indice in cache (la stessa del Magazine).
import Link from "next/link";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";
import { articoliMagazine, BASE_MAGAZINE, CATEGORIE_MAGAZINE, categoriaMagazineValida, MAGAZINE } from "@/lib/seo/magazine";
import { ATTRIBUZIONE } from "@/lib/seo/responsabilita";

export const ARTICOLI_IN_EVIDENZA = 3;

export default async function MagazineInEvidenza() {
  const { pubblicati } = await indiceSicuro();
  const articoli = articoliMagazine(pubblicati).filter((a) => a.dati.indicizzabile !== false);
  if (!articoli.length) return null;
  return (
    <section className="omnia-seo-sezione" aria-labelledby="omnia-dal-magazine">
      <h2 id="omnia-dal-magazine">Dal {MAGAZINE.titolo}</h2>
      <ul className="omnia-seo-correlati-schede">
        {articoli.slice(0, ARTICOLI_IN_EVIDENZA).map((a) => {
          const c = a.dati.categoria;
          return (
            <li key={a.url}>
              <Link href={a.url}>{a.dati.h1 || a.dati.title}</Link>
              <p>{categoriaMagazineValida(c) ? `${CATEGORIE_MAGAZINE[c]} · ` : ""}{ATTRIBUZIONE}</p>
            </li>
          );
        })}
      </ul>
      <p>
        <Link href={BASE_MAGAZINE}>Tutti gli articoli del Magazine →</Link>
      </p>
    </section>
  );
}
