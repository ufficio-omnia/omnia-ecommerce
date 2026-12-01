import type { Metadata } from "next";
import { metadataIndice, numeroDa, PaginaIndice } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… dell'indice del glossario (la pagina 1 è /glossario). Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  return metadataIndice("glossario", numeroDa((await params).n));
}

export default async function PaginaIndiceGlossario({ params }: { params: Promise<{ n: string }> }) {
  return <PaginaIndice hubId="glossario" pagina={numeroDa((await params).n)} />;
}
