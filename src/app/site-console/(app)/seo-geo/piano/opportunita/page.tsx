import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { ETICHETTE_ORIGINE, ETICHETTE_STATO_FONTE, ETICHETTE_TIPO, SOGLIE, type OrigineOpportunita, type TipoOpportunita } from "@/lib/seo-console/crescita";
import { leggiConfigMotore, leggiMotore, leggiOpportunita, leggiUltimeRilevazioni, type OpportunitaDb } from "@/lib/seo-console/intelligence-db";
import { modelloPer, motiviBloccoMotore, PREZZI } from "@/lib/seo-console/motore/fornitori";
import { MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA } from "@/lib/seo-console/strategia";
import { rilevaOpportunitaAzione } from "../../../../azioni/seo-crescita";
import { analisiStrategicaAzione } from "../../../../azioni/seo-strategia";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { NonConfigurata, TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import { AzioniOpportunita, collegamentiOperativi, type Collegamenti } from "../../../../_componenti/seo-geo/opportunita";

export const metadata: Metadata = { title: "SEO & GEO · Opportunità di crescita" };
// AUT-5 BIS: le Server Action di questa pagina eseguono un'elaborazione strategica con Claude Fable 5.2 in streaming (fino a ~12 minuti con
// 16.000/12.000 token di uscita). Solo qui 800 s (limite Vercel Pro con Fluid Compute); il resto del progetto resta al predefinito.
export const maxDuration = 800;

const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const TONO_PRIORITA = { P1: "errore", P2: "avviso", P3: "neutro" } as const;
const BASE = "/seo-geo/piano/opportunita";
const FILTRI = { decidere: "Da decidere", pianificata: "Pianificate", rinviata: "Rinviate", scartata: "Scartate" } as const;
type Filtro = keyof typeof FILTRI;

// Organic Growth Engine (FASE 09 M5 + 09 BIS), sotto-pagina del piano editoriale. Due livelli: regole deterministiche (nessun costo) e
// analisi strategica AI (solo su clic, con i blocchi di spesa del motore). Decide sempre una persona; nessun cron, nessuna pubblicazione.
export default async function PaginaOpportunita({ searchParams }: { searchParams: Promise<{ stato?: string; livello?: string }> }) {
  await richiediAdminPagina();
  const [{ stato, livello }, opp, rilevazioni, cfg, motore, coll] = await Promise.all([searchParams, leggiOpportunita(), leggiUltimeRilevazioni(), leggiConfigMotore(), leggiMotore(), collegamentiOperativi()]);
  const testata = <TestataSeoGeo attiva="piano" titolo="Opportunità di crescita" sottotitolo={<>Organic Growth Engine a due livelli: regole verificabili e analisi strategica AI, sempre con evidenze. Le decisioni vanno nel <Link href="/seo-geo/piano" prefetch={false}>piano editoriale</Link> e le prende una persona.</>} />;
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
  const filtro: Filtro = stato && stato in FILTRI ? (stato as Filtro) : "decidere";
  const liv = livello === "ai" || livello === "deterministico" ? livello : null;
  const inFiltro = (r: OpportunitaDb, f: Filtro) => (f === "decidere" ? r.stato === "nuova" || r.stato === "da_rivalutare" : r.stato === f);
  const conta = (f: Filtro) => opp.righe.filter((r) => inFiltro(r, f)).length;
  const righe = opp.righe.filter((r) => inFiltro(r, filtro) && (!liv || (r.livello ?? "deterministico") === liv)).sort((a, b) => Number(b.stato === "da_rivalutare") - Number(a.stato === "da_rivalutare"));
  const c = cfg.valore;
  const blocchi = motiviBloccoMotore(c, process.env, motore.spesoMeseUsd, 0);
  const modelloStrategia = c.fornitore === "simulato" ? "fornitore simulato (solo collaudo locale)" : (PREZZI[modelloPer(c, "strategia")]?.etichetta ?? modelloPer(c, "strategia"));
  const ultima = rilevazioni.find((r) => r.livello === "deterministico");
  const href = (f: Filtro, l: string | null) => {
    const p = new URLSearchParams();
    if (f !== "decidere") p.set("stato", f);
    if (l) p.set("livello", l);
    return p.size ? `${BASE}?${p}` : BASE;
  };
  return (
    <>
      {testata}
      <div className="cn-tessere">
        <Tessera etichetta="Da decidere" valore={String(conta("decidere"))} dettaglio={`${opp.righe.filter((r) => r.stato === "da_rivalutare").length} da rivalutare per evidenze nuove o rinvio scaduto`} />
        <Tessera etichetta="Pianificate" valore={String(conta("pianificata"))} />
        <Tessera etichetta="Rinviate" valore={String(conta("rinviata"))} />
        <Tessera etichetta="Scartate" valore={String(conta("scartata"))} />
        <Tessera etichetta="Dall'analisi AI" valore={String(opp.righe.filter((r) => r.livello === "ai").length)} dettaglio="livello 2, con evidenze verificate dal codice" />
      </div>

      <Pannello titolo={ultima ? `Fonti dell'ultima rilevazione (${quando(ultima.eseguita_il)}, ${ultima.eseguita_da})` : "Fonti"}>
        <div className="cn-pannello-corpo">
          {ultima ? (
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Fonte</th>
                  <th>Stato</th>
                  <th>Dettaglio</th>
                  <th>Limitazione per le raccomandazioni</th>
                </tr>
              </thead>
              <tbody>
                {ultima.fonti.map((f) => (
                  <tr key={f.fonte}>
                    <td>{f.fonte}</td>
                    <td>
                      <Badge tono={f.stato === "usata" ? "ok" : f.stato === "errore" ? "errore" : "avviso"}>{ETICHETTE_STATO_FONTE[f.stato]}</Badge>
                    </td>
                    <td>{f.dettaglio}</td>
                    <td>{f.limitazione ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="cn-seo-fonte">Nessuna rilevazione ancora: «Rileva adesso» legge tutte le fonti e registra quali ha usato e quali mancano.</p>
          )}
          <p className="cn-seo-fonte">
            «Non configurata in questo ambiente» = le variabili dell&apos;integrazione non sono presenti qui (per esempio in locale); è diverso da «nessun dato», che significa integrazione funzionante ma senza righe. <Link href={`${BASE}/keyword`} prefetch={false}>Keyword scoperte fuori dal Master →</Link>
          </p>
        </div>
      </Pannello>

      <div className="cn-seo-griglia">
        <Pannello titolo="Livello 1 · Regole verificabili">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Nessun modello, nessun costo. Legge registro, CMS, Magazine, piano, funzionalità dichiarate nei piani, Rank Tracker (mai rilevazioni simulate), Keyword Master, concorrenti, GEO, Google AI, autorevolezza, Search Console e GA4 (integrazione esistente, cache e tetti della console). Scopre anche le keyword fuori dal Master, senza volumi.
            </p>
            <FormAzione azione={rilevaOpportunitaAzione} etichetta="Rileva adesso" />
            <details className="cn-seo-dettagli">
              <summary>Regole e soglie</summary>
              <ul className="cn-seo-elenco">
                <li>Search Console (query non di marchio, almeno {SOGLIE.gscImpressioni} impressioni): più pagine con almeno il {SOGLIE.gscQuotaCannibalizzazione * 100}% → cannibalizzazione; posizione media {SOGLIE.gscPosizione[0]}–{SOGLIE.gscPosizione[1]} → ottimizzazione (P1 fino a 10); posizione ≤ {SOGLIE.gscCtrPosizioneMax} con CTR sotto il {SOGLIE.gscCtrMinimo * 100}% → title e description.</li>
                <li>GA4: landing organiche con almeno {SOGLIE.ga4SessioniMinime} sessioni nel periodo precedente e calo ≥ {SOGLIE.ga4Calo * 100}% → anomalia P1.</li>
                <li>Rank Tracker: posizione {SOGLIE.rankVicina[0]}–{SOGLIE.rankVicina[1]} → P1; {SOGLIE.rankSeconda[0]}–{SOGLIE.rankSeconda[1]} → P2; calo di {SOGLIE.rankCalo} posizioni → aggiornamento P1; keyword P1 assente → nuovo contenuto.</li>
                <li>Keyword Master: keyword P1/P2 senza pagina (le migliori {SOGLIE.maxKeywordMaster}); pagine con almeno {SOGLIE.vociPerPagina} keyword → potenziamento.</li>
                <li>Concorrenti: temi osservati che nessuna pagina, voce del piano o keyword copre (al massimo {SOGLIE.maxTemiConcorrenti}); si propone il tema, mai la copia.</li>
                <li>Funzionalità dichiarate nei piani senza pagina pubblica dedicata → pagina commerciale. Stessa keyword su più voci del piano → cannibalizzazione prima di scrivere.</li>
                <li>GEO, Google AI, autorevolezza, contenuti fermi da {SOGLIE.giorniPagina} giorni ({SOGLIE.giorniMagazineFonti} per norme e sentenze), quote del Magazine {SOGLIE.quoteMagazine.join(" · ")}.</li>
                <li>
                  Esplorazioni dei concorrenti (ultime completate, sempre in forma aggregata, mai una proposta per pagina del concorrente): (13) un formato con almeno {SOGLIE.esplorazioneUrlTipo} URL nelle sitemap di un concorrente → ampliare la sezione corrispondente di OMNIA AI o crearla; (14) un cluster del Keyword Master presente in almeno {SOGLIE.esplorazionePagineCluster} pagine lette dei concorrenti e senza pagina OMNIA AI → nuovo contenuto (al massimo {SOGLIE.maxClusterEsplorazioni}), solo se la keyword è pertinente al mercato delle gare (cluster non escluso dal piano, pertinenza almeno media, intento non navigazionale, corrispondenza su parole specifiche e non generiche come «intelligenza artificiale», «software» o «agente», contesto di gara) — il volume non è richiesto; (15) una funzionalità che OMNIA AI ha davvero, descritta dai concorrenti in pagine prodotto, funzionalità, commerciali o di documentazione → rafforzare la nostra pagina. Pagine legali, profili d’autore, navigazione e pagine in altre lingue non contano; articoli e guide valgono solo come temi editoriali. Le funzionalità dei concorrenti sono loro affermazioni commerciali, mai funzionalità collaudate.
                </li>
                <li>Vincolo permanente: nessuna proposta di pagine o archivi pubblici delle singole gare, da nessuna regola.</li>
                <li>Una nuova pagina proposta da più fonti diventa una sola opportunità con tutte le evidenze. Scartate e rinviate tornano «da rivalutare» se cambiano tipo, priorità o fonti, o alla scadenza del rinvio.</li>
              </ul>
            </details>
          </div>
        </Pannello>
        <Pannello titolo="Livello 2 · Analisi strategica AI">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Un modello legge insieme tutte le fonti (dossier con evidenze numerate) e propone pagine, cluster, intenti e keyword anche fuori dal Master. Il codice scarta ogni proposta senza evidenze, con numeri assenti dalle evidenze (volumi, posizioni, probabilità), con promesse di risultato o su URL già esistenti. Modello: <b>{modelloStrategia}</b> · uscita fino a {MAX_USCITA_STRATEGIA} token, ragionamento compreso, quanti ne stanno nel tetto per job (mai meno di {MIN_USCITA_STRATEGIA}: sotto, l’analisi non parte) · una sola chiamata in streaming, mai ripetuta in automatico (un esito o un costo incerto ferma le analisi successive finché il titolare non lo riconcilia) · spesa del mese {motore.spesoMeseUsd.toFixed(2)} USD su un tetto di {c.tettoMensileUsd} USD. La stima esatta si calcola al clic e il database la ricontrolla.
            </p>
            {blocchi.length > 0 && (
              <p className="cn-seo-fonte">
                <Badge tono="avviso">ferma</Badge> {blocchi.join("; ")}. Configurazione nel <Link href="/seo-geo/motore" prefetch={false}>motore</Link>.
              </p>
            )}
            <FormAzione azione={analisiStrategicaAzione} etichetta={blocchi.length ? "Avvia (verrà rifiutata: analisi ferma)" : "Avvia l'analisi strategica"} />
            {motore.strategiche.length > 0 && (
              <details className="cn-seo-dettagli">
                <summary>Ultime analisi ({motore.strategiche.length})</summary>
                <ul className="cn-seo-elenco">
                  {motore.strategiche.map((j) => {
                    const u = (j.uscita ?? {}) as { accettate?: string[]; scarti?: { titolo: string; motivo: string }[]; limiti?: string[] };
                    return (
                      <li key={j.id}>
                        {quando(j.creato_il)} · {j.fornitore} · {j.stato} · {Number(j.costo_effettivo_usd ?? 0).toFixed(4)} USD · {u.accettate?.length ?? 0} accettate, {u.scarti?.length ?? 0} scartate
                        {u.scarti && u.scarti.length > 0 && <> — scarti: {u.scarti.slice(0, 5).map((s) => `«${s.titolo}»: ${s.motivo}`).join("; ")}</>}
                        {u.limiti && u.limiti.length > 0 && <> — limiti dichiarati: {u.limiti.join("; ")}</>}
                        {j.errore ? ` — errore: ${j.errore}` : ""}
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </div>
        </Pannello>
      </div>

      <Pannello titolo="Opportunità">
        <nav className="cn-pannello-corpo" aria-label="Stato delle opportunità">
          {(Object.keys(FILTRI) as Filtro[]).map((f) =>
            f === filtro ? (
              <b key={f}>
                {FILTRI[f]} ({conta(f)}){" "}
              </b>
            ) : (
              <Link key={f} href={href(f, liv)} prefetch={false}>
                {FILTRI[f]} ({conta(f)}){" "}
              </Link>
            ),
          )}
          {" · "}
          {([null, "deterministico", "ai"] as const).map((l) =>
            l === liv ? (
              <b key={String(l)}>{l === null ? "tutti i livelli" : l === "ai" ? "solo AI" : "solo regole"} </b>
            ) : (
              <Link key={String(l)} href={href(filtro, l)} prefetch={false}>
                {l === null ? "tutti i livelli" : l === "ai" ? "solo AI" : "solo regole"}{" "}
              </Link>
            ),
          )}
        </nav>
        {righe.length === 0 ? (
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">{filtro === "decidere" ? "Nessuna opportunità da decidere. «Rileva adesso» le ricava dai dati disponibili." : "Nessuna opportunità in questo stato."}</p>
          </div>
        ) : (
          righe.slice(0, 200).map((r, i) => <SchedaOpportunita key={r.id} r={r} coll={coll} aperta={i === 0} />)
        )}
      </Pannello>
    </>
  );
}

function SchedaOpportunita({ r, coll, aperta }: { r: OpportunitaDb; coll: Collegamenti; aperta: boolean }) {
  return (
    <details className="cn-seo-dettagli" open={aperta || (r.stato !== "pianificata" && r.stato !== "scartata" && r.priorita === "P1")}>
      <summary>
        <Badge tono={TONO_PRIORITA[r.priorita]}>{r.priorita}</Badge> {r.stato === "da_rivalutare" && <Badge tono="avviso">da rivalutare</Badge>} {r.livello === "ai" && <Badge tono="neutro">AI</Badge>} {r.titolo} · {ETICHETTE_TIPO[r.tipo as TipoOpportunita] ?? r.tipo} · {ETICHETTE_ORIGINE[r.origine as OrigineOpportunita] ?? r.origine}
      </summary>
      <div className="cn-pannello-corpo">
        <p className="cn-seo-fonte">
          {r.url_proposto ? (
            <>
              URL: <span className="mono">{r.url_proposto}</span>
              {coll.esistenti.has(r.url_proposto) ? " (esiste già)" : " (nuovo)"} ·{" "}
            </>
          ) : null}
          {r.keyword ? `keyword «${r.keyword}» · ` : ""}rilevata il {quando(r.rilevata_il)}
          {r.aggiornata_il ? ` · evidenze aggiornate il ${quando(r.aggiornata_il)}` : ""}
          {r.decisa_il ? ` · ${r.stato} da ${r.decisa_da} il ${quando(r.decisa_il)}` : ""}
          {r.rinviata_al ? ` · rinviata al ${r.rinviata_al}` : ""}
          {r.motivo ? ` · motivo: ${r.motivo}` : ""}
        </p>
        {r.motivazione && <p>{r.motivazione}</p>}
        <ul className="cn-seo-elenco">
          {r.evidenze.map((e, i) => (
            <li key={i}>
              <b>{e.fonte}</b>: {e.testo}
              {e.data ? ` (${e.data})` : ""}
            </li>
          ))}
        </ul>
        <AzioniOpportunita r={r} coll={coll} />
      </div>
    </details>
  );
}
