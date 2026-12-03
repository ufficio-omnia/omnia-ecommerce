import type { Metadata } from "next";
import { metadataFoglia, PaginaFoglia } from "@/components/omnia-ai/seo/rotte-indice";

// Articoli del Magazine: SOLO contenuti PUBBLICATI dal CMS (SEO_CMS_PUBBLICO=1), instradati dall'indice in cache: un URL inventato
// risponde 404 senza interrogare il database. Firma «A cura di OMNIA AI» come ogni pagina del sito.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return metadataFoglia("/magazine/", (await params).slug);
}

export default async function ArticoloMagazine({ params }: { params: Promise<{ slug: string }> }) {
  return <PaginaFoglia prefisso="/magazine/" slug={(await params).slug} />;
}
