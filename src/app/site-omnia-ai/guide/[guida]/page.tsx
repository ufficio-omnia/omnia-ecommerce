import type { Metadata } from "next";
import { metadataFoglia, PaginaFoglia } from "@/components/omnia-ai/seo/rotte-indice";
import { REGISTRO } from "@/lib/seo/registro";

// Guide del Knowledge Center: le schede del registro figlie di «guide» (prerenderizzate) e, solo con SEO_CMS_PUBBLICO=1, le guide
// PUBBLICATE dal CMS della console (instradate dall'indice in cache: un URL inventato risponde 404 senza interrogare il database).
// Una scheda del registro non pubblicata risponde 404, salvo anteprima locale.
const GUIDE = REGISTRO.filter((s) => s.genitore === "guide");

export function generateStaticParams() {
  return GUIDE.map((s) => ({ guida: s.url.replace("/guide/", "") }));
}

export async function generateMetadata({ params }: { params: Promise<{ guida: string }> }): Promise<Metadata> {
  return metadataFoglia("/guide/", (await params).guida);
}

export default async function PaginaGuida({ params }: { params: Promise<{ guida: string }> }) {
  return <PaginaFoglia prefisso="/guide/" slug={(await params).guida} />;
}
