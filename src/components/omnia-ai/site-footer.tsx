import Link from "next/link";
import CookiePreferencesButton from "./cookie-preferences-button";
import ClimateBadge from "./climate-badge";
import BrandMark from "./brand-mark";

// Il link «Condizioni» punta alla pagina canonica /condizioni-abbonamento, che mostra già la versione in vigore (stessa regola di
// legal_documents). Prima puntava all'indirizzo numerato /documenti-legali/condizioni-abbonamento/<n>, il cui canonical è proprio
// /condizioni-abbonamento: ogni pagina del sito linkava un URL non canonico (audit SEO del 30/11/2026, T3). Le versioni numerate restano
// dove contano davvero: consensi del checkout, documenti contrattuali dell'area riservata, email.
export default function SiteFooter() {
  const condizioniUrl = "/condizioni-abbonamento";

  return (
    <footer className="omnia-footer" id="contatti">
      {/* Il marchio con lo slogan ufficiale (mai tradotto): chiude ogni pagina con l'identità del prodotto. */}
      <div className="omnia-footer-marchio">
        <Link className="omnia-marchio" href="/">
          <BrandMark />
          OMNIA AI
        </Link>
        <p className="omnia-footer-descrizione">
          Intelligenza artificiale per gare d&apos;appalto e offerte tecniche, nata dall&apos;esperienza di professionisti che
          lavorano nel settore da oltre dieci anni.
        </p>
        <p className="omnia-slogan omnia-footer-slogan" lang="en">
          <span className="omnia-slogan-tech">TECH WHEN POSSIBLE.</span>{" "}
          <span className="omnia-slogan-human">HUMAN WHEN IT MATTERS.</span>
        </p>
      </div>
      {/* In alto i collegamenti (a sinistra) e il badge di Stripe Climate (a destra); in basso, dopo una linea sottile, la riga legale. */}
      <div className="omnia-footer-alto">
        <nav>
          <Link href="/come-funziona">Come funziona</Link>
          <Link href="/ricerca-gare">Ricerca gare</Link>
          <Link href="/piani">Piani</Link>
          <Link href="/demo">Demo</Link>
          <Link href="/newsletter">Newsletter</Link>
          <Link href="/login">Accedi</Link>
          <a href="https://omniaitalia.com">omniaitalia.com</a>
          <Link href="/contatti">Contatti</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/riservatezza">Riservatezza</Link>
          <Link href={condizioniUrl}>Condizioni</Link>
          <Link href="/cookie-policy">Cookie</Link>
          <CookiePreferencesButton />
        </nav>
        <div className="omnia-climate">
          <ClimateBadge />
        </div>
      </div>
      <p className="omnia-footer-basso">OMNIA AI — un prodotto di Omnia Consulting SRLS · P.IVA 02957590819</p>
    </footer>
  );
}
