import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { categoriaValida, metadataIndice, PaginaIndice } from "@/components/omnia-ai/seo/rotte-indice";
import { ETICHETTE_CATEGORIE } from "@/lib/seo/categorie";

// Sotto-HUB delle guide per categoria (insieme chiuso: solo le categorie del Knowledge Center; vuota → 404). Paginato come l'HUB.
export function generateStaticParams() {
  return Object.keys(ETICHETTE_CATEGORIE).map((categoria) => ({ categoria }));
}

export async function generateMetadata({ params }: { params: Promise<{ categoria: string }> }): Promise<Metadata> {
  const c = (await params).categoria;
  return categoriaValida(c) ? metadataIndice("guide", 1, c) : {};
}

export default async function PaginaCategoria({ params }: { params: Promise<{ categoria: string }> }) {
  const c = (await params).categoria;
  if (!categoriaValida(c)) notFound();
  return <PaginaIndice hubId="guide" categoria={c} />;
}
