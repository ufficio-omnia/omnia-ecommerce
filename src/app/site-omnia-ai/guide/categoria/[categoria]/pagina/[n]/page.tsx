import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categoriaValida, metadataIndice, numeroDa, PaginaIndice } from "@/components/omnia-ai/seo/rotte-indice";

// Pagine 2, 3… di un sotto-HUB per categoria. Canonical su se stessa; oltre l'ultima pagina: 404.
export async function generateMetadata({ params }: { params: Promise<{ categoria: string; n: string }> }): Promise<Metadata> {
  const p = await params;
  return categoriaValida(p.categoria) ? metadataIndice("guide", numeroDa(p.n), p.categoria) : {};
}

export default async function PaginaCategoriaN({ params }: { params: Promise<{ categoria: string; n: string }> }) {
  const p = await params;
  if (!categoriaValida(p.categoria)) notFound();
  return <PaginaIndice hubId="guide" pagina={numeroDa(p.n)} categoria={p.categoria} />;
}
