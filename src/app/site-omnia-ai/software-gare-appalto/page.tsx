import type { Metadata } from "next";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";

// Pagina del Master Registry (scheda «software-gare-appalto» in src/lib/seo/registro.ts): 404 finché la scheda non è «pubblicata», salvo anteprima locale.
export const metadata: Metadata = metadataScheda("software-gare-appalto");

export default function Pagina() {
  return <PaginaRegistro id="software-gare-appalto" />;
}
