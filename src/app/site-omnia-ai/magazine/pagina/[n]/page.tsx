import type { Metadata } from "next";
import { IndiceMagazine, metadataMagazine } from "@/components/omnia-ai/seo/indice-magazine";
import { numeroDa } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… dell'archivio del Magazine (la pagina 1 è /magazine). Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  return metadataMagazine(numeroDa((await params).n));
}

export default async function PaginaArchivioMagazine({ params }: { params: Promise<{ n: string }> }) {
  return <IndiceMagazine pagina={numeroDa((await params).n)} />;
}
