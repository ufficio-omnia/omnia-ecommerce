import type { Metadata } from "next";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";

// Indice degli strumenti gratuiti (scheda «strumenti»): 404 finché la scheda non è «pubblicata», salvo anteprima locale.
export const metadata: Metadata = metadataScheda("strumenti");

export default function Pagina() {
  return <PaginaRegistro id="strumenti" />;
}
