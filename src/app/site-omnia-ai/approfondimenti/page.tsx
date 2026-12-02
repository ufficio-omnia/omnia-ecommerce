import type { Metadata } from "next";
import { IndiceTipologia, metadataTipologia } from "@/components/omnia-ai/seo/indice-tipologia";

// Indice della tipologia «approfondimento» (FASE 09): 404 finché non c'è almeno un contenuto pubblicato dal CMS.
export async function generateMetadata(): Promise<Metadata> {
  return metadataTipologia("approfondimento");
}

export default async function Pagina() {
  return <IndiceTipologia tipo="approfondimento" />;
}
