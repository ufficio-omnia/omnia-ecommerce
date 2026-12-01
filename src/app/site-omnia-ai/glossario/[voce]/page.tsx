import type { Metadata } from "next";
import { metadataFoglia, PaginaFoglia } from "@/components/omnia-ai/seo/rotte-indice";
import { REGISTRO } from "@/lib/seo/registro";

// Voci del glossario: le schede del registro figlie di «glossario» (prerenderizzate) e, solo con SEO_CMS_PUBBLICO=1, le voci PUBBLICATE
// dal CMS della console. Una voce del registro non pubblicata risponde 404, salvo anteprima locale.
const VOCI = REGISTRO.filter((s) => s.genitore === "glossario");

export function generateStaticParams() {
  return VOCI.map((s) => ({ voce: s.url.replace("/glossario/", "") }));
}

export async function generateMetadata({ params }: { params: Promise<{ voce: string }> }): Promise<Metadata> {
  return metadataFoglia("/glossario/", (await params).voce);
}

export default async function PaginaVoce({ params }: { params: Promise<{ voce: string }> }) {
  return <PaginaFoglia prefisso="/glossario/" slug={(await params).voce} />;
}
