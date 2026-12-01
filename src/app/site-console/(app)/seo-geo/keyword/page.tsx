import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { cartellaArchivio, filtriDaParametri, interroga, leggiMaster, volumeTesto } from "@/lib/seo-console/keyword";
import { REGISTRO } from "@/lib/seo/registro";
import { CLUSTER } from "@/lib/seo/keyword-intelligence/piano-contenuti";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { intero, NonConfigurata, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Keyword" };

// Keyword Master: filtri, ordinamento e paginazione SUL SERVER (al browser arriva una pagina, mai l'intero Master).
// Concorrenza Google Ads ≠ difficoltà SEO; offerta stimata ≠ CPC effettivo; volumi delle varianti mai sommati.
export default async function PaginaKeyword({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const cartella = cartellaArchivio(process.env);
  const master = cartella ? leggiMaster(cartella) : null;
  if (!master) {
    return (
      <>
        <TestataSeoGeo attiva="keyword" titolo="Keyword Intelligence" sottotitolo="Keyword Master, opportunità e importazione delle esportazioni di Keyword Planner." />
        <NonConfigurata titolo="Archivio delle keyword" mancanti={["SEO_KEYWORD_ARCHIVIO"]}>
          <p className="cn-seo-fonte">L&apos;archivio vive fuori dal sito. In locale: percorso della cartella SEO_GEO_GROWTH_ENGINE/keyword-intelligence. In produzione: tabelle seo_keyword_* (SQL proposto, non applicato).</p>
        </NonConfigurata>
      </>
    );
  }
  const f = filtriDaParametri(p);
  const r = interroga(master.keyword, f);
  const s = master.statistiche as Record<string, number>;
  const varianti = master.keyword.flatMap((k) => k.varianti);
  const statoPagina = (url: string | null) => (url ? (REGISTRO.find((x) => x.url === url)?.stato ?? "pianificata") : null);
  const senzaPagina = master.keyword.filter((k) => !k.paginaAssociata && k.priorita !== "P4");
  const perPagina = new Map<string, number>();
  for (const k of master.keyword) if (k.paginaAssociata) perPagina.set(k.paginaAssociata, (perPagina.get(k.paginaAssociata) ?? 0) + 1);
  const daPotenziare = [...perPagina].filter(([u, n]) => n >= 15 && REGISTRO.find((x) => x.url === u)?.stato === "pubblicata").sort((a, b) => b[1] - a[1]).slice(0, 8);
  const qs = (extra: Record<string, string | number>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: f.q, priorita: f.priorita, cluster: f.cluster, intento: f.intento, stato: f.stato, validazione: f.validazione, ordina: f.ordina, verso: f.verso, per: f.perPagina, ...extra })) if (v !== undefined && v !== "") u.set(k, String(v));
    return `?${u.toString()}`;
  };

  return (
    <>
      <TestataSeoGeo
        attiva="keyword"
        titolo="Keyword Intelligence"
        sottotitolo={`Master generato dal motore (${master.generatoDa}) · ${master.fonti.length} esportazioni di Keyword Planner con provenienza e checksum.`}
        azioni={
          <div style={{ display: "flex", gap: 8 }}>
            <a className="cn-btn" href={`/seo-geo/keyword/esporta${qs({})}`}>
              Esporta CSV
            </a>
            <Link className="cn-btn primario" href="/seo-geo/keyword/importa" prefetch={false}>
              Importa esportazione
            </Link>
          </div>
        }
      />
      <div className="cn-tessere">
        <Tessera etichetta="Righe originali" valore={intero(s.righeTotali)} dettaglio={`${master.fonti.length} CSV, tutte tracciate`} />
        <Tessera etichetta="Keyword distinte" valore={intero(s.keywordOriginaliDistinte)} dettaglio={`${intero(s.duplicatiIdentici)} duplicati identici`} />
        <Tessera etichetta="Gruppi" valore={intero(s.gruppi)} dettaglio="varianti accorpate, volumi MAI sommati" />
        <Tessera etichetta="Voci del Master" valore={intero(master.keyword.length)} dettaglio={`${intero(s.soloListaStrategica)} solo dalla lista strategica`} />
        <Tessera etichetta="Varianti con domanda propria" valore={intero(varianti.filter((v) => v.domandaDistinta).length)} dettaglio={`su ${intero(varianti.length)} varianti`} />
        <Tessera etichetta="Senza volume" valore={intero(s.volumeNonDisponibile)} dettaglio="«non disponibile», mai 0" tono="avviso" />
      </div>

      <div className="cn-seo-griglia">
        <Pannello titolo="Opportunità">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                <tr>
                  <td>Keyword senza pagina associata (P1–P3)</td>
                  <td className="num">
                    <Link href={`/seo-geo/keyword${qs({ stato: "senza_pagina", pagina: 1 })}`}>{intero(senzaPagina.length)}</Link>
                  </td>
                </tr>
                <tr>
                  <td>Keyword vicine ma con intenzione diversa (schede separate)</td>
                  <td className="num">{intero(s.coppieSimiliIntentoDiverso)}</td>
                </tr>
                <tr>
                  <td>Cluster senza pagina pilastro pubblicata</td>
                  <td className="num">{CLUSTER.filter((c) => c.pilastro && REGISTRO.find((x) => x.url === c.pilastro)?.stato !== "pubblicata").length}</td>
                </tr>
              </tbody>
            </table>
            <p className="cn-seo-fonte">Punteggi 0–100 del motore con le componenti visibili nella scheda; nessun volume o difficoltà senza fonte.</p>
          </div>
        </Pannello>
        <Pannello titolo="Pagine pubblicate da potenziare (≥ 15 keyword assegnate)">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {daPotenziare.map(([u, n]) => (
                  <tr key={u}>
                    <td className="mono">{u}</td>
                    <td className="num">{n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
      </div>

      <div style={{ marginTop: 14 }}>
        <Pannello titolo={`Keyword Master · ${intero(r.totale)} risultati`}>
          <div className="cn-pannello-corpo">
            <form className="cn-seo-filtri" method="get">
              <label>
                Cerca
                <input name="q" defaultValue={f.q} maxLength={80} />
              </label>
              <label>
                Priorità
                <select name="priorita" defaultValue={f.priorita ?? ""}>
                  <option value="">tutte</option>
                  {["P1", "P2", "P3", "P4"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Cluster
                <select name="cluster" defaultValue={f.cluster ?? ""}>
                  <option value="">tutti</option>
                  {CLUSTER.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Intento
                <select name="intento" defaultValue={f.intento ?? ""}>
                  <option value="">tutti</option>
                  {["commerciale", "transazionale", "informativo", "navigazionale", "comparativo"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Pagina
                <select name="stato" defaultValue={f.stato ?? ""}>
                  <option value="">tutte</option>
                  <option value="con_pagina">con pagina</option>
                  <option value="senza_pagina">senza pagina</option>
                </select>
              </label>
              <label>
                Ordina
                <select name="ordina" defaultValue={f.ordina}>
                  <option value="punteggio">punteggio</option>
                  <option value="volume">volume</option>
                  <option value="variazione">variazione annua</option>
                  <option value="keyword">keyword</option>
                </select>
              </label>
              <label>
                Verso
                <select name="verso" defaultValue={f.verso}>
                  <option value="desc">decrescente</option>
                  <option value="asc">crescente</option>
                </select>
              </label>
              <button className="cn-btn" type="submit">
                Applica
              </button>
            </form>
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Keyword</th>
                    <th>Pr.</th>
                    <th className="num">Punteggio</th>
                    <th>Cluster</th>
                    <th>Intento</th>
                    <th className="num">Volume medio</th>
                    <th className="num">Var. annua</th>
                    <th>Concorrenza Ads</th>
                    <th className="num">Offerta max (non CPC)</th>
                    <th>Pagina</th>
                    <th>Stato pagina</th>
                    <th>Opportunità</th>
                    <th className="num">Varianti</th>
                    <th>Fonti · periodo</th>
                  </tr>
                </thead>
                <tbody>
                  {r.righe.map((k) => (
                    <tr key={k.id}>
                      <td title={k.motivazione.join(" · ")}>{k.keyword}</td>
                      <td>{k.priorita}</td>
                      <td className="num" title={Object.entries(k.componentiPunteggio).map(([a, b]) => `${a} ${b}`).join(" · ")}>
                        {k.punteggio ?? "—"}
                      </td>
                      <td>{k.cluster}</td>
                      <td>{k.intento}</td>
                      <td className="num">{volumeTesto(k.volumeMedioMensile)}</td>
                      <td className="num">{k.variazioneAnnuale === null ? "—" : `${k.variazioneAnnuale}%`}</td>
                      <td>{k.concorrenzaAds}</td>
                      <td className="num">{k.offertaMaxPaginaSuperiore === null ? "—" : `${k.offertaMaxPaginaSuperiore.toFixed(2)} €`}</td>
                      <td className="mono">{k.paginaAssociata ?? "—"}</td>
                      <td>{statoPagina(k.paginaAssociata) ? <Badge tono={statoPagina(k.paginaAssociata) === "pubblicata" ? "ok" : "neutro"}>{statoPagina(k.paginaAssociata)}</Badge> : "—"}</td>
                      <td>{k.opportunitaEditoriale}</td>
                      <td className="num" title={k.similiIntentoDiverso.length ? `simili con intento diverso: ${k.similiIntentoDiverso.length}` : ""}>
                        {k.varianti.length}
                      </td>
                      <td className="nowrap">
                        {k.fonti.join(", ") || "lista strategica"} {k.periodo ? `· ${k.periodo.da}/${k.periodo.a}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="cn-seo-paginazione">
              <span>
                Pagina {r.pagina} di {r.pagine}
              </span>
              <span style={{ display: "flex", gap: 6 }}>
                {r.pagina > 1 && (
                  <Link className="cn-btn" href={`/seo-geo/keyword${qs({ pagina: r.pagina - 1 })}`} prefetch={false}>
                    ← Precedente
                  </Link>
                )}
                {r.pagina < r.pagine && (
                  <Link className="cn-btn" href={`/seo-geo/keyword${qs({ pagina: r.pagina + 1 })}`} prefetch={false}>
                    Successiva →
                  </Link>
                )}
              </span>
            </div>
          </div>
        </Pannello>
      </div>
    </>
  );
}
