"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cerca,
  correlate,
  creaIndice,
  ESEMPI_SETTORI,
  ETICHETTA_LIVELLO,
  percorso,
  type DatiCpv,
  type IndiceCpv,
  type Voce,
} from "@/lib/seo/strumenti/cpv";

// Strumento gratuito «Ricerca codici CPV» (FASE 05). Nessuna registrazione, nessuna AI, nessuna chiamata a database: i dati ufficiali
// (CPV 2008, 9.454 voci) arrivano una volta sola da un file statico e la ricerca avviene nel browser. La query resta nell'indirizzo
// (?q=) per poter condividere una ricerca; il canonical della pagina resta l'URL senza parametri.

const URL_DATI = "/strumenti/codici-cpv/dati";
const FONTE_UFFICIALE = "https://eur-lex.europa.eu/eli/reg/2008/213/oj/?locale=it";

function leggiQueryIniziale(): string {
  if (typeof window === "undefined") return "";
  try {
    return new URLSearchParams(window.location.search).get("q")?.slice(0, 80) ?? "";
  } catch {
    return "";
  }
}

/**
 * Copia negli appunti. Prima l'API asincrona (contesti sicuri: https e localhost); se non è disponibile o viene rifiutata, il metodo
 * classico con una selezione temporanea. Esito esplicito per chi usa un lettore di schermo: «Copiato» o «Copia non riuscita».
 */
