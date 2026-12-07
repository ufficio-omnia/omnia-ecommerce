import type { Metadata } from "next";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataRegistro } from "@/components/omnia-ai/seo/rotte-indice";

// Pagina del Master Registry (scheda «ai-specialistica-vs-ai-generica» in src/lib/seo/registro.ts): 404 finché la scheda non è «pubblicata», salvo anteprima locale.
// metadati dal registro o, se la pagina è trasferita al CMS (FASE 09), dalla versione pubblicata
export async function generateMetadata(): Promise<Metadata> {
  return metadataRegistro("ai-specialistica-vs-ai-generica");
}

export default function Pagina() {
  return <PaginaRegistro id="ai-specialistica-vs-ai-generica" />;
}
