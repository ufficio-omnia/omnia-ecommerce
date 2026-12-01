import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";
import { REGISTRO } from "@/lib/seo/registro";

// Voci del glossario: una per ogni scheda del registro figlia di «glossario». Solo i percorsi del registro esistono
// (dynamicParams = false); una voce non pubblicata risponde 404, salvo anteprima locale.
const VOCI = REGISTRO.filter((s) => s.genitore === "glossario");
const perSlug = (slug: string) => VOCI.find((s) => s.url === `/glossario/${slug}`);

export const dynamicParams = false;

export function generateStaticParams() {
  return VOCI.map((s) => ({ voce: s.url.replace("/glossario/", "") }));
}

export async function generateMetadata({ params }: { params: Promise<{ voce: string }> }): Promise<Metadata> {
  const s = perSlug((await params).voce);
  return s ? metadataScheda(s.id) : {};
}

export default async function PaginaVoce({ params }: { params: Promise<{ voce: string }> }) {
  const s = perSlug((await params).voce);
  if (!s) notFound();
  return <PaginaRegistro id={s.id} />;
}
