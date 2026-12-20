import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "../elementi";

// Mattoni comuni della sezione SEO & GEO della console (FASE 08): testata con le schede delle 12 sottosezioni, stato «non configurato»,
// riga della fonte dei dati. Solo markup e classi della console (.cn-*): nessun nuovo design system.

export const SEZIONI = [
  { id: "panoramica", href: "/seo-geo", etichetta: "Panoramica", pronta: true },
  { id: "search-console", href: "/seo-geo/search-console", etichetta: "Search Console", pronta: true },
  { id: "analytics", href: "/seo-geo/analytics", etichetta: "Analytics e conversioni", pronta: true },
  { id: "keyword", href: "/seo-geo/keyword", etichetta: "Keyword Intelligence", pronta: true },
  { id: "contenuti", href: "/seo-geo/contenuti", etichetta: "Gestione contenuti", pronta: true },
  { id: "piano", href: "/seo-geo/piano", etichetta: "Piano editoriale", pronta: true },
  { id: "architettura", href: "/seo-geo/architettura", etichetta: "Architettura SEO", pronta: true },
  { id: "indicizzazione", href: "/seo-geo/indicizzazione", etichetta: "Indicizzazione", pronta: true },
  { id: "concorrenti", href: "/seo-geo/concorrenti", etichetta: "Competitor Intelligence", pronta: true },
  { id: "geo", href: "/seo-geo/geo", etichetta: "GEO Intelligence", pronta: true },
  { id: "ricerca", href: "/seo-geo/ricerca", etichetta: "Ricerca specialistica", pronta: true },
  { id: "motore", href: "/seo-geo/motore", etichetta: "Motore multiagente", pronta: true },
  { id: "elaborazioni", href: "/seo-geo/elaborazioni", etichetta: "Elaborazioni (pagine complete)", pronta: true },
  { id: "revisioni", href: "/seo-geo/revisioni", etichetta: "Revisioni delle pagine del sito", pronta: true },
  { id: "factory", href: "/seo-geo/factory", etichetta: "Editorial Factory (lotti)", pronta: true },
  { id: "impostazioni", href: "/seo-geo/impostazioni", etichetta: "Interruttori, budget e fornitori", pronta: true },
  { id: "costi", href: "/seo-geo/costi", etichetta: "Costi e configurazione", pronta: true },
] as const;
export type IdSezione = (typeof SEZIONI)[number]["id"];

export function TestataSeoGeo({ attiva, titolo, sottotitolo, azioni }: { attiva: IdSezione; titolo: string; sottotitolo: ReactNode; azioni?: ReactNode }) {
  return (
    <>
      <div className="cn-testata">
        <div>
          <h1>{titolo}</h1>
          <p>{sottotitolo}</p>
        </div>
        {azioni}
      </div>
      <nav className="cn-schede" aria-label="Sezioni di SEO & GEO">
        <ul>
          {SEZIONI.map((s) => (
            <li key={s.id} className="cn-scheda">
              {s.id === attiva ? (
                <span aria-current="page">{s.etichetta}</span>
              ) : (
                <Link href={s.href} prefetch={false}>
                  {s.etichetta}
                  {!s.pronta && <small className="cn-seo-futura"> · futura</small>}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** Integrazione non configurata: stato esplicito, mai valori a zero. Le variabili si elencano per NOME, mai con il valore. */
export function NonConfigurata({ titolo, mancanti, children }: { titolo: string; mancanti: string[]; children?: ReactNode }) {
  return (
    <div className="cn-seo-stato">
      <Badge tono="avviso">non configurata</Badge>
      <p>
        <b>{titolo}</b>: nessun dato mostrato finché l&apos;integrazione non è attivata. Variabili mancanti sul server: <code>{mancanti.join(", ")}</code>.
      </p>
      {children}
    </div>
  );
}

/** Riga «fonte · intervallo · ultimo aggiornamento» sotto ogni dato esterno. */
export function FonteDati({ fonte, intervallo, aggiornatoIl }: { fonte: string; intervallo?: string; aggiornatoIl?: string | null }) {
  return (
    <p className="cn-seo-fonte">
      Fonte: {fonte}
      {intervallo && <> · intervallo {intervallo}</>}
      {aggiornatoIl !== undefined && <> · {aggiornatoIl ? `acquisito il ${new Date(aggiornatoIl).toLocaleString("it-IT", { timeZone: "Europe/Rome" })}` : "mai acquisito"}</>}
    </p>
  );
}

export function SezioneFutura({ children }: { children: ReactNode }) {
  return (
    <div className="cn-seo-stato">
      <Badge tono="accento">futura</Badge>
      <div>{children}</div>
    </div>
  );
}

export const intero = (n: number) => new Intl.NumberFormat("it-IT").format(n);
export const percento = (n: number | null, d = 1) => (n === null ? "—" : `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n * 100)}%`);
