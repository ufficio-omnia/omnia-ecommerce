import Link from "next/link";
import CookiePreferencesButton from "./cookie-preferences-button";
import ClimateBadge from "./climate-badge";
import BrandMark from "./brand-mark";
import { colonnePiede } from "@/lib/seo/navigazione";

// Piè di pagina definitivo (FASE 07): quattro colonne fisse (Piattaforma, Soluzioni, Risorse, Azienda) costruite da navigazione.ts.
// Non cresce con le pagine pubblicate: una nuova guida, voce del glossario, articolo o settore NON aggiunge collegamenti qui; si
// raggiunge dagli HUB. Ogni voce compare solo se la sua destinazione è visibile (mai un collegamento a una bozza o a una 404).
//
// Il link «Condizioni» punta alla pagina canonica /condizioni-abbonamento, che mostra già la versione in vigore (stessa regola di
// legal_documents): le versioni numerate restano dove contano davvero (consensi del checkout, area riservata, email).
export default function SiteFooter() {
  const colonne = colonnePiede(process.env);

  return (
    <footer className="omnia-footer" id="contatti">
      <div className="omnia-footer-griglia">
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
        <div className="omnia-footer-colonne">
          {colonne.map((col) => (
            <nav key={col.id} aria-labelledby={`omnia-piede-${col.id}`}>
              <p className="omnia-footer-sezione-titolo" id={`omnia-piede-${col.id}`}>
                {col.titolo}
              </p>
              <ul>
                {col.voci.map((v) => (
                  <li key={v.url}>
                    <Link href={v.url}>{v.etichetta}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      {/* Riga legale (a sinistra) e badge di Stripe Climate (a destra); in basso, dopo una linea sottile, i dati societari. */}
      <div className="omnia-footer-alto">
        <nav aria-label="Note legali">
          <Link href="/privacy">Privacy</Link>
          <Link href="/cookie-policy">Cookie</Link>
          <Link href="/condizioni-abbonamento">Condizioni</Link>
          <CookiePreferencesButton />
          <a href="https://omniaitalia.com">omniaitalia.com</a>
        </nav>
        <div className="omnia-climate">
          <ClimateBadge />
        </div>
      </div>
      <p className="omnia-footer-basso">OMNIA AI — un prodotto di Omnia Consulting SRLS · P.IVA 02957590819</p>
    </footer>
  );
}
