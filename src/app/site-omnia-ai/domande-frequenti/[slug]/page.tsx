import type { Metadata } from "next";
import { metadataFoglia, PaginaFoglia } from "@/components/omnia-ai/seo/rotte-indice";

// Tipologia «faq» del CMS (FASE 09): esiste SOLO ciò che è pubblicato dal CMS con SEO_CMS_PUBBLICO=1 (indice in cache). Con il CMS
// pubblico spento, o per un URL inventato, risponde 404 senza interrogare il database.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return metadataFoglia("/domande-frequenti/", (await params).slug);
}

export default async function Pagina({ params }: { params: Promise<{ slug: string }> }) {
  return <PaginaFoglia prefisso="/domande-frequenti/" slug={(await params).slug} />;
}
