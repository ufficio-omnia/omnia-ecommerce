import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { ETICHETTE_ORIGINE, ETICHETTE_TIPO, SOGLIE, type OrigineOpportunita, type TipoOpportunita } from "@/lib/seo-console/crescita";
import { leggiOpportunita, type OpportunitaDb } from "@/lib/seo-console/intelligence-db";
import { caricaPiano } from "@/lib/seo-console/piano-server";
import { decidiOpportunita, rilevaOpportunitaAzione } from "../../../../azioni/seo-crescita";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { NonConfigurata, TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Opportunità di crescita" };

const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const TONO_PRIORITA = { P1: "errore", P2: "avviso", P3: "neutro" } as const;

// Organic Growth Engine (FASE 09 M5), sotto-pagina del piano editoriale: opportunità da regole deterministiche sui dati reali, con le
// evidenze. Una persona le pianifica (voce nel piano con origine «growth») o le scarta con il motivo. Nessun cron, nessuna pubblicazione.
export default async function PaginaOpportunita({ searchParams }: { searchParams: Promise<{ stato?: string }> }) {
  await richiediAdminPagina();
  const [{ stato }, opp, piano] = await Promise.all([searchParams, leggiOpportunita(), caricaPiano()]);
  const testata = <TestataSeoGeo attiva="piano" titolo="Opportunità di crescita" sottotitolo={<>Organic Growth Engine: proposte con evidenze per il <Link href="/seo-geo/piano" prefetch={false}>piano editoriale</Link>. Decide sempre una persona.</>} />;
  if (!opp.disponibile) {
    return (
      <>
        {testata}
        <NonConfigurata titolo="Growth Engine" mancanti={["tabella seo_opportunita (proposta SQL della FASE 09)"]}>
          <p className="cn-seo-fonte">Senza la migrazione la pagina non mostra nulla: nessun dato inventato.</p>
        </NonConfigurata>
      </>
    );
  }
  const filtro = stato === "pianificata" || stato === "scartata" ? stato : "nuova";
  const conta = (s: string) => opp.righe.filter((r) => r.stato === s).length;
  const righe = opp.righe.filter((r) => r.stato === filtro);
  // una voce del piano editoriale già presente (es. dopo «pianifica») apre il motore precompilato
  const nelPiano = new Set(piano.voci.filter((v) => v.origine === "piano" && v.tipoCms && !v.contenutoId).map((v) => v.url));
  return (
    <>
      {testata}
      <div className="cn-tessere">
        <Tessera etichetta="Da decidere" valore={String(conta("nuova"))} />
        <Tessera etichetta="Pianificate" valore={String(conta("pianificata"))} />
        <Tessera etichetta="Scartate" valore={String(conta("scartata"))} />
        <Tessera etichetta="P1 da decidere" valore={String(opp.righe.filter((r) => r.stato === "nuova" && r.priorita === "P1").length)} />
      </div>

      <div className="cn-seo-griglia">
        <Pannello titolo="Rileva le opportunità">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Regole deterministiche, nessun modello e nessun costo. Fonti: Rank Tracker (solo rilevazioni reali, mai le simulate), Keyword Master, osservazioni GEO, contenuti pubblicati e Magazine. Search Console non è configurata: non produce opportunità finché non arrivano dati veri. Le opportunità già decise non si riaprono.
            </p>
            <FormAzione azione={rilevaOpportunitaAzione} etichetta="Rileva adesso" />
          </div>
        </Pannello>
        <Pannello titolo="Regole">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Rank Tracker: posizione {SOGLIE.rankVicina[0]}–{SOGLIE.rankVicina[1]} → ottimizzazione P1; {SOGLIE.rankSeconda[0]}–{SOGLIE.rankSeconda[1]} → P2; calo di almeno {SOGLIE.rankCalo} posizioni → aggiornamento P1; keyword P1 assente → nuovo contenuto P2.</li>
              <li>Keyword Master: keyword P1/P2 senza pagina, raggruppate per pagina proposta (le migliori {SOGLIE.maxKeywordMaster}); pagine con almeno {SOGLIE.vociPerPagina} keyword → potenziamento.</li>
              <li>GEO: domande in cui, negli ultimi {SOGLIE.giorniGeo} giorni, le risposte citano concorrenti e mai OMNIA AI.</li>
              <li>Contenuti: pagine non aggiornate da {SOGLIE.giorniPagina} giorni; articoli del Magazine di normativa e sentenze da {SOGLIE.giorniMagazineFonti}.</li>
              <li>Magazine: quote cumulative {SOGLIE.quoteMagazine.join(" · ")} del piano dei contenuti e categorie ancora senza articoli.</li>
            </ul>
          </div>
        </Pannello>
      </div>

      <Pannello titolo="Opportunità">
        <nav className="cn-pannello-corpo" aria-label="Stato delle opportunità">
          {(["nuova", "pianificata", "scartata"] as const).map((s) =>
            s === filtro ? (
              <b key={s}>{s === "nuova" ? "Da decidere" : s === "pianificata" ? "Pianificate" : "Scartate"} ({conta(s)}) </b>
            ) : (
              <Link key={s} href={s === "nuova" ? "/seo-geo/piano/opportunita" : `/seo-geo/piano/opportunita?stato=${s}`} prefetch={false}>
                {s === "nuova" ? "Da decidere" : s === "pianificata" ? "Pianificate" : "Scartate"} ({conta(s)}){" "}
              </Link>
            ),
          )}
        </nav>
        {righe.length === 0 ? (
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">{filtro === "nuova" ? "Nessuna opportunità da decidere. «Rileva adesso» le ricava dai dati disponibili." : "Nessuna opportunità in questo stato."}</p>
          </div>
        ) : (
          righe.slice(0, 200).map((r, i) => <SchedaOpportunita key={r.id} r={r} nelPiano={nelPiano} aperta={i === 0} />)
        )}
      </Pannello>
    </>
  );
}

function SchedaOpportunita({ r, nelPiano, aperta }: { r: OpportunitaDb; nelPiano: Set<string>; aperta: boolean }) {
  return (
    <details className="cn-seo-dettagli" open={aperta || (r.stato === "nuova" && r.priorita === "P1")}>
      <summary>
        <Badge tono={TONO_PRIORITA[r.priorita]}>{r.priorita}</Badge> {r.titolo} · {ETICHETTE_TIPO[r.tipo as TipoOpportunita] ?? r.tipo} · {ETICHETTE_ORIGINE[r.origine as OrigineOpportunita] ?? r.origine}
      </summary>
      <div className="cn-pannello-corpo">
        <p className="cn-seo-fonte">
          {r.url_proposto ? (
            <>
              URL: <span className="mono">{r.url_proposto}</span> ·{" "}
            </>
          ) : null}
          {r.keyword ? `keyword «${r.keyword}» · ` : ""}rilevata il {quando(r.rilevata_il)}
          {r.aggiornata_il ? ` · evidenze aggiornate il ${quando(r.aggiornata_il)}` : ""}
          {r.decisa_il ? ` · ${r.stato} da ${r.decisa_da} il ${quando(r.decisa_il)}` : ""}
          {r.motivo ? ` · motivo: ${r.motivo}` : ""}
        </p>
        <ul className="cn-seo-elenco">
          {r.evidenze.map((e, i) => (
            <li key={i}>
              <b>{e.fonte}</b>: {e.testo}
              {e.data ? ` (${e.data})` : ""}
            </li>
          ))}
        </ul>
        {r.stato === "nuova" && (
          <div className="cn-seo-azioni">
            <FormAzione azione={decidiOpportunita} etichetta={r.url_proposto && (r.tipo === "nuovo_contenuto" || r.tipo === "magazine") ? "Pianifica (entra nel piano)" : "Pianifica"}>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="stato" value="pianificata" />
            </FormAzione>
            <FormAzione azione={decidiOpportunita} etichetta="Scarta" secondario>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="stato" value="scartata" />
              <label>
                Motivo (obbligatorio)
                <input name="motivo" required minLength={3} maxLength={300} />
              </label>
            </FormAzione>
          </div>
        )}
        {r.stato === "pianificata" && r.url_proposto && nelPiano.has(r.url_proposto) && (
          <p className="cn-seo-fonte">
            Nel piano editoriale:{" "}
            <Link href={`/seo-geo/motore?voce=${encodeURIComponent(r.url_proposto)}`} prefetch={false}>
              prepara una proposta con il motore
            </Link>{" "}
            (revisione umana obbligatoria).
          </p>
        )}
      </div>
    </details>
  );
}
