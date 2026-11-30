import type { Metadata } from "next";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";

// Pagina del Master Registry (scheda «politica-editoriale» in src/lib/seo/registro.ts): 404 finché la scheda non è «pubblicata», salvo anteprima locale.
export const metadata: Metadata = metadataScheda("politica-editoriale");

export default function Pagina() {
  return <PaginaRegistro id="politica-editoriale" />;
}
