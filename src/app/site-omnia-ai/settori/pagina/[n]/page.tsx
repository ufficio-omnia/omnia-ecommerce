import type { Metadata } from "next";
import { metadataIndice, numeroDa, PaginaIndice } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… dell'indice «settori» (la pagina 1 è /settori). Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  return metadataIndice("settori", numeroDa((await params).n));
}

export default async function PaginaIndiceSettori({ params }: { params: Promise<{ n: string }> }) {
  return <PaginaIndice hubId="settori" pagina={numeroDa((await params).n)} />;
}
