import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { LIMITI_MASSIMI } from "@/lib/seo-console/concorrenti/esplorazione";
import { registroFornitori, statoSintetico } from "@/lib/seo-console/fornitori-registro";
import { CONFIG_CONNETTORE_PREDEFINITA, CONNETTORI, motiviBloccoConnettore, stimaOsservazione, type ConfigGeoConnettori, type IdConnettore } from "@/lib/seo-console/geo-connettori";
import { leggiConfigEsplorazione, leggiConfigMotore, leggiConfigRank, leggiConfigurazione, leggiJobReali, leggiSpesaCategorie } from "@/lib/seo-console/intelligence-db";
import { BUDGET_PROPOSTO, CATEGORIE_BUDGET, DESCRIZIONE_INTERRUTTORI, interruttoriDa, type ConfigBudget, type Interruttori } from "@/lib/seo-console/interruttori";
import { RESPONSABILITA_INFO, RESPONSABILITA_MODELLO } from "@/lib/seo-console/motore/tipi";
import { configRicercaDa, type ConfigRicerca } from "@/lib/seo-console/ricerca/fonti";
import { CONFIG_VISUAL_PREDEFINITA, PREZZI_IMMAGINI, stimaImmagine, type ConfigVisual } from "@/lib/seo-console/visual/immagini";
import { modelloPer } from "@/lib/seo-console/motore/fornitori";
import { salvaConfigEsplorazione } from "../../../azioni/seo-esplorazione";
import { salvaBudget, salvaGeoConnettori, salvaInterruttori } from "../../../azioni/seo-impostazioni";
import { salvaConfigVisual } from "../../../azioni/seo-visual";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Interruttori, budget e fornitori" };

