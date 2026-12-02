// Indice di una tipologia NUOVA del CMS (FASE 09: articoli, soluzioni, confronti, approfondimenti, domande frequenti, casi studio).
// Esiste SOLO se c'è almeno un contenuto pubblicato di quella tipologia (CMS pubblico acceso): altrimenti 404, così nessun indice vuoto
// finisce nella sitemap o nei risultati. Stesso disegno degli HUB del registro (schede, briciole). Solo server.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/omnia-ai/page-shell";
import { paginaMetadata } from "@/lib/omnia-ai-seo";
import { TIPOLOGIE_CMS, type PubblicatoCms, type TipologiaCms } from "@/lib/seo/ambito";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";

export const INDICI_TIPOLOGIE = {
  articolo: { titolo: "Articoli", descrizione: "Articoli di OMNIA AI sulle gare d'appalto di servizi: offerta tecnica, documenti di gara e organizzazione dell'ufficio gare." },
  landing: { titolo: "Soluzioni", descrizione: "Le soluzioni di OMNIA AI per le imprese che partecipano alle gare d'appalto di servizi." },
  comparativa: { titolo: "Confronti", descrizione: "Confronti tra strumenti e metodi per preparare le gare d'appalto di servizi." },
  approfondimento: { titolo: "Approfondimenti normativi", descrizione: "Approfondimenti sulle norme dei contratti pubblici, con le fonti ufficiali citate." },
  faq: { titolo: "Domande frequenti", descrizione: "Risposte alle domande frequenti sulle gare d'appalto di servizi e su OMNIA AI." },
  caso_studio: { titolo: "Casi studio", descrizione: "Casi studio autorizzati di imprese che usano OMNIA AI." },
} as const satisfies Partial<Record<TipologiaCms, { titolo: string; descrizione: string }>>;
export type TipologiaConIndice = keyof typeof INDICI_TIPOLOGIE;

async function voci(tipo: TipologiaConIndice): Promise<PubblicatoCms[]> {
  const { pubblicati } = await indiceSicuro();
  return pubblicati.filter((p) => p.tipo === tipo && p.dati.indicizzabile !== false).sort((a, b) => b.aggiornatoIl.localeCompare(a.aggiornatoIl));
}

export async function metadataTipologia(tipo: TipologiaConIndice): Promise<Metadata> {
  if (!(await voci(tipo)).length) return {};
  const i = INDICI_TIPOLOGIE[tipo];
  return paginaMetadata({ title: i.titolo, description: i.descrizione, path: TIPOLOGIE_CMS[tipo].prefisso.slice(0, -1) });
}

export async function IndiceTipologia({ tipo }: { tipo: TipologiaConIndice }) {
  const elenco = await voci(tipo);
  if (!elenco.length) notFound();
  const i = INDICI_TIPOLOGIE[tipo];
  return (
    <PageShell>
      <nav className="omnia-seo-briciole" aria-label="Percorso">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <span aria-current="page">{i.titolo}</span>
          </li>
        </ol>
      </nav>
      <main id="contenuto">
        <section className="omnia-pagina-hero omnia-seo-hero">
          <h1>{i.titolo}</h1>
          <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
            {i.descrizione}
          </p>
        </section>
        <div className="omnia-pagina-corpo omnia-seo-corpo">
          <section className="omnia-seo-sezione">
            <ul className={`omnia-tre omnia-seo-schede${elenco.length % 2 === 0 ? " omnia-quattro" : ""}`}>
              {elenco.map((p) => (
                <li key={p.id} className="omnia-cella omnia-seo-scheda">
                  <h2 className="omnia-seo-scheda-titolo">
                    <Link href={p.url}>{p.dati.etichetta || p.dati.h1}</Link>
                  </h2>
                  <p>{p.dati.riassunto || p.dati.description}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </PageShell>
  );
}
