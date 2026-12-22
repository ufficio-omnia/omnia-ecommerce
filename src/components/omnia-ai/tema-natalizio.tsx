"use client";

import { useEffect, useState } from "react";
import { attesaFinoAllaFine, fiocchiDiNeve, luciGhirlanda, SCRITTA_AUGURI } from "@/lib/omnia-ai-festivita";

// Tema natalizio della dashboard (regole e date in src/lib/omnia-ai-festivita.ts). Il SERVER decide se disegnarlo
// (dashboard-shell.tsx e topbar.tsx); qui il browser lo toglie da solo se la pagina resta aperta oltre la fine.
// Solo decorazione: aria-hidden sulle parti che si muovono, nessun clic intercettato (pointer-events: none nel CSS),
// ferme con «riduci movimento» del sistema. Colori solo dalle variabili del tema (--natale-*), chiaro e scuro.

const FIOCCHI = fiocchiDiNeve();
const LUCI = luciGhirlanda();

function useAncoraLeFeste(): boolean {
  const [attivo, setAttivo] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controlla = () => {
      const attesa = attesaFinoAllaFine();
      if (attesa === null) {
        setAttivo(false);
        return;
      }
      timer = setTimeout(controlla, attesa);
    };
    // il primo controllo parte dal timer (anche a feste già finite: attesa 0), mai dentro l'effetto stesso
    timer = setTimeout(controlla, attesaFinoAllaFine() ?? 0);
    // un computer in sospensione ferma i timer: al ritorno sulla scheda si ricontrolla subito
    const alRitorno = () => {
      if (document.visibilityState === "visible" && attesaFinoAllaFine() === null) setAttivo(false);
    };
    document.addEventListener("visibilitychange", alRitorno);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", alRitorno);
    };
  }, []);
  return attivo;
}

function SegnoFiocco() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
      <path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3 10.2l3.4-.9-.9-3.4M21 13.8l-3.4.9.9 3.4M3 13.8l3.4.9-.9 3.4M21 10.2l-3.4-.9.9-3.4" />
    </svg>
  );
}

// Neve che scende su tutta la finestra (sopra il contenuto, sotto i menu a tendina e il banner dei cookie) e la ghirlanda
// di luci in cima alla colonna del contenuto.
export function DecorazioniNatalizie() {
  const attivo = useAncoraLeFeste();
  if (!attivo) return null;
  return (
    <>
      <div className="omnia-natale-ghirlanda" aria-hidden="true">
        {LUCI.map((l, i) => (
          <span key={i} className="omnia-natale-presa">
            <span className={`omnia-natale-luce ${l.colore}`} style={{ animationDelay: `${l.ritardo}s` }} />
          </span>
        ))}
      </div>
      <div className="omnia-natale-neve" aria-hidden="true">
        {FIOCCHI.map((f, i) => (
          <span
            key={i}
            className="omnia-natale-fiocco"
            style={{ left: `${f.sinistra}%`, animationDuration: `${f.durata}s`, animationDelay: `${f.ritardo}s` }}
          >
            <span
              className={`omnia-natale-fiocco-forma${f.stella ? " stella" : ""}${i % 2 ? " verso-sinistra" : ""}`}
              style={{ width: f.misura, height: f.misura, opacity: f.opacita, animationDuration: `${Math.round(f.durata * 0.37 * 100) / 100}s` }}
            >
              {f.stella && <SegnoFiocco />}
            </span>
          </span>
        ))}
      </div>
    </>
  );
}

function Alberello() {
  return (
    <svg className="omnia-natale-albero" viewBox="0 0 20 24" width="16" height="19" aria-hidden="true">
      <path className="stella" d="M10 0.6l1.2 2.5 2.7.3-2 1.9.6 2.7L10 6.6 7.5 8l.6-2.7-2-1.9 2.7-.3z" />
      <path className="chioma" d="M10 6.2l4.6 6h-2.4l4.3 5.4H3.5l4.3-5.4H5.4z" />
      <rect className="tronco" x="8.6" y="17.6" width="2.8" height="3.6" rx="0.6" />
      <circle className="pallina rossa" cx="8.4" cy="11.6" r="0.95" />
      <circle className="pallina oro" cx="12" cy="15.2" r="0.95" />
      <circle className="pallina rossa" cx="7.4" cy="15.8" r="0.8" />
    </svg>
  );
}

// La scritta «BUONE FESTE», sopra il saluto della barra in alto.
export function AuguriNatalizi() {
  const attivo = useAncoraLeFeste();
  if (!attivo) return null;
  return (
    <span className="omnia-natale-auguri">
      <Alberello />
      {SCRITTA_AUGURI}
      <span className="omnia-natale-scintilla" aria-hidden="true">
        ✦
      </span>
    </span>
  );
}
