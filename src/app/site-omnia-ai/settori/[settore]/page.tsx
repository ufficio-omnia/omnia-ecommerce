import type { Metadata } from "next";
import { metadataFoglia, PaginaFoglia } from "@/components/omnia-ai/seo/rotte-indice";
import { REGISTRO } from "@/lib/seo/registro";

// Pagine dei settori (Industry Hub): le schede del registro figlie di «settori» (prerenderizzate) e, solo con SEO_CMS_PUBBLICO=1, i
// settori PUBBLICATI dal CMS (tipologia «settore», FASE 09), instradati dall'indice in cache: un URL inventato risponde 404 senza
// interrogare il database. Una scheda del registro non pubblicata risponde 404, salvo anteprima locale.
const SETTORI = REGISTRO.filter((s) => s.genitore === "settori");

export function generateStaticParams() {
  return SETTORI.map((s) => ({ settore: s.url.replace("/settori/", "") }));
}

export async function generateMetadata({ params }: { params: Promise<{ settore: string }> }): Promise<Metadata> {
  return metadataFoglia("/settori/", (await params).settore);
}

export default async function PaginaSettore({ params }: { params: Promise<{ settore: string }> }) {
  return <PaginaFoglia prefisso="/settori/" slug={(await params).settore} />;
}
