import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { cartellaCms } from "@/lib/seo-console/cms/archivio";
import { leggiRevisione } from "@/lib/seo-console/revisione-server";
import { annullaRevisione, proseguiRevisione } from "../../../../azioni/seo-revisione";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Revisione di una pagina" };
export const maxDuration = 800;

const TONO_JOB: Record<string, "ok" | "neutro" | "avviso" | "errore"> = { completato: "ok", in_attesa_di_revisione: "ok", fallito: "errore", annullato: "avviso", in_coda: "neutro", in_esecuzione: "neutro" };

/** Pagina in un iframe di larghezza reale (desktop 1280, mobile 390), rimpicciolita per stare nella colonna: si vede la pagina VERA. */
/** «percorso» è sempre una pagina dell'anteprima della console stessa (/anteprima-seo/…): nessun indirizzo esterno. */
function Cornice({ percorso, larghezza, scala, titolo }: { percorso: string; larghezza: number; scala: number; titolo: string }) {
  const altezza = 2600;
  return (
    <div style={{ width: larghezza * scala, height: altezza * scala, overflow: "hidden", border: "1px solid var(--cn-bordo-forte)", borderRadius: 8, background: "#fff" }}>
      <iframe title={titolo} src={`/anteprima-seo/${percorso}`} style={{ width: larghezza, height: altezza, border: 0, transform: `scale(${scala})`, transformOrigin: "0 0" }} />
    </div>
  );
}

