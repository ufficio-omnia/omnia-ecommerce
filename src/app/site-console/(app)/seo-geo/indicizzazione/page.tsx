import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO } from "@/lib/seo/registro";
import { OMNIA_AI_ROUTES } from "@/app/sitemap";
import { vociSitemapOmniaAi } from "@/lib/seo/sitemap-estesa";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";
import { statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { lettoreCacheGoogle } from "@/lib/seo-console/google/contesto";
import { chiaveIspezione, chiaveSitemap, linkSearchConsole } from "@/lib/seo-console/google/search-console";
import { classificaIspezione, classificaSitemap, istanteCorrente, riepilogoStati, ETICHETTE_STATO_INDICE } from "@/lib/seo-console/google/stato-indice";
import { aggiornaSitemapGsc } from "../../../azioni/seo-geo";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import IspezioneMultipla, { type RigaIspezione } from "../../../_componenti/seo-geo/ispezione-multipla";
import { NonConfigurata, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Indicizzazione" };

const UN_GIORNO = 24 * 3600 * 1000;

// Indicizzazione: la sitemap prevista dal codice (pagine fisse + registro + sotto-HUB) e, se Search Console è configurata, lo stato
// nell'INDICE di Google per URL (URL Inspection: singola o multipla, su comando, con tetto giornaliero) e lo stato delle sitemap.
// Nessun invio di sitemap, nessuna Indexing API, nessuna richiesta di indicizzazione automatica.
export default async function PaginaIndicizzazione() {
  await richiediAdminPagina();
  const c = statoSearchConsole(process.env);
  // 86-bis: la STESSA funzione della sitemap pubblica, con i contenuti del CMS pubblicati: anche le pagine dell'Editorial Factory si
  // possono ispezionare. Lo stato nell'indice di Google resta SOLO quello letto da Search Console.
  const { pubblicati } = await indiceSicuro();
  const ORIGINI = { fissa: "pagina fissa", registro: "registro", cms: "contenuto CMS", categoria_guide: "sotto-HUB per categoria", indice_cms: "HUB dinamico", categoria_magazine: "HUB dinamico" } as const;
  const previsti = vociSitemapOmniaAi(pubblicati, OMNIA_AI_ROUTES).map((v) => ({ url: v.path, origine: ORIGINI[v.origine] as string }));
  const esclusi = [
    ...REGISTRO.filter((s) => s.stato === "pubblicata" && !s.indicizzabile),
    ...pubblicati.filter((x) => x.tipo !== "pagina_registro" && x.dati.indicizzabile === false),
  ];
  const lettore = await lettoreCacheGoogle();
  const configurata = c.stato === "configurata";
  // UNA lettura per tutte le chiavi (ispezioni + sitemap), dato e ultimo errore: mai una chiamata a Google per aprire la pagina
  const chiavi = configurata ? [chiaveSitemap(c.proprieta), ...previsti.map((p) => chiaveIspezione(c.proprieta, `https://omnia-ai.it${p.url}`))] : [];
  const stati = await lettore.statiMolti(chiavi);
  const quote = configurata ? await lettore.quote() : null;
  const adesso = istanteCorrente();
  const righe: RigaIspezione[] = previsti.map((p) => {
    const url = `https://omnia-ai.it${p.url}`;
    const k = classificaIspezione(configurata ? stati.get(chiaveIspezione(c.proprieta, url)) : null, adesso);
    return {
      url,
      percorso: p.url,
      origine: p.origine,
      stato: k.stato,
      etichetta: k.etichetta,
      copertura: k.copertura,
      ultimaScansione: k.dettaglio?.ultimaScansione ?? null,
      canonicalGoogle: k.dettaglio?.canonicalGoogle ?? null,
      canonicalDiverso: k.canonicalDiverso,
      errore: k.errore,
      acquisitoIl: k.acquisitoIl,
      recente: !!k.acquisitoIl && adesso - Date.parse(k.acquisitoIl) < UN_GIORNO && k.stato !== "errore",
      linkSearchConsole: configurata ? linkSearchConsole(c.proprieta, url) : null,
    };
  });
  const r = riepilogoStati(righe.map((x) => x.stato));
  const sm = configurata ? classificaSitemap(stati.get(chiaveSitemap(c.proprieta)) ?? null, adesso) : null;
  const valoreSitemap = !sm ? "—" : sm.stato === "acquisito" ? sm.sitemap.length : sm.stato === "errore" ? "errore" : "non acquisito";

  return (
    <>
      <TestataSeoGeo attiva="indicizzazione" titolo="Indicizzazione" sottotitolo="Sitemap prevista dal codice; stato nell'indice di Google per URL e stato delle sitemap, solo da Search Console e su comando." />
      <div className="cn-tessere">
        <Tessera etichetta="URL previsti in sitemap" valore={previsti.length} dettaglio={`${OMNIA_AI_ROUTES.length} pagine fisse + ${previsti.filter((p) => p.origine === "registro").length} dal registro + ${previsti.filter((p) => p.origine === "contenuto CMS").length} contenuti del CMS + ${previsti.filter((p) => p.origine === "sotto-HUB per categoria").length} sotto-HUB + ${previsti.filter((p) => p.origine === "HUB dinamico").length} HUB dinamici`} />
        <Tessera etichetta={ETICHETTE_STATO_INDICE.indicizzata} valore={r.indicizzata} dettaglio={`${r.non_indicizzata} non indicizzate · ${r.non_verificata} non verificate · ${r.dati_non_disponibili} senza dati · ${r.errore} errori`} tono={r.errore ? "avviso" : "neutro"} />
        <Tessera etichetta="Pubblicate ma escluse (noindex)" valore={esclusi.length} />
        <Tessera
          etichetta="Sitemap lette da Google"
          valore={valoreSitemap}
          dettaglio={!configurata ? "Search Console non configurata" : sm?.stato === "non_acquisito" ? "stato non ancora acquisito: usa «Leggi lo stato delle sitemap»" : sm?.stato === "errore" ? (sm.permessi ? "permessi insufficienti sulla proprietà" : "ultima lettura non riuscita") : `letto il ${sm?.stato === "acquisito" ? sm.acquisitoIl?.slice(0, 10) : ""}`}
          tono={!configurata || sm?.stato === "errore" ? "avviso" : "neutro"}
        />
      </div>
      {!configurata && (
        <div style={{ marginTop: 14 }}>
          <NonConfigurata titolo="URL Inspection e stato delle sitemap" mancanti={c.mancanti}>
            <p className="cn-seo-fonte">URL Inspection restituisce lo stato nell&apos;indice di Google, non un test dal vivo. Le richieste di indicizzazione restano manuali, da Search Console.</p>
          </NonConfigurata>
        </div>
      )}
      {configurata && sm && (
        <div style={{ marginTop: 14 }}>
          <Pannello titolo="Sitemap note a Search Console">
            <div className="cn-pannello-corpo">
              {sm.stato === "non_acquisito" && <p className="cn-seo-fonte">Stato non ancora acquisito (nessuna lettura fatta). Non significa che Google non abbia letto la sitemap.</p>}
              {sm.stato === "errore" && (
                <p className="cn-seo-problemi">
                  {sm.permessi ? "Permessi insufficienti: il service account non può leggere le sitemap della proprietà." : "Ultima lettura non riuscita."} {sm.errore} {sm.il ? `(${sm.il.slice(0, 16).replace("T", " ")})` : ""}
                </p>
              )}
              {sm.stato === "acquisito" && sm.sitemap.length === 0 && <p className="cn-seo-fonte">Search Console non ha sitemap inviate per questa proprietà. L&apos;invio resta manuale, da Search Console.</p>}
              {sm.stato === "acquisito" && sm.sitemap.length > 0 && (
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>Sitemap</th>
                      <th>Ultimo invio</th>
                      <th>Ultima lettura di Google</th>
                      <th className="num">URL inviati</th>
                      <th>Avvisi / errori</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sm.sitemap.map((s) => (
                      <tr key={s.path}>
                        <td className="mono">{s.path}</td>
                        <td className="nowrap">{s.lastSubmitted?.slice(0, 10) ?? "—"}</td>
                        <td className="nowrap">{s.isPending ? <Badge tono="avviso">in attesa</Badge> : (s.lastDownloaded?.slice(0, 10) ?? "—")}</td>
                        <td className="num">{s.contents?.map((x) => x.submitted).filter(Boolean).join(" + ") || "—"}</td>
                        <td>{`${s.warnings ?? 0} / ${s.errors ?? 0}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <FormAzione azione={aggiornaSitemapGsc} etichetta="Leggi lo stato delle sitemap" secondario />
            </div>
          </Pannello>
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <Pannello titolo="URL previsti in sitemap · stato nell'indice">
          <IspezioneMultipla righe={righe} configurata={configurata} quota={quote ? quote.urlInspection : null} />
        </Pannello>
      </div>
    </>
  );
}
