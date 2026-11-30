import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { metadataScheda } from "@/lib/seo/pagina-metadata";
import { REGISTRO } from "@/lib/seo/registro";

// Guide del Knowledge Center: una per ogni scheda del registro figlia di «guide». Solo i percorsi del registro esistono
// (dynamicParams = false); una scheda non pubblicata risponde 404, salvo anteprima locale.
const GUIDE = REGISTRO.filter((s) => s.genitore === "guide");
const perSlug = (slug: string) => GUIDE.find((s) => s.url === `/guide/${slug}`);

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDE.map((s) => ({ guida: s.url.replace("/guide/", "") }));
}

export async function generateMetadata({ params }: { params: Promise<{ guida: string }> }): Promise<Metadata> {
  const s = perSlug((await params).guida);
  return s ? metadataScheda(s.id) : {};
}

export default async function PaginaGuida({ params }: { params: Promise<{ guida: string }> }) {
  const s = perSlug((await params).guida);
  if (!s) notFound();
  return <PaginaRegistro id={s.id} />;
}
