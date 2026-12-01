import type { Metadata } from "next";
import { metadataIndice, numeroDa, PaginaIndice } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… dell'indice delle guide (la pagina 1 è /guide). Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  return metadataIndice("guide", numeroDa((await params).n));
}

export default async function PaginaIndiceGuide({ params }: { params: Promise<{ n: string }> }) {
  return <PaginaIndice hubId="guide" pagina={numeroDa((await params).n)} />;
}
