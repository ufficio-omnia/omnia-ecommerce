// Grafico dell'andamento giornaliero (FASE 09 M1): SVG reso dal server, nessuna libreria, colori dai token della console (tema chiaro e
// scuro). Periodo corrente e precedente allineati per posizione del giorno. Dati veri o niente: senza dati il grafico non si disegna.
// Accessibile: titolo e descrizione nell'SVG e la stessa serie in una tabella (dettagli espandibili).
type Punto = { giorno: string; valore: number };

export default function GraficoAndamento({ titolo, corrente, precedente, unita = "sessioni" }: { titolo: string; corrente: Punto[]; precedente: Punto[]; unita?: string }) {
  if (corrente.length === 0) return <p className="cn-seo-fonte">Andamento non acquisito: premi «Aggiorna da GA4».</p>;
  const L = 720;
  const A = 180;
  const m = { s: 44, d: 10, a: 12, b: 26 };
  const n = Math.max(corrente.length, precedente.length);
  const max = Math.max(1, ...corrente.map((p) => p.valore), ...precedente.map((p) => p.valore));
  const x = (i: number) => m.s + (n <= 1 ? 0 : (i / (n - 1)) * (L - m.s - m.d));
  const y = (v: number) => m.a + (1 - v / max) * (A - m.a - m.b);
  const linea = (s: Punto[]) => s.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valore).toFixed(1)}`).join(" ");
  const totale = (s: Punto[]) => s.reduce((a, p) => a + p.valore, 0);
  const tc = totale(corrente);
  const tp = totale(precedente);
  const variazione = tp > 0 ? (tc - tp) / tp : null;
  const tacche = [0, 0.5, 1].map((f) => Math.round(max * f));
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-labelledby="ga-titolo ga-desc" style={{ width: "100%", height: "auto", display: "block" }}>
        <title id="ga-titolo">{titolo}</title>
        <desc id="ga-desc">
          {`Totale del periodo: ${tc} ${unita}${precedente.length ? `; periodo precedente: ${tp}` : ""}. Giorni: ${corrente[0].giorno} – ${corrente[corrente.length - 1].giorno}.`}
        </desc>
        {tacche.map((t) => (
          <g key={t}>
            <line x1={m.s} x2={L - m.d} y1={y(t)} y2={y(t)} stroke="var(--cn-bordo)" strokeWidth="1" />
            <text x={m.s - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--cn-fioco)">
              {t}
            </text>
          </g>
        ))}
        {precedente.length > 0 && <path d={linea(precedente)} fill="none" stroke="var(--cn-fioco)" strokeWidth="1.5" strokeDasharray="4 4" />}
        <path d={linea(corrente)} fill="none" stroke="var(--cn-accento)" strokeWidth="2" />
        <text x={m.s} y={A - 6} fontSize="11" fill="var(--cn-fioco)">
          {corrente[0].giorno}
        </text>
        <text x={L - m.d} y={A - 6} fontSize="11" textAnchor="end" fill="var(--cn-fioco)">
          {corrente[corrente.length - 1].giorno}
        </text>
      </svg>
      <figcaption className="cn-seo-fonte">
        Linea piena: periodo corrente ({tc} {unita}). {precedente.length ? <>Linea tratteggiata: periodo precedente ({tp}){variazione !== null ? `, variazione ${variazione >= 0 ? "+" : ""}${Math.round(variazione * 100)}%` : ""}.</> : "Periodo precedente non acquisito."}
      </figcaption>
      <details>
        <summary>Dati del grafico</summary>
        <table className="cn-tab">
          <thead>
            <tr>
              <th>Giorno</th>
              <th className="num">Corrente</th>
              <th className="num">Precedente (stessa posizione)</th>
            </tr>
          </thead>
          <tbody>
            {corrente.map((p, i) => (
              <tr key={p.giorno}>
                <td>{p.giorno}</td>
                <td className="num">{p.valore}</td>
                <td className="num">{precedente[i]?.valore ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