const usd = (n: number) => `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const ETICHETTA_CATEGORIA: Record<string, string> = { strategia: "Strategia e concorrenti", contenuti: "Contenuti (pianificazione, redazione, GEO)", ricerca: "Ricerca specialistica", immagini: "Immagini AI", geo: "GEO via API", margine: "Margine comune" };

// Pannello di governo del Growth Engine (FASE 09 TER): interruttori persistenti (effetto immediato), budget mensile per categoria con la
// spesa del mese, autorizzazioni delle richieste reali (esplorazione, immagini, GEO via API), registro dei fornitori in quattro stati e
// quali leve richiedono un nuovo deploy. Nessuna chiamata esterna da questa pagina.
export default async function PaginaImpostazioni() {
  await richiediAdminPagina();
  const [interr, budget, spesa, esplorazione, visual, geo, ricerca, motore, rank, jobReali] = await Promise.all([
    leggiConfigurazione<Partial<Interruttori>>("interruttori", {}),
    leggiConfigurazione<Partial<ConfigBudget>>("budget", {}),
    leggiSpesaCategorie(),
    leggiConfigEsplorazione(),
    leggiConfigurazione<ConfigVisual & { attivo?: boolean }>("visual", { ...CONFIG_VISUAL_PREDEFINITA, attivo: false }),
    leggiConfigurazione<ConfigGeoConnettori & { attivo?: boolean; tettoMensileUsd?: number }>("geo_api", { connettori: {}, tettoPerOsservazioneUsd: 0, attivo: false, tettoMensileUsd: 0 }),
    leggiConfigurazione<Partial<ConfigRicerca>>("ricerca", {}),
    leggiConfigMotore(),
    leggiConfigRank(),
    leggiJobReali(),
  ]);
  const i = interruttoriDa(interr.valore);
  const salvato = budget.revisione !== null && typeof budget.valore.totaleUsd === "number";
  const b: ConfigBudget = salvato ? (budget.valore as ConfigBudget) : BUDGET_PROPOSTO;
  const cfgRicerca = configRicercaDa(ricerca.valore);
  const v = { ...CONFIG_VISUAL_PREDEFINITA, ...visual.valore };
  const fornitori = registroFornitori(process.env, {
    motore: { fornitore: motore.valore.fornitore, attivo: motore.valore.attivo, tettoMensileUsd: motore.valore.tettoMensileUsd },
    ricerca: { attivo: cfgRicerca.attivo, tettoPerRicercaUsd: cfgRicerca.tettoPerRicercaUsd },
    visual: { fornitore: visual.valore.attivo ? v.fornitore : "simulato", tettoPerImmagineUsd: v.tettoPerImmagineUsd },
    geo: geo.valore,
    rank: { fornitore: rank.valore.fornitore, attivo: rank.valore.attivo, tettoMensileUsd: rank.valore.tettoMensileUsd },
    jobReali,
    lettureGoogle: new Set(),
  });
  const totaleSpeso = Object.values(spesa).reduce((s, x) => s + x, 0);
  return (
    <>
      <TestataSeoGeo attiva="impostazioni" titolo="Interruttori, budget e fornitori" sottotitolo="Leve di sicurezza con effetto immediato, spesa per categoria e stato reale di ogni fornitore." />
      <div className="cn-tessere">
        <Tessera etichetta="Blocchi accesi" valore={Object.values(i).filter(Boolean).length} dettaglio="interruttori amministrativi" tono={Object.values(i).some(Boolean) ? "avviso" : undefined} />
        <Tessera etichetta="Budget del mese" valore={salvato ? usd(b.totaleUsd) : "non salvato"} dettaglio={salvato ? "applicato dal database a ogni job" : "proposta 50 USD da approvare"} tono={salvato ? undefined : "avviso"} />
        <Tessera etichetta="Speso nel mese" valore={usd(totaleSpeso)} dettaglio="stime prenotate + costi effettivi" />
        <Tessera etichetta="Fornitori collaudati" valore={`${fornitori.filter((f) => f.stato.collaudato).length}/${fornitori.length}`} dettaglio="con un job reale completato" />
      </div>
      <div className="cn-seo-griglia">
        <Pannello titolo="Interruttori amministrativi">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Salvati nel database e controllati dalle sue funzioni: valgono subito, senza deploy. Togliere un blocco richiede «RIATTIVA».</p>
            <FormAzione azione={salvaInterruttori} etichetta="Salva gli interruttori">
              <input type="hidden" name="revisione" value={interr.revisione ?? ""} />
              {(Object.keys(DESCRIZIONE_INTERRUTTORI) as (keyof Interruttori)[]).map((k) => (
                <label key={k}>
                  <input type="checkbox" name={k} defaultChecked={i[k]} /> <b>{DESCRIZIONE_INTERRUTTORI[k].etichetta}</b> — <span className="cn-seo-fonte">{DESCRIZIONE_INTERRUTTORI[k].effetto}</span>
                </label>
              ))}
              <label>
                Conferma (solo per togliere un blocco)
                <input name="conferma" autoComplete="off" placeholder="RIATTIVA" />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Budget mensile per categoria">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Massimo 50 USD. Il database prenota il costo STIMATO di ogni job sotto lucchetto (due job insieme non superano un tetto) e lo sostituisce con quello effettivo. Oltre una categoria si usa il margine comune. DataForSEO è valutato a parte, fuori da questo budget.
            </p>
            <FormAzione azione={salvaBudget} etichetta={salvato ? "Salva il budget" : "Approva la proposta di budget"}>
              <input type="hidden" name="revisione" value={budget.revisione ?? ""} />
              <label>
                Totale (USD)
                <input name="totale" defaultValue={b.totaleUsd} />
              </label>
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Categoria</th>
                    <th className="num">Tetto (USD)</th>
                    <th className="num">Speso nel mese</th>
                  </tr>
                </thead>
                <tbody>
                  {CATEGORIE_BUDGET.map((c) => (
                    <tr key={c}>
                      <td>{ETICHETTA_CATEGORIA[c]}</td>
                      <td className="num">
                        <input name={c} defaultValue={b.categorie[c]} size={5} />
                      </td>
                      <td className="num">{c === "margine" ? "—" : usd(spesa[c] ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* EDITORIAL FACTORY (report 85): dopo la migrazione 0156 il margine comune NON copre in automatico gli sforamenti di
                  categoria; si usa solo se il titolare lo autorizza qui, con la conferma scritta «MARGINE». */}
              <label>
                <input type="checkbox" name="margine_autorizzato" defaultChecked={b.margineAutorizzato === true} /> Il margine comune può coprire lo sforamento di una
                categoria (di base NO)
              </label>
              <label>
                Conferma per autorizzare il margine: scrivi «MARGINE»
                <input name="conferma_margine" autoComplete="off" />
              </label>
              <p className="cn-seo-fonte">Margine comune: {b.margineAutorizzato === true ? <Badge tono="avviso">autorizzato</Badge> : <Badge tono="ok">non autorizzato</Badge>}. Senza autorizzazione, una categoria esaurita ferma i job di quella categoria anche se il margine ha fondi.</p>
            </FormAzione>
          </div>
        </Pannello>
      </div>
      <div className="cn-seo-griglia">
        <Pannello titolo="Esplorazione dei concorrenti">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Richieste reali ai siti dei concorrenti {esplorazione.valore.attivo ? <Badge tono="ok">autorizzate</Badge> : <Badge tono="avviso">non autorizzate</Badge>}. Gratuite, ma sono richieste esterne: si autorizzano esplicitamente.</p>
            <FormAzione azione={salvaConfigEsplorazione} etichetta="Salva" secondario>
              <input type="hidden" name="revisione" value={esplorazione.revisione ?? ""} />
              {(
                [
                  ["richiestePerTurno", "Richieste per turno"],
                  ["maxSitemap", "Sitemap massime"],
                  ["maxPagine", "Pagine lette massime"],
                  ["maxUrl", "URL massimi in elenco"],
                  ["giorniCache", "Giorni di validità della cache"],
                ] as const
              ).map(([k, e]) => (
                <label key={k}>
                  {e} (max {LIMITI_MASSIMI[k]})
                  <input name={k} type="number" min={1} max={LIMITI_MASSIMI[k]} defaultValue={esplorazione.valore.limiti[k]} />
                </label>
              ))}
              <label>
                <input type="checkbox" name="attivo" defaultChecked={esplorazione.valore.attivo} /> Autorizza le richieste reali
              </label>
              <label>
                Conferma
                <input name="conferma" autoComplete="off" placeholder="ATTIVA" />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Immagini AI">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Stima per immagine 16:9 con la configurazione attuale: {usd(stimaImmagine(v, "16:9", 400))} (prezzi del modello NON verificati: da confermare sul listino prima del collaudo reale). Chiave dedicata SEO_VISUAL_OPENAI_KEY, separata dalla copertina Titanium.
            </p>
            <FormAzione azione={salvaConfigVisual} etichetta="Salva" secondario>
              <input type="hidden" name="revisione" value={visual.revisione ?? ""} />
              <label>
                Fornitore
                <select name="fornitore" defaultValue={v.fornitore}>
                  <option value="simulato">simulato (solo collaudo locale)</option>
                  <option value="openai">OpenAI</option>
                </select>
              </label>
              <label>
                Modello
                <select name="modello" defaultValue={v.modello}>
                  {Object.entries(PREZZI_IMMAGINI).map(([m, p]) => (
                    <option key={m} value={m}>
                      {m} — {p.nota}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Qualità
                <select name="qualita" defaultValue={v.qualita}>
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                </select>
              </label>
              <label>
                Tetto per immagine (USD)
                <input name="tetto" defaultValue={v.tettoPerImmagineUsd} />
              </label>
              <label>
                Immagini AI per pagina (0–6)
                <input name="max" type="number" min={0} max={6} defaultValue={v.maxImmaginiPerPagina} />
              </label>
              <label>
                Tetto per pagina (USD, tutte le versioni)
                <input name="tettoPagina" defaultValue={v.tettoPerPaginaUsd ?? 1} />
              </label>
              <label>
                <input type="checkbox" name="attivo" defaultChecked={visual.valore.attivo === true} /> Autorizza la generazione a pagamento
              </label>
              <label>
                Conferma
                <input name="conferma" autoComplete="off" placeholder="ATTIVA" />
              </label>
            </FormAzione>
          </div>
        </Pannello>
      </div>
      <Pannello titolo="Connettori GEO via API">
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">
            Un&apos;osservazione via API NON equivale a ciò che vede un utente nell&apos;app pubblica: le due serie restano separate (canale «api_modello» e «app_manuale»). Nessuna osservazione parte in questa fase; la frequenza è memorizzata per un cron che andrà autorizzato a parte.
          </p>
          <FormAzione azione={salvaGeoConnettori} etichetta="Salva i connettori" secondario>
            <input type="hidden" name="revisione" value={geo.revisione ?? ""} />
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Connettore</th>
                  <th>Attivo</th>
                  <th>Modello</th>
                  <th>Prezzi USD/M (in · out)</th>
                  <th className="num">Ripetizioni</th>
                  <th className="num">Ogni (giorni)</th>
                  <th className="num">Uscita max</th>
                  <th>Stima per domanda · blocchi</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(CONNETTORI) as IdConnettore[]).map((id) => {
                  const d = CONNETTORI[id];
                  const c = { ...CONFIG_CONNETTORE_PREDEFINITA, ...geo.valore.connettori?.[id] };
                  const blocchi = motiviBloccoConnettore(id, c, { attivo: geo.valore.attivo === true, tettoMensileUsd: geo.valore.tettoMensileUsd ?? 0 }, process.env);
                  return (
                    <tr key={id}>
                      <td>
                        <b>{d.motore}</b>
                        <div className="cn-seo-fonte">
                          {d.documentazione} · ricerca {d.ricercaPer1000Usd} USD/1.000 · letto il {d.verificatoIl}
                        </div>
                      </td>
                      <td>
                        <input type="checkbox" name={`${id}_attivo`} defaultChecked={c.attivo} />
                      </td>
                      <td>
                        {d.modelli.length ? (
                          <select name={`${id}_modello`} defaultValue={c.modello}>
                            <option value="">—</option>
                            {d.modelli.map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </select>
                        ) : (
                          <input name={`${id}_modello`} defaultValue={c.modello} size={14} placeholder="da scegliere" />
                        )}
                      </td>
                      <td>
                        {Object.keys(d.prezzi).length ? (
                          "dal listino"
                        ) : (
                          <>
                            <input name={`${id}_prezzo_in`} defaultValue={c.prezzoIngresso ?? ""} size={4} /> · <input name={`${id}_prezzo_out`} defaultValue={c.prezzoUscita ?? ""} size={4} />
                          </>
                        )}
                      </td>
                      <td className="num">
                        <input name={`${id}_ripetizioni`} type="number" min={1} max={10} defaultValue={c.ripetizioni} />
                      </td>
                      <td className="num">
                        <input name={`${id}_frequenza`} type="number" min={1} max={90} defaultValue={c.frequenzaGiorni} />
                      </td>
                      <td className="num">
                        <input name={`${id}_uscita`} type="number" min={200} max={4000} defaultValue={c.maxUscita} />
                      </td>
                      <td className="cn-seo-fonte">
                        {usd(stimaOsservazione(id, c, 200))} · {blocchi.join("; ") || "nessun blocco (non parte comunque in questa fase)"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <label>
              Tetto mensile GEO (USD)
              <input name="tetto_mese" defaultValue={geo.valore.tettoMensileUsd ?? 0} />
            </label>
            <label>
              Tetto per osservazione (USD)
              <input name="tetto_oss" defaultValue={geo.valore.tettoPerOsservazioneUsd ?? 0} />
            </label>
            <label>
              <input type="checkbox" name="attivo" defaultChecked={geo.valore.attivo === true} /> Autorizza le osservazioni via API
            </label>
            <label>
              Conferma
              <input name="conferma" autoComplete="off" placeholder="ATTIVA" />
            </label>
          </FormAzione>
        </div>
      </Pannello>
      <Pannello titolo="Fornitori: implementato, configurabile, configurato, realmente collaudato">
        <div className="cn-pannello-corpo">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Fornitore</th>
                <th>Responsabilità</th>
                <th>Stato</th>
                <th>Manca</th>
                <th>Variabili (nomi)</th>
              </tr>
            </thead>
            <tbody>
              {fornitori.map((f) => (
                <tr key={f.id}>
                  <td>
                    <b>{f.nome}</b>
                    <div className="cn-seo-fonte">{f.nota}</div>
                  </td>
                  <td>{f.responsabilita}</td>
                  <td>
                    <Badge tono={f.stato.collaudato ? "ok" : f.stato.configurato ? "accento" : "neutro"}>{statoSintetico(f.stato)}</Badge>
                  </td>
                  <td className="cn-seo-fonte">{f.stato.motivi.join("; ") || "—"}</td>
                  <td className="mono">{f.variabili.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h4>Modelli per responsabilità</h4>
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Responsabilità</th>
                <th>Modo</th>
                <th>Modello in uso</th>
                <th>Dove</th>
              </tr>
            </thead>
            <tbody>
              {RESPONSABILITA_MODELLO.map(([r, nome]) => (
                <tr key={r}>
                  <td>{nome}</td>
                  <td>{RESPONSABILITA_INFO[r].modo === "deterministico" ? "deterministico (codice)" : RESPONSABILITA_INFO[r].modo === "modello_facoltativo" ? "deterministico, modello facoltativo" : "modello"}</td>
                  <td className="mono">{r === "ricerca" ? cfgRicerca.modello : RESPONSABILITA_INFO[r].modo === "deterministico" ? "—" : modelloPer(motore.valore, r)}</td>
                  <td className="cn-seo-fonte">{RESPONSABILITA_INFO[r].dove}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Pannello>
      <Pannello titolo="Quali leve richiedono un nuovo deploy">
        <div className="cn-pannello-corpo">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Leva</th>
                <th>Dove</th>
                <th>Effetto</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Interruttori di questa pagina", "database (seo_configurazione)", "immediato, nessun deploy"],
                ["Configurazioni motore, ricerca, visual, esplorazione, GEO, budget", "database", "immediato, nessun deploy"],
                ["SEO_CMS_PUBBLICO (accensione del CMS pubblico)", "variabile Vercel", "nuovo deploy necessario; resta un blocco IN PIÙ rispetto all'interruttore"],
                ["SEO_MOTORE_ANTHROPIC_KEY, SEO_VISUAL_OPENAI_KEY, SEO_GEO_*_KEY", "variabili Vercel (solo Production)", "nuovo deploy necessario"],
                ["SEO_MOTORE_SIMULATO, SEO_ESPLORAZIONE_SIMULATA", "solo locale", "mai su Vercel: il codice li ignora con VERCEL o NODE_ENV=production"],
                ["Google (WIF, service account, proprietà)", "variabili Vercel + Google Cloud", "solo produzione; nessuna modifica in questa fase"],
              ].map(([a, b2, c]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td>{b2}</td>
                  <td>{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Pannello>
    </>
  );
}
