import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { LIMITE_BYTE, LIMITE_RIGHE } from "@/lib/seo-console/keyword";
import { archivioKeyword } from "@/lib/seo-console/keyword/contesto";
import { numeriConfronto } from "@/lib/seo-console/keyword/rigenerazione";
import { attivaVersioneMaster, caricaEsportazione, decidiImportazione, rigeneraMaster, scartaVersioneMaster } from "../../../../azioni/seo-keyword";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import { intero, NonConfigurata, TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Importazione keyword" };

// Importazione e rigenerazione del Keyword Master. SOLO nella console (dietro l'accesso degli amministratori): il divieto di caricare
// documenti sul sito pubblico resta assoluto. Flusso completo senza interventi tecnici:
// 1 carica → 2 controlli e anteprima → 3 attesa → 4 approvazione («APPROVO») → 5 rigenerazione (versione candidata) → 6 confronto con la
// versione attiva → 7 attivazione («ATTIVA») oppure scarto → rollback riattivando una versione superata.
export default async function PaginaImporta() {
  await richiediAdminPagina();
  const a = await archivioKeyword();
  let fonti: Awaited<ReturnType<typeof a.fonti>> = [];
  let versioni: Awaited<ReturnType<typeof a.versioni>> = [];
  let errore: string | null = null;
  try {
    [fonti, versioni] = await Promise.all([a.fonti(), a.versioni()]);
  } catch {
    errore = "Archivio delle keyword non disponibile (tabelle seo_keyword_* non ancora create o database irraggiungibile).";
  }
  const inAttesa = fonti.filter((f) => f.stato === "in_attesa");
  const approvate = fonti.filter((f) => f.stato === "approvata");
  const attiva = versioni.find((v) => v.stato === "attiva");
  const usateDallAttiva = new Set(attiva?.fonti ?? []);
  const nuoveApprovate = approvate.filter((f) => !usateDallAttiva.has(f.id));
  const candidate = versioni.filter((v) => v.stato === "candidata");

  return (
    <>
      <TestataSeoGeo attiva="keyword" titolo="Importazione e rigenerazione del Keyword Master" sottotitolo={`Anteprima, approvazione, rigenerazione controllata con confronto, attivazione esplicita e rollback · archivio: ${a.origine}.`} />
      {errore ? (
        <NonConfigurata titolo="Archivio delle keyword" mancanti={["tabelle seo_keyword_* (proposta SQL)"]}>
          <p className="cn-seo-fonte">{errore}</p>
        </NonConfigurata>
      ) : (
        <>
          <div className="cn-seo-griglia">
            <Pannello titolo="1–2. Carica un'esportazione">
              <div className="cn-pannello-corpo">
                <FormAzione azione={caricaEsportazione} etichetta="Controlla e metti in attesa" multipart>
                  <label>
                    File (.csv, .tsv o .txt di Keyword Planner, massimo {LIMITE_BYTE / 1024} KB e {LIMITE_RIGHE.toLocaleString("it-IT")} righe)
                    <input type="file" name="file" accept=".csv,.tsv,.txt,text/csv,text/plain" required />
                  </label>
                  <label>
                    Gruppo di ricerca (come impostato in Keyword Planner)
                    <input name="gruppo" maxLength={120} placeholder="es. Keyword commerciali generali" />
                  </label>
                </FormAzione>
                <ul className="cn-seo-elenco">
                  <li>Codifiche: UTF-16 (esportazione standard), UTF-8; separatori tabulazione, punto e virgola, virgola.</li>
                  <li>Un file già importato (stesso SHA-256) non si duplica. Il file originale resta conservato, privato, nell&apos;archivio.</li>
                  <li>Le celle che inizierebbero una formula restano testo e si neutralizzano nelle esportazioni.</li>
                </ul>
              </div>
            </Pannello>
            <Pannello titolo={`3–4. In attesa di decisione · ${inAttesa.length}`}>
              <div className="cn-pannello-corpo">
                {inAttesa.length === 0 ? (
                  <p className="cn-vuoto">Nessun file in attesa.</p>
                ) : (
                  <table className="cn-tab">
                    <tbody>
                      {inAttesa.map((v) => (
                        <tr key={v.id}>
                          <td>
                            <span className="mono">{v.id}</span> · {v.nomeFile}
                            <br />
                            <small>
                              {v.gruppoRicerca} · {intero(v.righeDati)} righe · {v.codifica} · caricato il {v.caricataIl.slice(0, 10)} da {v.caricataDa}
                            </small>
                          </td>
                          <td>
                            <FormAzione azione={decidiImportazione} etichetta="Approva">
                              <input type="hidden" name="id" value={v.id} />
                              <input type="hidden" name="decisione" value="approvata" />
                              <input name="conferma" placeholder="scrivi APPROVO" maxLength={10} autoComplete="off" />
                            </FormAzione>
                            <FormAzione azione={decidiImportazione} etichetta="Scarta" secondario>
                              <input type="hidden" name="id" value={v.id} />
                              <input type="hidden" name="decisione" value="scartata" />
                            </FormAzione>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="cn-seo-fonte">
                  Fonti approvate: {approvate.length} ({nuoveApprovate.length} non ancora nel Master attivo). L&apos;approvazione NON cambia il Master: serve la rigenerazione.
                </p>
              </div>
            </Pannello>
          </div>

          <div style={{ marginTop: 14 }}>
            <Pannello titolo="5. Rigenera il Master (versione candidata)">
              <div className="cn-pannello-corpo">
                <p className="cn-seo-fonte">
                  Elabora TUTTE le {approvate.length} fonti approvate con la lista strategica del motore (sempre inclusa) e crea una versione CANDIDATA con il confronto rispetto alla versione attiva{attiva ? ` (${attiva.id}, ${intero(attiva.conteggi.voci)} voci)` : ""}. Nulla cambia finché non la attivi.
                </p>
                <FormAzione azione={rigeneraMaster} etichetta="Rigenera" />
              </div>
            </Pannello>
          </div>

          {candidate.map((v) => {
            const c = v.confronto;
            const n = c ? numeriConfronto(c) : null;
            return (
              <div key={v.id} style={{ marginTop: 14 }}>
                <Pannello titolo={`6. Confronto · versione candidata ${v.id} rispetto all'attiva ${attiva?.id ?? "—"}`}>
                  <div className="cn-pannello-corpo">
                    <table className="cn-tab">
                      <thead>
                        <tr>
                          <th />
                          <th className="num">Attiva {attiva?.id ?? ""}</th>
                          <th className="num">Candidata {v.id}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(
                          [
                            ["Esportazioni", "fonti"],
                            ["Righe originali", "righeOriginali"],
                            ["Keyword distinte", "keywordDistinte"],
                            ["Gruppi", "gruppi"],
                            ["Voci del Master", "voci"],
                            ["Varianti con domanda propria", "variantiConDomandaPropria"],
                            ["Solo dalla lista strategica", "soloListaStrategica"],
                            ["Senza volume", "volumeNonDisponibile"],
                          ] as const
                        ).map(([et, k]) => (
                          <tr key={k}>
                            <td>{et}</td>
                            <td className="num">{attiva ? intero(attiva.conteggi[k]) : "—"}</td>
                            <td className="num">{intero(v.conteggi[k])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {n && c && (
                      <>
                        <div className="cn-tessere" style={{ marginTop: 10 }}>
                          {(
                            [
                              ["Nuove keyword", n.aggiunte],
                              ["Rimosse", n.rimosse],
                              ["Volumi aggiornati", n.volumi],
                              ["Priorità cambiate", n.priorita],
                              ["Varianti cambiate", n.varianti],
                              ["Conflitti di pagina", n.conflitti],
                            ] as const
                          ).map(([et, x]) => (
                            <Tessera key={et} etichetta={et} valore={intero(x)} />
                          ))}
                        </div>
                        {c.strategicheRimosse.length > 0 && <p className="cn-seo-problemi">ATTENZIONE: {c.strategicheRimosse.length} voci STRATEGICHE sparirebbero ({c.strategicheRimosse.slice(0, 10).join(", ")}…). Per attivare serve anche «RIMUOVI STRATEGICHE».</p>}
                        {c.anomalie.map((x) => (
                          <p key={x} className="cn-seo-problemi">
                            {x}
                          </p>
                        ))}
                        <details>
                          <summary>Dettaglio delle differenze (al massimo 200 per tipo)</summary>
                          <ul className="cn-seo-elenco">
                            {c.aggiunte.slice(0, 50).map((k) => (
                              <li key={`a${k}`}>+ {k}</li>
                            ))}
                            {c.rimosse.slice(0, 50).map((k) => (
                              <li key={`r${k}`}>− {k}</li>
                            ))}
                            {c.volumi.slice(0, 50).map((x) => (
                              <li key={`v${x.keyword}`}>
                                {x.keyword}: volume {x.prima} → {x.dopo}
                              </li>
                            ))}
                            {c.priorita.slice(0, 50).map((x) => (
                              <li key={`p${x.keyword}`}>
                                {x.keyword}: priorità {x.prima} → {x.dopo}
                              </li>
                            ))}
                            {c.conflitti.slice(0, 50).map((x) => (
                              <li key={`c${x.keyword}`}>
                                {x.keyword}: pagina {x.prima ?? "nessuna"} → {x.dopo ?? "nessuna"}
                              </li>
                            ))}
                          </ul>
                        </details>
                      </>
                    )}
                    <div className="cn-seo-griglia" style={{ marginTop: 10 }}>
                      <FormAzione azione={attivaVersioneMaster} etichetta={`7. Attiva la versione ${v.id}`}>
                        <input type="hidden" name="id" value={v.id} />
                        <input name="conferma" placeholder="scrivi ATTIVA" autoComplete="off" />
                        {(c?.strategicheRimosse.length ?? 0) > 0 && <input name="conferma_strategiche" placeholder="scrivi RIMUOVI STRATEGICHE" autoComplete="off" />}
                      </FormAzione>
                      <FormAzione azione={scartaVersioneMaster} etichetta="Scarta questa versione" secondario>
                        <input type="hidden" name="id" value={v.id} />
                      </FormAzione>
                    </div>
                  </div>
                </Pannello>
              </div>
            );
          })}

          <div style={{ marginTop: 14 }}>
            <Pannello titolo={`Versioni del Master · ${versioni.length}`}>
              <div className="cn-pannello-corpo">
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>Versione</th>
                      <th>Stato</th>
                      <th>Generata</th>
                      <th className="num">Voci</th>
                      <th className="num">Fonti</th>
                      <th>Lista strategica</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {versioni.map((v) => (
                      <tr key={v.id}>
                        <td>{v.id}</td>
                        <td>
                          <Badge tono={v.stato === "attiva" ? "ok" : v.stato === "candidata" ? "avviso" : "neutro"}>{v.stato}</Badge>
                        </td>
                        <td className="nowrap">
                          {v.generataIl.slice(0, 16).replace("T", " ")} · {v.generataDa}
                        </td>
                        <td className="num">{intero(v.conteggi.voci)}</td>
                        <td className="num">{v.fonti.length}</td>
                        <td className="mono">{v.improntaStrategiche ? `${v.improntaStrategiche.slice(0, 10)}…` : "—"}</td>
                        <td>
                          {v.stato === "superata" && (
                            <FormAzione azione={attivaVersioneMaster} etichetta="Rollback: riattiva" secondario>
                              <input type="hidden" name="id" value={v.id} />
                              <input name="conferma" placeholder="scrivi ATTIVA" autoComplete="off" />
                            </FormAzione>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Pannello>
          </div>
        </>
      )}
    </>
  );
}
