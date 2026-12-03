import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { CONFIG_GEO_API_PREDEFINITA, MOTORI_GEO, motiviBloccoGeoApi, riepilogoDomanda, type ConfigGeoApi } from "@/lib/seo-console/geo";
import { ADATTATORE_API_GEN_AI, FONTI_GEO, quotaSuWeb } from "@/lib/seo-console/gsc-ai";
import { leggiConfigurazione, leggiGeo, leggiGscAi } from "@/lib/seo-console/intelligence-db";
import { aggiungiDomandeIniziali, importaGenAi, registraOsservazioneManuale, salvaDomandaGeo } from "../../../azioni/seo-geo-intelligence";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · GEO Intelligence" };
const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const ora = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Rome" }).slice(0, 16).replace(" ", "T");
const intero = (n: number | null | undefined) => (n === null || n === undefined ? "non disponibile" : n.toLocaleString("it-IT"));

// GEO Intelligence (FASE 09 M3): quattro fonti tenute SEPARATE (dati ufficiali Google, API dei modelli, osservazioni manuali, non
// disponibile). I dati AI di Search Console sono un sottoinsieme del Rendimento «Web»: mai sommati. Nessun punteggio GEO universale.
export default async function PaginaGeo() {
  await richiediAdminPagina();
  const [geo, ai, cfgApi] = await Promise.all([leggiGeo(), leggiGscAi(), leggiConfigurazione<ConfigGeoApi>("geo_api", CONFIG_GEO_API_PREDEFINITA)]);
  const testata = <TestataSeoGeo attiva="geo" titolo="GEO Intelligence" sottotitolo="Se e come OMNIA AI compare nelle risposte dei motori e degli assistenti AI. Quattro fonti tenute separate, nessun punteggio inventato." />;
  if (!geo.disponibile)
    return (
      <>
        {testata}
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle della FASE 09 non sono presenti in questo database (proposta 0149 non applicata).</p>
        </div>
      </>
    );
  const attuali = ai.importazioni.filter((i) => !i.sostituita_da);
  const ultima = attuali[0];
  const manuali = geo.osservazioni.filter((o) => o.canale === "app_manuale");
  const api = geo.osservazioni.filter((o) => o.canale === "api_modello");
  const bloccoApi = motiviBloccoGeoApi(cfgApi.valore);
  const q = ultima ? quotaSuWeb(ultima.totali.impressioni, ultima.totali.webImpressioni ?? null) : null;
  return (
    <>
      {testata}
      <div className="cn-tessere">
        <Tessera etichetta={FONTI_GEO.google_ufficiale} valore={ultima ? intero(ultima.totali.impressioni) : "—"} dettaglio={ultima ? `impressioni in funzionalità AI · ${ultima.periodo_da} → ${ultima.periodo_a} · ${ultima.ambito}` : "nessuna esportazione importata"} />
        <Tessera etichetta={FONTI_GEO.app_manuale} valore={manuali.length} dettaglio={`${manuali.filter((o) => o.cita_omnia).length} citano OMNIA AI`} />
        <Tessera etichetta={FONTI_GEO.api_modello} valore={api.length} dettaglio={bloccoApi.length ? "spente: nessun budget autorizzato" : "attive"} tono={bloccoApi.length ? "avviso" : "neutro"} />
        <Tessera etichetta="Domande osservate" valore={geo.domande.filter((d) => d.attiva).length} dettaglio={`${geo.domande.length} nel dataset`} />
      </div>
      <Pannello titolo="Google · Funzionalità di AI generativa (Search Console)">
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">
            AI Overviews e AI Mode. Metriche: impressioni, clic e CTR (clic e CTR da dicembre 2026). Nessuna query o prompt e nessuna posizione media documentata. Questi dati sono <b>già inclusi</b> nel Rendimento «Web»: qui compaiono solo come «di cui», mai sommati.
          </p>
          <p>
            <Badge tono="avviso">API non documentata</Badge> {ADATTATORE_API_GEN_AI.motivo} Adattatore pronto ma spento (verificato il {ADATTATORE_API_GEN_AI.verificatoIl}). Si importano solo le esportazioni ufficiali scaricate dall&apos;interfaccia.
          </p>
          {ultima && q && (
            <p>
              Ultima esportazione: <b>{intero(ultima.totali.impressioni)}</b> impressioni, <b>{intero(ultima.totali.clic)}</b> clic · {ultima.ambito} · {ultima.periodo_da} → {ultima.periodo_a}
              {q.quota !== null ? ` · ${(q.quota * 100).toFixed(1)}% delle impressioni Web dello stesso periodo` : ` · quota sul Web: ${q.nota}`}.
            </p>
          )}
          <div className="cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Periodo</th>
                  <th>Ambito · proprietà</th>
                  <th>Impressioni</th>
                  <th>Clic</th>
                  <th>Versione</th>
                  <th>Acquisita</th>
                  <th>Impronta</th>
                </tr>
              </thead>
              <tbody>
                {ai.importazioni.length === 0 && (
                  <tr>
                    <td colSpan={7}>Nessuna esportazione importata. Per la landing /software-gare-appalto il titolare ha osservato in GSC 0 clic e 0 impressioni negli ultimi 7 giorni (dato della sola pagina, da non estendere al dominio).</td>
                  </tr>
                )}
                {ai.importazioni.map((i) => (
                  <tr key={i.id}>
                    <td>
                      {i.periodo_da} → {i.periodo_a}
                    </td>
                    <td>
                      {i.ambito}
                      <div className="cn-seo-fonte">{i.proprieta}</div>
                    </td>
                    <td>{intero(i.totali.impressioni)}</td>
                    <td>{intero(i.totali.clic)}</td>
                    <td>
                      v{i.versione} {i.sostituita_da ? <Badge>sostituita</Badge> : <Badge tono="ok">in uso</Badge>}
                    </td>
                    <td>
                      {quando(i.acquisita_il)}
                      <div className="cn-seo-fonte">
                        {i.acquisita_da} · {i.provenienza}
                      </div>
                    </td>
                    <td className="mono">{i.impronta.slice(0, 12)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ai.righeAttuali.length > 0 && (
            <details>
              <summary>Pagine, paesi e dispositivi delle esportazioni in uso ({ai.righeAttuali.length})</summary>
              <table className="cn-tab">
                <tbody>
                  {ai.righeAttuali.slice(0, 60).map((r) => (
                    <tr key={`${r.importazione_id}-${r.dimensione}-${r.chiave}`}>
                      <td>{r.dimensione}</td>
                      <td className="mono">{r.chiave}</td>
                      <td>{intero(r.impressioni)} impr.</td>
                      <td>{intero(r.clic)} clic</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
          <FormAzione azione={importaGenAi} etichetta="Importa l'esportazione" multipart>
            <label>
              Zip dell&apos;esportazione o i suoi CSV
              <input type="file" name="file" multiple accept=".zip,.csv" required />
            </label>
            <label>
              Proprietà
              <input name="proprieta" defaultValue="sc-domain:omnia-ai.it" maxLength={200} />
            </label>
            <label>
              Periodo dal
              <input type="date" name="da" required />
            </label>
            <label>
              al
              <input type="date" name="a" required />
            </label>
            <label>
              Ambito (filtri applicati nel report)
              <input name="ambito" placeholder="intera proprietà, oppure es. pagina: /software-gare-appalto" maxLength={300} />
            </label>
            <label>
              Impressioni Web dello stesso periodo e ambito (facoltativo, per il controllo di coerenza)
              <input name="web_impressioni" inputMode="numeric" maxLength={12} />
            </label>
          </FormAzione>
          <p className="cn-seo-fonte">Stesso file → rifiutato (impronta SHA-256). Stesso periodo, ambito e proprietà → nuova versione; la precedente resta nello storico. Tabelle non riconosciute → nulla importato.</p>
        </div>
      </Pannello>
      <Pannello titolo="Domande osservate">
        <div className="cn-pannello-corpo cn-scorri">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Pr.</th>
                <th>Domanda</th>
                <th>Cluster</th>
                <th>Motori osservati</th>
                <th>Citano OMNIA AI</th>
                <th>Ultime osservazioni</th>
              </tr>
            </thead>
            <tbody>
              {geo.domande.length === 0 && (
                <tr>
                  <td colSpan={6}>Nessuna domanda nel dataset.</td>
                </tr>
              )}
              {geo.domande.map((d) => {
                const r = riepilogoDomanda(geo.osservazioni.filter((o) => o.domanda_id === d.id));
                return (
                  <tr key={d.id}>
                    <td>{d.priorita}</td>
                    <td>
                      {d.domanda}
                      {!d.attiva && <Badge>sospesa</Badge>}
                    </td>
                    <td>{d.cluster ?? "—"}</td>
                    <td>{r.motoriOsservati || <span className="cn-seo-fonte">non osservata</span>}</td>
                    <td>{r.motoriOsservati ? `${r.motoriCheCitano} su ${r.motoriOsservati}` : "—"}</td>
                    <td className="cn-seo-fonte">{r.ultima.map((o) => `${o.motore} ${o.cita_omnia ? "✓" : "✗"} (${o.osservata_il.slice(0, 10)}, ${o.canale === "app_manuale" ? "manuale" : "API"})`).join(" · ") || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <FormAzione azione={aggiungiDomandeIniziali} etichetta="Aggiungi le 12 domande iniziali" secondario />
        </div>
      </Pannello>
      <div className="cn-seo-griglia">
        <Pannello titolo="Registra un'osservazione manuale">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Fai la domanda nell&apos;applicazione pubblica, poi incolla qui la risposta COMPLETA e le fonti citate. Le citazioni di OMNIA AI e dei concorrenti le calcola il server dal testo e dagli URL.</p>
            <FormAzione azione={registraOsservazioneManuale} etichetta="Registra">
              <label>
                Domanda
                <select name="domanda_id" required defaultValue="">
                  <option value="" disabled>
                    scegli…
                  </option>
                  {geo.domande
                    .filter((d) => d.attiva)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.domanda.slice(0, 90)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Motore
                <select name="motore" defaultValue="Google AI Mode">
                  {MOTORI_GEO.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Modello o versione, se visibile
                <input name="modello" maxLength={80} />
              </label>
              <label>
                Data e ora dell&apos;osservazione
                <input type="datetime-local" name="osservata_il" required defaultValue={ora()} max={ora()} />
              </label>
              <label>
                Testo della risposta
                <textarea name="testo" rows={6} required maxLength={20000} />
              </label>
              <label>
                URL citati nella risposta (uno per riga)
                <textarea name="url" rows={3} maxLength={6000} />
              </label>
              <label>
                Contesto (account, lingua, posizione, sessione nuova…)
                <input name="contesto" maxLength={300} />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Aggiungi una domanda">
          <div className="cn-pannello-corpo">
            <FormAzione azione={salvaDomandaGeo} etichetta="Salva la domanda">
              <label>
                Domanda (formulata come la farebbe chi prepara una gara)
                <input name="domanda" required maxLength={300} />
              </label>
              <label>
                Cluster
                <input name="cluster" maxLength={80} />
              </label>
              <label>
                Priorità
                <select name="priorita" defaultValue="P2">
                  <option>P1</option>
                  <option>P2</option>
                  <option>P3</option>
                </select>
              </label>
              <label>
                <input type="checkbox" name="sospendi" /> sospesa (non più da osservare)
              </label>
            </FormAzione>
            <p className="cn-seo-fonte">
              Osservazioni via API dei modelli: {bloccoApi.length ? `spente (${bloccoApi.join("; ")}).` : "attive."} Le risposte dei modelli variano per sessione, lingua e posizione: ogni osservazione vale per la data e il contesto in cui è stata fatta.
            </p>
          </div>
        </Pannello>
      </div>
      {geo.osservazioni.length > 0 && (
        <Pannello titolo="Ultime osservazioni">
          <div className="cn-pannello-corpo">
            {geo.osservazioni.slice(0, 30).map((o) => (
              <details key={o.id}>
                <summary>
                  {quando(o.osservata_il)} · {o.motore} · {o.canale === "app_manuale" ? "manuale" : "API"} · {o.cita_omnia ? <Badge tono="ok">cita OMNIA AI</Badge> : <Badge>non cita OMNIA AI</Badge>} · {o.domanda.slice(0, 80)}
                </summary>
                <p style={{ whiteSpace: "pre-wrap" }}>{o.testo_risposta.slice(0, 4000)}</p>
                <p className="cn-seo-fonte">
                  URL citati: {o.url_citati.join(" · ") || "nessuno"} · concorrenti citati: {o.concorrenti_citati.join(", ") || "nessuno"} · registrata da {o.registrata_da}
                  {o.contesto && ` · ${o.contesto}`}
                </p>
              </details>
            ))}
          </div>
        </Pannello>
      )}
    </>
  );
}