// Revisione A1 (AUT-2 BIS): stato dei passi, confronto tra la pagina ATTUALE e la PROPOSTA (stessi componenti del sito, desktop e mobile),
// differenze campo per campo, controlli e impronta da approvare. Nessuna azione di questa pagina modifica il sito, il CMS o il codice.
export default async function PaginaRevisione({ params }: { params: Promise<{ pipeline: string }> }) {
  await richiediAdminPagina();
  const { pipeline } = await params;
  const st = await leggiRevisione(cartellaCms(process.env) ? null : await createClient(), pipeline);
  if (!st?.brief?.revisione) notFound();
  const r = st.brief.revisione;
  const p = st.proposta;
  const annullata = st.job.some((j) => j.stato === "annullato");
  const spesa = st.job.reduce((s, j) => s + (j.costo_effettivo_usd ?? (j.fornitore === "simulato" || j.fornitore === "deterministico" ? 0 : j.costo_stimato_usd)), 0);
  return (
    <>
      <TestataSeoGeo
        attiva="revisioni"
        titolo={`Revisione di ${r.attuale.url}`}
        sottotitolo={`${r.attuale.h1} · ${st.job.length} job · ${spesa.toFixed(4)} USD${st.locale ? " · COLLAUDO LOCALE (file)" : ""}`}
        azioni={
          <Link className="cn-btn" href="/seo-geo/revisioni" prefetch={false}>
            ← Revisioni
          </Link>
        }
      />
      <Pannello titolo="Passi del motore">
        <div className="cn-pannello-corpo">
          <table className="cn-tabella">
            <thead>
              <tr>
                <th>Agente</th>
                <th>Stato</th>
                <th>Fornitore</th>
                <th>Costo (USD)</th>
                <th>Nota</th>
              </tr>
            </thead>
            <tbody>
              {st.job.map((j) => (
                <tr key={j.id}>
                  <td>{j.agente}</td>
                  <td>
                    <Badge tono={TONO_JOB[j.stato] ?? "neutro"}>{j.stato}</Badge>
                  </td>
                  <td>{j.fornitore}</td>
                  <td>{j.costo_effettivo_usd === null ? (j.fornitore === "simulato" || j.fornitore === "deterministico" ? "0" : `${j.costo_stimato_usd.toFixed(4)} (prenotato, INCERTO)`) : j.costo_effettivo_usd.toFixed(4)}</td>
                  <td>{j.errore ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!p && !annullata && !st.locale && (
            <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
              <FormAzione azione={proseguiRevisione} etichetta="Prosegui (un passo)">
                <input type="hidden" name="pipeline" value={pipeline} />
              </FormAzione>
              <FormAzione azione={annullaRevisione} etichetta="Annulla la revisione" secondario>
                <input type="hidden" name="pipeline" value={pipeline} />
              </FormAzione>
            </div>
          )}
        </div>
      </Pannello>
      {p && (
        <>
          <Pannello titolo="Controlli della proposta">
            <div className="cn-pannello-corpo">
              {p.controlli.bloccanti.length === 0 ? <Badge tono="ok">nessun controllo bloccante</Badge> : <Badge tono="errore">{p.controlli.bloccanti.length} bloccanti</Badge>}
              <ul className="cn-seo-problemi">
                {p.controlli.bloccanti.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              {p.controlli.avvisi.length > 0 && (
                <ul style={{ margin: "8px 0 0 18px", fontSize: 12 }}>
                  {p.controlli.avvisi.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
              <p className="cn-seo-fonte">
                Invariati per costruzione: URL {p.url}, canonical {p.canonical}, componenti speciali, CTA, stato e date. Nessun trasferimento al CMS.
              </p>
            </div>
          </Pannello>
          <Pannello titolo="Confronto: pagina attuale e proposta (desktop)">
            <div className="cn-pannello-corpo" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <div>
                <p className="cn-seo-fonte">Attuale (online)</p>
                <Cornice percorso={r.id} larghezza={1280} scala={0.3} titolo="Pagina attuale, desktop" />
              </div>
              <div>
                <p className="cn-seo-fonte">Proposta (privata)</p>
                <Cornice percorso={`revisione/${pipeline}`} larghezza={1280} scala={0.3} titolo="Proposta, desktop" />
              </div>
            </div>
          </Pannello>
          <Pannello titolo="Confronto: mobile (390 px)">
            <div className="cn-pannello-corpo" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <div>
                <p className="cn-seo-fonte">Attuale</p>
                <Cornice percorso={r.id} larghezza={390} scala={0.7} titolo="Pagina attuale, mobile" />
              </div>
              <div>
                <p className="cn-seo-fonte">Proposta</p>
                <Cornice percorso={`revisione/${pipeline}`} larghezza={390} scala={0.7} titolo="Proposta, mobile" />
              </div>
            </div>
          </Pannello>
          <Pannello titolo={`Differenze (${p.differenze.filter((d) => d.azione !== "invariato").length})`}>
            <div className="cn-pannello-corpo">
              <table className="cn-tabella">
                <thead>
                  <tr>
                    <th>Campo</th>
                    <th>Esito</th>
                    <th>Attuale</th>
                    <th>Proposto</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {p.differenze.map((d, i) => (
                    <tr key={i}>
                      <td>{d.campo}</td>
                      <td>
                        <Badge tono={d.azione === "invariato" ? "neutro" : d.azione === "rimosso" ? "avviso" : "accento"}>{d.azione}</Badge>
                      </td>
                      <td style={{ maxWidth: 360 }}>{d.prima}</td>
                      <td style={{ maxWidth: 360 }}>{d.dopo}</td>
                      <td style={{ maxWidth: 240 }}>{d.motivo ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Pannello>
          <Pannello titolo={`Collegamenti interni in entrata (${p.entrata.length})`}>
            <div className="cn-pannello-corpo">
              {p.entrata.length === 0 && <p>Nessun collegamento in entrata proposto.</p>}
              <ul>
                {p.entrata.map((e) => (
                  <li key={e.sorgente}>
                    {e.url} → {p.url} · {e.giaPresente ? <Badge tono="neutro">già presente</Badge> : <Badge tono="accento">da aggiungere</Badge>} · {e.motivo}
                  </li>
                ))}
              </ul>
              {p.scarti.length > 0 && (
                <>
                  <p className="cn-seo-fonte">Interventi scartati o corretti dal codice</p>
                  <ul style={{ fontSize: 12 }}>
                    {p.scarti.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Pannello>
          <Pannello titolo="Approvazione e applicazione al codice">
            <div className="cn-pannello-corpo">
              <p>
                Impronta della proposta: <code>{p.impronta}</code>
              </p>
              <p className="cn-seo-fonte">
                Il motore non modifica mai il codice. Se la proposta ti convince, approvala indicando le prime 12 cifre dell&apos;impronta ({p.impronta.slice(0, 12)}). Una persona la applica con lo script <code>scripts/seo-applica-revisione.ts</code> (ricalcola l&apos;impronta e rifiuta qualsiasi differenza), controlla il diff e la pagina cambia online solo con il rilascio che autorizzerai.
              </p>
            </div>
          </Pannello>
        </>
      )}
    </>
  );
}
