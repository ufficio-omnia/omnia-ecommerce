import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { cartellaCms } from "@/lib/seo-console/cms/archivio";
import { SRC_FIGURA_PRIVATA } from "@/lib/seo-console/anteprima";
import { ambitoRevisione } from "@/lib/seo-console/revisione-registro";
import { leggiRevisione } from "@/lib/seo-console/revisione-server";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { CorniceAnteprima } from "../../cornice";

export const metadata: Metadata = { title: "Anteprima della revisione", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Anteprima PRIVATA della proposta di revisione A1 (AUT-2 BIS): la pagina del registro con i testi PROPOSTI, resa da PaginaRegistro come
// sul sito (stessi componenti speciali, stessa composizione). Solo amministratori, noindex, nessuna cache, nessun dato strutturato.
export default async function AnteprimaRevisione({ params }: { params: Promise<{ pipeline: string }> }) {
  await richiediAdminPagina();
  const { pipeline } = await params;
  const st = await leggiRevisione(cartellaCms(process.env) ? null : await createClient(), pipeline);
  if (!st?.proposta) notFound();
  const ambito = ambitoRevisione(st.proposta);
  return (
    <CorniceAnteprima etichetta={`proposta di revisione di ${st.proposta.url} · impronta ${st.proposta.impronta.slice(0, 12)}${st.proposta.simulata ? " · SIMULATA" : ""}`}>
      <PaginaRegistro id={st.proposta.id} ambito={ambito} anteprima={{ srcFigura: SRC_FIGURA_PRIVATA }} />
    </CorniceAnteprima>
  );
}
