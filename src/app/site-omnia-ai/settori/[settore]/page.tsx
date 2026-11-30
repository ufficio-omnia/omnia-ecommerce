import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";
import { REGISTRO } from "@/lib/seo/registro";

// Pagine dei settori (Industry Hub): una per ogni scheda del registro figlia di «settori». Solo i percorsi del registro esistono
// (dynamicParams = false); una scheda non pubblicata risponde 404, salvo anteprima locale.
const SETTORI = REGISTRO.filter((s) => s.genitore === "settori");
const perSlug = (slug: string) => SETTORI.find((s) => s.url === `/settori/${slug}`);

export const dynamicParams = false;

export function generateStaticParams() {
  return SETTORI.map((s) => ({ settore: s.url.replace("/settori/", "") }));
}

export async function generateMetadata({ params }: { params: Promise<{ settore: string }> }): Promise<Metadata> {
  const s = perSlug((await params).settore);
  return s ? metadataScheda(s.id) : {};
}

export default async function PaginaSettore({ params }: { params: Promise<{ settore: string }> }) {
  const s = perSlug((await params).settore);
  if (!s) notFound();
  return <PaginaRegistro id={s.id} />;
}
