import type { Metadata } from "next";
import { IndiceMagazine, metadataMagazine } from "@/components/omnia-ai/seo/indice-magazine";

// OMNIA AI Magazine (FASE 09 M5): HUB e prima pagina dell'archivio. Senza articoli pubblicati (o con il CMS pubblico spento) → 404.
export async function generateMetadata(): Promise<Metadata> {
  return metadataMagazine();
}

export default function PaginaMagazine() {
  return <IndiceMagazine />;
}
