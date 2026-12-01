import type { Metadata } from "next";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";

// Strumento «Ricerca codici CPV» (scheda «strumento-codici-cpv»): 404 finché la scheda non è «pubblicata», salvo anteprima locale.
// Il canonical è sempre l'URL senza parametri: una ricerca condivisa (?q=) non crea pagine indicizzabili.
export const metadata: Metadata = metadataScheda("strumento-codici-cpv");

export default function Pagina() {
  return <PaginaRegistro id="strumento-codici-cpv" />;
}
