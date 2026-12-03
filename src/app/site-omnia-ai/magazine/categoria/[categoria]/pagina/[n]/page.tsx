import type { Metadata } from "next";
import { categoriaDa, IndiceMagazine, metadataMagazine } from "@/components/omnia-ai/seo/indice-magazine";
import { numeroDa } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… di un sotto-archivio per categoria. Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ categoria: string; n: string }> }): Promise<Metadata> {
  const p = await params;
  return metadataMagazine(numeroDa(p.n), categoriaDa(p.categoria));
}

export default async function PaginaCategoriaMagazineN({ params }: { params: Promise<{ categoria: string; n: string }> }) {
  const p = await params;
  return <IndiceMagazine pagina={numeroDa(p.n)} categoria={categoriaDa(p.categoria)} />;
}
