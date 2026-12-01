"use client";

import Link from "next/link";
import { useState } from "react";

// Indice del Knowledge Center (FASE 05, paginato in FASE 08 BIS). L'elenco della pagina è già nell'HTML del server (indicizzabile).
// Le categorie sono COLLEGAMENTI a sotto-HUB veri (/guide/categoria/<c>), non filtri del browser: URL stabili e indicizzabili, nessun
// parametro in query string. La ricerca filtra solo le guide di questa pagina dell'indice (lo dice l'etichetta).

type GuidaIndice = { url: string; titolo: string; riassunto: string; categoria: string | null; aggiornataIl: string };
type VoceCategoria = { url: string; etichetta: string; attiva: boolean };

function normalizza(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export default function IndiceGuide({ guide, etichette, categorie, tutte, totale }: { guide: GuidaIndice[]; etichette: Record<string, string>; categorie: VoceCategoria[]; tutte: { url: string; attiva: boolean }; totale: number }) {
  const [testo, setTesto] = useState("");
  const parole = normalizza(testo).split(/\s+/).filter(Boolean);
  const visibili = guide.filter((g) => parole.every((p) => normalizza(`${g.titolo} ${g.riassunto}`).includes(p)));

  return (
    <section className="omnia-seo-sezione omnia-seo-indice-guide" aria-labelledby="omnia-guide-elenco">
      <h2 id="omnia-guide-elenco">Le guide</h2>
      <div className="omnia-seo-filtri">
        {categorie.length > 1 && (
          <nav className="omnia-cpv-esempi" aria-label="Categorie delle guide">
            <Link className="omnia-cpv-chip" href={tutte.url} aria-current={tutte.attiva ? "page" : undefined}>
              Tutte
            </Link>
            {categorie.map((c) => (
              <Link key={c.url} className="omnia-cpv-chip" href={c.url} aria-current={c.attiva ? "page" : undefined}>
                {c.etichetta}
              </Link>
            ))}
          </nav>
        )}
        <label htmlFor="omnia-guide-cerca" className="omnia-seo-filtri-etichetta">
          Cerca in questa pagina
        </label>
        <input id="omnia-guide-cerca" type="search" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Es. clausola sociale, punteggio" />
      </div>
      <p className="micro" aria-live="polite">
        {testo ? `${visibili.length} su ${guide.length} in questa pagina` : `${totale} ${totale === 1 ? "guida" : "guide"}`}
      </p>
      <ul className="omnia-tre omnia-seo-schede">
        {visibili.map((g) => (
          <li key={g.url} className="omnia-cella omnia-seo-scheda">
            {g.categoria && etichette[g.categoria] && <p className="omnia-occhiello">{etichette[g.categoria]}</p>}
            <h3 className="omnia-seo-scheda-titolo">
              <Link href={g.url}>{g.titolo}</Link>
            </h3>
            <p>{g.riassunto}</p>
            <p className="micro">Aggiornata il {g.aggiornataIl}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
