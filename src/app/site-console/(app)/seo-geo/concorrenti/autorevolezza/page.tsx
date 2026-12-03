import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { FORNITORI_AUTOREVOLEZZA, riepilogo, STATI_AUTOREVOLEZZA, TIPI_AUTOREVOLEZZA } from "@/lib/seo-console/autorevolezza";
import { leggiAutorevolezza, leggiConcorrenti } from "@/lib/seo-console/intelligence-db";
import { aggiungiOsservazione, cambiaStatoAutorevolezza, importaLinkGsc } from "../../../../azioni/seo-autorevolezza";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Autorevolezza" };
const oggi = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const FONTE: Record<string, string> = { gsc_esportazione: "Search Console (esportazione)", bing: "Bing Webmaster Tools", manuale: "osservazione manuale" };

// Autorevolezza esterna (FASE 09 M2): solo osservazioni con fonte e data; nessuna metrica proprietaria (DR, DA, Trust Flow…), nessun
// acquisto di link. Le opportunità sono portali, directory, partnership e citazioni editoriali da ottenere con contenuti e relazioni reali.
export default async function PaginaAutorevolezza() {
  await richiediAdminPagina();
  const [{ disponibile, righe }, conc] = await Promise.all([leggiAutorevolezza(), leggiConcorrenti()]);
  const indietro = (
    <Link className="cn-btn" href="/seo-geo/concorrenti" prefetch={false}>
      ← Competitor Intelligence
    </Link>
  );
  if (!disponibile)
    return (
      <>
        <TestataSeoGeo attiva="concorrenti" titolo="Autorevolezza esterna" sottotitolo="Domini referenti, backlink, menzioni e opportunità con fonte." azioni={indietro} />
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle della FASE 09 non sono presenti in questo database (proposta 0149 non applicata).</p>
        </div>
      </>
    );
  const mio = riepilogo(righe, "omnia-ai.it");
  const soggetti = ["omnia-ai.it", ...conc.concorrenti.flatMap((c) => c.domini)];
  return (
    <>
      <TestataSeoGeo
        attiva="concorrenti"
        titolo="Autorevolezza esterna"
        sottotitolo="Domini referenti, backlink, menzioni, citazioni, portali, directory e partnership. Ogni riga ha una fonte e una data. Nessun punteggio di autorità inventato o preso da metriche proprietarie."
        azioni={indietro}
      />
      <div className="cn-tessere">
        <Tessera etichetta="Domini referenti osservati" valore={mio.dominiReferenti} dettaglio="omnia-ai.it, da fonti importate" />
        <Tessera etichetta="Opportunità aperte" valore={mio.opportunita} dettaglio="da ottenere con contenuti e relazioni" />
        <Tessera etichetta="Osservazioni totali" valore={righe.length} dettaglio="tutti i soggetti" />
      </div>
      {righe.length === 0 && (
        <div className="cn-seo-stato">
          <Badge tono="avviso">nessun dato</Badge>
          <p>Nessuna esportazione importata. Il rapporto «Link» di Search Console non ha un&apos;API: va esportato dall&apos;interfaccia (Link → Siti che rimandano più spesso → Esporta → CSV) e caricato qui. Finché non accade, il numero di domini referenti è «non disponibile», non zero.</p>
        </div>
      )}
      <Pannello titolo="Osservazioni">
        <div className="cn-pannello-corpo cn-scorri">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Soggetto</th>
                <th>Tipo</th>
                <th>Sorgente</th>
                <th>Fonte · data</th>
                <th>Stato</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {righe.slice(0, 300).map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.soggetto}</td>
                  <td>{TIPI_AUTOREVOLEZZA[r.tipo]}</td>
                  <td>
                    <span className="mono">{r.dominio_sorgente}</span>
                    {r.url_sorgente && (
                      <div className="cn-seo-fonte">
                        <a href={r.url_sorgente} target="_blank" rel="noopener noreferrer nofollow">
                          {r.url_sorgente.slice(0, 90)}
                        </a>
                      </div>
                    )}
                    {r.note && <div className="cn-seo-fonte">{r.note}</div>}
                  </td>
                  <td>
                    {FONTE[r.fonte] ?? r.fonte} · {r.rilevato_il}
                  </td>
                  <td>
                    <Badge tono={r.stato === "ottenuto" || r.stato === "osservato" ? "ok" : r.stato === "scartato" ? "neutro" : "avviso"}>{STATI_AUTOREVOLEZZA[r.stato]}</Badge>
                  </td>
                  <td>
                    <FormAzione azione={cambiaStatoAutorevolezza} etichetta="Aggiorna" secondario>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="revisione" value={r.revisione} />
                      <select name="stato" defaultValue={r.stato} aria-label="Nuovo stato">
                        {Object.entries(STATI_AUTOREVOLEZZA).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </FormAzione>
                  </td>
                </tr>
              ))}
              {righe.length > 300 && (
                <tr>
                  <td colSpan={6}>Mostrate le 300 più recenti su {righe.length}.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Pannello>
      <div className="cn-seo-griglia">
        <Pannello titolo="Importa dal rapporto «Link» di Search Console">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">CSV della tabella «Siti che rimandano più spesso» o «Pagine con link esterni». Intestazioni non documentate da Google: se non riconosciute, il file viene rifiutato senza importare nulla. Le righe già presenti non si duplicano.</p>
            <FormAzione azione={importaLinkGsc} etichetta="Importa" multipart>
              <label>
                File CSV
                <input type="file" name="file" accept=".csv,text/csv" required />
              </label>
              <label>
                Data dell&apos;esportazione
                <input type="date" name="data" required defaultValue={oggi()} max={oggi()} />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Aggiungi un'osservazione o un'opportunità">
          <div className="cn-pannello-corpo">
            <FormAzione azione={aggiungiOsservazione} etichetta="Registra">
              <label>
                Soggetto
                <select name="soggetto" defaultValue="omnia-ai.it">
                  {[...new Set(soggetti)].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Tipo
                <select name="tipo" defaultValue="menzione">
                  {Object.entries(TIPI_AUTOREVOLEZZA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                URL dove si vede (obbligatorio se «osservato»)
                <input name="url" maxLength={600} placeholder="https://…" />
              </label>
              <label>
                oppure solo il dominio
                <input name="dominio" maxLength={200} />
              </label>
              <label>
                Stato
                <select name="stato" defaultValue="opportunita">
                  {Object.entries(STATI_AUTOREVOLEZZA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Fonte
                <select name="fonte" defaultValue="manuale">
                  <option value="manuale">osservazione manuale</option>
                  <option value="bing">Bing Webmaster Tools</option>
                </select>
              </label>
              <label>
                Data
                <input type="date" name="data" required defaultValue={oggi()} max={oggi()} />
              </label>
              <label>
                Note
                <textarea name="note" rows={2} maxLength={500} />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Fonti e fornitori valutati">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              {FORNITORI_AUTOREVOLEZZA.map((f) => (
                <li key={f.nome}>
                  <b>{f.nome}</b> — {f.costo}; {f.come}. {f.nota}.
                </li>
              ))}
              <li>Nessun acquisto di backlink, nessuno scambio di link, nessuna rete di siti: solo menzioni e citazioni ottenute con contenuti utili e relazioni reali.</li>
            </ul>
          </div>
        </Pannello>
      </div>
    </>
  );
}
