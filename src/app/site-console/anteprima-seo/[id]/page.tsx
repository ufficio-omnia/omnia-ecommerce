import type { Metadata } from "next";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO } from "@/lib/seo/registro";
import { contenuto } from "@/lib/seo/contenuti";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { controllaStruttura } from "@/lib/seo-console/cms/sanitizza";
import { BloccoVista } from "@/components/omnia-ai/seo/pagina-registro";
import TemaAnteprima from "./tema";

export const metadata: Metadata = { title: "Anteprima", robots: { index: false, follow: false } };
// mai in cache condivisa: è una bozza visibile solo all'amministratore
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Anteprima di un contenuto (registro o CMS) con i COMPONENTI PUBBLICI del sito, dentro un iframe della console. Fuori dal guscio (app):
// niente barra laterale. Il foglio di stile del sito arriva da /anteprima-seo-stile e vale solo per questo documento: nessuno stile del
// sito entra nella console (regola del layout radice). Solo amministratori; noindex; nessuna cache pubblica. Le bozze non escono mai.
export default async function AnteprimaSeo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ versione?: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  const { versione } = await searchParams;
  const s = REGISTRO.find((x) => x.id === id);
  let h1: string;
  let testo;
  let etichetta: string;
  if (s) {
    h1 = s.h1;
    testo = contenuto(s.id);
    etichetta = `registro, stato ${s.stato}`;
  } else {
    if (!UUID.test(id)) notFound();
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    if (!x) notFound();
    const n = versione && /^\d{1,6}$/.test(versione) ? Number(versione) : null;
    const v = n ? await archivio.versione(id, n) : null;
    if (n && !v) notFound();
    const dati = v ? v.dati : x.lavoro;
    h1 = dati.h1;
    testo = dati.contenuto;
    etichetta = `CMS, ${v ? `versione ${v.numero}` : `versione di lavoro ${x.contenuto.versioneLavoro}`}, stato ${x.contenuto.stato}`;
    // un archivio scritto a mano o da una versione vecchia non deve far cadere l'anteprima
    const forma = controllaStruttura(testo);
    if (forma.length) return <p style={{ padding: 24, fontFamily: "monospace" }}>Anteprima non disponibile: {forma[0].percorso} – {forma[0].messaggio}</p>;
  }
  return (
    <>
      {/* foglio del sito caricato a mano di proposito: deve valere SOLO in questo documento (iframe), mai nella console */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/anteprima-seo-stile" precedence="default" />
      <TemaAnteprima />
      <div className="omnia-wrap" style={{ background: "var(--nero)", color: "var(--testo)", minHeight: "100vh" }}>
        <p style={{ padding: "8px 0", fontSize: 12, fontFamily: "monospace", color: "#b45309" }}>ANTEPRIMA DELLA CONSOLE · {etichetta} · non pubblicata da qui</p>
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
