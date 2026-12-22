import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { ETICHETTA_STATO, INTENTI_AMMESSI, motiviRicerca, PASSI, radiceTema, TONO_STATO, type StatoElaborazione } from "@/lib/seo-console/elaborazione/contesto";
import { fattiAmmessi, leggiElaborazione, stimeDi } from "@/lib/seo-console/elaborazione/server";
import { MODELLI_LAYOUT, type ModelloLayout } from "@/lib/seo-console/layout/composizione";
import { annullaElaborazione, autorizzaSpesaElaborazione, avviaElaborazione, riprendiElaborazione, salvaContestoElaborazione } from "../../../../azioni/seo-elaborazione";
import { rivediFatto } from "../../../../azioni/seo-ricerca";
import { statoVisual } from "../../../../azioni/seo-visual";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import AvanzamentoElaborazione from "../../../../_componenti/seo-geo/avanzamento-elaborazione";

export const metadata: Metadata = { title: "SEO & GEO · Elaborazione" };
export const maxDuration = 800;

const quando = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "medium" }) : "—");
const usd = (n: number | null | undefined) => `${Number(n ?? 0).toFixed(4)} USD`;
const APERTI: StatoElaborazione[] = ["pronta", "in_corso", "in_attesa_verifica_fonti", "in_attesa_approvazione_visual", "fallita"];

type Fatto = { id: number; testo: string; url: string; verifica: string; revisione: string; rivisto_da: string | null; ricerca_id: string };
type Asset = { id: string; gruppo: string; versione: number; tipo: string; generatore: string; stato: string; testo_alternativo: string; costo_usd: number };
type Job = { id: string; agente: string; stato: string; fornitore: string; costo_stimato_usd: number; costo_effettivo_usd: number | null; creato_il: string };
type Evento = { id: number; azione: string; passo: string | null; da: string; dettaglio: Record<string, unknown> | null; il: string };

