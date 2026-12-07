import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { TIPI_CMS, slugDi } from "@/lib/seo-console/cms/tipi";
import { costruisciContesto } from "@/lib/seo-console/elaborazione/server";
import { tipoCmsDaUrl } from "@/lib/seo-console/piano";
import { createClient } from "@/lib/supabase/server";
import { leggiConfigMotore, leggiMotore, leggiOpportunitaDettaglio, type JobDb, type PipelineDb } from "@/lib/seo-console/intelligence-db";
import { AGENTI_MOTORE, PIPELINE_BOZZA, type AgentePipeline } from "@/lib/seo-console/motore/agenti";
import { INTENTI } from "@/lib/seo-console/motore/brief";
import { motiviBloccoMotore, PREZZI } from "@/lib/seo-console/motore/fornitori";
import { RESPONSABILITA_INFO, RESPONSABILITA_MODELLO, type Rilievo, type UscitaFonti, type UscitaQa } from "@/lib/seo-console/motore/tipi";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { caricaPiano } from "@/lib/seo-console/piano-server";
import { annullaPipeline, avviaMotore, creaBozzaDaMotore, salvaConfigMotore } from "../../../azioni/seo-motore";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Motore multiagente" };
// una pipeline reale esegue tre chiamate ai modelli in sequenza
export const maxDuration = 300;

