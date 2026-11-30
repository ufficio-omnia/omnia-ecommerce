import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageShell from "@/components/omnia-ai/page-shell";
import DatiStrutturati from "@/components/omnia-ai/dati-strutturati";
import FaqAccordion from "@/components/omnia-ai/faq-accordion";
import {
  grafoPaginaRegistro,
  type TipoPagina as TipoSchema,
} from "@/lib/omnia-ai-dati-strutturati";
import {
  briciole,
  figlie,
  risolviCollegamento,
  scheda,
  visibile,
} from "@/lib/seo/registro";
import { contenuto } from "@/lib/seo/contenuti";
import type { Blocco, Cta, SchedaPagina } from "@/lib/seo/registro-tipi";

// Pagina del Master Registry: un solo componente server per tutte le landing, i settori, le guide e gli indici, con le classi grafiche
// già usate nelle pagine interne del sito (hero, passi, celle, tabelle, approfondimenti, FAQ, chiusura). Nessuna immagine decorativa,
// nessun JavaScript in più (solo le FAQ, già usate in home). Una scheda non pubblicata risponde 404 (salvo anteprima locale).

const CTA: Record<Cta, { href: string; testo: string }> = {
  demo: { href: "/demo", testo: "Richiedi la demo" },
  piani: { href: "/piani", testo: "Vedi piani e prezzi" },
  abbonati: { href: "/piani", testo: "Scegli il piano" },
  contatti: { href: "/contatti", testo: "Contattaci" },
  "ricerca-gare": { href: "/ricerca-gare", testo: "Scopri la ricerca gare" },
};

const ETICHETTE_PERCORSI: Record<string, string> = {
  "/piani": "Piani e prezzi",
  "/come-funziona": "Come funziona",
  "/ricerca-gare": "Ricerca gare",
  "/riservatezza": "Riservatezza e trattamento dei dati",
  "/contatti": "Contatti",
  "/demo": "Richiedi la demo",
};

const SCHEMA_PER_TIPO: Record<SchedaPagina["tipo"], TipoSchema> = {
  funzionalita: "WebPage",
  soluzione: "WebPage",
  settore: "WebPage",
  hub: "CollectionPage",
  guida: "WebPage",
  istituzionale: "AboutPage",
};

/** Testo con collegamenti interni scritti come [testo](/percorso). */
function ConCollegamenti({ testo }: { testo: string }) {
  const parti: ReactNode[] = [];
  const re = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(testo))) {
    if (m.index > ultimo) parti.push(testo.slice(ultimo, m.index));
    parti.push(
      <Link key={m.index} href={m[2]} className="omnia-seo-link">
        {m[1]}
      </Link>,
    );
    ultimo = m.index + m[0].length;
  }
  if (ultimo < testo.length) parti.push(testo.slice(ultimo));
  return <>{parti}</>;
}

function Azioni({ azioni }: { azioni: Cta[] }) {
  return (
    <div className="omnia-azioni omnia-azioni-sinistra">
      {azioni.map((a, i) => (
        <Link
          key={a}
          className={`omnia-btn ${i === 0 ? "omnia-btn-p" : "omnia-btn-s"}`}
          href={CTA[a].href}
        >
          {CTA[a].testo}
        </Link>
      ))}
    </div>
  );
}

