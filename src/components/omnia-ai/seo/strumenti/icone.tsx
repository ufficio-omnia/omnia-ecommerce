// Icone degli strumenti gratuiti: SVG in linea a tratto, colore dal tema (currentColor), nessuna immagine esterna.
const TRACCE: Record<string, React.ReactNode> = {
  "strumento-codici-cpv": (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
      <path d="M8 10.5h5M10.5 8v5" />
    </>
  ),
  "strumento-calcolo-ribasso": (
    <>
      <path d="M4 6l7 7 3-3 6 6" />
      <path d="M15 16h5v-5" />
    </>
  ),
  "strumento-calcolo-punteggio-gara": (
    <>
      <path d="M5 20V12M10 20V8M15 20v-6M20 20V4" />
    </>
  ),
  "strumento-calcolo-scadenze": (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
      <path d="M9 15h2v2" />
    </>
  ),
  "strumento-calcolo-riparametrazione": (
    <>
      <path d="M4 18h16" />
      <path d="M6 18V9M11 18V6M16 18v-5" />
      <path d="M5 5h14" strokeDasharray="2 2" />
    </>
  ),
  "strumento-calcolo-iva": (
    <>
      <path d="M6 4h9l3 3v13H6z" />
      <path d="M9 11l6 6M9.5 16.5h.01M14.5 11.5h.01" />
    </>
  ),
  "strumento-conversione-ore-minuti": (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  "strumento-calcolo-incidenza-percentuale": (
    <>
      <path d="M12 4a8 8 0 1 0 8 8h-8z" />
      <path d="M15 3.5a6 6 0 0 1 5.5 5.5H15z" />
    </>
  ),
};

export default function IconaStrumento({ id }: { id: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {TRACCE[id] ?? <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}
