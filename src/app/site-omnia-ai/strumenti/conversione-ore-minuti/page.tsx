import type { Metadata } from "next";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";

// Strumento gratuito (scheda «strumento-conversione-ore-minuti»): 404 finché la scheda non è «pubblicata», salvo anteprima locale.
// Calcolo solo nel browser: nessun valore nell'indirizzo, nessun invio, nessun salvataggio, nessuna AI.
export const metadata: Metadata = metadataScheda("strumento-conversione-ore-minuti");

export default function Pagina() {
  return <PaginaRegistro id="strumento-conversione-ore-minuti" />;
}
