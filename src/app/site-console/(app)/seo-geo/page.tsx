import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { calcolaIndicatori } from "@/lib/seo-console/indicatori";
import { riconciliazione } from "@/lib/seo-console/piano";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";
import { TIPI_CMS } from "@/lib/seo-console/cms/tipi";
import { archivioKeyword, attivaSicura } from "@/lib/seo-console/keyword/contesto";
import { statoGa4, statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { Badge, Pannello, Tessera } from "../../_componenti/elementi";
import { FonteDati, intero, NonConfigurata, TestataSeoGeo } from "../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO" };

const PERIODI = [
  { id: "7", etichetta: "7 giorni" },
  { id: "28", etichetta: "28 giorni" },
  { id: "90", etichetta: "90 giorni" },
  { id: "180", etichetta: "6 mesi" },
  { id: "365", etichetta: "12 mesi" },
];

// Panoramica della crescita organica. Indicatori interni dalle fonti effettive (Master Registry, elenco della sitemap, piano dei contenuti,
// archivio delle keyword); indicatori esterni solo da Search Console e GA4 quando configurati: altrimenti lo stato lo dice, mai zeri.
export default async function PanoramicaSeoGeo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const periodo = typeof p.periodo === "string" && PERIODI.some((x) => x.id === p.periodo) ? p.periodo : "28";
  const oggi = new Date();
  // 86-bis: contenuti CMS pubblicati dalla STESSA fonte della sitemap pubblica (indice in cache, svuotato a ogni pubblicazione,
  // archiviazione o ripristino): i contatori si aggiornano da soli, nessun numero scritto a mano
  const { pubblicati, avviso: avvisoCms } = await indiceSicuro();
  const i = calcolaIndicatori(oggi, undefined, pubblicati);
  const r = riconciliazione(pubblicati);
  // Keyword: SOLO il riepilogo della versione attiva (una riga), mai il Master intero
  const { attiva: kw } = await attivaSicura(await archivioKeyword());
  const gsc = statoSearchConsole(process.env);
  const ga4 = statoGa4(process.env);
  const perPriorita = kw ? ["P1", "P2", "P3", "P4"].map((x) => [x, kw.conteggi.perPriorita?.[x] ?? 0] as const) : [];
  const cluster = kw?.conteggi.cluster ?? null;
  const tappa2 = r.tappe[1];

  return (
    <>
      <TestataSeoGeo attiva="panoramica" titolo="SEO & GEO" sottotitolo="Centro di controllo della crescita organica di omnia-ai.it. Dati interni dalle fonti del sito; dati esterni solo dalle integrazioni Google configurate." />

      <div className="cn-tessere">
        <Tessera etichetta="Pagine pubblicate" valore={intero(i.pubblicateTotali)} dettaglio={`${intero(i.pubblicate)} del registro + ${intero(i.pubblicateCms)} del CMS · ${intero(i.inRevisione)} in revisione · ${intero(i.bozze)} bozze del registro`} />
        <Tessera etichetta="Pagine indicizzabili" valore={intero(i.indicizzabiliTotali)} dettaglio={`pubblicate e senza noindex: ${intero(i.indicizzabili)} del registro + ${intero(i.indicizzabiliCms)} del CMS`} />
        <Tessera etichetta="URL in sitemap" valore={intero(i.urlSitemap)} dettaglio={`${i.sitemapPerOrigine.fissa} pagine fisse + ${i.sitemapPerOrigine.registro} dal registro + ${i.sitemapPerOrigine.cms} contenuti del CMS + ${i.sitemapPerOrigine.categoria_guide} sotto-HUB delle guide + ${i.sitemapPerOrigine.indice_cms + i.sitemapPerOrigine.categoria_magazine} HUB dinamici${avvisoCms ? ` · ${avvisoCms}` : ""}`} tono={avvisoCms || i.sitemapDuplicati.length ? "avviso" : "neutro"} />
        <Tessera etichetta="Indicizzate su Google" valore="—" dettaglio={gsc.stato === "configurata" ? "vedi Indicizzazione" : "solo da Search Console: non configurata"} tono="avviso" />
        <Tessera etichetta="Keyword nel Master" valore={kw ? intero(kw.conteggi.voci) : "—"} dettaglio={kw ? `${cluster ?? "—"} cluster · ${intero(kw.conteggi.righeOriginali)} righe originali · versione ${kw.id}` : "archivio non disponibile"} tono={kw ? "neutro" : "avviso"} />
        <Tessera etichetta="Verso la tappa 2" valore={`${intero(r.urlSitemap)} / ${tappa2.obiettivo}`} dettaglio="URL in sitemap rispetto all'obiettivo di circa 98" />
      </div>

      <div className="cn-seo-griglia">
        <Pannello titolo="Stati che non si confondono">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                <tr>
                  <td>Pubblicata</td>
                  <td>la pagina esiste in produzione: {i.pubblicate} del registro statico + {i.pubblicateCms} del CMS (Editorial Factory compresa)</td>
                  <td className="num">{i.pubblicateTotali}</td>
                </tr>
                <tr>
                  <td>Indicizzabile</td>
                  <td>pubblicata e senza noindex</td>
                  <td className="num">{i.indicizzabiliTotali}</td>
                </tr>
                <tr>
                  <td>In sitemap</td>
                  <td>pagine fisse + registro + contenuti del CMS + sotto-HUB e HUB dinamici (stessa funzione della sitemap pubblica)</td>
                  <td className="num">{i.urlSitemap}</td>
                </tr>
                <tr>
                  <td>Indicizzata su Google</td>
                  <td>solo da Search Console (URL Inspection)</td>
                  <td className="num">{gsc.stato === "configurata" ? "vedi Indicizzazione" : "non disponibile"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Pannello>

        <Pannello titolo="Pagine per tipologia">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th className="num">Pubblicate</th>
                  <th className="num">Totali</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(i.perTipo).map(([t, v]) => (
                  <tr key={t}>
                    <td>{t} <small>(registro)</small></td>
                    <td className="num">{v.pubblicate}</td>
                    <td className="num">{v.totali}</td>
                  </tr>
                ))}
                {Object.entries(i.perTipoCms).map(([t, v]) => (
                  <tr key={`cms-${t}`}>
                    <td>{TIPI_CMS[t as keyof typeof TIPI_CMS]?.etichetta ?? t} <small>(CMS)</small></td>
                    <td className="num">{v.pubblicate}</td>
                    <td className="num">{v.pubblicate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>

        <Pannello titolo="Salute dell'architettura">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                <tr>
                  <td>Pagine orfane</td>
                  <td className="num">{i.orfane.length ? <Badge tono="errore">{i.orfane.length}</Badge> : <Badge tono="ok">0</Badge>}</td>
                </tr>
                <tr>
                  <td>Pagine non raggiungibili dalla home</td>
                  <td className="num">{i.irraggiungibili.length ? <Badge tono="errore">{i.irraggiungibili.length}</Badge> : <Badge tono="ok">0</Badge>}</td>
                </tr>
                <tr>
                  <td>Collegamenti pubblici verso pagine non disponibili</td>
                  <td className="num">{i.collegamentiPubbliciRotti.length ? <Badge tono="errore">{i.collegamentiPubbliciRotti.length}</Badge> : <Badge tono="ok">0</Badge>}</td>
                </tr>
                <tr>
                  <td title="Collegamenti già previsti verso pagine in revisione: il sito non li mostra finché la pagina non è pubblicata.">
                    Riferimenti editoriali verso pagine in revisione (non mostrati sul sito)
                    {i.riferimentiEditoriali.length > 0 && (
                      <details>
                        <summary>dettaglio</summary>
                        <ul className="cn-seo-avvisi">
                          {i.riferimentiEditoriali.map((r) => (
                            <li key={`${r.da}${r.verso}${r.dove}`}>
                              <span className="mono">{r.da}</span> → <span className="mono">{r.verso}</span> ({r.dove === "testo" ? "nel testo: reso come testo semplice" : "tra i correlati: omesso"})
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                  <td className="num">
                    <Badge>{i.riferimentiEditoriali.length}</Badge>
                  </td>
                </tr>
                <tr>
                  <td>Profondità massima</td>
                  <td className="num">{i.profonditaMassima} clic</td>
                </tr>
                <tr>
                  <td>Fonti da ricontrollare (oltre 180 giorni)</td>
                  <td className="num">{i.fontiDaRicontrollare.length}</td>
                </tr>
                <tr>
                  <td>Pagine con fonti senza controllo registrato</td>
                  <td className="num">{i.verificheMancanti.length}</td>
                </tr>
              </tbody>
            </table>
            <p className="cn-seo-fonte">
              Calcolato dal Master Registry e dai contenuti del CMS pubblicati, con le stesse funzioni del sito (menu, piè di pagina, indici, briciole, correlati). Dettagli in <Link href="/seo-geo/architettura">Architettura SEO</Link>.
            </p>
          </div>
        </Pannello>

        <Pannello titolo="Stato degli HUB">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>HUB</th>
                  <th className="num">Figlie pubblicate</th>
                  <th>Paginazione</th>
                </tr>
              </thead>
              <tbody>
                {i.hub.map((h) => (
                  <tr key={h.id}>
                    <td className="mono">{h.url}</td>
                    <td className="num">
                      {h.figliePubblicate} / {h.figlieTotali}
                    </td>
                    <td><Badge tono="ok">{h.pagine === 1 ? "1 pagina" : `${h.pagine} pagine`} da {h.soglia}</Badge></td>
                  </tr>
                ))}
                {i.hubDinamici.map((h) => (
                  <tr key={h.url}>
                    <td className="mono">{h.url} <small>(HUB dinamico del CMS)</small></td>
                    <td className="num">{h.contenuti}</td>
                    <td>{h.online ? <Badge tono="ok">online</Badge> : <Badge>non online: nessun contenuto</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>

        <Pannello titolo="Keyword per priorità">
          <div className="cn-pannello-corpo">
            {kw ? (
              <table className="cn-tab">
                <tbody>
                  {perPriorita.map(([k, n]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="num">{intero(n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <NonConfigurata titolo="Keyword Master" mancanti={["tabelle seo_keyword_* e caricamento iniziale"]} />
            )}
          </div>
        </Pannello>

        <Pannello titolo="Avanzamento della roadmap">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Tappa</th>
                  <th className="num">Obiettivo</th>
                  <th>Nota</th>
                </tr>
              </thead>
              <tbody>
                {r.tappe.map((t) => (
                  <tr key={t.tappa}>
                    <td>{t.tappa}</td>
                    <td className="num">≈ {t.obiettivo}</td>
                    <td>{t.nota || `${t.pianificateSingolarmente} pagine pianificate + ${t.daFamiglie} da famiglie`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cn-seo-fonte">Oggi: {r.urlSitemap} URL in sitemap ({r.urlSitemapCms} contenuti del CMS compresi), {r.pubblicateRegistro} pagine del registro pubblicate su {r.schedeRegistro} schede.</p>
          </div>
        </Pannello>
      </div>

      <div style={{ marginTop: 14 }}>
        <Pannello
          titolo="Indicatori esterni"
          azioni={
            <nav className="cn-filtri" aria-label="Periodo">
              {PERIODI.map((x) => (
                <Link key={x.id} href={`/seo-geo?periodo=${x.id}`} prefetch={false} aria-current={x.id === periodo ? "true" : undefined} style={x.id === periodo ? { borderColor: "var(--cn-accento)", color: "var(--cn-testo)" } : undefined}>
                  {x.etichetta}
                </Link>
              ))}
            </nav>
          }
        >
          <div className="cn-pannello-corpo" style={{ display: "grid", gap: 10 }}>
            {gsc.stato === "configurata" ? (
              <p>
                Search Console configurata: clic, impressioni, CTR e posizione media in <Link href={`/seo-geo/search-console?periodo=${periodo}`}>Search Console</Link>.
              </p>
            ) : (
              <NonConfigurata titolo="Search Console (clic, impressioni, CTR, posizione media)" mancanti={gsc.mancanti} />
            )}
            {ga4.stato === "configurata" ? (
              <p>
                GA4 configurato: sessioni organiche, utenti e conversioni misurabili in <Link href={`/seo-geo/analytics?periodo=${periodo}`}>Analytics</Link>.
              </p>
            ) : (
              <NonConfigurata titolo="Google Analytics 4 (sessioni organiche, utenti, conversioni)" mancanti={ga4.mancanti} />
            )}
            <FonteDati fonte="Master Registry e sitemap del sito (calcolo al momento)" intervallo={`ultimi ${PERIODI.find((x) => x.id === periodo)?.etichetta} per i dati esterni`} />
          </div>
        </Pannello>
      </div>
    </>
  );
}