// Dettaglio di un'elaborazione «ELABORA PAGINA COMPLETA» (AUT-6A BIS): tracciabilità degli identificativi, contesto strategico
// correggibile prima dell'avvio, preventivo per passo, autorizzazione della spesa, avanzamento, sospensioni umane, costi ed eventi.
export default async function PaginaElaborazione({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const el = await leggiElaborazione(db, id);
  if (!el) notFound();
  const c = el.contesto;
  const [stime, ammessi, fattiR, assetR, jobR, eventiR] = await Promise.all([
    stimeDi(c),
    fattiAmmessi(db, id),
    el.ricerche.length ? db.from("seo_ricerca_fatti").select("id, testo, url, verifica, revisione, rivisto_da, ricerca_id").in("ricerca_id", el.ricerche).order("id").limit(200) : Promise.resolve({ data: [] }),
    el.contenuto_id ? db.from("seo_visual_asset").select("id, gruppo, versione, tipo, generatore, stato, testo_alternativo, costo_usd").eq("contenuto_id", el.contenuto_id).gte("creato_il", el.creato_il).order("versione", { ascending: false }).limit(60) : Promise.resolve({ data: [] }),
    db.from("seo_job_agenti").select("id, agente, stato, fornitore, costo_stimato_usd, costo_effettivo_usd, creato_il").eq("pipeline", el.pipeline).order("creato_il").limit(100),
    db.from("seo_elaborazioni_eventi").select("id, azione, passo, da, dettaglio, il").eq("elaborazione_id", id).order("il", { ascending: false }).limit(80),
  ]);
  // AUT-2 BIS: opportunità aperte dello STESSO TEMA (radice della keyword), proponibili come collegate in questa unica pagina
  const radice = radiceTema(c.keywordPrincipale);
  const candR = el.stato === "pronta" && radice ? await db.from("seo_opportunita").select("id, titolo, stato, priorita, url_proposto, keyword").in("stato", ["nuova", "pianificata"]).eq("tipo", "nuovo_contenuto").or(`keyword.ilike.*${radice}*,titolo.ilike.*${radice}*`).limit(20) : { data: [] };
  const candidate = ((candR.data ?? []) as { id: string; titolo: string; stato: string; priorita: string; url_proposto: string | null; keyword: string | null }[]).filter((o) => o.id !== c.ids.opportunita);
  const fatti = (fattiR.data ?? []) as Fatto[];
  const asset = (assetR.data ?? []) as Asset[];
  const job = (jobR.data ?? []) as Job[];
  const eventi = (eventiR.data ?? []) as Evento[];
  const speso = job.reduce((s, j) => s + Number(j.costo_effettivo_usd ?? 0), 0);
  const stimaPer = new Map(stime.stime.map((s) => [s.passo, s.usd]));
  const daRivedere = fatti.filter((f) => f.verifica === "verificato" && f.revisione === "da_rivedere");
  const visualBozza = asset.filter((a) => a.stato === "bozza");
  const aperta = APERTI.includes(el.stato);
  const prov = (k: string) => (c.provenienza?.[k] ? <span className="cn-seo-fonte"> ({c.provenienza[k]})</span> : null);

  return (
    <>
      <TestataSeoGeo attiva="elaborazioni" titolo={`Elaborazione: ${c.titolo || el.url}`} sottotitolo={`${el.url} · ${c.tipo} · origine ${el.origine}`} />
      <p>
        <Link href="/seo-geo/elaborazioni" prefetch={false}>
          ← Tutte le elaborazioni
        </Link>
      </p>
      <div className="cn-tessere">
        <Tessera etichetta="Stato" valore={ETICHETTA_STATO[el.stato]} dettaglio={el.passo ? `passo: ${PASSI.find((p) => p.id === el.passo)?.etichetta ?? el.passo}` : "—"} tono={TONO_STATO[el.stato]} />
        <Tessera etichetta="Avanzamento" valore={`${PASSI.filter((p) => el.passi?.[p.id]?.esito === "completato").length}/${PASSI.length}`} dettaglio="passi conclusi" />
        <Tessera etichetta="Stima / autorizzato" valore={usd(el.stima_usd)} dettaglio={`autorizzati ${usd(el.autorizzato_usd)}${el.autorizzata_da ? ` da ${el.autorizzata_da}` : ""}`} />
        <Tessera etichetta="Speso (registrato)" valore={usd(speso)} dettaglio={`${job.length} job dell'elaborazione`} tono={speso > el.autorizzato_usd + 1e-9 ? "errore" : "neutro"} />
      </div>
      {stime.simulato && (
        <div className="cn-seo-stato">
          <Badge tono="avviso">SIMULATO</Badge>
          <p>Fornitori simulati dichiarati (collaudo locale): nessuna chiamata a pagamento. La qualità dei testi NON è valutabile su questi risultati.</p>
        </div>
      )}
      {el.errore && (
        <div className="cn-seo-stato">
          <Badge tono="errore">ultimo errore</Badge>
          <p>{el.errore}</p>
        </div>
      )}

      <Pannello titolo="Tracciabilità">
        <div className="cn-pannello-corpo">
          <dl className="cn-dl">
            <div><dt>Elaborazione</dt><dd>{el.id} · pipeline {el.pipeline} · revisione {el.revisione}</dd></div>
            <div><dt>Opportunità</dt><dd>{c.ids.opportunita ? <Link href={`/seo-geo/piano/opportunita/${c.ids.opportunita}`} prefetch={false}>{c.ids.opportunita}</Link> : "—"}</dd></div>
            <div><dt>Rilevazione</dt><dd>{c.ids.rilevazione ?? "—"}</dd></div>
            <div><dt>Concorrente</dt><dd>{c.ids.concorrente ?? "—"}</dd></div>
            <div><dt>Voce del piano</dt><dd>{c.ids.voce ?? "—"}</dd></div>
            <div><dt>Contenuto CMS</dt><dd>{el.contenuto_id ? <Link href={`/seo-geo/contenuti/${el.contenuto_id}`} prefetch={false}>{el.contenuto_id}</Link> : "non ancora creato"}</dd></div>
            <div><dt>Ricerche</dt><dd>{el.ricerche.length ? el.ricerche.join(", ") : "—"}</dd></div>
            <div><dt>Impronta del contesto</dt><dd><code>{el.impronta_contesto.slice(0, 16)}…</code></dd></div>
            <div><dt>Creata</dt><dd>{quando(el.creato_il)} da {el.creato_da}</dd></div>
          </dl>
        </div>
      </Pannello>

      <Pannello titolo={el.stato === "pronta" ? "Contesto strategico (correggibile prima dell'avvio)" : "Contesto strategico"}>
        <div className="cn-pannello-corpo">
          {el.stato === "pronta" ? (
            <FormAzione azione={salvaContestoElaborazione} etichetta="Salva il contesto e ricalcola la stima">
              <input type="hidden" name="id" value={el.id} />
              <input type="hidden" name="revisione" value={el.revisione} />
              <label>Titolo{prov("titolo")}<input name="titolo" defaultValue={c.titolo} maxLength={200} /></label>
              <label>Argomento{prov("argomento")}<input name="argomento" defaultValue={c.argomento} maxLength={160} /></label>
              <label>Keyword principale{prov("keywordPrincipale")}<input name="keywordPrincipale" defaultValue={c.keywordPrincipale} maxLength={120} /></label>
              <label>Keyword secondarie (separate da virgola){prov("keywordSecondarie")}<input name="keywordSecondarie" defaultValue={c.keywordSecondarie.join(", ")} maxLength={1500} /></label>
              <label>Intento{prov("intento")}
                <select name="intento" defaultValue={c.intento}>
                  {INTENTI_AMMESSI.map((i) => <option key={i} value={i}>{i}</option>)}
                </select>
              </label>
              <label>Cluster{prov("cluster")}<input name="cluster" defaultValue={c.cluster} maxLength={80} /></label>
              <label>Pubblico{prov("pubblico")}<input name="pubblico" defaultValue={c.pubblico} maxLength={200} /></label>
              <label><input type="checkbox" name="ricercaNecessaria" defaultChecked={c.ricercaNecessaria} /> Ricerca specialistica necessaria{prov("ricercaNecessaria")}</label>
              {candidate.length > 0 && (
                <fieldset>
                  <legend>Opportunità collegate dello stesso tema («{radice}»): una sola pagina, evidenze di tutte</legend>
                  {candidate.map((o) => (
                    <label key={o.id} style={{ display: "block" }}>
                      <input type="checkbox" name="collegate" value={o.id} defaultChecked={c.ids.collegate?.includes(o.id)} /> {o.priorita} · {o.titolo} ({o.url_proposto ?? "senza URL"}, {o.stato})
                    </label>
                  ))}
                </fieldset>
              )}
              <label>Domanda di ricerca<textarea name="domandaRicerca" defaultValue={c.domandaRicerca} maxLength={500} rows={2} /></label>
              <label><input type="checkbox" name="immaginiAi" defaultChecked={c.visual.immaginiAi} /> Immagini AI (solo se pertinenti; restano in bozza fino all&apos;approvazione)</label>
              <label>Modello di impaginazione
                <select name="modelloLayout" defaultValue={c.visual.modelloLayout}>
                  {(Object.keys(MODELLI_LAYOUT) as ModelloLayout[]).map((m) => <option key={m} value={m}>{MODELLI_LAYOUT[m].etichetta}</option>)}
                </select>
              </label>
            </FormAzione>
          ) : (
            <dl className="cn-dl">
              <div><dt>Titolo</dt><dd>{c.titolo}{prov("titolo")}</dd></div>
              <div><dt>Argomento</dt><dd>{c.argomento}{prov("argomento")}</dd></div>
              <div><dt>Keyword</dt><dd>{c.keywordPrincipale}{c.keywordSecondarie.length ? ` · ${c.keywordSecondarie.join(", ")}` : ""}</dd></div>
              <div><dt>Intento · cluster</dt><dd>{c.intento} · {c.cluster}</dd></div>
              <div><dt>Pubblico</dt><dd>{c.pubblico}</dd></div>
              <div><dt>Ricerca</dt><dd>{c.ricercaNecessaria ? c.domandaRicerca : "non necessaria"} <small>({motiviRicerca(c.tipo, c).motivi.join(", ") || "nessun segnale normativo, di attualità o fattuale"}{c.provenienza.ricercaNecessaria === "persona" ? "; scelta di una persona" : ""})</small></dd></div>
              <div><dt>Visual</dt><dd>{c.visual.immaginiAi ? "immagini AI ammesse" : "solo elementi deterministici"} · modello {MODELLI_LAYOUT[c.visual.modelloLayout]?.etichetta ?? c.visual.modelloLayout}</dd></div>
            </dl>
          )}
          <dl className="cn-dl">
            <div><dt>Tipo · slug</dt><dd>{c.tipo} · {c.slug}{prov("tipo")}</dd></div>
            <div><dt>Priorità · data</dt><dd>{c.priorita} · {c.dataPrevista ?? "—"}</dd></div>
            <div><dt>Motivazione</dt><dd>{c.motivazione || "—"}</dd></div>
            <div><dt>Evidenze</dt><dd>{c.evidenze.length ? c.evidenze.map((e, i) => <span key={i}>{JSON.stringify(e).slice(0, 160)}<br /></span>) : "—"}</dd></div>
          </dl>
        </div>
      </Pannello>

      <Pannello titolo={`Passi e preventivo (stima attuale ${usd(stime.totale)})`}>
        <div className="cn-pannello-corpo">
          {stime.avvisi.length > 0 && <ul className="cn-seo-problemi">{stime.avvisi.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          <div className="cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr><th>#</th><th>Passo</th><th>Cosa fa</th><th>Stima</th><th>Esito</th></tr>
              </thead>
              <tbody>
                {PASSI.map((p, i) => {
                  const s = el.passi?.[p.id];
                  return (
                    <tr key={p.id}>
                      <td>{i + 1}</td>
                      <td>
                        <b>{p.etichetta}</b>
                        {"umano" in p && p.umano ? <> <Badge tono="avviso">persona</Badge></> : null}
                        {el.passo === p.id && <> <Badge tono="neutro">attuale</Badge></>}
                      </td>
                      <td className="cn-seo-fonte">{p.descrizione}</td>
                      <td>{usd(stimaPer.get(p.id) ?? 0)}</td>
                      <td>{s?.esito ? `${s.esito}${s.il ? ` · ${quando(String(s.il))}` : ""}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {el.stato === "pronta" && (
            <FormAzione azione={avviaElaborazione} etichetta="Autorizza e avvia">
              <input type="hidden" name="id" value={el.id} />
              <input type="hidden" name="revisione" value={el.revisione} />
              <p>
                Preventivo complessivo: <b>{usd(el.stima_usd)}</b>. Nessuna chiamata parte senza questa autorizzazione; i passi si fermano se la spesa registrata
                supererebbe l&apos;importo autorizzato.
              </p>
              <label>Importo autorizzato (USD, almeno la stima, massimo 100)<input name="autorizzato" defaultValue={el.stima_usd.toFixed(4)} inputMode="decimal" /></label>
              {el.stima_usd > 0 && <label>Scrivi AUTORIZZO per una spesa reale<input name="conferma" autoComplete="off" /></label>}
            </FormAzione>
          )}
          {el.stato === "in_corso" && <AvanzamentoElaborazione id={el.id} automatico={!el.passi?.contesto?.esito} />}
        </div>
      </Pannello>

      {(fatti.length > 0 || el.stato === "in_attesa_verifica_fonti") && (
        <Pannello titolo={`Fonti e fatti (${ammessi.length} ammessi al motore, ${daRivedere.length} da rivedere)`}>
          <div className="cn-pannello-corpo">
            {el.stato === "in_attesa_verifica_fonti" && (
              <div className="cn-seo-stato">
                <Badge tono="avviso">In attesa di verifica delle fonti</Badge>
                <p>Approva o respingi i fatti verificati, poi riprendi: il motore userà solo i fatti approvati. Nessun agente approva fonti.</p>
              </div>
            )}
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead><tr><th>Fatto</th><th>Fonte</th><th>Verifica</th><th>Revisione</th></tr></thead>
                <tbody>
                  {fatti.map((f) => (
                    <tr key={f.id}>
                      <td>{f.testo}</td>
                      <td className="cn-seo-fonte">{f.url}</td>
                      <td>{f.verifica}</td>
                      <td>
                        {f.revisione === "da_rivedere" ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            {f.verifica === "verificato" && (
                              <FormAzione azione={rivediFatto} etichetta="Approva">
                                <input type="hidden" name="fatto" value={f.id} />
                                <input type="hidden" name="esito" value="approvato" />
                              </FormAzione>
                            )}
                            <FormAzione azione={rivediFatto} etichetta="Respingi" secondario>
                              <input type="hidden" name="fatto" value={f.id} />
                              <input type="hidden" name="esito" value="respinto" />
                            </FormAzione>
                          </div>
                        ) : (
                          `${f.revisione}${f.rivisto_da ? ` · ${f.rivisto_da}` : ""}`
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Pannello>
      )}

      {asset.length > 0 && el.contenuto_id && (
        <Pannello titolo={`Elementi visivi di questa elaborazione (${visualBozza.length} in bozza)`}>
          <div className="cn-pannello-corpo">
            {el.stato === "in_attesa_approvazione_visual" && (
              <div className="cn-seo-stato">
                <Badge tono="avviso">In attesa di approvazione</Badge>
                <p>
                  Approva o ritira ogni elemento (anche rigenerarlo o sostituirlo dalla{" "}
                  <Link href={`/seo-geo/contenuti/${el.contenuto_id}/visual`} prefetch={false}>pagina Visual del contenuto</Link>), poi riprendi: l&apos;impaginazione userà solo gli
                  elementi APPROVATI. Gli elementi restano privati fino all&apos;approvazione.
                </p>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
              {asset.map((a) => (
                <div key={a.id} className="cn-seo-stato" style={{ display: "block" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- anteprima privata servita dalla console */}
                  <img src={`/seo-geo/visual/${a.id}?w=960`} alt={a.testo_alternativo} style={{ width: "100%", height: "auto", border: "1px solid var(--cn-bordo, #ddd)" }} />
                  <p>
                    <Badge tono={a.stato === "approvato" ? "ok" : a.stato === "ritirato" ? "neutro" : "avviso"}>{a.stato}</Badge> {a.generatore === "simulato" && <Badge tono="avviso">SIMULATA</Badge>} <b>{a.tipo}</b> · v{a.versione} · {usd(a.costo_usd)}
                  </p>
                  {a.stato === "bozza" && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <FormAzione azione={statoVisual} etichetta="Approva">
                        <input type="hidden" name="asset" value={a.id} />
                        <input type="hidden" name="id" value={el.contenuto_id!} />
                        <input type="hidden" name="stato" value="approvato" />
                      </FormAzione>
                      <FormAzione azione={statoVisual} etichetta="Ritira" secondario>
                        <input type="hidden" name="asset" value={a.id} />
                        <input type="hidden" name="id" value={el.contenuto_id!} />
                        <input type="hidden" name="stato" value="ritirato" />
                      </FormAzione>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Pannello>
      )}

      {(el.stato === "in_attesa_verifica_fonti" || el.stato === "in_attesa_approvazione_visual" || el.stato === "fallita") && (
        <Pannello titolo="Ripresa dal checkpoint">
          <div className="cn-pannello-corpo">
            {el.stato === "fallita" && (
              <FormAzione azione={autorizzaSpesaElaborazione} etichetta="Aggiorna l'importo autorizzato" secondario>
                <input type="hidden" name="id" value={el.id} />
                <input type="hidden" name="revisione" value={el.revisione} />
                <label>Nuovo importo (USD, massimo 100)<input name="autorizzato" defaultValue={Math.max(el.autorizzato_usd, el.stima_usd).toFixed(4)} inputMode="decimal" /></label>
                <label>Scrivi AUTORIZZO<input name="conferma" autoComplete="off" /></label>
              </FormAzione>
            )}
            <FormAzione azione={riprendiElaborazione} etichetta="Riprendi dal checkpoint">
              <input type="hidden" name="id" value={el.id} />
              <input type="hidden" name="revisione" value={el.revisione} />
              <p className="cn-seo-fonte">I passi già conclusi non si ripetono e i costi registrati restano.</p>
            </FormAzione>
          </div>
        </Pannello>
      )}

      {el.stato === "completata" && el.contenuto_id && (
        <div className="cn-seo-stato">
          <Badge tono="ok">pronta per la revisione umana</Badge>
          <p>
            Bozza nel CMS: <Link href={`/seo-geo/contenuti/${el.contenuto_id}`} prefetch={false}>apri il contenuto</Link> ·{" "}
            <Link href={`/anteprima-seo/${el.contenuto_id}`} prefetch={false} target="_blank">anteprima privata</Link>. Approvazione e pubblicazione restano alle persone.
          </p>
        </div>
      )}

      <Pannello titolo={`Costi dei job (${job.length})`}>
        <div className="cn-pannello-corpo">
          {job.length === 0 ? <p>Nessun job ancora.</p> : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead><tr><th>Agente</th><th>Stato</th><th>Fornitore</th><th>Stimato</th><th>Effettivo</th><th>Creato</th></tr></thead>
                <tbody>
                  {job.map((j) => (
                    <tr key={j.id}><td>{j.agente}</td><td>{j.stato}</td><td>{j.fornitore}</td><td>{usd(j.costo_stimato_usd)}</td><td>{usd(j.costo_effettivo_usd)}</td><td>{quando(j.creato_il)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Eventi (${eventi.length})`}>
        <div className="cn-pannello-corpo">
          <ol className="cn-seo-elenco">
            {eventi.map((e) => (
              <li key={e.id}>
                {quando(e.il)} · <b>{e.azione}</b>{e.passo ? ` · ${e.passo}` : ""} · {e.da}
                {e.dettaglio ? <span className="cn-seo-fonte"> {JSON.stringify(e.dettaglio).slice(0, 200)}</span> : null}
              </li>
            ))}
          </ol>
        </div>
      </Pannello>

      {aperta && (
        <Pannello titolo="Annulla">
          <div className="cn-pannello-corpo">
            <FormAzione azione={annullaElaborazione} etichetta="Annulla l'elaborazione" secondario>
              <input type="hidden" name="id" value={el.id} />
              <label>Motivo<input name="motivo" maxLength={300} /></label>
              <p className="cn-seo-fonte">I passi nuovi non partono; costi e storico restano; la bozza già creata resta in bozza e la versione online non cambia.</p>
            </FormAzione>
          </div>
        </Pannello>
      )}
    </>
  );
}
