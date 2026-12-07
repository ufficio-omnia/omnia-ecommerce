import type { Metadata } from "next";
import { categoriaDa, IndiceMagazine, metadataMagazine } from "@/components/omnia-ai/seo/indice-magazine";
import { CATEGORIE_MAGAZINE } from "@/lib/seo/magazine";

// Sotto-archivio del Magazine per categoria (insieme chiuso; categoria senza articoli → 404). Paginato come l'HUB.
export function generateStaticParams() {
  return Object.keys(CATEGORIE_MAGAZINE).map((categoria) => ({ categoria }));
}

export async function generateMetadata({ params }: { params: Promise<{ categoria: string }> }): Promise<Metadata> {
  return metadataMagazine(1, categoriaDa((await params).categoria));
}

export default async function PaginaCategoriaMagazine({ params }: { params: Promise<{ categoria: string }> }) {
  return <IndiceMagazine categoria={categoriaDa((await params).categoria)} />;
}
