import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO, daIndicizzare } from "@/lib/seo/registro";
import { OMNIA_AI_ROUTES } from "@/app/sitemap";
import { vociSitemapEstese } from "@/lib/seo/sitemap-estesa";
import { statoSearchConsole } from "@/lib/seo-console/google/configurazione";
import { lettoreCacheGoogle } from "@/lib/seo-console/google/contesto";
import { chiaveIspezione, chiaveSitemap, linkSearchConsole, type EsitoIspezione, type SitemapGsc } from "@/lib/seo-console/google/search-console";
import { ispezionaUrlAzione } from "../../../azioni/seo-geo";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import { NonConfigurata, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Indicizzazione" };

// Indicizzazione: la sitemap prevista dal codice (registro + pagine fisse) e, se Search Console è configurata, lo stato nell'INDICE di
// Google per URL (URL Inspection, una richiesta per clic, con tetto giornaliero). Nessun invio di sitemap, nessuna Indexing API.
export default async function PaginaIndicizzazione() {
  await richiediAdminPagina();
  const c = statoSearchConsole(process.env);
  const previsti = [
    ...OMNIA_AI_ROUTES.map((r) => ({ url: r.path, origine: "pagina fissa" })),
    ...REGISTRO.filter(daIndicizzare).map((s) => ({ url: s.url, origine: "registro" })),
    ...vociSitemapEstese([]).map((v) => ({ url: v.path, origine: "sotto-HUB per categoria" })),
  ];
  const esclusi = REGISTRO.filter((s) => s.stato === "pubblicata" && !s.indicizzabile);
  const lettore = await lettoreCacheGoogle();
  const sm = c.stato === "configurata" ? await lettore.leggi<{ sitemap?: SitemapGsc[] }>(chiaveSitemap(c.proprieta)) : null;
  // ispezioni già acquisite: UNA query per tutte le chiavi (mai una lettura per URL), solo dalla cache
  const chiavi = c.stato === "configurata" ? previsti.map((p) => chiaveIspezione(c.proprieta, `https://omnia-ai.it${p.url}`)) : [];
  const ispezioni = await lettore.leggiMolti<unknown>(chiavi);
  const ispezione = (url: string) => (c.stato === "configurata" ? (ispezioni.get(chiaveIspezione(c.proprieta, `https://omnia-ai.it${url}`)) ?? null) : null);

  return (
    <>
      <TestataSeoGeo attiva="indicizzazione" titolo="Indicizzazione" sottotitolo="Sitemap prevista dal codice confrontata con il registro; stato nell'indice di Google solo da Search Console." />
      <div className="cn-tessere">
        <Tessera etichetta="URL previsti in sitemap" valore={previsti.length} dettaglio={`${OMNIA_AI_ROUTES.length} pagine fisse + ${previsti.filter((p) => p.origine === "registro").length} dal registro + ${previsti.filter((p) => p.origine === "sotto-HUB per categoria").length} sotto-HUB`} />
        <Tessera etichetta="Pubblicate ma escluse (noindex)" valore={esclusi.length} />
        <Tessera etichetta="Sitemap lette da Google" valore={sm?.ok ? (sm.dati.sitemap?.length ?? 0) : "—"} dettaglio={c.stato === "configurata" ? "dalla cache di Search Console" : "Search Console non configurata"} tono={c.stato === "configurata" ? "neutro" : "avviso"} />
      </div>
      {c.stato !== "configurata" && (
        <div style={{ marginTop: 14 }}>
          <NonConfigurata titolo="URL Inspection e stato delle sitemap" mancanti={c.mancanti}>
            <p className="cn-seo-fonte">URL Inspection restituisce lo stato nell&apos;indice di Google, non un test dal vivo. Le richieste di indicizzazione restano manuali, da Search Console.</p>
          </NonConfigurata>
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <Pannello titolo="URL previsti in sitemap">
          <div className="cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Origine</th>
                  <th>Stato nell&apos;indice di Google</th>
                  <th>Ultima scansione</th>
                  <th>Canonical scelto da Google</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {previsti.map((p) => {
                  const e = ispezione(p.url);
                  const d = e?.ok ? (e.dati as EsitoIspezione) : null;
                  return (
                    <tr key={p.url}>
                      <td className="mono">{p.url}</td>
                      <td>{p.origine}</td>
                      <td>{d ? <Badge tono={d.verdetto === "PASS" ? "ok" : "avviso"}>{d.statoCopertura ?? d.verdetto ?? "—"}</Badge> : "non verificato"}</td>
                      <td className="nowrap">{d?.ultimaScansione?.slice(0, 10) ?? "—"}</td>
                      <td className="mono">{d?.canonicalGoogle ?? "—"}</td>
                      <td>
                        {c.stato === "configurata" && (
                          <div style={{ display: "flex", gap: 6 }}>
                            <FormAzione azione={ispezionaUrlAzione} etichetta="Ispeziona" secondario>
                              <input type="hidden" name="url" value={`https://omnia-ai.it${p.url}`} />
                            </FormAzione>
                            <a className="cn-btn" href={linkSearchConsole(c.proprieta, `https://omnia-ai.it${p.url}`)} target="_blank" rel="noopener noreferrer">
                              Search Console
                            </a>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Pannello>
      </div>
    </>
  );
}
