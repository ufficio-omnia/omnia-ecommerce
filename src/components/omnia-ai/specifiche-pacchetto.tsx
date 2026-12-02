import { vociInclusePacchetto, testoGare } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";

// Le specifiche di un pacchetto di gare dedicato, come le vede il cliente prima di comprarlo: le gare e, voce per voce, se la copertina
// della relazione tecnica e il piano di lavoro sono compresi o no.
export default function SpecifichePacchetto({ pacchetto }: { pacchetto: { gare: number; includeCopertina: boolean; includePianoLavoro: boolean } }) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", fontSize: 14, lineHeight: 1.5 }}>
      <li>
        <span aria-hidden="true">✓ </span>
        {testoGare(pacchetto.gare)} da usare quando vuoi
      </li>
      {vociInclusePacchetto(pacchetto).map((v) => (
        <li key={v.voce} style={v.incluso ? undefined : { color: "var(--fioco)" }}>
          <span aria-hidden="true">{v.incluso ? "✓ " : "✗ "}</span>
          {v.voce}: <strong>{v.incluso ? "compreso" : "non compreso"}</strong>
        </li>
      ))}
    </ul>
  );
}
