import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { impronta } from "@/lib/seo-console/cms/tipi";
import { bloccanti, confrontiDalRegistro, controlli } from "@/lib/seo-console/cms/workflow";
import { dettaglioLotto } from "@/lib/seo-console/factory/server";
import { avanzamento, ETICHETTA_GENERE, fraseConferma, perche, realisticoDi } from "@/lib/seo-console/factory/regole";
import { descrizioneHero, descrizioniTroppoSimili } from "@/lib/seo-console/visual/piano";
import {
  annullaProgrammata, approvaPagine, avviaLotto, avviaVociInAttesa, chiudiLotto, decidiFatti, decidiFigure, escludiVoce, fermaLotto, programmaPagine, pubblicaPagine, riammettiVoce, riprendiLotto, tettoLotto,
} from "../../../../azioni/seo-factory";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Lotto editoriale" };

const usd = (n: number) => `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const quando = (s: string | null) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");
const TONO_VOCE: Record<string, "ok" | "avviso" | "errore" | "neutro"> = { in_attesa: "neutro", avviata: "ok", bloccata: "errore", esclusa: "neutro", conclusa: "ok" };

// Pagina del LOTTO e CENTRO DI REVISIONE (report 85 §4). Tre decisioni separate e visibili: spesa (tetto + «AUTORIZZO»), approvazioni
// editoriali (fatti, figure, pagine: elencate una per una), pubblicazione (immediata o programmata, solo contenuti approvati).
export default async function PaginaLotto({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await createClient();
  const d = await dettaglioLotto(db, id);
  if (!d) notFound();
  const { lotto: l, voci } = d;
  const av = avanzamento(voci);
  const { archivio } = await archivioCms();
  const altri = [...confrontiDalRegistro(), ...(await archivio.confronti())];
  // per ogni contenuto: impronta della versione in lavorazione (approvazione legata a ciò che si vede) e controlli bloccanti
  const letture = await Promise.all(d.contenuti.map(async (c) => ({ c, x: await archivio.leggi(c.id) })));
  const info = new Map(
    letture.filter((r) => r.x).map(({ c, x }) => [c.id, { impronta: impronta(x!.lavoro), bloccanti: bloccanti(controlli(c.id, x!.contenuto.tipo, x!.contenuto.url, x!.lavoro, altri)).map((p) => p.messaggio) }]),
  );
  const contenutoDiVoce = new Map(d.contenuti.map((c) => [c.voce, c]));
  const fattiDa = d.fatti.filter((f) => f.revisione === "da_rivedere");
  const figureDa = d.figure.filter((f) => f.stato === "bozza");
  const inApprovazione = d.contenuti.filter((c) => c.stato === "in_approvazione");
  const approvati = d.contenuti.filter((c) => c.stato === "approvato");
  const criticita = voci.filter((v) => v.stato === "bloccata" || (contenutoDiVoce.get(v.id) && (info.get(contenutoDiVoce.get(v.id)!.id)?.bloccanti.length ?? 0) > 0));
  // immagini di apertura troppo simili tra le pagine del lotto: descrizioni GIÀ generate (figure hero) o, prima della generazione, quelle
  // che il motore userebbe (titolo, keyword, URL): da differenziare prima di spendere (report 84 §6)
  const heroGenerate = d.figure.filter((f) => f.tipo === "hero" && f.descrizione).map((f) => ({ url: f.pagina, descrizione: f.descrizione! }));
  const conHero = new Set(heroGenerate.map((h) => h.url));
  const heroPreviste = voci.filter((v) => v.genere !== "glossario" && v.genere !== "revisione_registro" && !conHero.has(v.url)).map((v) => ({ url: v.url, descrizione: descrizioneHero(v.titolo, { keyword: v.keyword, url: v.url }) }));
  const simili = descrizioniTroppoSimili([...heroGenerate, ...heroPreviste]);
  const conferma = (n: number, cosa: string, verbo: Parameters<typeof fraseConferma>[0] = "APPROVO") => fraseConferma(verbo, n, cosa);

  return (
    <>
      <TestataSeoGeo attiva="factory" titolo={l.titolo} sottotitolo={l.obiettivo || "Lotto editoriale"} />
      <p>
        <Link href="/seo-geo/factory">← Tutti i lotti</Link>
      </p>
      <div className="cn-tessere">
        <Tessera etichetta="Stato" valore={l.stato.replace("_", " ")} dettaglio={l.motivo_stato ?? (l.stato === "preparato" ? "nessuna spesa finché non autorizzi" : "")} tono={l.stato === "fermato" ? "avviso" : "neutro"} />
        <Tessera etichetta="Avanzamento" valore={`${av.percentuale}%`} dettaglio={`${av.concluse} concluse · ${av.avviate} in lavorazione · ${av.bloccate} sospese · ${av.inAttesa} in attesa · ${av.escluse} escluse`} />
        <Tessera etichetta="Spesa" valore={usd(d.speso)} dettaglio={`realistico ${usd(realisticoDi(voci.filter((v) => v.stato !== "esclusa").map((v) => v.genere)))} · riserva prudente ${usd(l.stima_usd)} · tetto ${l.tetto_usd ? usd(l.tetto_usd) : "non autorizzato"}`} />
        <Tessera etichetta="Costi incerti" valore={d.incerti} dettaglio={d.incerti ? "il lotto non riparte finché non sono chiusi" : "nessuno"} tono={d.incerti ? "avviso" : "neutro"} />
      </div>

      <Pannello titolo="1 · Spesa del lotto (separata dalle approvazioni)">
        <div className="cn-pannello-corpo cn-seo-griglia">
          {l.stato === "preparato" && (
            <FormAzione azione={avviaLotto} etichetta="Autorizza la spesa e avvia">
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="revisione" value={l.revisione} />
              <label>
                Tetto del lotto (USD, almeno la riserva prudente di {usd(l.stima_usd)}; blocca anche se il lotto non si completa)
                <input name="tetto" defaultValue={Math.ceil(l.stima_usd).toFixed(2)} />
              </label>
              <label>
                Scrivi «AUTORIZZO»
                <input name="conferma" autoComplete="off" />
              </label>
              <p className="cn-seo-fonte">Autorizzi solo la SPESA: fatti, figure, pagine e pubblicazioni restano decisioni separate. Ogni pagina ha anche un suo tetto (stima × {(1 + l.margine_pagina).toFixed(2)}).</p>
            </FormAzione>
          )}
          {l.stato === "in_corso" && (
            <>
              <FormAzione azione={fermaLotto} etichetta="Ferma il lotto" secondario>
                <input type="hidden" name="id" value={l.id} />
                <label>
                  Motivo
                  <input name="motivo" />
                </label>
              </FormAzione>
              {av.inAttesa > 0 && (
                <FormAzione azione={avviaVociInAttesa} etichetta={`Riprova l'avvio delle ${av.inAttesa} pagine in attesa`} secondario>
                  <input type="hidden" name="id" value={l.id} />
                </FormAzione>
              )}
            </>
          )}
          {l.stato === "fermato" && (
            <FormAzione azione={riprendiLotto} etichetta="Riprendi il lotto">
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="revisione" value={l.revisione} />
            </FormAzione>
          )}
          {(l.stato === "in_corso" || l.stato === "fermato") && (
            <FormAzione azione={tettoLotto} etichetta="Cambia il tetto" secondario>
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="revisione" value={l.revisione} />
              <label>
                Nuovo tetto (USD)
                <input name="tetto" defaultValue={l.tetto_usd} />
              </label>
              <label>
                Scrivi «AUTORIZZO»
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
          )}
          {l.stato !== "concluso" && l.stato !== "annullato" && (
            <FormAzione azione={chiudiLotto} etichetta="Chiudi il lotto" secondario>
              <input type="hidden" name="id" value={l.id} />
              <label>
                Esito
                <select name="esito" defaultValue="concluso">
                  <option value="concluso">concluso</option>
                  <option value="annullato">annullato</option>
                </select>
              </label>
              <label>
                Scrivi «CHIUDI»
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Pagine del lotto (${voci.length})`}>
        <div className="cn-pannello-corpo cn-scorri">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>#</th>
                <th>Pagina</th>
                <th>Tipo</th>
                <th>Keyword</th>
                <th className="num">Pr.</th>
                <th className="num">Riserva</th>
                <th>Stato</th>
                <th>Perché non è pronta</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {voci.map((v) => {
                const c = contenutoDiVoce.get(v.id);
                const motivo = perche({
                  statoVoce: v.stato, motivoVoce: v.motivo, statoElaborazione: v.lavoro?.stato, errore: v.lavoro?.errore, bloccantiCms: c ? info.get(c.id)?.bloccanti : [],
                  fattiDaRivedere: fattiDa.filter((f) => f.voce === v.id).length, figureDaApprovare: figureDa.filter((f) => f.voce === v.id).length,
                });
                return (
                  <tr key={v.id}>
                    <td className="num">{v.ordine}</td>
                    <td>
                      {v.titolo}
                      <div className="cn-seo-codice">{v.url}</div>
                      {v.elaborazione_id && (
                        <Link href={`/seo-geo/elaborazioni/${v.elaborazione_id}`} prefetch={false}>
                          elaborazione →
                        </Link>
                      )}
                      {v.pipeline && (
                        <Link href={`/seo-geo/revisioni/${v.pipeline}`} prefetch={false}>
                          proposta di revisione →
                        </Link>
                      )}{" "}
                      {c && (
                        <Link href={`/seo-geo/contenuti/${c.id}`} prefetch={false}>
                          anteprima →
                        </Link>
                      )}
                    </td>
                    <td>{ETICHETTA_GENERE[v.genere]}</td>
                    <td>{v.keyword}</td>
                    <td className="num">P{v.priorita}</td>
                    <td className="num">{usd(v.stima_usd)}</td>
                    <td>
                      <Badge tono={TONO_VOCE[v.stato]}>{v.stato.replace("_", " ")}</Badge>
                      {v.lavoro?.passo ? <div className="cn-seo-fonte">passo: {v.lavoro.passo}</div> : null}
                    </td>
                    <td className="cn-seo-fonte">{motivo}</td>
                    <td>
                      {v.stato === "bloccata" && (
                        <FormAzione azione={riammettiVoce} etichetta="Riammetti" secondario>
                          <input type="hidden" name="id" value={l.id} />
                          <input type="hidden" name="voce" value={v.id} />
                        </FormAzione>
                      )}
                      {(v.stato === "in_attesa" || v.stato === "avviata" || v.stato === "bloccata") && (
                        <FormAzione azione={escludiVoce} etichetta="Escludi" secondario>
                          <input type="hidden" name="id" value={l.id} />
                          <input type="hidden" name="voce" value={v.id} />
                        </FormAzione>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Pannello>

      <Pannello titolo={`2 · Centro di revisione: fatti da verificare (${fattiDa.length})`}>
        <div className="cn-pannello-corpo">
          {fattiDa.length === 0 ? (
            <p className="cn-seo-fonte">Nessun fatto in attesa. Si approvano solo fatti che il codice ha VERIFICATO sulla fonte (citazione trovata nel testo scaricato).</p>
          ) : (
            <FormAzione azione={decidiFatti} etichetta="Conferma la decisione sui fatti scelti">
              <input type="hidden" name="id" value={l.id} />
              <div className="cn-scorri">
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th />
                      <th>Pagina</th>
                      <th>Fatto</th>
                      <th>Citazione e fonte</th>
                      <th>Verifica</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fattiDa.map((f) => (
                      <tr key={f.id}>
                        <td>
                          <input type="checkbox" name="fatto" value={f.id} disabled={f.verifica !== "verificato"} aria-label={`fatto ${f.id}`} />
                        </td>
                        <td className="cn-seo-codice">{f.pagina}</td>
                        <td>
                          #{f.id} {f.testo}
                        </td>
                        <td>
                          «{f.citazione.slice(0, 300)}»
                          <div className="cn-seo-fonte">
                            <a href={f.url} target="_blank" rel="noopener noreferrer">
                              {f.titolo_fonte ?? f.url}
                            </a>
                            {f.data_fonte ? ` · ${f.data_fonte}` : ""}
                          </div>
                        </td>
                        <td>
                          <Badge tono={f.verifica === "verificato" ? "ok" : "avviso"}>{f.verifica.replace("_", " ")}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label>
                Decisione
                <select name="esito" defaultValue="approvato">
                  <option value="approvato">approva</option>
                  <option value="respinto">respingi</option>
                </select>
              </label>
              <label>
                Conferma: scrivi la frase con il numero esatto, per esempio «{conferma(fattiDa.filter((f) => f.verifica === "verificato").length, "FATTI")}»
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Figure da approvare (${figureDa.length})`}>
        <div className="cn-pannello-corpo">
          {figureDa.length === 0 ? (
            <p className="cn-seo-fonte">Nessuna figura in attesa. Per rigenerare una sola figura apri la scheda Visual del contenuto.</p>
          ) : (
            <FormAzione azione={decidiFigure} etichetta="Conferma la decisione sulle figure scelte">
              <input type="hidden" name="id" value={l.id} />
              <div className="cn-scorri">
                <table className="cn-tab">
                  <tbody>
                    {figureDa.map((f) => (
                      <tr key={f.id}>
                        <td>
                          <input type="checkbox" name="figura" value={f.id} aria-label={f.testo_alternativo} />
                        </td>
                        <td className="cn-seo-codice">{f.pagina}</td>
                        <td>
                          {f.tipo} · {f.generatore}
                          <div className="cn-seo-fonte">alt: {f.testo_alternativo}</div>
                        </td>
                        <td>
                          {f.contenuto_id && (
                            <Link href={`/seo-geo/contenuti/${f.contenuto_id}/visual`} prefetch={false}>
                              esamina, rigenera o sostituisci →
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label>
                Decisione
                <select name="esito" defaultValue="approvato">
                  <option value="approvato">approva</option>
                  <option value="ritirato">rifiuta</option>
                </select>
              </label>
              <label>
                Conferma, per esempio «{conferma(figureDa.length, "FIGURE")}»
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Immagini di apertura troppo simili (${simili.length})`}>
        <div className="cn-pannello-corpo">
          {simili.length === 0 ? (
            <p className="cn-seo-fonte">Nessuna coppia di pagine con un soggetto troppo simile: il soggetto di ogni immagine deriva dal tema concreto della pagina.</p>
          ) : (
            <ul>
              {simili.map((x) => (
                <li key={`${x.a}|${x.b}`}>
                  <span className="cn-seo-codice">{x.a}</span> e <span className="cn-seo-codice">{x.b}</span>: somiglianza {Math.round(x.somiglianza * 100)}%. Differenzia il tema (keyword o
                  titolo) o rigenera una delle due figure dalla sua scheda Visual.
                </li>
              ))}
            </ul>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Pagine con criticità (${criticita.length})`}>
        <div className="cn-pannello-corpo">
          {criticita.length === 0 ? (
            <p className="cn-seo-fonte">Nessuna pagina sospesa o con controlli bloccanti.</p>
          ) : (
            <ul>
              {criticita.map((v) => {
                const c = contenutoDiVoce.get(v.id);
                return (
                  <li key={v.id}>
                    <span className="cn-seo-codice">{v.url}</span> — {v.motivo ?? v.lavoro?.errore ?? ""} {c ? (info.get(c.id)?.bloccanti ?? []).join("; ") : ""}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`3 · Approvazione editoriale (${inApprovazione.length} pagine in approvazione)`}>
        <div className="cn-pannello-corpo">
          {inApprovazione.length === 0 ? (
            <p className="cn-seo-fonte">Nessuna pagina in approvazione. Una bozza conclusa passa in approvazione dalla sua scheda CMS dopo la lettura dell&apos;anteprima.</p>
          ) : (
            <FormAzione azione={approvaPagine} etichetta="Approva le pagine scelte (non le pubblica)">
              <input type="hidden" name="id" value={l.id} />
              <ul>
                {inApprovazione.map((c) => (
                  <li key={c.id}>
                    <label>
                      <input type="checkbox" name="contenuto" value={c.id} disabled={(info.get(c.id)?.bloccanti.length ?? 1) > 0} /> {c.url}{" "}
                      <Link href={`/seo-geo/contenuti/${c.id}`} prefetch={false}>
                        anteprima →
                      </Link>
                    </label>
                    <input type="hidden" name={`impronta_${c.id}`} value={info.get(c.id)?.impronta ?? ""} />
                  </li>
                ))}
              </ul>
              <label>
                Conferma, per esempio «{conferma(inApprovazione.length, "PAGINE")}»
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`4 · Pronte per la pubblicazione (${approvati.length})`}>
        <div className="cn-pannello-corpo cn-seo-griglia">
          {approvati.length === 0 ? (
            <p className="cn-seo-fonte">Nessuna pagina approvata in attesa di pubblicazione.</p>
          ) : (
            <>
              <FormAzione azione={pubblicaPagine} etichetta="Pubblica adesso le pagine scelte">
                <input type="hidden" name="id" value={l.id} />
                <ul>
                  {approvati.map((c) => (
                    <li key={c.id}>
                      <label>
                        <input type="checkbox" name="contenuto" value={c.id} /> {c.url} (versione {c.versione_approvata})
                      </label>
                    </li>
                  ))}
                </ul>
                <label>
                  Conferma, per esempio «{conferma(approvati.length, "PAGINE", "PUBBLICA")}»
                  <input name="conferma" autoComplete="off" />
                </label>
                <p className="cn-seo-fonte">Una pagina che collega una pagina non online (e non pubblicata insieme) viene esclusa con il motivo.</p>
              </FormAzione>
              <FormAzione azione={programmaPagine} etichetta="Programma la pubblicazione" secondario>
                <input type="hidden" name="id" value={l.id} />
                <ul>
                  {approvati.map((c) => (
                    <li key={c.id}>
                      <label>
                        <input type="checkbox" name="contenuto" value={c.id} /> {c.url}
                      </label>
                    </li>
                  ))}
                </ul>
                <label>
                  Data e ora (ora di Roma)
                  <input type="datetime-local" name="quando" />
                </label>
                <label>
                  Conferma, per esempio «{conferma(approvati.length, "PAGINE", "PROGRAMMA")}»
                  <input name="conferma" autoComplete="off" />
                </label>
              </FormAzione>
            </>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Pubblicazioni programmate (${d.programmate.length})`}>
        <div className="cn-pannello-corpo cn-scorri">
          <table className="cn-tab">
            <tbody>
              {d.programmate.map((p) => (
                <tr key={p.id}>
                  <td>{d.contenuti.find((c) => c.id === p.contenuto_id)?.url ?? p.contenuto_id}</td>
                  <td>{quando(p.pubblica_il)}</td>
                  <td>
                    <Badge tono={p.stato === "eseguita" ? "ok" : p.stato === "scartata" ? "avviso" : "neutro"}>{p.stato}</Badge> {p.motivo ?? ""}
                  </td>
                  <td>{p.programmata_da}</td>
                  <td>
                    {p.stato === "programmata" && (
                      <FormAzione azione={annullaProgrammata} etichetta="Annulla" secondario>
                        <input type="hidden" name="id" value={l.id} />
                        <input type="hidden" name="programmata" value={p.id} />
                      </FormAzione>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Pannello>

      <Pannello titolo={`Registro del lotto (${d.eventi.length})`}>
        <div className="cn-pannello-corpo cn-scorri">
          <table className="cn-tab">
            <tbody>
              {d.eventi.map((e) => (
                <tr key={e.id}>
                  <td>{quando(e.il)}</td>
                  <td>{e.azione}</td>
                  <td>{e.da}</td>
                  <td className="cn-seo-fonte">{e.dettaglio ? JSON.stringify(e.dettaglio).slice(0, 200) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Pannello>
    </>
  );
}
