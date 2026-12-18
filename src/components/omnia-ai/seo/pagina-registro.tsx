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
  correlatiDi,
  figlie,
  risolviCollegamento,
  schedaPerUrl,
  visibile,
} from "@/lib/seo/registro";
import { AMBITO_REGISTRO, type Ambito, type FiguraPubblica, type VisualiPagina, trasferibile } from "@/lib/seo/ambito";
import { ambitoPaginaRegistro, ambitoPubblico } from "@/lib/seo/cms-pubblico";
import { fetta, numeriPaginazione, totalePagine, urlPagina } from "@/lib/seo/paginazione";
import { ATTRIBUZIONE } from "@/lib/seo/responsabilita";
import type { Blocco, CategoriaGuida, Cta, SchedaPagina } from "@/lib/seo/registro-tipi";
import SchermataPiattaforma from "@/components/omnia-ai/schermata-piattaforma";
import VistaStrumento from "@/components/omnia-ai/seo/strumenti/vista";
import IconaStrumento from "@/components/omnia-ai/seo/strumenti/icone";
import IndiceGuide from "@/components/omnia-ai/seo/indice-guide";
import { ETICHETTE_CATEGORIE } from "@/lib/seo/categorie";
import { BASE_MAGAZINE } from "@/lib/seo/magazine";
import MagazineInEvidenza from "@/components/omnia-ai/seo/magazine-in-evidenza";
import AnteprimaRelazione from "@/components/omnia-ai/anteprima-relazione";
import { PIANI, PIANI_ORDINE } from "@/lib/omnia-ai-plans";
import { SICUREZZA_DATI } from "@/lib/seo/sicurezza-dati";

// Pagina del Master Registry: un solo componente server per tutte le landing, i settori, le guide e gli indici, con le classi grafiche
// già usate nelle pagine interne del sito (hero, passi, celle, tabelle, approfondimenti, FAQ, chiusura). Nessuna immagine decorativa,
// nessun JavaScript in più (solo le FAQ, già usate in home). Una scheda non pubblicata risponde 404 (salvo anteprima locale).

const CTA: Record<Cta, { href: string; testo: string }> = {
  demo: { href: "/demo", testo: "Richiedi la demo" },
  piani: { href: "/piani", testo: "Vedi piani e prezzi" },
  abbonati: { href: "/piani", testo: "Scegli il piano" },
  contatti: { href: "/contatti", testo: "Contattaci" },
  "ricerca-gare": { href: "/ricerca-gare", testo: "Scopri la ricerca gare" },
  scopri: { href: "/", testo: "Scopri OMNIA AI" },
  accedi: { href: "/login", testo: "Accedi alla piattaforma" },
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
  glossario: "WebPage",
  strumento: "WebPage",
};

/**
 * Grassetto **testo** e corsivo *testo* (FASE 08 BIS, editor visuale del CMS). Solo questi due segni, mai HTML: il risultato sono elementi
 * React con testo semplice. I testi del registro non contengono asterischi (verificato), quindi le pagine esistenti non cambiano.
 */
function ConEnfasi({ testo, chiave }: { testo: string; chiave: number }) {
  const parti: ReactNode[] = [];
  const re = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(testo))) {
    if (m.index > ultimo) parti.push(testo.slice(ultimo, m.index));
    parti.push(m[1] !== undefined ? <strong key={`${chiave}-${m.index}`}>{m[1]}</strong> : <em key={`${chiave}-${m.index}`}>{m[2]}</em>);
    ultimo = m.index + m[0].length;
  }
  if (ultimo < testo.length) parti.push(testo.slice(ultimo));
  return <>{parti}</>;
}

