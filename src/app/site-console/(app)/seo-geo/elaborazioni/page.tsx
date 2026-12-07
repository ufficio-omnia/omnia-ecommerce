import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { ETICHETTA_STATO, PASSI, TONO_STATO, type StatoElaborazione } from "@/lib/seo-console/elaborazione/contesto";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Elaborazioni" };

const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });

type Riga = { id: string; url: string; stato: StatoElaborazione; origine: string; passo: string | null; passi: Record<string, { esito?: string }>; stima_usd: number; autorizzato_usd: number; creato_il: string; opportunita_id: string | null; contenuto_id: string | null };

// Elaborazioni orchestrate «ELABORA PAGINA COMPLETA» (AUT-6A BIS): dall'opportunità approvata o dalla voce del piano alla bozza nel CMS
// con anteprima. Ogni elaborazione è persistente (passi, checkpoint, sospensioni, spesa autorizzata, eventi).
export default async function PaginaElaborazioni({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  await richiediAdminPagina();
  const { errore } = await searchParams;
  const { data, error } = await (await createClient()).from("seo_elaborazioni").select("id, url, stato, origine, passo, passi, stima_usd, autorizzato_usd, creato_il, opportunita_id, contenuto_id").order("creato_il", { ascending: false }).limit(100);
  const righe = (data ?? []) as Riga[];
  const conta = (s: StatoElaborazione[]) => righe.filter((r) => s.includes(r.stato)).length;
  return (
    <>
      <TestataSeoGeo
        attiva="elaborazioni"
        titolo="Elaborazioni: pagine complete"
        sottotitolo="Dall'opportunità approvata alla bozza nel CMS con anteprima: contesto, ricerca, verifica delle fonti, redazione, SEO, GEO, Visual, impaginazione e controlli in un processo a passi. Le persone decidono strategia, spesa, fonti, immagini, approvazione e pubblicazione."
      />
      {errore && (
        <div className="cn-seo-stato">
          <Badge tono="errore">non preparata</Badge>
          <p>{errore.slice(0, 400)}</p>
        </div>
      )}
      {error ? (
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle dell&apos;orchestrazione non sono presenti in questo database (migrazione 0149 non applicata).</p>
        </div>
      ) : (
        <>
          <div className="cn-tessere">
            <Tessera etichetta="In corso" valore={conta(["pronta", "in_corso"])} dettaglio="pronte o in esecuzione" />
            <Tessera etichetta="In attesa di una persona" valore={conta(["in_attesa_verifica_fonti", "in_attesa_approvazione_visual"])} dettaglio="fonti o elementi visivi da approvare" tono={conta(["in_attesa_verifica_fonti", "in_attesa_approvazione_visual"]) ? "avviso" : "neutro"} />
            <Tessera etichetta="Completate" valore={conta(["completata"])} dettaglio="bozze pronte per la revisione umana" />
            <Tessera etichetta="Interrotte" valore={conta(["fallita"])} dettaglio="riprendibili dal checkpoint" tono={conta(["fallita"]) ? "errore" : "neutro"} />
          </div>
          <Pannello titolo={`Elaborazioni (${righe.length})`}>
            <div className="cn-pannello-corpo">
            {righe.length === 0 ? (
              <p className="cn-seo-fonte">Nessuna elaborazione. Si avvia con «ELABORA PAGINA COMPLETA» da un&apos;opportunità approvata (Piano → Opportunità) o da una voce del piano editoriale.</p>
            ) : (
              <div className="cn-scorri">
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>Pagina</th>
                      <th>Stato</th>
                      <th>Avanzamento</th>
                      <th>Origine</th>
                      <th>Stima / autorizzato</th>
                      <th>Creata</th>
                    </tr>
                  </thead>
                  <tbody>
                    {righe.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <Link href={`/seo-geo/elaborazioni/${r.id}`} prefetch={false}>
                            {r.url}
                          </Link>
                        </td>
                        <td>
                          <Badge tono={TONO_STATO[r.stato]}>{ETICHETTA_STATO[r.stato]}</Badge>
                        </td>
                        <td>
                          {PASSI.filter((p) => r.passi?.[p.id]?.esito === "completato").length}/{PASSI.length}
                          {r.passo ? ` · ${PASSI.find((p) => p.id === r.passo)?.etichetta ?? r.passo}` : ""}
                        </td>
                        <td>{r.origine}</td>
                        <td>
                          {Number(r.stima_usd).toFixed(4)} / {Number(r.autorizzato_usd).toFixed(4)} USD
                        </td>
                        <td>{quando(r.creato_il)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          </Pannello>
        </>
      )}
    </>
  );
}
