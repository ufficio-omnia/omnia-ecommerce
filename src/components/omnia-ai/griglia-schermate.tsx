"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { DETTAGLI, SCHERMATE, caricatoreSchermata } from "./schermata-piattaforma";

// «Dentro la piattaforma» (home): le schermate vere dell'area riservata, rese anonime, in una griglia di riquadri tutti uguali.
// - Con il mouse (dispositivi che hanno il passaggio): passandoci sopra l'immagine si apre intera, in sovraimpressione al centro dello
//   schermo, e si richiude uscendo dal riquadro. La sovraimpressione non intercetta il mouse: non blocca niente.
// - Con tastiera o dito: il riquadro è un pulsante che apre la finestra con «Ingrandisci» (stessa finestra di schermata-piattaforma).
// Nessuna richiesta in più al primo disegno: l'immagine grande si carica solo al primo passaggio o alla prima apertura.

type Voce = { id: string; src: string; width: number; height: number; alt: string; titolo: string; testo: string; ritaglio: boolean };

const VOCI: Voce[] = [
  { id: "dashboard", ...SCHERMATE.dashboard, titolo: "Tutte le gare sotto controllo", testo: "Scadenze, gare del piano disponibili e stato di ogni relazione in una sola schermata.", ritaglio: false },
  { id: "opportunita", ...SCHERMATE.opportunita, titolo: "Le gare dei tuoi settori", testo: "Ricerca tra le gare pubbliche con filtri per settore, territorio e importo; ogni risultato dice perché compare.", ritaglio: false },
  { id: "datiGara", ...SCHERMATE.datiGara, titolo: "I dati della gara, già estratti", testo: "Scadenza, formattazione richiesta, limite di pagine, criteri e requisiti ricavati dai documenti.", ritaglio: false },
  { id: "gare", ...DETTAGLI.gare, titolo: DETTAGLI.gare.etichetta, testo: "Gare attive, completate, gare del piano e prossima scadenza.", ritaglio: true },
  { id: "vincoli", ...DETTAGLI.vincoli, titolo: DETTAGLI.vincoli.etichetta, testo: "Scadenza, importo, formattazione e limite di pagine della relazione.", ritaglio: true },
  { id: "criteri", ...DETTAGLI.criteri, titolo: DETTAGLI.criteri.etichetta, testo: "I criteri di valutazione con il punteggio massimo di ciascuno.", ritaglio: true },
];

// Il riquadro occupa circa un terzo del contenuto su schermi larghi, metà su tablet, tutta la larghezza su telefono.
const SIZES_RIQUADRO = "(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 380px";

export default function GrigliaSchermate() {
  const [anteprima, setAnteprima] = useState<Voce | null>(null);
  const [aperta, setAperta] = useState<Voce | null>(null);
  const [zoom, setZoom] = useState(false);
  const finestra = useRef<HTMLDialogElement>(null);
  const apritore = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conPassaggio = useRef(false);

  useEffect(() => {
    // solo dove esiste il passaggio del mouse (non su telefoni e tablet al tocco)
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    conPassaggio.current = mq.matches;
    const cambio = () => (conPassaggio.current = mq.matches);
    mq.addEventListener("change", cambio);
    return () => {
      mq.removeEventListener("change", cambio);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const d = finestra.current;
    if (!aperta || !d) return;
    if (!d.open) d.showModal();
    document.documentElement.classList.add("omnia-scorrimento-bloccato");
    return () => document.documentElement.classList.remove("omnia-scorrimento-bloccato");
  }, [aperta]);

  function entra(v: Voce) {
    if (!conPassaggio.current || aperta) return;
    if (timer.current) clearTimeout(timer.current);
    // piccolo ritardo: attraversare la griglia con il mouse non fa lampeggiare le anteprime
    timer.current = setTimeout(() => setAnteprima(v), 180);
  }
  function esci() {
    if (timer.current) clearTimeout(timer.current);
    setAnteprima(null);
  }
  function apri(e: React.MouseEvent<HTMLElement>, v: Voce) {
    esci();
    apritore.current = e.currentTarget;
    setZoom(false);
    setAperta(v);
  }

  return (
    <>
      <ul className="omnia-griglia-schermate">
        {VOCI.map((v) => (
          <li key={v.id} className="omnia-griglia-voce">
            <button
              type="button"
              className="omnia-griglia-riquadro"
              onMouseEnter={() => entra(v)}
              onMouseLeave={esci}
              onClick={(e) => apri(e, v)}
              aria-label={`${v.titolo}: ingrandisci la schermata`}
            >
              <span className="omnia-schermata-barra" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className={`omnia-griglia-immagine${v.ritaglio ? " ritaglio" : ""}`}>
                {v.ritaglio ? (
                  <Image src={v.src} width={v.width} height={v.height} alt={v.alt} unoptimized />
                ) : (
                  <Image src={v.src} width={v.width} height={v.height} alt={v.alt} loader={caricatoreSchermata} sizes={SIZES_RIQUADRO} />
                )}
              </span>
              <span className="omnia-schermata-lente" aria-hidden="true">
                Ingrandisci
              </span>
            </button>
            <p className="omnia-griglia-didascalia">
              <b>{v.titolo}</b>
              <span>{v.testo}</span>
            </p>
          </li>
        ))}
      </ul>

      {/* Sovraimpressione al passaggio del mouse: decorativa (l'immagine e il testo alternativo sono già nel riquadro). */}
      <div className={`omnia-griglia-anteprima${anteprima ? " visibile" : ""}`} aria-hidden="true">
        {anteprima && (
          <figure>
            <Image src={anteprima.src} width={anteprima.width} height={anteprima.height} alt="" unoptimized />
            <figcaption>{anteprima.titolo}</figcaption>
          </figure>
        )}
      </div>

      <dialog
        ref={finestra}
        className="omnia-schermata-finestra"
        aria-label={aperta?.titolo ?? "Schermata"}
        onClose={() => {
          setAperta(null);
          apritore.current?.focus({ preventScroll: true });
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) finestra.current?.close();
        }}
      >
        {aperta && (
          <>
            <div className="omnia-schermata-comandi">
              <span>{aperta.titolo}</span>
              <button type="button" className="omnia-schermata-zoom" onClick={() => setZoom((z) => !z)} aria-pressed={zoom}>
                {zoom ? "Adatta allo schermo" : "Ingrandisci"}
              </button>
              <button type="button" className="omnia-schermata-chiudi" onClick={() => finestra.current?.close()} aria-label="Chiudi">
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <div
              className={`omnia-schermata-area${zoom ? " zoom" : ""}`}
              onClick={(e) => {
                if (e.target === e.currentTarget) finestra.current?.close();
              }}
            >
              <Image
                src={aperta.src}
                width={aperta.width}
                height={aperta.height}
                alt={aperta.alt}
                unoptimized
                className="omnia-schermata-grande"
                style={zoom ? { width: aperta.width, maxWidth: "none", maxHeight: "none" } : undefined}
                onClick={() => setZoom((z) => !z)}
              />
            </div>
            {!zoom && <p className="omnia-schermata-suggerimento">Tocca l&apos;immagine o «Ingrandisci» per vederla a grandezza reale e spostarti nei dettagli.</p>}
          </>
        )}
      </dialog>
    </>
  );
}
