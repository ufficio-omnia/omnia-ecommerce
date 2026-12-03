// OMNIA AI Magazine (FASE 09 M5): HUB, archivio paginato e sotto-archivi per categoria. Solo server.
// - Esiste SOLO con almeno un articolo pubblicato (CMS pubblico acceso): altrimenti 404, così nessun indice vuoto finisce in sitemap.
// - Una sola lettura dell'indice in cache (indiceSicuro): migliaia di articoli costano una query, poi tutto è calcolo in memoria.
// - Pagine da 24 schede con numeri «a finestra»; pagina oltre l'ultima o categoria vuota → 404; canonical sempre su se stessa.
// - Nessuna voce in menu o piè di pagina; distinto dalla Newsletter (nessun import, nessun modulo d'iscrizione).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/omnia-ai/page-shell";
import { Paginazione, formattaData } from "@/components/omnia-ai/seo/pagina-registro";
import { paginaMetadata } from "@/lib/omnia-ai-seo";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";
import {
  BASE_MAGAZINE,
  CATEGORIE_MAGAZINE,
  MAGAZINE,
  articoliMagazine,
  baseCategoria,
  categoriaMagazineValida,
  categorieUsate,
  paginaArchivio,
  type CategoriaMagazine,
} from "@/lib/seo/magazine";
import { ATTRIBUZIONE } from "@/lib/seo/responsabilita";

/** Solo gli articoli indicizzabili compaiono negli archivi (gli altri restano raggiungibili dal proprio URL, come le guide). */
async function articoli() {
  const { pubblicati } = await indiceSicuro();
  return articoliMagazine(pubblicati).filter((a) => a.dati.indicizzabile !== false);
}

export function categoriaDa(segmento: string): CategoriaMagazine {
  if (!categoriaMagazineValida(segmento)) notFound();
  return segmento;
}

const titoloDi = (pagina: number, categoria?: CategoriaMagazine) => {
  const t = categoria ? `${CATEGORIE_MAGAZINE[categoria]}: ${MAGAZINE.titolo}` : MAGAZINE.titolo;
  return pagina > 1 ? `${t} – pagina ${pagina}` : t;
};

export async function metadataMagazine(pagina = 1, categoria?: CategoriaMagazine): Promise<Metadata> {
  const p = paginaArchivio(await articoli(), pagina, categoria);
  if (!p) return {};
  const description = categoria ? `Articoli della categoria «${CATEGORIE_MAGAZINE[categoria]}» dell'${MAGAZINE.titolo}. A cura di OMNIA AI.` : MAGAZINE.descrizione;
  return paginaMetadata({ title: titoloDi(pagina, categoria), description, path: p.url });
}

export async function IndiceMagazine({ pagina = 1, categoria }: { pagina?: number; categoria?: CategoriaMagazine }) {
  const tutti = await articoli();
  const p = paginaArchivio(tutti, pagina, categoria);
  if (!p) notFound();
  const usate = categorieUsate(tutti);
  const titolo = categoria ? CATEGORIE_MAGAZINE[categoria] : MAGAZINE.titolo;
  return (
    <PageShell>
      <nav className="omnia-seo-briciole" aria-label="Percorso">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          {categoria || pagina > 1 ? (
            <li>
              <Link href={BASE_MAGAZINE}>Magazine</Link>
            </li>
          ) : null}
          {categoria && pagina > 1 ? (
            <li>
              <Link href={baseCategoria(categoria)}>{CATEGORIE_MAGAZINE[categoria]}</Link>
            </li>
          ) : null}
          <li>
            <span aria-current="page">{pagina > 1 ? `Pagina ${pagina}` : categoria ? CATEGORIE_MAGAZINE[categoria] : "Magazine"}</span>
          </li>
        </ol>
      </nav>
      <main id="contenuto">
        <section className="omnia-pagina-hero omnia-seo-hero">
          <h1>{pagina > 1 ? `${titolo} – pagina ${pagina}` : titolo}</h1>
          <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
            {categoria ? `Articoli della categoria «${CATEGORIE_MAGAZINE[categoria]}».` : MAGAZINE.descrizione.replace(/ A cura di OMNIA AI\.$/, "")}
          </p>
          <p className="micro" style={{ marginTop: 12 }}>
            {ATTRIBUZIONE} · {p.conteggio} {p.conteggio === 1 ? "articolo" : "articoli"}
          </p>
        </section>
        <div className="omnia-pagina-corpo omnia-seo-corpo">
          {usate.length > 1 && (
            <nav className="omnia-cpv-esempi" aria-label="Categorie del Magazine">
              <Link className="omnia-cpv-chip" href={BASE_MAGAZINE} aria-current={!categoria ? "page" : undefined}>
                Tutti
              </Link>
              {usate.map((c) => (
                <Link key={c.categoria} className="omnia-cpv-chip" href={baseCategoria(c.categoria)} aria-current={c.categoria === categoria ? "page" : undefined}>
                  {CATEGORIE_MAGAZINE[c.categoria]} ({c.articoli})
                </Link>
              ))}
            </nav>
          )}
          <section className="omnia-seo-sezione" aria-label={`Articoli (${p.conteggio})`}>
            <ul className="omnia-tre omnia-seo-schede">
              {p.articoli.map((a) => (
                <li key={a.id} className="omnia-cella omnia-seo-scheda">
                  <p className="omnia-occhiello">{categoriaMagazineValida(a.dati.categoria) ? CATEGORIE_MAGAZINE[a.dati.categoria] : "Magazine"}</p>
                  <h2 className="omnia-seo-scheda-titolo">
                    <Link href={a.url}>{a.dati.etichetta || a.dati.h1}</Link>
                  </h2>
                  <p>{a.dati.riassunto || a.dati.description}</p>
                  <p className="micro" style={{ textAlign: "left" }}>
                    <time dateTime={a.pubblicatoIl.slice(0, 10)}>{formattaData(a.pubblicatoIl.slice(0, 10))}</time> · {ATTRIBUZIONE}
                  </p>
                </li>
              ))}
            </ul>
            <Paginazione base={p.base} corrente={p.pagina} totale={p.totale} />
          </section>
        </div>
      </main>
    </PageShell>
  );
}
