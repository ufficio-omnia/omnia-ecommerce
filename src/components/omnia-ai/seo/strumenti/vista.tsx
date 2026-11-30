import dynamic from "next/dynamic";
import type { IdStrumento } from "@/lib/seo/registro-tipi";

// Ogni strumento è un pezzo di JavaScript separato: una pagina carica solo il suo (il resto del sito non ne porta il peso).
// Il primo disegno è fatto sul server (HTML completo per motori di ricerca e lettori), poi il componente diventa interattivo.
const STRUMENTI: Record<IdStrumento, ReturnType<typeof dynamic>> = {
  "codici-cpv": dynamic(() => import("../cerca-cpv")),
  "calcolo-ribasso": dynamic(() => import("./calcolo-ribasso")),
  "calcolo-punteggio-gara": dynamic(() => import("./calcolo-punteggio-gara")),
  "calcolo-scadenze": dynamic(() => import("./calcolo-scadenze")),
  "calcolo-riparametrazione": dynamic(() => import("./calcolo-riparametrazione")),
  "calcolo-iva": dynamic(() => import("./calcolo-iva")),
  "conversione-ore-minuti": dynamic(() => import("./conversione-ore-minuti")),
  "calcolo-incidenza-percentuale": dynamic(() => import("./calcolo-incidenza-percentuale")),
};

export default function VistaStrumento({ id }: { id: IdStrumento }) {
  const Componente = STRUMENTI[id];
  return <Componente />;
}
