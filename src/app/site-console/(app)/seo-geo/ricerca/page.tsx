import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { leggiConfigurazione, leggiRicerche, type FattoRicercaDb } from "@/lib/seo-console/intelligence-db";
import { PREZZI } from "@/lib/seo-console/motore/fornitori";
import { stimaRicerca } from "@/lib/seo-console/ricerca/agente";
import { configRicercaDa, MAX_ASSOLUTO, type ConfigRicerca } from "@/lib/seo-console/ricerca/fonti";
import { avviaRicerca, proponiTemaMagazine, rivediFatto, salvaConfigRicerca, verificaRicerca } from "../../../azioni/seo-ricerca";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Ricerca specialistica" };
export const maxDuration = 800;

const quando = (s: string | null) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");
const TONO: Record<FattoRicercaDb["verifica"], "ok" | "avviso" | "errore" | "neutro"> = { verificato: "ok", da_verificare: "neutro", non_corrispondente: "errore", non_raggiungibile: "avviso", fonte_non_ammessa: "errore" };

// Specialist Research Agent (FASE 09 TER): fonti ufficiali amministrabili, ricerca su richiesta (A) o proposte per il Magazine (B), verifica
// deterministica dei fatti e revisione umana. Nessun monitoraggio programmato.
export default async function PaginaRicerca() {
  await richiediAdminPagina();
  const [conf, dati] = await Promise.all([leggiConfigurazione<Partial<ConfigRicerca>>("ricerca", {}), leggiRicerche()]);
  const cfg = configRicercaDa(conf.valore);
  const stima = stimaRicerca(cfg, 3000);
  const fattiDi = (id: string) => dati.fatti.filter((f) => f.ricerca_id === id);
  return (
    <>
      <TestataSeoGeo attiva="ricerca" titolo="Ricerca specialistica" sottotitolo="Fonti istituzionali, verifica sostanziale dei fatti, revisione umana obbligatoria. «Una fonte citata non costituisce da sola una verifica»." />
      {!dati.disponibile && (
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Tabelle della FASE 09 TER assenti in questo database (proposta 0149 non applicata).</p>
        </div>
      )}
      <div className="cn-tessere">
        <Tessera etichetta="Ricerche reali" valore={cfg.attivo ? "autorizzate" : "non autorizzate"} dettaglio="ricerca web a pagamento e lettura delle fonti" tono={cfg.attivo ? "ok" : "avviso"} />
        <Tessera etichetta="Fonti ammesse" valore={cfg.fonti.length} dettaglio="unici domini consultabili" />
        <Tessera etichetta="Stima massima" valore={`${stima.toFixed(4)} USD`} dettaglio={`tetto ${cfg.tettoPerRicercaUsd} USD per ricerca · ${cfg.modello}`} tono={stima > cfg.tettoPerRicercaUsd ? "avviso" : undefined} />
        <Tessera etichetta="Fatti approvati" valore={dati.fatti.filter((f) => f.revisione === "approvato").length} dettaglio="i soli usati dagli agenti" />
      </div>
      <div className="cn-seo-griglia">
        <Pannello titolo="Nuova ricerca">
          <div className="cn-pannello-corpo">
            <FormAzione azione={avviaRicerca} etichetta="Avvia la ricerca">
              <label>
                Modalità
                <select name="modalita" defaultValue="contenuto">
                  <option value="contenuto">A · per un contenuto (fatti con citazione)</option>
                  <option value="notizie">B · temi per il Magazine (proposte dalle fonti)</option>
                </select>
              </label>
              <label>
                Domanda o tema
                <textarea name="domanda" rows={3} maxLength={600} required placeholder="Es. termini minimi di ricezione delle offerte nelle procedure aperte" />
              </label>
              <p className="cn-seo-fonte">
                Al massimo {cfg.maxRicerche} ricerche web e {cfg.maxLetture} pagine, lette dal nostro server senza costi AI. La stima è l&apos;importo prenotato: una nuova richiesta parte solo se il suo massimo previsto ci sta. Il costo effettivo viene registrato.
              </p>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Fonti e limiti">
          <div className="cn-pannello-corpo">
            <FormAzione azione={salvaConfigRicerca} etichetta="Salva" secondario>
              <input type="hidden" name="revisione" value={conf.revisione ?? ""} />
              <label>
                Fonti (una per riga: dominio | nome | priorità 1-3 | ambito)
                <textarea name="fonti" rows={8} defaultValue={cfg.fonti.map((f) => `${f.dominio} | ${f.nome} | ${f.priorita} | ${f.ambito}`).join("\n")} />
              </label>
              <label>
                Modello
                <select name="modello" defaultValue={cfg.modello}>
                  {Object.entries(PREZZI).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.etichetta}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ricerche per ricerca (1–{MAX_ASSOLUTO.ricerche})
                <input name="maxRicerche" type="number" min={1} max={MAX_ASSOLUTO.ricerche} defaultValue={cfg.maxRicerche} />
              </label>
              <label>
                Letture per ricerca (0–{MAX_ASSOLUTO.letture})
                <input name="maxLetture" type="number" min={0} max={MAX_ASSOLUTO.letture} defaultValue={cfg.maxLetture} />
              </label>
              <label>
                Token massimi per pagina letta
                <input name="maxTokenPagina" type="number" min={2000} max={MAX_ASSOLUTO.tokenPagina} defaultValue={cfg.maxTokenPagina} />
              </label>
              <label>
                Tetto per ricerca (USD)
                <input name="tetto" defaultValue={cfg.tettoPerRicercaUsd} />
              </label>
              <label>
                <input type="checkbox" name="attivo" defaultChecked={cfg.attivo} /> Autorizza ricerche a pagamento e letture reali
              </label>
              <label>
                Conferma (scrivi «ATTIVA» per autorizzare)
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
          </div>
        </Pannello>
      </div>
      <Pannello titolo="Ricerche">
        <div className="cn-pannello-corpo">
          {dati.ricerche.length === 0 && <p>Nessuna ricerca.</p>}
          {dati.ricerche.map((r) => {
            const fatti = fattiDi(r.id);
            return (
              <details key={r.id} open={fatti.some((f) => f.revisione === "da_rivedere")}>
                <summary>
                  {r.simulata && <Badge tono="avviso">SIMULATA</Badge>} <b>{r.modalita === "notizie" ? "B" : "A"}</b> · {r.domanda} · {quando(r.creata_il)} · {fatti.length} fatti · {r.ricerche_web} ricerche · {r.letture_web} letture · {Number(r.costo_usd).toFixed(4)} USD
                </summary>
                {fatti.some((f) => f.verifica === "da_verificare") && (
                  <FormAzione azione={verificaRicerca} etichetta="Verifica i fatti sulle fonti" secondario>
                    <input type="hidden" name="ricerca" value={r.id} />
                  </FormAzione>
                )}
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>Fatto</th>
                      <th>Citazione e fonte</th>
                      <th>Verifica</th>
                      <th>Revisione</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fatti.map((f) => (
                      <tr key={f.id}>
                        <td>{f.testo}</td>
                        <td className="cn-seo-fonte">
                          «{f.citazione}»
                          <br />
                          <a href={f.url} target="_blank" rel="noopener noreferrer nofollow">
                            {f.url}
                          </a>
                        </td>
                        <td>
                          <Badge tono={TONO[f.verifica]}>{f.verifica.replace(/_/g, " ")}</Badge>
                          {f.dettaglio_verifica && <div className="cn-seo-fonte">{f.dettaglio_verifica}</div>}
                        </td>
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
                            <>
                              {f.revisione} · {f.rivisto_da}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {r.proposte.length > 0 && (
                  <>
                    <h4>Temi proposti per il Magazine</h4>
                    <ul className="cn-seo-elenco">
                      {r.proposte.map((p, i) => (
                        <li key={i}>
                          <b>{p.tema}</b> — {p.perche} <span className="cn-seo-fonte">{p.fonti.join(" · ")}</span>
                          <FormAzione azione={proponiTemaMagazine} etichetta="Proponi al Growth Engine" secondario>
                            <input type="hidden" name="ricerca" value={r.id} />
                            <input type="hidden" name="indice" value={i} />
                          </FormAzione>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </details>
            );
          })}
        </div>
      </Pannello>
    </>
  );
}
