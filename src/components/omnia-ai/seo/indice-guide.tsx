"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

// Indice del Knowledge Center (FASE 05): elenco completo già nell'HTML del server (indicizzabile), ricerca e filtri per categoria nel
// browser. Riceve solo le guide VISIBILI: categorie senza guide pubblicate non compaiono. Regge centinaia di voci (filtro in memoria).

type GuidaIndice = { url: string; titolo: string; riassunto: string; categoria: string | null; aggiornataIl: string };

function normalizza(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export default function IndiceGuide({ guide, etichette }: { guide: GuidaIndice[]; etichette: Record<string, string> }) {
  const [testo, setTesto] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const categorie = useMemo(() => Object.keys(etichette).filter((c) => guide.some((g) => g.categoria === c)), [guide, etichette]);
  const parole = normalizza(testo).split(/\s+/).filter(Boolean);
  const visibili = guide.filter(
    (g) => (!categoria || g.categoria === categoria) && parole.every((p) => normalizza(`${g.titolo} ${g.riassunto}`).includes(p)),
  );

  return (
    <section className="omnia-seo-sezione omnia-seo-indice-guide" aria-labelledby="omnia-guide-elenco">
      <h2 id="omnia-guide-elenco">Le guide</h2>
      <div className="omnia-seo-filtri">
        <label htmlFor="omnia-guide-cerca" className="omnia-seo-filtri-etichetta">
          Cerca nelle guide
        </label>
        <input id="omnia-guide-cerca" type="search" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Es. clausola sociale, punteggio" />
        {categorie.length > 1 && (
          <div className="omnia-cpv-esempi" role="group" aria-label="Categorie">
            <button type="button" className="omnia-cpv-chip" aria-pressed={categoria === null} onClick={() => setCategoria(null)}>
              Tutte
            </button>
            {categorie.map((c) => (
              <button key={c} type="button" className="omnia-cpv-chip" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>
                {etichette[c]}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="micro" aria-live="polite">
        {visibili.length} {visibili.length === 1 ? "guida" : "guide"}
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
