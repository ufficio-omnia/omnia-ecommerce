import { serializzaJsonLd } from "@/lib/omnia-ai-dati-strutturati";

// Blocco JSON-LD nell'HTML iniziale (Server Component: nessun JavaScript nel browser). Il contenuto si compone con i costruttori di
// src/lib/omnia-ai-dati-strutturati.ts, mai a mano nella pagina.
export default function DatiStrutturati({ dati }: { dati: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializzaJsonLd(dati) }} />;
}
