import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { REGISTRO } from "@/lib/seo/registro";
import { revisionabile } from "@/lib/seo-console/revisione-registro";
import { elencoRevisioni } from "@/lib/seo-console/revisione-server";
import { avviaRevisione } from "../../../azioni/seo-revisione";
import { Badge, Pannello } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Revisioni delle pagine del sito" };
export const maxDuration = 800;

const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
type Opp = { id: string; titolo: string; stato: string; priorita: string; url_proposto: string | null };

// Revisione A1 (AUT-2 BIS): le pagine commerciali e informative scritte nel codice (Master Registry) si migliorano con il motore editoriale
// SENZA trasferirle al CMS e senza un secondo URL. Il risultato è una proposta privata da confrontare con la pagina attuale; si applica al
// codice solo dopo l'approvazione del titolare, con uno script lanciato da una persona.
export default async function PaginaRevisioni() {
  await richiediAdminPagina();
  const db = await createClient();
  const { data } = await db.from("seo_opportunita").select("id, titolo, stato, priorita, url_proposto").eq("stato", "pianificata").not("url_proposto", "is", null).limit(500);
  const approvate = (data ?? []) as Opp[];
  const pagine = REGISTRO.filter(revisionabile).map((s) => ({ s, opp: approvate.filter((o) => o.url_proposto === s.url) }));
  const conOpp = pagine.filter((p) => p.opp.length);
  const revisioni = await elencoRevisioni(db);
  return (
    <>
      <TestataSeoGeo
        attiva="revisioni"
        titolo="Revisioni delle pagine del sito (A1)"
        sottotitolo="Miglioramento delle pagine scritte nel codice con il motore editoriale: stesso URL, stesso canonical, componenti grafici intatti. Il motore propone, tu confronti e approvi; l'applicazione al codice la fa una persona."
      />
      <Pannello titolo={`Pagine con opportunità approvate (${conOpp.length})`}>
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">
            Servono opportunità APPROVATE («pianificate») sullo stesso URL. Il motore legge la pagina attuale, le opportunità, le keyword, Search Console e le evidenze dei concorrenti; produce title, description, H1, blocchi riscritti o nuovi, risposta e domande GEO e collegamenti. Una richiesta a pagamento per passo; tetti e budget del motore valgono come sempre.
          </p>
          {conOpp.length === 0 && <p>Nessuna pagina del registro ha opportunità approvate. Approvale da «Piano editoriale → Opportunità».</p>}
          {conOpp.map(({ s, opp }) => (
            <FormAzione key={s.id} azione={avviaRevisione} etichetta={`Avvia la revisione di ${s.url}`}>
              <input type="hidden" name="pagina" value={s.id} />
              <p>
                <b>{s.url}</b> · {s.h1}{" "}
                <a href={`/anteprima-seo/${s.id}`} target="_blank" rel="noopener noreferrer">
                  anteprima attuale
                </a>
              </p>
              {opp.map((o) => (
                <label key={o.id} style={{ display: "block" }}>
                  <input type="checkbox" name="opportunita" value={o.id} defaultChecked /> {o.priorita} · {o.titolo}
                </label>
              ))}
            </FormAzione>
          ))}
        </div>
      </Pannello>
      <Pannello titolo={`Revisioni (${revisioni.length})`}>
        <div className="cn-pannello-corpo">
          {revisioni.length === 0 ? (
            <p>Nessuna revisione avviata.</p>
          ) : (
            <table className="cn-tabella">
              <thead>
                <tr>
                  <th>Pagina</th>
                  <th>Avviata</th>
                  <th>Stato</th>
                  <th>Costo (USD)</th>
                </tr>
              </thead>
              <tbody>
                {revisioni.map((r) => (
                  <tr key={r.pipeline}>
                    <td>
                      <Link href={`/seo-geo/revisioni/${r.pipeline}`} prefetch={false}>
                        {r.url}
                      </Link>
                    </td>
                    <td>{quando(r.creata)}</td>
                    <td>
                      <Badge tono={r.stato === "proposta pronta" ? "ok" : r.stato === "fermata" ? "avviso" : "neutro"}>{r.stato}</Badge>
                    </td>
                    <td>{r.costo.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Pannello>
    </>
  );
}
