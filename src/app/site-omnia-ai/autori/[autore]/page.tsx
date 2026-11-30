import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/omnia-ai/page-shell";
import DatiStrutturati from "@/components/omnia-ai/dati-strutturati";
import { paginaMetadata } from "@/lib/omnia-ai-seo";
import { AUTORI, profilo, profiloPubblicabile } from "@/lib/seo/autori";
import { REGISTRO, visibile } from "@/lib/seo/registro";
import { ID_ORGANIZZAZIONE, urlAssoluto } from "@/lib/omnia-ai-dati-strutturati";

// Profilo pubblico di un autore o revisore (FASE 03 BIS). Esistono SOLO le pagine dei profili reali con consenso alla pubblicazione
// (autori.ts): oggi l'elenco è vuoto, quindi ogni /autori/<id> risponde 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return AUTORI.filter(profiloPubblicabile).map((p) => ({ autore: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ autore: string }> }): Promise<Metadata> {
  const p = profilo((await params).autore);
  if (!p || !profiloPubblicabile(p)) return {};
  return paginaMetadata({ title: `${p.nome}, ${p.ruolo} — OMNIA AI`, description: p.presentazione.slice(0, 155), path: `/autori/${p.id}` });
}

export default async function PaginaAutore({ params }: { params: Promise<{ autore: string }> }) {
  const p = profilo((await params).autore);
  if (!p || !profiloPubblicabile(p)) notFound();
  const pagine = REGISTRO.filter((s) => (s.autore === p.id || s.revisore === p.id) && visibile(s, process.env));
  return (
    <PageShell>
      <DatiStrutturati
        dati={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          mainEntity: { "@type": "Person", name: p.nome, jobTitle: p.ruolo, description: p.presentazione, url: urlAssoluto(`/autori/${p.id}`), worksFor: { "@id": ID_ORGANIZZAZIONE }, sameAs: p.riferimenti.map((r) => r.url), knowsAbout: p.competenze },
        }}
      />
      <main id="contenuto">
        <section className="omnia-pagina-hero">
          <p className="omnia-occhiello omnia-occhiello-centro">Autori e revisori</p>
          <h1>{p.nome}</h1>
          <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
            {p.ruolo}
          </p>
        </section>
        <div className="omnia-pagina-corpo omnia-seo-corpo">
          <section className="omnia-seo-sezione">
            <div className="omnia-prosa omnia-seo-prosa">
              <p>{p.presentazione}</p>
            </div>
          </section>
          <section className="omnia-seo-sezione">
            <h2>Competenze</h2>
            <ul className="omnia-elenco omnia-seo-elenco">
              {p.competenze.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
          <section className="omnia-seo-sezione">
            <h2>Esperienza</h2>
            <ul className="omnia-elenco omnia-seo-elenco">
              {p.esperienza.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </section>
          {p.titoli.length > 0 && (
            <section className="omnia-seo-sezione">
              <h2>Titoli e abilitazioni</h2>
              <ul className="omnia-elenco omnia-seo-elenco">
                {p.titoli.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}
          {p.riferimenti.length > 0 && (
            <section className="omnia-seo-sezione omnia-seo-fonti">
              <h2>Riferimenti</h2>
              <ul>
                {p.riferimenti.map((r) => (
                  <li key={r.url}>
                    <a href={r.url} rel="noopener" target="_blank">
                      {r.etichetta}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {pagine.length > 0 && (
            <section className="omnia-seo-sezione">
              <h2>Contenuti curati</h2>
              <ul className="omnia-seo-correlati">
                {pagine.map((s) => (
                  <li key={s.id}>
                    <Link href={s.url}>{s.etichetta}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
    </PageShell>
  );
}
