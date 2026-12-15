import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO } from "@/lib/seo/registro";
import { AMBITO_REGISTRO } from "@/lib/seo/ambito";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { controllaStruttura } from "@/lib/seo-console/cms/sanitizza";
import { ambitoAnteprimaCms, SRC_FIGURA_PRIVATA } from "@/lib/seo-console/anteprima";
import PaginaRegistro from "@/components/omnia-ai/seo/pagina-registro";
import { CorniceAnteprima } from "../cornice";

export const metadata: Metadata = { title: "Anteprima", robots: { index: false, follow: false } };
// mai in cache condivisa: è una bozza visibile solo all'amministratore
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Anteprima di un contenuto (registro o CMS) con la PAGINA COMPLETA del sito (AUT-2 BIS): PaginaRegistro con intestazione, briciole, hero,
// CorpoComposto (colonne, figure, tabelle, infografiche), fonti, correlati, CTA e firma. Dentro un iframe della console, fuori dal guscio
// (app). Solo amministratori; noindex; nessuna cache; nessun dato strutturato; figure dalla rotta PRIVATA. Le bozze non escono mai.
export default async function AnteprimaSeo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ versione?: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  const { versione } = await searchParams;
  const s = REGISTRO.find((x) => x.id === id);
  if (s) {
    return (
      <CorniceAnteprima etichetta={`registro, stato ${s.stato}`}>
        <PaginaRegistro id={s.id} ambito={AMBITO_REGISTRO} anteprima={{ srcFigura: SRC_FIGURA_PRIVATA }} />
      </CorniceAnteprima>
    );
  }
  if (!UUID.test(id)) notFound();
  const { archivio } = await archivioCms();
  const x = await archivio.leggi(id);
  if (!x) notFound();
  const n = versione && /^\d{1,6}$/.test(versione) ? Number(versione) : null;
  const v = n ? await archivio.versione(id, n) : null;
  if (n && !v) notFound();
  const dati = v ? v.dati : x.lavoro;
  // un archivio scritto a mano o da una versione vecchia non deve far cadere l'anteprima
  const forma = controllaStruttura(dati.contenuto);
  if (forma.length) return <p style={{ padding: 24, fontFamily: "monospace" }}>Anteprima non disponibile: {forma[0].percorso} – {forma[0].messaggio}</p>;
  let costruito;
  try {
    costruito = ambitoAnteprimaCms(x.contenuto, dati, v ? v.numero : x.contenuto.versioneLavoro, new Date().toISOString().slice(0, 10));
  } catch (e) {
    return <p style={{ padding: 24, fontFamily: "monospace" }}>Anteprima non disponibile: {e instanceof Error ? e.message : "errore"}</p>;
  }
  return (
    <CorniceAnteprima etichetta={`CMS, ${v ? `versione ${v.numero}` : `versione di lavoro ${x.contenuto.versioneLavoro}`}, stato ${x.contenuto.stato}`}>
      <PaginaRegistro id={costruito.id} ambito={costruito.ambito} anteprima={{ srcFigura: SRC_FIGURA_PRIVATA }} />
    </CorniceAnteprima>
  );
}