/** Testo con collegamenti interni scritti come [testo](/percorso), grassetto e corsivo. */
function ConCollegamenti({ testo }: { testo: string }) {
  const parti: ReactNode[] = [];
  const re = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(testo))) {
    if (m.index > ultimo) parti.push(<ConEnfasi key={`t${ultimo}`} testo={testo.slice(ultimo, m.index)} chiave={ultimo} />);
    // Una pagina del registro non ancora visibile (lotto non pubblicato) diventa testo semplice: mai un collegamento a una 404.
    const destinazione = schedaPerUrl(m[2]);
    if (destinazione && !visibile(destinazione, process.env)) parti.push(m[1]);
    else
      parti.push(
        <Link key={m.index} href={m[2]} className="omnia-seo-link">
          {m[1]}
        </Link>,
      );
    ultimo = m.index + m[0].length;
  }
  if (ultimo < testo.length) parti.push(<ConEnfasi key={`t${ultimo}`} testo={testo.slice(ultimo)} chiave={ultimo} />);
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

// Esportato (FASE 08) per l'anteprima del CMS nella console: stesso disegno delle pagine pubbliche.
export function BloccoVista({ b }: { b: Blocco }) {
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
              {b.intestazioni.some((h) => h.trim() !== "") && (
                <thead>
                  <tr>
                    {b.intestazioni.map((h, i) => (
                      <th key={`${h}-${i}`} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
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
    case "schermata":
      return (
        <section className="omnia-seo-sezione omnia-seo-schermata">
          <SchermataPiattaforma schermata={b.schermata} titolo={b.titolo} testo={b.testo} dettagli={b.dettagli} />
        </section>
      );
    case "anteprima-relazione":
      return (
        <section className="omnia-seo-sezione omnia-seo-anteprima" aria-label={b.titolo}>
          <h2>{b.titolo}</h2>
          <p className="omnia-guida omnia-seo-intro">
            <ConCollegamenti testo={b.testo} />
          </p>
          <div className="omnia-seo-anteprima-foglio">
            <AnteprimaRelazione />
          </div>
        </section>
      );
    case "indice":
      return (
        <nav className="omnia-seo-indice" aria-label={b.titolo}>
          <p className="omnia-seo-indice-titolo">{b.titolo}</p>
          <ol>
            {b.voci.map((v) => (
              <li key={v.ancora}>
                <a href={`#${v.ancora}`}>{v.testo}</a>
              </li>
            ))}
          </ol>
        </nav>
      );
    case "invito":
      return (
        <div className="omnia-seo-invito">
          <p>
            <ConCollegamenti testo={b.testo} />
          </p>
          <Link className="omnia-btn omnia-btn-s" href={CTA[b.azione].href}>
            {b.etichetta}
          </Link>
        </div>
      );
    case "piani":
      return (
        <section className="omnia-seo-sezione">
          <h2>{b.titolo}</h2>
          {b.intro && (
            <p className="omnia-guida omnia-seo-intro">
              <ConCollegamenti testo={b.intro} />
            </p>
          )}
          <ul className="omnia-piani-sintesi omnia-seo-piani">
            {PIANI_ORDINE.map((slug) => {
              const p = PIANI[slug];
              return (
                <li key={slug} className={`omnia-piano-sintesi${p.inEvidenza ? " in-evidenza" : ""}`}>
                  <h3>{p.nome}</h3>
                  <p className="omnia-piano-gare">
                    <strong>{p.gareIncluse}</strong> gare incluse ogni mese
                  </p>
                  <p>{p.descrizione}</p>
                </li>
              );
            })}
          </ul>
          <p className="micro omnia-seo-nota">
            Prezzi, offerte in corso e servizi compresi in ogni piano sono nella pagina{" "}
            <Link href="/piani" className="omnia-seo-link">
              Piani e prezzi
            </Link>
            .
          </p>
        </section>
      );
    case "sicurezza":
      return (
        <section className="omnia-seo-sezione">
          <h2>{b.titolo}</h2>
          <ul className="omnia-tre omnia-quattro omnia-seo-celle">
            {SICUREZZA_DATI.map((c) => (
              <li key={c.titolo} className="omnia-cella">
                <h3>{c.titolo}</h3>
                <p>{c.testo}</p>
              </li>
            ))}
          </ul>
          <p className="micro omnia-seo-nota">
            Tutti i dettagli, compresa la nomina a responsabile del trattamento, sono nella pagina{" "}
            <Link href="/riservatezza" className="omnia-seo-link">
              Riservatezza e trattamento dei dati
            </Link>
            .
          </p>
        </section>
      );
    case "risposta":
      return (
        <section className="omnia-seo-risposta" aria-label={b.titolo}>
          <p className="omnia-seo-risposta-titolo">{b.titolo}</p>
          <p>
            <ConCollegamenti testo={b.testo} />
          </p>
        </section>
      );
    case "flusso":
      return (
        <figure className="omnia-seo-sezione omnia-seo-flusso" id={b.ancora}>
          <h2>{b.titolo}</h2>
          <ol className="omnia-seo-flusso-fasi">
            {b.fasi.map((f, i) => (
              <li key={i}>
                <span className="omnia-seo-flusso-numero" aria-hidden="true">
                  {i + 1}
                </span>
                <strong>{f.titolo}</strong>
                {f.testo && <span>{f.testo}</span>}
              </li>
            ))}
          </ol>
          {b.didascalia && <figcaption className="micro">{b.didascalia}</figcaption>}
        </figure>
      );
    case "checklist":
      return (
        <section className="omnia-seo-sezione omnia-seo-checklist" id={b.ancora}>
          <h2>{b.titolo}</h2>
          {b.intro && <p>{b.intro}</p>}
          <ul>
            {b.voci.map((v, i) => (
              <li key={i}>
                <span aria-hidden="true">☐</span> <ConCollegamenti testo={v} />
              </li>
            ))}
          </ul>
        </section>
      );
    case "strumento":
      return <VistaStrumento id={b.strumento} />;
    case "percorsi": {
      const percorsi = b.percorsi
        .map((p) => ({ titolo: p.titolo, tappe: p.tappe.map((t) => risolviCollegamento(t, process.env)).filter((x): x is NonNullable<typeof x> => x !== null) }))
        .filter((p) => p.tappe.length >= 2);
      if (percorsi.length === 0) return null;
      return (
        <section className="omnia-seo-sezione omnia-seo-percorsi">
          <h2>{b.titolo}</h2>
          <ul className="omnia-tre omnia-seo-celle">
            {percorsi.map((p) => (
              <li key={p.titolo} className="omnia-cella">
                <h3>{p.titolo}</h3>
                <ol>
                  {p.tappe.map((t) => (
                    <li key={t.url}>
                      <Link href={t.url}>{t.etichetta}</Link>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        </section>
      );
    }
    case "collegamenti": {
      const voci = b.voci.map((v) => ({ ...v, dest: risolviCollegamento(v.rif, process.env) })).filter((v) => v.dest !== null);
      if (voci.length === 0) return null;
      return (
        <section className="omnia-seo-sezione omnia-seo-collegamenti">
          <h2>{b.titolo}</h2>
          <ul>
            {voci.map((v) => (
              <li key={v.rif}>
                <Link href={v.dest!.url}>{v.testo}</Link>
              </li>
            ))}
          </ul>
        </section>
      );
    }
  }
}

export function formattaData(iso: string): string {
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

/** HUB che accolgono contenuti del CMS (e le loro pagine, per i correlati): solo qui si legge l'elenco dei pubblicati. */
const HUB_CMS = ["guide", "glossario", "settori"];

/** Navigazione numerica di un indice paginato: collegamenti HTML veri, pochi numeri (vedi paginazione.ts). */
export function Paginazione({ base, corrente, totale }: { base: string; corrente: number; totale: number }) {
  const numeri = numeriPaginazione(corrente, totale);
  if (!numeri.length) return null;
  return (
    <nav className="omnia-seo-paginazione" aria-label="Pagine dell'indice">
      <ul>
        {corrente > 1 && (
          <li>
            <Link href={urlPagina(base, corrente - 1)} rel="prev">
              ← Precedente
            </Link>
          </li>
        )}
        {numeri.map((n, i) =>
          n === null ? (
            <li key={`s${i}`} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={n}>
              {n === corrente ? (
                <span aria-current="page">{n}</span>
              ) : (
                <Link href={urlPagina(base, n)} aria-label={`Pagina ${n}`}>
                  {n}
                </Link>
              )}
            </li>
          ),
        )}
        {corrente < totale && (
          <li>
            <Link href={urlPagina(base, corrente + 1)} rel="next">
              Successiva →
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}

/**
 * Pagina del Master Registry o, con lo stesso disegno, un contenuto PUBBLICATO del CMS (ambito). Gli HUB delle guide e del glossario
 * sono paginati (/pagina/n) e le guide hanno sotto-HUB per categoria (/guide/categoria/<c>).
 */
/**
 * AUT-2 BIS - anteprima PRIVATA della console: stessa pagina, stessi componenti. Cambiano solo tre cose: la scheda può non essere
 * pubblicata (bozza o proposta di revisione), niente dati strutturati (la bozza non è una pagina del sito) e le figure arrivano dalla rotta
 * privata della console invece che da /media/seo (che serve solo asset approvati di versioni pubblicate). Senza questa opzione: identica.
 */
export type OpzioniAnteprima = { srcFigura: (id: string) => string };

export default async function PaginaRegistro({ id, ambito: dato, pagina = 1, categoria, anteprima }: { id: string; ambito?: Ambito; pagina?: number; categoria?: CategoriaGuida; anteprima?: OpzioniAnteprima }) {
  const base = AMBITO_REGISTRO.registro.find((x) => x.id === id);
  // HUB: registro + CMS; pagina trasferibile: registro, oppure i testi PUBBLICATI del CMS se trasferita (FASE 09); il resto: solo registro
  const ambito =
    dato ??
    (!base ? AMBITO_REGISTRO : HUB_CMS.includes(base.id) ? await ambitoPubblico() : trasferibile(base) ? (await ambitoPaginaRegistro(base.url)).ambito : AMBITO_REGISTRO);
  const s = ambito.registro.find((x) => x.id === id);
  if (!s || (!anteprima && !visibile(s, process.env))) notFound();
  const c = ambito.contenutoDi(id);
  const reg = ambito.registro;
  // articoli del Magazine (FASE 09 M5): l'HUB /magazine non è nel registro, si aggiunge alle briciole (esiste se c'è un articolo indicizzabile)
  const percorso = s.url.startsWith(`${BASE_MAGAZINE}/`) ? [{ nome: "Magazine", percorso: BASE_MAGAZINE }, ...briciole(s, reg)] : briciole(s, reg);
  const antenatoVisibile = (url: string) => {
    const a = reg.find((x) => x.url === url) ?? schedaPerUrl(url);
    return a ? visibile(a, process.env) : true;
  };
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
  const tutteFiglie = s.tipo === "hub" ? figlie(s.id, process.env, reg) : [];
  // sotto-HUB per categoria (solo guide): stesse regole di paginazione
  const filtrate = categoria ? tutteFiglie.filter((f) => f.categoria === categoria) : tutteFiglie;
  const pagineIndice = totalePagine(filtrate.length);
  if (pagina > pagineIndice || (categoria && filtrate.length === 0)) notFound();
  const baseIndice = categoria ? `${s.url}/categoria/${categoria}` : s.url;
  const sottopagine = fetta(filtrate, pagina);
  const categorieVisibili = s.id === "guide" ? (Object.keys(ETICHETTE_CATEGORIE) as CategoriaGuida[]).filter((k) => tutteFiglie.some((f) => f.categoria === k)) : [];
  // Il rimando alla politica editoriale compare solo quando quella pagina è visibile (mai un collegamento a una 404).
  const politica = risolviCollegamento("politica-editoriale", process.env);
  // Contenuti correlati: scelti a mano o, in mancanza, pagine sorelle dello stesso HUB (scalabile: nessuna pagina resta senza vicini).
  const vicini = s.tipo === "hub" ? [] : correlatiDi(s, process.env, reg).filter((x) => !correlati.some((c) => c.url === x.url));
  const ultimo = c.blocchi.at(-1);
  const chiusura = ultimo?.tipo === "cta" ? ultimo : undefined;
  const corpo = chiusura ? c.blocchi.slice(0, -1) : c.blocchi;

  return (
    <PageShell>
      {!anteprima && (
      <DatiStrutturati
        dati={grafoPaginaRegistro({
          percorso: s.url,
          titolo: s.title,
          descrizione: s.description,
          // nei dati strutturati solo le pagine che esistono davvero: un antenato non pubblicato si salta
          briciole: percorso.filter((p, i) => i === percorso.length - 1 || antenatoVisibile(p.percorso)),
          tipo: SCHEMA_PER_TIPO[s.tipo],
          faq: faq?.voci,
          aggiornataIl: s.aggiornataIl,
          articolo: s.tipo === "guida",
          pubblicataIl: s.pubblicataIl ?? undefined,
        })}
      />
      )}
      <nav className="omnia-seo-briciole" aria-label="Percorso">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          {percorso.map((p, i) => (
            <li key={p.percorso}>
              {i === percorso.length - 1 ? (
                <span aria-current="page">{p.nome}</span>
              ) : antenatoVisibile(p.percorso) ? (
                <Link href={p.percorso}>{p.nome}</Link>
              ) : (
                // pagina madre non ancora pubblicata (es. una guida pubblicata prima del suo indice): testo, mai un link a una 404
                <span>{p.nome}</span>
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
          <h1>
            {s.h1}
            {categoria ? ` · ${ETICHETTE_CATEGORIE[categoria]}` : ""}
          </h1>
          <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
            {c.sottotitolo}
            {pagineIndice > 1 ? ` (pagina ${pagina} di ${pagineIndice})` : ""}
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
          {/* Knowledge Center: indice delle guide visibili con ricerca e categorie (solo categorie con guide pubblicate). */}
          {s.id === "guide" && sottopagine.length > 0 && (
            <IndiceGuide
              guide={sottopagine.map((f) => ({
                url: f.url,
                titolo: f.etichetta,
                riassunto: f.riassunto ?? f.description,
                categoria: f.categoria ?? null,
                aggiornataIl: formattaData(f.aggiornataIl),
              }))}
              etichette={ETICHETTE_CATEGORIE}
              categorie={categorieVisibili.map((k) => ({ url: `${s.url}/categoria/${k}`, etichetta: ETICHETTE_CATEGORIE[k], attiva: k === categoria }))}
              tutte={{ url: s.url, attiva: !categoria }}
              totale={filtrate.length}
            />
          )}
          {/* OMNIA AI Free Tools: schede con icona, solo strumenti pubblicati; accoglie nuovi strumenti senza cambiare struttura. */}
          {s.id === "strumenti" && sottopagine.length > 0 && (
            <section className="omnia-seo-sezione" aria-label="Strumenti disponibili">
              <ul className="omnia-tool-schede">
                {sottopagine.map((f) => (
                  <li key={f.id} className="omnia-cella omnia-tool-scheda">
                    <span className="omnia-tool-icona" aria-hidden="true">
                      <IconaStrumento id={f.id} />
                    </span>
                    <h2 className="omnia-seo-scheda-titolo">
                      <Link href={f.url}>{f.etichetta}</Link>
                    </h2>
                    <p>{f.riassunto ?? f.description}</p>
                    <span className="omnia-tool-apri" aria-hidden="true">
                      Apri lo strumento →
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {s.id !== "guide" && s.id !== "strumenti" && sottopagine.length > 0 && (
            <section className="omnia-seo-sezione">
              <ul
                className={`omnia-tre omnia-seo-schede${sottopagine.length % 2 === 0 ? " omnia-quattro" : ""}`}
              >
                {sottopagine.map((f) => (
                  <li key={f.id} className="omnia-cella omnia-seo-scheda">
                    <h2 className="omnia-seo-scheda-titolo">
                      <Link href={f.url}>{f.etichetta}</Link>
                    </h2>
                    <p>{f.riassunto ?? f.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {s.tipo === "hub" && <Paginazione base={baseIndice} corrente={pagina} totale={pagineIndice} />}

          {/* FASE 09 BIS: percorso HTML verso il Magazine dall'HUB pubblico delle Guide (solo con articoli pubblicati; nessun menu). */}
          {s.id === "guide" && pagina === 1 && !categoria && <MagazineInEvidenza />}

          {/* Il testo dell'HUB solo sulla prima pagina dell'indice: le pagine successive sono elenchi (niente contenuto duplicato). */}
          {pagina === 1 && !categoria && <CorpoComposto corpo={corpo} visuali={ambito.visualiDi?.(id) ?? null} srcFigura={anteprima?.srcFigura} />}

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

          {/* Ordine finale: fonti, «Per approfondire» (con descrizione; non negli indici, dove le schede bastano), poi la chiamata
              all'azione finale e la firma editoriale. */}
          {correlati.length > 0 && s.tipo !== "hub" && (
            <section className="omnia-seo-sezione" aria-labelledby="omnia-seo-correlati">
              <h2 id="omnia-seo-correlati">Per approfondire</h2>
              <ul className="omnia-seo-correlati-schede">
                {correlati.map((x) => (
                  <li key={x.url}>
                    <Link href={x.url}>{x.etichetta}</Link>
                    {x.descrizione && <p>{x.descrizione}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {vicini.length > 0 && (
            <section className="omnia-seo-sezione" aria-labelledby="omnia-seo-vicini">
              <h2 id="omnia-seo-vicini">{s.tipo === "strumento" ? "Altri strumenti gratuiti" : "Contenuti correlati"}</h2>
              <ul className="omnia-seo-correlati-schede">
                {vicini.map((x) => (
                  <li key={x.url}>
                    <Link href={x.url}>{x.etichetta}</Link>
                    {x.descrizione && <p>{x.descrizione}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {chiusura && <BloccoVista b={chiusura} />}

          {/* Responsabilità editoriale aziendale (FASE 07): nessun nome di persona, nessun profilo individuale. */}
          <div className="omnia-seo-firma">
            <p>{ATTRIBUZIONE}</p>
            <p className="micro omnia-seo-aggiornamento">
              {s.pubblicataIl && (
                <>
                  Pubblicato il <time dateTime={s.pubblicataIl}>{formattaData(s.pubblicataIl)}</time>
                  {" · "}
                </>
              )}
              Aggiornato il{" "}
              <time dateTime={s.aggiornataIl}>
                {formattaData(s.aggiornataIl)}
              </time>
              {politica && s.id !== "politica-editoriale" && (
                <>
                  {" · "}
                  <Link href={politica.url}>Come scriviamo e verifichiamo i contenuti</Link>
                </>
              )}
            </p>
          </div>
        </div>
      </main>
    </PageShell>
  );
}

/**
 * FASE 09 TER - corpo di una pagina con figure e composizione (Editorial Layout Architect). Senza visuali: identico a prima (blocchi in
 * ordine). Con visuali: figura di apertura, ordine dei blocchi, coppie affiancate (colonne su desktop, impilate su mobile) e figure dopo i
 * blocchi indicati. SOLO componenti del sito: nessun HTML, stile o script dalla composizione (validata in ambito.ts).
 */
function CorpoComposto({ corpo, visuali, srcFigura }: { corpo: Blocco[]; visuali: VisualiPagina | null; srcFigura?: (id: string) => string }) {
  const c = visuali?.composizione ?? null;
  const figure = new Map((visuali?.figure ?? []).map((f) => [f.id, f]));
  // l'ordine si applica solo se copre esattamente i blocchi del corpo (la chiusura resta sempre in fondo)
  const ordine = c && c.ordine.filter((i) => i < corpo.length).length === corpo.length ? c.ordine.filter((i) => i < corpo.length) : corpo.map((_, i) => i);
  const coppie = new Map((c?.colonne ?? []).filter(([a, b]) => a < corpo.length && b < corpo.length).map(([a, b]) => [a, b] as const));
  const secondi = new Set(coppie.values());
  const dopo = (i: number) => (c?.figure ?? []).filter((f) => f.dopo === i).map((f) => figure.get(f.id)).filter((f): f is FiguraPubblica => !!f);
  const hero = c?.hero ? figure.get(c.hero) : undefined;
  return (
    <>
      {hero && <FiguraSeo f={hero} apertura srcFigura={srcFigura} />}
      {ordine.map((i) => {
        if (secondi.has(i)) return null;
        const b2 = coppie.get(i);
        return (
          <Fragment key={i}>
            {b2 !== undefined ? (
              <div className="omnia-seo-colonne">
                <div>
                  <BloccoVista b={corpo[i]} />
                </div>
                <div>
                  <BloccoVista b={corpo[b2]} />
                </div>
              </div>
            ) : (
              <BloccoVista b={corpo[i]} />
            )}
            {[...dopo(i), ...(b2 !== undefined ? dopo(b2) : [])].map((f) => (
              <FiguraSeo key={f.id} f={f} srcFigura={srcFigura} />
            ))}
          </Fragment>
        );
      })}
    </>
  );
}

/** Figura servita da /media/seo/<id> (solo asset approvati di versioni pubblicate): SVG per i componenti, WebP con varianti per le immagini. */
function FiguraSeo({ f, apertura = false, srcFigura }: { f: FiguraPubblica; apertura?: boolean; srcFigura?: (id: string) => string }) {
  const src = srcFigura ? srcFigura(f.id) : `/media/seo/${f.id}`;
  const svg = f.mime === "image/svg+xml";
  const varianti = svg ? [] : (f.varianti ?? []);
  const principale = varianti.length ? `${src}?w=${varianti.find((w) => w >= 960) ?? varianti[varianti.length - 1]}` : `${src}?w=${f.larghezza ?? 1200}`;
  // AUT-3: componente SVG con variante MOBILE verticale → <picture>: sotto i 640 px il browser scarica SOLO la disposizione a schede
  // (testo leggibile, niente schema orizzontale rimpicciolito); width/height della <source> evitano spostamenti del layout (CLS)
  const mobile = svg && f.mobile && (f.varianti ?? []).includes(f.mobile.larghezza) ? f.mobile : null;
  const immagine = (
    /* eslint-disable-next-line @next/next/no-img-element -- asset del CMS servito da una route propria, dimensioni note */
    <img
      src={principale}
      srcSet={varianti.length ? varianti.map((w) => `${src}?w=${w} ${w}w`).join(", ") : undefined}
      sizes={varianti.length ? "(max-width: 900px) 100vw, 880px" : undefined}
      alt={f.testoAlternativo}
      width={f.larghezza}
      height={f.altezza}
      loading={apertura ? "eager" : "lazy"}
      decoding="async"
    />
  );
  return (
    <figure className={apertura ? "omnia-seo-figura omnia-seo-figura-apertura" : "omnia-seo-figura"}>
      {mobile ? (
        <picture>
          <source media="(max-width: 900px)" srcSet={`${src}?w=${mobile.larghezza}`} width={mobile.larghezza} height={mobile.altezza} type="image/svg+xml" />
          {immagine}
        </picture>
      ) : (
        immagine
      )}
      {f.didascalia && <figcaption>{f.didascalia}</figcaption>}
    </figure>
  );
}
