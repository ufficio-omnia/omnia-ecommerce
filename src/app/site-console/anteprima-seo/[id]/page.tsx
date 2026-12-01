import type { Metadata } from "next";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO } from "@/lib/seo/registro";
import { contenuto } from "@/lib/seo/contenuti";
import { ArchivioFile, cartellaCms } from "@/lib/seo-console/cms/archivio";
import { controllaStruttura } from "@/lib/seo-console/cms/sanitizza";
import { BloccoVista } from "@/components/omnia-ai/seo/pagina-registro";
import TemaAnteprima from "./tema";

export const metadata: Metadata = { title: "Anteprima", robots: { index: false, follow: false } };

// Anteprima di un contenuto (registro o CMS) con i COMPONENTI PUBBLICI del sito, dentro un iframe della console. Fuori dal guscio (app):
// niente barra laterale. Il foglio di stile del sito arriva da /anteprima-seo-stile e vale solo per questo documento: nessuno stile del
// sito entra nella console (regola del layout radice). Solo amministratori. Le bozze non escono mai dalla console.
export default async function AnteprimaSeo({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  const s = REGISTRO.find((x) => x.id === id);
  const dir = cartellaCms(process.env);
  const c = !s && dir ? new ArchivioFile(dir).leggi(id) : null;
  if (!s && !c) notFound();
  const h1 = s?.h1 ?? c!.h1;
  const testo = s ? contenuto(s.id) : c!.contenuto;
  // un archivio scritto a mano o da una versione vecchia non deve far cadere l'anteprima
  const forma = c ? controllaStruttura(testo) : [];
  if (forma.length) return <p style={{ padding: 24, fontFamily: "monospace" }}>Anteprima non disponibile: {forma[0].percorso} – {forma[0].messaggio}</p>;
  return (
    <>
      {/* foglio del sito caricato a mano di proposito: deve valere SOLO in questo documento (iframe), mai nella console */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/anteprima-seo-stile" precedence="default" />
      <TemaAnteprima />
      <div className="omnia-wrap" style={{ background: "var(--nero)", color: "var(--testo)", minHeight: "100vh" }}>
        <p style={{ padding: "8px 0", fontSize: 12, fontFamily: "monospace", color: "#b45309" }}>ANTEPRIMA DELLA CONSOLE · {c ? `CMS, stato ${c.stato}` : `registro, stato ${s!.stato}`} · non pubblicata da qui</p>
        <main>
          <section className="omnia-pagina-hero omnia-seo-hero">
            <p className="omnia-occhiello omnia-occhiello-centro">{testo.occhiello}</p>
            <h1>{h1}</h1>
            <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
              {testo.sottotitolo}
            </p>
          </section>
          <div className="omnia-pagina-corpo omnia-seo-corpo">
            {testo.blocchi.map((b, i) => (
              <Fragment key={i}>
                <BloccoVista b={b} />
              </Fragment>
            ))}
            <div className="omnia-seo-firma">
              <p>A cura di OMNIA AI</p>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
