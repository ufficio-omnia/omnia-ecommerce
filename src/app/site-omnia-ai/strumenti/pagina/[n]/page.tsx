import type { Metadata } from "next";
import { metadataIndice, numeroDa, PaginaIndice } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… dell'indice «strumenti» (la pagina 1 è /strumenti). Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  return metadataIndice("strumenti", numeroDa((await params).n));
}

export default async function PaginaIndiceStrumenti({ params }: { params: Promise<{ n: string }> }) {
  return <PaginaIndice hubId="strumenti" pagina={numeroDa((await params).n)} />;
}