export async function copiaTesto(testo: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(testo);
      return true;
    }
  } catch {
    /* si prova il metodo classico */
  }
  try {
    const area = document.createElement("textarea");
    area.value = testo;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function CopiaCodice({ codice }: { codice: string }) {
  const [stato, setStato] = useState<"pronto" | "copiato" | "errore">("pronto");
  return (
    <button
      type="button"
      className="omnia-cpv-copia"
      data-stato={stato}
      onClick={async () => {
        const ok = await copiaTesto(codice);
        setStato(ok ? "copiato" : "errore");
        setTimeout(() => setStato("pronto"), 2000);
      }}
      aria-label={`Copia il codice ${codice}`}
    >
      <span aria-live="polite">{stato === "copiato" ? "Copiato" : stato === "errore" ? "Copia non riuscita" : "Copia"}</span>
    </button>
  );
}

function RigaVoce({ v, onApri, selezionata }: { v: Voce; onApri: (codice: string) => void; selezionata?: boolean }) {
  return (
    <li className={`omnia-cpv-voce${selezionata ? " omnia-cpv-voce-attiva" : ""}`}>
      <span className="omnia-cpv-codice">{v.codiceCompleto}</span>
      <button type="button" className="omnia-cpv-descrizione" onClick={() => onApri(v.codice)}>
        {v.descrizione}
      </button>
      <span className="omnia-cpv-livello">{ETICHETTA_LIVELLO[v.livello]}</span>
      <CopiaCodice codice={v.codiceCompleto} />
    </li>
  );
}

export default function CercaCpv() {
  const [dati, setDati] = useState<IndiceCpv | null>(null);
  const [errore, setErrore] = useState(false);
  const [query, setQuery] = useState("");
  const [aperta, setAperta] = useState<string | null>(null);
  const [sfoglia, setSfoglia] = useState(false);
  const caricato = useRef(false);

  const carica = useCallback(() => {
    if (caricato.current) return;
    caricato.current = true;
    fetch(URL_DATI)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<DatiCpv>;
      })
      .then((d) => setDati(creaIndice(d)))
      .catch(() => setErrore(true));
  }, []);

  // Query condivisa nell'indirizzo: carica subito i dati; altrimenti li carica al primo momento libero (nessun peso sul primo disegno).
  useEffect(() => {
    const iniziale = leggiQueryIniziale();
    if (iniziale) {
      // dopo l'idratazione (l'HTML del server non conosce la query): nessun disallineamento tra server e browser
      const t = setTimeout(() => setQuery(iniziale), 0);
      carica();
      return () => clearTimeout(t);
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(carica);
    else setTimeout(carica, 1500);
  }, [carica]);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (query.trim()) url.searchParams.set("q", query.trim());
      else url.searchParams.delete("q");
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* indirizzo non aggiornabile: la ricerca funziona comunque */
    }
  }, [query]);

  const esito = useMemo(() => (dati ? cerca(dati, query) : null), [dati, query]);
  const voceAperta = dati && aperta ? dati.perCodice.get(aperta) : undefined;
  const apri = (codice: string) => setAperta((c) => (c === codice ? null : codice));

  return (
    <section className="omnia-seo-sezione omnia-cpv" aria-labelledby="omnia-cpv-titolo">
      <h2 id="omnia-cpv-titolo">Cerca un codice CPV</h2>
      <form
        className="omnia-cpv-form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          carica();
        }}
      >
        <label htmlFor="omnia-cpv-q">Codice (anche parziale) o parole della descrizione</label>
        <input
          id="omnia-cpv-q"
          type="search"
          inputMode="search"
          autoComplete="off"
          maxLength={80}
          placeholder="Es. 9091, 90910000-9, pulizia edifici"
          value={query}
          onFocus={carica}
          onChange={(e) => {
            setQuery(e.target.value);
            setAperta(null);
          }}
        />
      </form>

      <div className="omnia-cpv-esempi" aria-label="Esempi per settore">
        {ESEMPI_SETTORI.map((s) => (
          <button
            key={s.settore}
            type="button"
            className="omnia-cpv-chip"
            onClick={() => {
              carica();
              setQuery(s.codici[0].replace(/0+$/, ""));
              setAperta(s.codici[0]);
            }}
          >
            {s.settore}
          </button>
        ))}
      </div>

      <p className="micro omnia-cpv-stato" aria-live="polite">
        {errore
          ? "Non è stato possibile caricare i codici. Riprova più tardi."
          : !dati
            ? "Caricamento dei 9.454 codici ufficiali…"
            : !query.trim()
              ? "Scrivi un codice o una parola, oppure sfoglia le 45 divisioni."
              : esito && esito.totale === 0
                ? "Nessun codice trovato. Prova con meno parole o con le prime cifre del codice."
                : `${esito?.totale ?? 0} ${esito?.totale === 1 ? "risultato" : "risultati"}${esito && esito.totale > esito.risultati.length ? ` (mostrati i primi ${esito.risultati.length})` : ""}`}
      </p>
      {esito?.cifraControllo && !esito.cifraControllo.corretta && (
        <p className="micro omnia-cpv-avviso" role="status">
          La cifra di controllo indicata ({esito.cifraControllo.indicata}) non coincide con quella ufficiale ({esito.cifraControllo.ufficiale}): il codice
          completo corretto è quello mostrato qui sotto.
        </p>
      )}

      {/* Senza query le 45 divisioni si aprono a richiesta: il caricamento dei dati non sposta il contenuto della pagina (niente CLS). */}
      {!query.trim() && (
        <button type="button" className="omnia-cpv-chip" aria-expanded={sfoglia} onClick={() => { carica(); setSfoglia((x) => !x); }}>
          {sfoglia ? "Chiudi l'elenco delle divisioni" : "Sfoglia le 45 divisioni"}
        </button>
      )}
      {dati && (query.trim() || sfoglia) && (
        <ul className="omnia-cpv-elenco">
          {(query.trim() ? (esito?.risultati.map((r) => r.voce) ?? []) : dati.divisioni).map((v) => (
            <RigaVoce key={v.codice} v={v} onApri={apri} selezionata={v.codice === aperta} />
          ))}
        </ul>
      )}

      {dati && voceAperta && (
        <div className="omnia-cpv-dettaglio" role="region" aria-label={`Dettaglio del codice ${voceAperta.codice}`}>
          <p className="omnia-cpv-percorso">
            {percorso(dati, voceAperta.codice).map((p, i, a) => (
              <span key={p.codice}>
                <button type="button" onClick={() => setAperta(p.codice)}>
                  {p.codice}
                </button>
                {i < a.length - 1 ? " › " : ""}
              </span>
            ))}
          </p>
          <h3>
            {voceAperta.codiceCompleto} · {voceAperta.descrizione}
          </h3>
          <p className="omnia-cpv-azioni-dettaglio">
            <CopiaCodice codice={voceAperta.codiceCompleto} />{" "}
            <a href={FONTE_UFFICIALE} rel="noopener" target="_blank">
              Fonte ufficiale: Reg. (CE) n. 213/2008, Allegato I
            </a>
          </p>
          <p className="micro">
            {ETICHETTA_LIVELLO[voceAperta.livello]} del CPV 2008. Codice completo con la cifra di controllo come pubblicato nell&apos;Allegato I del
            Regolamento; descrizione ufficiale in italiano.
          </p>
          {voceAperta.nota && (
            <p className="micro">
              Nota dell&apos;Allegato I (riferita alla direttiva 2004/18/CE, oggi abrogata): {voceAperta.nota}
            </p>
          )}
          {(dati.figli.get(voceAperta.codice) ?? []).length > 0 && (
            <>
              <h4>Voci più specifiche</h4>
              <ul className="omnia-cpv-elenco">
                {(dati.figli.get(voceAperta.codice) ?? []).map((v) => (
                  <RigaVoce key={v.codice} v={v} onApri={apri} />
                ))}
              </ul>
            </>
          )}
          {correlate(dati, voceAperta.codice).length > 0 && (
            <>
              <h4>Voci correlate (stesso ramo)</h4>
              <ul className="omnia-cpv-elenco">
                {correlate(dati, voceAperta.codice).map((v) => (
                  <RigaVoce key={v.codice} v={v} onApri={apri} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
