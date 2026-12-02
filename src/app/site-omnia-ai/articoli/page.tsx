import type { Metadata } from "next";
import { IndiceTipologia, metadataTipologia } from "@/components/omnia-ai/seo/indice-tipologia";

// Indice della tipologia «articolo» (FASE 09): 404 finché non c'è almeno un contenuto pubblicato dal CMS.
export async function generateMetadata(): Promise<Metadata> {
  return metadataTipologia("articolo");
}

export default async function Pagina() {
  return <IndiceTipologia tipo="articolo" />;
}
