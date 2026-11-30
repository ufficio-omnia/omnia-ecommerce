// Metadati delle pagine del Master Registry: stessi metadati delle pagine pubbliche (paginaMetadata) più il noindex per tutto ciò che
// non è pubblicato (visibile solo nell'anteprima locale). Nessuna dipendenza di server.
import type { Metadata } from "next";
import { paginaMetadata } from "@/lib/omnia-ai-seo";
import { daIndicizzare, scheda } from "./registro";

export function metadataScheda(id: string): Metadata {
  const s = scheda(id);
  return {
    ...paginaMetadata({ title: s.title, description: s.description, path: s.canonical }),
    ...(daIndicizzare(s) ? {} : { robots: { index: false, follow: false } }),
  };
}