function BloccoVista({ b }: { b: Blocco }) {
  switch (b.tipo) {
    case "prosa":
      return (
        <section className="omnia-seo-sezione" id={b.ancora}>
          {b.titolo && <h2>{b.titolo}</h2>}
          <div className="omnia-prosa omnia-seo-prosa">
            {b.paragrafi.map((p, i) => (
              <p key={i}>
                <ConCollegamenti testo={p} />
              </p>
            ))}
          </div>
        </section>
      );
    case "elenco":
      return (
        <section className="omnia-seo-sezione" id={b.ancora}>
          {b.titolo && <h2>{b.titolo}</h2>}
          {b.intro && (
            <p className="omnia-guida omnia-seo-intro">
              <ConCollegamenti testo={b.intro} />
            </p>
          )}
          <ul className="omnia-elenco omnia-seo-elenco">
            {b.voci.map((v, i) => (
              <li key={i}>
                <ConCollegamenti testo={v} />
              </li>
            ))}
          </ul>
        </section>
      );
    case "passi":
      return (
        <section className="omnia-seo-sezione" id={b.ancora}>
          <h2>{b.titolo}</h2>
          {b.intro && (
            <p className="omnia-guida omnia-seo-intro">
              <ConCollegamenti testo={b.intro} />
            </p>
          )}
          <ol className="omnia-passi">
            {b.passi.map((p) => (
              <li key={p.titolo} className="omnia-passo">
                <div>
                  <b>{p.titolo}</b>
                  <p>
                    <ConCollegamenti testo={p.testo} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      );
    case "celle":
      return (
        <section className="omnia-seo-sezione" id={b.ancora}>
          <h2>{b.titolo}</h2>
          {b.intro && (
            <p className="omnia-guida omnia-seo-intro">
              <ConCollegamenti testo={b.intro} />
            </p>
          )}
          <ul
            className={`omnia-tre omnia-seo-celle${b.celle.length % 2 === 0 ? " omnia-quattro" : ""}`}
          >
            {b.celle.map((c) => (
              <li key={c.titolo} className="omnia-cella">
                <h3>{c.titolo}</h3>
                <p>
                  <ConCollegamenti testo={c.testo} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      );
    case "tabella":
      return (
        <section className="omnia-seo-sezione" id={b.ancora}>
          <h2>{b.titolo}</h2>
          {b.intro && (
            <p className="omnia-guida omnia-seo-intro">
              <ConCollegamenti testo={b.intro} />
            </p>
          )}
          <div
            className="omnia-tabella-scroll omnia-seo-tabella"
            role="region"
            aria-label={b.titolo}
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {b.intestazioni.map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.righe.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) =>
                      j === 0 ? (
                        <th key={j} scope="row">
                          {c}
                        </th>
                      ) : (
                        <td key={j}>
                          <ConCollegamenti testo={c} />
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.nota && (
            <p className="micro omnia-seo-nota">
              <ConCollegamenti testo={b.nota} />
            </p>
          )}
        </section>
      );
    case "riquadro":
      return (
        <aside
          className={`omnia-seo-riquadro omnia-seo-riquadro-${b.variante}`}
          aria-label={b.titolo}
        >
          <h2>{b.titolo}</h2>
          {b.paragrafi.map((p, i) => (
            <p key={i}>
              <ConCollegamenti testo={p} />
            </p>
          ))}
        </aside>
      );
    case "approfondimento":
      return (
        <details className="omnia-approfondimento">
          <summary>{b.titolo}</summary>
          <div className="omnia-prosa omnia-seo-prosa">
            {b.paragrafi.map((p, i) => (
              <p key={i}>
                <ConCollegamenti testo={p} />
              </p>
            ))}
          </div>
        </details>
      );
    case "faq":
      return (
        <section className="omnia-seo-sezione" id="domande">
          <h2>{b.titolo}</h2>
          <FaqAccordion voci={b.voci} />
        </section>
      );
    case "cta":
      return (
        <div className="omnia-dietro omnia-chiusura">
          <div>
            <h2>{b.titolo}</h2>
          </div>
          <div>
            <p className="omnia-firma">
              <ConCollegamenti testo={b.testo} />
            </p>
            <Azioni azioni={b.azioni} />
          </div>
        </div>
      );
  }
}

function formattaData(iso: string): string {
  const [a, m, g] = iso.split("-").map(Number);
  const mesi = [
    "gennaio",
    "febbraio",
    "marzo",
    "aprile",
    "maggio",
    "giugno",
    "luglio",
    "agosto",
    "settembre",
    "ottobre",
    "novembre",
    "dicembre",
  ];
  return `${g} ${mesi[m - 1]} ${a}`;
}

export default function PaginaRegistro({ id }: { id: string }) {
  const s = scheda(id);
  if (!visibile(s, process.env)) notFound();
  const c = contenuto(id);
  const percorso = briciole(s);
  const faq = c.blocchi.find(
    (b): b is Extract<Blocco, { tipo: "faq" }> => b.tipo === "faq",
  );
  const correlati = s.collegamenti
    .map((rif) => risolviCollegamento(rif, process.env))
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .map((x) => ({
      ...x,
      etichetta: ETICHETTE_PERCORSI[x.url] ?? x.etichetta,
    }));
  const sottopagine = s.tipo === "hub" ? figlie(s.id, process.env) : [];
  const ultimo = c.blocchi.at(-1);
  const chiusura = ultimo?.tipo === "cta" ? ultimo : undefined;
  const corpo = chiusura ? c.blocchi.slice(0, -1) : c.blocchi;

  return (
    <PageShell>
      <DatiStrutturati
        dati={grafoPaginaRegistro({
          percorso: s.url,
          titolo: s.title,
          descrizione: s.description,
          briciole: percorso,
          tipo: SCHEMA_PER_TIPO[s.tipo],
          faq: faq?.voci,
          aggiornataIl: s.aggiornataIl,
        })}
      />
      <nav className="omnia-seo-briciole" aria-label="Percorso">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          {percorso.map((p, i) => (
            <li key={p.percorso}>
              {i === percorso.length - 1 ? (
                <span aria-current="page">{p.nome}</span>
              ) : (
                <Link href={p.percorso}>{p.nome}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>

      {/* Il contenuto principale in <main> (un solo punto di riferimento per lettori di schermo e agenti), tra intestazione e piè di pagina. */}
      <main id="contenuto">
        <section className="omnia-pagina-hero omnia-seo-hero">
          <p className="omnia-occhiello omnia-occhiello-centro">
            {c.occhiello}
          </p>
          <h1>{s.h1}</h1>
          <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
            {c.sottotitolo}
          </p>
          {s.cta.length > 0 && s.tipo !== "hub" && (
            <div className="omnia-azioni omnia-seo-hero-azioni">
              {s.cta.slice(0, 2).map((a, i) => (
                <Link
                  key={a}
                  className={`omnia-btn ${i === 0 ? "omnia-btn-p" : "omnia-btn-s"}`}
                  href={CTA[a].href}
                >
                  {CTA[a].testo}
                </Link>
              ))}
            </div>
          )}
        </section>

        <div className="omnia-pagina-corpo omnia-seo-corpo">
          {sottopagine.length > 0 && (
            <section className="omnia-seo-sezione">
              <ul
                className={`omnia-tre omnia-seo-schede${sottopagine.length % 2 === 0 ? " omnia-quattro" : ""}`}
              >
                {sottopagine.map((f) => (
                  <li key={f.id} className="omnia-cella omnia-seo-scheda">
                    <h2 className="omnia-seo-scheda-titolo">
                      <Link href={f.url}>{f.etichetta}</Link>
                    </h2>
                    <p>{f.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {corpo.map((b, i) => (
            <Fragment key={i}>
              <BloccoVista b={b} />
            </Fragment>
          ))}

          {/* «Per approfondire» PRIMA della chiamata all'azione finale: la pagina si chiude sulla CTA, non su un elenco di link. */}
          {correlati.length > 0 && (
            <section
              className="omnia-seo-sezione"
              aria-labelledby="omnia-seo-correlati"
            >
              <h2 id="omnia-seo-correlati">Per approfondire</h2>
              <ul className="omnia-seo-correlati">
                {correlati.map((x) => (
                  <li key={x.url}>
                    <Link href={x.url}>{x.etichetta}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {chiusura && <BloccoVista b={chiusura} />}

          {s.fonti.length > 0 && (
            <section
              className="omnia-seo-sezione omnia-seo-fonti"
              aria-labelledby="omnia-seo-fonti"
            >
              <h2 id="omnia-seo-fonti">Fonti normative citate</h2>
              <ul>
                {s.fonti.map((f) => (
                  <li key={f.url + f.titolo}>
                    <a href={f.url} rel="noopener" target="_blank">
                      {f.titolo}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="micro">
                Fonti ufficiali verificate il{" "}
                {formattaData(s.fonti[0].verificataIl)}. I testi hanno finalità
                informativa e non costituiscono consulenza legale: fa fede
                sempre la documentazione della singola gara.
              </p>
            </section>
          )}

          <p className="micro omnia-seo-aggiornamento">
            Aggiornato il{" "}
            <time dateTime={s.aggiornataIl}>
              {formattaData(s.aggiornataIl)}
            </time>
            {s.autore ? ` · A cura di ${s.autore.nome}, ${s.autore.ruolo}` : ""}
            {s.revisore
              ? ` · Revisione di ${s.revisore.nome}, ${s.revisore.ruolo}`
              : ""}
          </p>
        </div>
      </main>
    </PageShell>
  );
}
