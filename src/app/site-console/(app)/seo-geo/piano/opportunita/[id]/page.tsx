import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { ETICHETTE_ORIGINE, ETICHETTE_TIPO, type OrigineOpportunita, type TipoOpportunita } from "@/lib/seo-console/crescita";
import { leggiOpportunita, leggiOpportunitaDettaglio } from "@/lib/seo-console/intelligence-db";
import { caricaPiano } from "@/lib/seo-console/piano-server";
import { Badge, Pannello, Tessera } from "../../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../../_componenti/seo-geo/comuni";
import { AzioniOpportunita, collegamentiOperativi } from "../../../../../_componenti/seo-geo/opportunita";

export const metadata: Metadata = { title: "SEO & GEO · Analisi dell'opportunità" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const AZIONI: Record<string, string> = {
  rilevata: "rilevata",
  pianificata: "pianificata",
  scartata: "scartata",
  rinviata: "rinviata",
  rivalutata: "rimessa da rivalutare da una persona",
  riaperta_evidenze: "riaperta: evidenze sostanzialmente nuove",
  evidenze_aggiornate: "evidenze aggiornate dopo la pianificazione (non riaperta)",
  riaperta_scadenza: "riaperta: rinvio scaduto",
};

// «Analizza»: tutto quello che serve per decidere su UNA opportunità — evidenze, motivazione (livello AI), storico delle decisioni,
// impronta attuale e alla decisione, altre opportunità sullo stesso URL o sulla stessa keyword, voce del piano, operazioni.
export default async function PaginaAnalisiOpportunita({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [d, tutte, piano, coll] = await Promise.all([leggiOpportunitaDettaglio(id), leggiOpportunita(), caricaPiano(), collegamentiOperativi()]);
  if (!d.riga) notFound();
  const r = d.riga;
  const vicine = tutte.righe.filter((x) => x.id !== r.id && ((r.url_proposto && x.url_proposto === r.url_proposto) || (r.keyword && x.keyword && x.keyword.toLowerCase() === r.keyword.toLowerCase())));
  const voce = r.url_proposto ? piano.voci.find((v) => v.url === r.url_proposto) : null;
  const cambiata = r.impronta_decisione && r.impronta && r.impronta !== r.impronta_decisione;
  return (
    <>
      <TestataSeoGeo attiva="piano" titolo={r.titolo} sottotitolo={<>Analisi dell&apos;opportunità · <Link href="/seo-geo/piano/opportunita" prefetch={false}>torna alle opportunità</Link></>} />
      <div className="cn-tessere">
        <Tessera etichetta="Stato" valore={r.stato.replace("_", " ")} dettaglio={r.rinviata_al ? `fino al ${r.rinviata_al}` : r.decisa_da ? `da ${r.decisa_da}` : "da decidere"} />
        <Tessera etichetta="Priorità" valore={r.priorita} />
        <Tessera etichetta="Livello" valore={r.livello === "ai" ? "analisi AI" : "regole"} dettaglio={ETICHETTE_ORIGINE[r.origine as OrigineOpportunita] ?? r.origine} />
        <Tessera etichetta="Tipo" valore={ETICHETTE_TIPO[r.tipo as TipoOpportunita] ?? r.tipo} dettaglio={r.url_proposto ? `${r.url_proposto} ${coll.esistenti.has(r.url_proposto) ? "(esiste)" : "(nuovo)"}` : "nessun URL"} />
      </div>
      <Pannello titolo="Operazioni">
        <div className="cn-pannello-corpo">
          <AzioniOpportunita r={r} coll={coll} />
          <p className="cn-seo-fonte">«Genera» e «Migliora» aprono il motore precompilato: il risultato resta una proposta in attesa di revisione; approvazione e pubblicazione restano nella scheda del contenuto, a una persona.</p>
        </div>
      </Pannello>
      <div className="cn-seo-griglia">
        <Pannello titolo={`Evidenze (${r.evidenze.length})`}>
          <div className="cn-pannello-corpo">
            {r.motivazione && <p>{r.motivazione}</p>}
            <ul className="cn-seo-elenco">
              {r.evidenze.map((e, i) => (
                <li key={i}>
                  <b>{e.fonte}</b>: {e.testo}
                  {e.data ? ` (${e.data})` : ""}
                </li>
              ))}
            </ul>
            <p className="cn-seo-fonte">
              Impronta attuale: <span className="mono">{r.impronta ?? "—"}</span>
              {r.impronta_decisione ? (
                <>
                  {" "}
                  · alla decisione: <span className="mono">{r.impronta_decisione}</span> {cambiata ? <Badge tono="avviso">cambiata</Badge> : null}
                </>
              ) : null}
            </p>
          </div>
        </Pannello>
        <Pannello titolo="Storico">
          <div className="cn-pannello-corpo">
            {d.eventi.length === 0 ? (
              <p className="cn-seo-fonte">Nessun evento registrato (opportunità precedente allo storico della 09 BIS).</p>
            ) : (
              <ul className="cn-seo-elenco">
                {d.eventi.map((e) => (
                  <li key={e.id}>
                    {quando(e.il)} · {AZIONI[e.azione] ?? e.azione}
                    {e.stato_prima ? ` (era «${e.stato_prima}»)` : ""} · {e.da}
                    {e.motivo ? ` · ${e.motivo}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Pannello>
      </div>
      <div className="cn-seo-griglia">
        <Pannello titolo="Piano editoriale">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">{voce ? `Voce presente: ${voce.url} · priorità ${voce.priorita} · keyword «${voce.keywordPrincipale}»${voce.contenutoId ? " · collegata a un contenuto del CMS" : ""}.` : r.url_proposto ? "Nessuna voce del piano per questo URL." : "L'opportunità non propone un URL."}</p>
          </div>
        </Pannello>
        <Pannello titolo={`Opportunità collegate (${vicine.length})`}>
          <div className="cn-pannello-corpo">
            {vicine.length === 0 ? (
              <p className="cn-seo-fonte">Nessun&apos;altra opportunità sullo stesso URL o sulla stessa keyword.</p>
            ) : (
              <ul className="cn-seo-elenco">
                {vicine.slice(0, 20).map((x) => (
                  <li key={x.id}>
                    <Link href={`/seo-geo/piano/opportunita/${x.id}`} prefetch={false}>
                      {x.titolo}
                    </Link>{" "}
                    · {x.stato} · {x.livello === "ai" ? "AI" : "regole"}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Pannello>
      </div>
    </>
  );
}