const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const usd = (n: number) => `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const TONO: Record<string, "ok" | "avviso" | "errore" | "neutro"> = { completato: "ok", in_attesa_di_revisione: "avviso", fallito: "errore", annullato: "neutro", in_coda: "neutro", in_esecuzione: "neutro" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const TONO_RILIEVO: Record<Rilievo["livello"], "errore" | "avviso" | "neutro"> = { bloccante: "errore", da_verificare: "avviso", info: "neutro" };

// Motore multiagente (FASE 09 M4): pipeline «bozza» a otto agenti, tre con modello e cinque deterministici. Il risultato è una PROPOSTA in
// attesa di revisione; la bozza nel CMS la crea una persona. Nessun cron, nessuna pubblicazione, nessun accesso a dati dei clienti.
export default async function PaginaMotore({ searchParams }: { searchParams: Promise<{ voce?: string; opportunita?: string; migliora?: string }> }) {
  await richiediAdminPagina();
  const [{ voce, opportunita, migliora }, cfg, motore, piano] = await Promise.all([searchParams, leggiConfigMotore(), leggiMotore(), caricaPiano()]);
  if (!motore.disponibile)
    return (
      <>
        <TestataSeoGeo attiva="motore" titolo="Motore multiagente SEO & GEO" sottotitolo="Pipeline di agenti che prepara proposte di contenuto per la revisione umana." />
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle della FASE 09 non sono presenti in questo database (proposta 0149 non applicata).</p>
        </div>
      </>
    );
  const nelCms = new Map<string, string>();
  try {
    for (const x of await (await archivioCms()).archivio.confronti()) nelCms.set(x.url, x.id);
  } catch {
    // archivio non disponibile: nessun collegamento alla bozza
  }
  const c = cfg.valore;
  const blocco = motiviBloccoMotore(c, process.env, motore.spesoMeseUsd, 0);
  const daPiano = piano.voci.filter((v) => v.origine === "piano" && v.tipoCms && !v.contenutoId);
  const scelta = daPiano.find((v) => v.url === voce);
  // FASE 09 BIS: precompilazione da un'opportunità del Growth Engine o da una pagina del CMS da migliorare
  const opp = opportunita && UUID.test(opportunita) ? (await leggiOpportunitaDettaglio(opportunita)).riga : null;
  const daMigliorare = migliora && nelCms.has(migliora) ? await leggiContenuto(nelCms.get(migliora)!) : null;
  const urlBase = daMigliorare?.url ?? opp?.url_proposto ?? scelta?.url ?? null;
  // AUT-6A BIS (lacuna 5): opportunità e voce del piano sono COMPLEMENTARI; ogni campo prende il primo valore disponibile, poi le
  // derivazioni (tipologia da TUTTI i prefissi, intento, pubblico). Nessun «vari» quando c'è un cluster. La persona può correggere.
  const cx = opp || scelta || daMigliorare ? await costruisciContesto(await createClient(), { opportunita: opp?.id ?? null, voce: scelta?.url ?? (opp?.url_proposto && piano.voci.some((v) => v.url === opp.url_proposto && v.revisionePiano !== null) ? opp.url_proposto : null), migliora: daMigliorare?.url ?? null }) : null;
  const k = cx?.ok ? cx.p.contesto : null;
  const pre = {
    tipo: k?.tipo ?? daMigliorare?.tipo ?? tipoCmsDaUrl(urlBase ?? "") ?? scelta?.tipoCms ?? "guida",
    argomento: k?.argomento ?? daMigliorare?.h1 ?? opp?.titolo ?? scelta?.note ?? "",
    slug: k?.slug ?? (urlBase && tipoCmsDaUrl(urlBase) ? slugDi(urlBase) : ""),
    keyword: k?.keywordPrincipale ?? (daMigliorare?.kw || opp?.keyword || scelta?.keywordPrincipale || ""),
    secondarie: (k?.keywordSecondarie ?? scelta?.keywordSecondarie ?? []).join(", "),
    intento: k?.intento ?? scelta?.intento ?? "informativo",
    cluster: k ? (k.cluster === "vari" ? "" : k.cluster) : (scelta?.cluster ?? ""),
    pubblico: k?.pubblico ?? "",
    fatti: [
      ...(opp?.evidenze ?? []).filter((e) => !/^Analisi strategica AI$/.test(e.fonte)).slice(0, 10).map((e) => `${e.testo.replace(/\|/g, "/")} | console: ${e.fonte}${e.data ? ` ${e.data}` : ""}`),
      ...(daMigliorare ? [`Testo attuale della pagina (titolo): ${daMigliorare.title.replace(/\|/g, "/")} | console: versione di lavoro ${daMigliorare.versione}`, ...(daMigliorare.riassunto ? [`Riassunto attuale: ${daMigliorare.riassunto.replace(/\|/g, "/")} | console: versione di lavoro ${daMigliorare.versione}`] : [])] : []),
    ].join("\n"),
  };
  return (
    <>
      <TestataSeoGeo
        attiva="motore"
        titolo="Motore multiagente SEO & GEO"
        sottotitolo="Otto agenti in sequenza preparano una proposta di contenuto con fatti di provenienza nota, collegamenti interni, verifica delle fonti e controlli SEO. Il risultato attende la revisione di una persona: nessun agente approva o pubblica."
      />
      {c.fornitore === "simulato" && (
        <div className="cn-seo-stato">
          <Badge tono="errore">fornitore simulato</Badge>
          <p>Le uscite degli agenti con modello sono segnaposto deterministici del collaudo locale, marcati «[Testo simulato]»: non sono contenuti reali.</p>
        </div>
      )}
      <div className="cn-tessere">
        <Tessera etichetta="Stato" valore={blocco.length ? "fermo" : "pronto"} dettaglio={blocco.length ? blocco.join("; ") : `${c.fornitore === "simulato" ? "fornitore simulato" : PREZZI[c.modello]?.etichetta}: parte solo da un clic`} tono={blocco.length ? "avviso" : "neutro"} />
        <Tessera etichetta="Spesa del mese" valore={usd(motore.spesoMeseUsd)} dettaglio={`tetto ${usd(c.tettoMensileUsd)} · per job ${usd(c.tettoPerJobUsd)}`} />
        <Tessera etichetta="Pipeline recenti" valore={motore.pipeline.length} dettaglio={`${motore.pipeline.filter((p) => stato(p) === "in_attesa_di_revisione").length} in attesa di revisione`} />
      </div>

      <Pannello titolo="Pipeline «bozza»">
        <div className="cn-pannello-corpo">
          <ol className="cn-seo-elenco">
            {PIPELINE_BOZZA.map((a) => (
              <li key={a}>
                <b>{AGENTI_MOTORE[a].nome}</b> — {AGENTI_MOTORE[a].modo === "modello" ? "modello (schema JSON, poi post-processing deterministico)" : "deterministico (regole in codice, costo zero)"} · versione {AGENTI_MOTORE[a].versione}
              </li>
            ))}
          </ol>
          <p className="cn-seo-fonte">Post-processing su ogni uscita: marchio «OMNIA AI», firma «A cura di OMNIA AI», fonti delle gare mai nominate («molte fonti ufficiali»), H1 senza marchio, title e description nei limiti; promesse di risultato e numeri o norme assenti dai fatti diventano rilievi.</p>
        </div>
      </Pannello>

      <div className="cn-seo-griglia">
        <Pannello titolo="Avvia una pipeline">
          <div className="cn-pannello-corpo">
            {daPiano.length > 0 && (
              <p className="cn-seo-fonte">
                Dal piano editoriale:{" "}
                {daPiano.slice(0, 12).map((v) => (
                  <span key={v.url}>
                    <Link href={`/seo-geo/motore?voce=${encodeURIComponent(v.url)}`} prefetch={false}>
                      {v.url}
                    </Link>{" "}
                  </span>
                ))}
              </p>
            )}
            <FormAzione azione={avviaMotore} etichetta={blocco.length ? "Avvia (verrà rifiutato: motore fermo)" : "Avvia la pipeline"}>
              <input type="hidden" name="voce" value={scelta?.url ?? ""} />
              <input type="hidden" name="opportunita" value={opp?.id ?? ""} />
              <input type="hidden" name="migliora" value={daMigliorare?.url ?? ""} />
              {scelta && <p className="cn-seo-fonte">Voce del piano: {scelta.url}</p>}
              {opp && <p className="cn-seo-fonte">Dall&apos;opportunità: {opp.titolo} ({opp.stato === "pianificata" ? "evidenze riportate come fatti «console»" : "NON approvata: «Genera» verrà rifiutato finché non la pianifichi"})</p>}
              {cx && !cx.ok && <p className="cn-seo-problemi">Contesto incompleto: {cx.errori.join("; ")}.</p>}
              {k && <p className="cn-seo-fonte">Per la pagina completa (ricerca, verifica delle fonti, Visual, impaginazione e bozza nel CMS in un solo processo) usa «ELABORA PAGINA COMPLETA» dall&apos;opportunità o dalla voce del piano.</p>}
              {daMigliorare && <p className="cn-seo-fonte">Miglioramento di {daMigliorare.url} ({daMigliorare.stato}): la proposta diventerà una NUOVA VERSIONE di lavoro; la versione online resta finché una persona non ripubblica.</p>}
              {migliora && !daMigliorare && <p className="cn-seo-fonte">{migliora} non è un contenuto del CMS: le pagine nel codice vanno prima trasferite al CMS (piano editoriale → trasferimenti).</p>}
              <label>
                Tipologia
                <select name="tipo" defaultValue={pre.tipo}>
                  {Object.entries(TIPI_CMS).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t.etichetta} ({t.prefisso}…)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Argomento (diventa la base dell&apos;H1)
                <input name="argomento" required minLength={8} defaultValue={pre.argomento} />
              </label>
              <label>
                Slug
                <input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={pre.slug} />
              </label>
              <label>
                Keyword principale
                <input name="keyword" required defaultValue={pre.keyword} />
              </label>
              <label>
                Keyword secondarie (separate da virgola)
                <input name="secondarie" defaultValue={pre.secondarie} />
              </label>
              <label>
                Intento
                <select name="intento" defaultValue={pre.intento}>
                  {INTENTI.map((i) => (
                    <option key={i}>{i}</option>
                  ))}
                </select>
              </label>
              <label>
                Cluster
                <input name="cluster" defaultValue={pre.cluster} />
              </label>
              <label>
                Pubblico
                <input name="pubblico" placeholder="uffici gare di imprese che partecipano ad appalti pubblici" defaultValue={pre.pubblico} />
              </label>
              <label>
                Fatti, uno per riga: «testo | riferimento» (URL ufficiale, «console: …» o vuoto = dichiarato)
                <textarea name="fatti" rows={5} defaultValue={pre.fatti} />
              </label>
              <label>
                Fonti ufficiali, una per riga: «titolo | URL | AAAA-MM-GG»
                <textarea name="fonti" rows={3} />
              </label>
            </FormAzione>
            <p className="cn-seo-fonte">Il motore usa solo i fatti e le fonti scritti qui: nessun documento di clienti, nessun dato di Titanium, Tender Intelligence o Newsletter.</p>
          </div>
        </Pannello>
        <Pannello titolo="Configurazione e spesa">
          <div className="cn-pannello-corpo">
            <FormAzione azione={salvaConfigMotore} etichetta="Salva la configurazione">
              <input type="hidden" name="revisione" value={cfg.revisione ?? ""} />
              <label>
                Fornitore
                <select name="fornitore" defaultValue={c.fornitore}>
                  <option value="simulato">simulato (solo collaudo locale)</option>
                  <option value="anthropic">Anthropic (chiave dedicata)</option>
                </select>
              </label>
              <label>
                Modello
                <select name="modello" defaultValue={c.modello}>
                  {Object.entries(PREZZI).map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.etichetta} — {p.ingresso} / {p.uscita} USD per milione di token
                    </option>
                  ))}
                </select>
              </label>
              {RESPONSABILITA_MODELLO.filter(([r]) => RESPONSABILITA_INFO[r].modo !== "deterministico").map(([r, nome]) => (
                <label key={r}>
                  Modello per {nome}
                  {RESPONSABILITA_INFO[r].modo === "modello_facoltativo" && " (facoltativo: senza, regole deterministiche)"}
                  <select name={`modello_${r}`} defaultValue={c.modelli?.[r] ?? ""}>
                    <option value="">come il predefinito</option>
                    {Object.entries(PREZZI).map(([id, p]) => (
                      <option key={id} value={id}>
                        {p.etichetta}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label>
                Tetto per job (USD)
                <input name="tetto_job" inputMode="decimal" defaultValue={String(c.tettoPerJobUsd)} />
              </label>
              <label>
                Tetto mensile (USD)
                <input name="tetto_mese" inputMode="decimal" defaultValue={String(c.tettoMensileUsd)} />
              </label>
              <label>
                <input type="checkbox" name="attivo" defaultChecked={c.attivo} /> Motore a pagamento attivo
              </label>
              <label>
                Conferma (per attivare scrivi «ATTIVA»)
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
            <p className="cn-seo-fonte">
              {cfg.aggiornatoIl ? `Ultima modifica di ${cfg.aggiornatoDa} il ${quando(cfg.aggiornatoIl)}.` : "Configurazione mai salvata: motore spento, tetti a zero."} La chiave si imposta solo come variabile d&apos;ambiente del server (<code>SEO_MOTORE_ANTHROPIC_KEY</code>), separata da quella del prodotto. Il database rifiuta ogni job a pagamento a motore spento o oltre i tetti.
            </p>
          </div>
        </Pannello>
      </div>

      <Pannello titolo="Pipeline recenti">
        <div className="cn-pannello-corpo">
          {motore.pipeline.length === 0 && <p>Nessuna pipeline avviata.</p>}
          {motore.pipeline.map((p) => (
            <SchedaPipeline key={p.id} p={p} nelCms={nelCms} />
          ))}
        </div>
      </Pannello>
    </>
  );
}

function stato(p: PipelineDb): string {
  const qa = p.job.find((j) => j.agente === "qa");
  if (p.job.some((j) => j.stato === "annullato")) return "annullato";
  if (p.job.some((j) => j.stato === "fallito")) return "fallito";
  return qa?.stato ?? "in_esecuzione";
}

function SchedaPipeline({ p, nelCms }: { p: PipelineDb; nelCms: Map<string, string> }) {
  const perAgente = new Map<string, JobDb>(p.job.map((j) => [j.agente, j]));
  const qa = perAgente.get("qa");
  const u = qa?.uscita as (UscitaQa & { _motore?: { modifiche: string[] } }) | null | undefined;
  const fonti = perAgente.get("fonti")?.uscita as UscitaFonti | null | undefined;
  const brief = (p.job[0]?.ingresso as { brief?: { argomento?: string; tipo?: string; origine?: { tipo: string; riferimento: string | null } } }).brief;
  const s = stato(p);
  const simulata = p.job.some((j) => j.fornitore === "simulato");
  const conteggio = (l: Rilievo["livello"]) => u?.rilievi.filter((r) => r.livello === l).length ?? 0;
  return (
    <details className="cn-seo-dettagli" open={s === "in_attesa_di_revisione"}>
      <summary>
        <Badge tono={TONO[s] ?? "neutro"}>{s.replaceAll("_", " ")}</Badge> {brief?.argomento ?? "—"} · {quando(p.avviataIl)} · {p.avviataDa}
        {simulata && " · SIMULATA"} · {usd(p.costoUsd)}
      </summary>
      <table className="cn-tab">
        <thead>
          <tr>
            <th>Agente</th>
            <th>Stato</th>
            <th>Fornitore</th>
            <th>Costo stimato / effettivo</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {PIPELINE_BOZZA.map((a: AgentePipeline) => {
            const j = perAgente.get(a);
            const m = (j?.uscita as { _motore?: { dettaglio: string; modifiche: string[]; tentativi: number } } | null)?._motore;
            return (
              <tr key={a}>
                <td>
                  {AGENTI_MOTORE[a].nome}
                  <div className="cn-seo-fonte">v. {j?.versione_agente ?? AGENTI_MOTORE[a].versione}</div>
                </td>
                <td>{j ? <Badge tono={TONO[j.stato] ?? "neutro"}>{j.stato.replaceAll("_", " ")}</Badge> : <span className="cn-seo-fonte">non eseguito</span>}</td>
                <td>{j?.fornitore ?? "—"}</td>
                <td>{j ? `${usd(Number(j.costo_stimato_usd))} / ${j.costo_effettivo_usd !== null ? usd(Number(j.costo_effettivo_usd)) : "—"}` : "—"}</td>
                <td className="cn-seo-fonte">
                  {j?.errore ?? m?.dettaglio ?? ""}
                  {m?.modifiche.length ? ` · post-processing: ${m.modifiche.join("; ")}` : ""}
                  {m && m.tentativi > 1 ? ` · ${m.tentativi} tentativi` : ""}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {u?.bozza && (
        <div className="cn-pannello-corpo">
          <p>
            <b>{u.url}</b> · title «{u.bozza.title}» ({u.bozza.title.length}) · H1 «{u.bozza.h1}» · description {u.bozza.description.length} caratteri · {u.bozza.contenuto.blocchi.length} blocchi · {u.bozza.collegamenti.length} collegamenti · {u.bozza.fonti.length} fonti
          </p>
          <p className="cn-seo-fonte">
            Rilievi: {conteggio("bloccante")} bloccanti, {conteggio("da_verificare")} da verificare, {conteggio("info")} informativi · controlli SEO del CMS: {u.avvisi.filter((a) => a.livello === "bloccante").length} bloccanti, {u.avvisi.filter((a) => a.livello === "consiglio").length} consigli
            {fonti ? ` · frasi con dati: ${fonti.frasi.filter((f) => f.esito === "con_fatto").length} verificate sui fatti, ${fonti.frasi.filter((f) => f.esito === "non_verificata").length} da verificare` : ""}
            {brief?.origine?.tipo === "piano" ? ` · dal piano: ${brief.origine.riferimento}` : ""}
          </p>
          <ul className="cn-seo-elenco">
            {[...u.rilievi, ...u.avvisi.map((a) => ({ agente: "qa (CMS)", livello: a.livello === "bloccante" ? ("bloccante" as const) : ("info" as const), messaggio: `${a.percorso}: ${a.messaggio}` }))].slice(0, 25).map((r, i) => (
              <li key={i}>
                <Badge tono={TONO_RILIEVO[r.livello]}>{r.livello.replace("_", " ")}</Badge> {r.agente}: {r.messaggio}
              </li>
            ))}
          </ul>
          {u.modifiche.length > 0 && <p className="cn-seo-fonte">Post-processing finale: {u.modifiche.join("; ")}.</p>}
        </div>
      )}
      <div className="cn-seo-azioni">
        {s === "in_attesa_di_revisione" && u?.url && nelCms.has(u.url) && (
          <p className="cn-seo-fonte">
            URL già presente nel CMS:{" "}
            <Link href={`/seo-geo/contenuti/${nelCms.get(u.url)}`} prefetch={false}>
              apri il contenuto
            </Link>
            .
          </p>
        )}
        {s === "in_attesa_di_revisione" && !(u?.url && nelCms.has(u.url)) && (
          <FormAzione azione={creaBozzaDaMotore} etichetta="Crea la bozza nel CMS">
            <input type="hidden" name="pipeline" value={p.id} />
          </FormAzione>
        )}
        {p.job.some((j) => ["in_coda", "in_esecuzione", "fallito"].includes(j.stato)) && (
          <FormAzione azione={annullaPipeline} etichetta="Annulla la pipeline" secondario>
            <input type="hidden" name="pipeline" value={p.id} />
          </FormAzione>
        )}
      </div>
    </details>
  );
}

// (dopo la pagina: il controllo d'accesso resta la prima operazione asincrona del file)
/** Dati essenziali di un contenuto del CMS da migliorare (versione di lavoro). */
async function leggiContenuto(id: string) {
  try {
    const x = await (await archivioCms()).archivio.leggi(id);
    if (!x) return null;
    return { url: x.contenuto.url, tipo: x.contenuto.tipo, stato: x.contenuto.stato, versione: x.contenuto.versioneLavoro, h1: x.lavoro.h1, title: x.lavoro.title, riassunto: x.lavoro.riassunto ?? "", kw: x.lavoro.keywordPrincipale ?? "" };
  } catch {
    return null;
  }
}
