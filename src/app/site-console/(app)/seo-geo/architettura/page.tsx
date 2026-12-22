import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO, briciole, daIndicizzare } from "@/lib/seo/registro";
import { analisiGrafo } from "@/lib/seo/grafo-navigazione";
import { colonnePiede, MASSIMO_VOCI_COLONNA, MASSIMO_VOCI_MENU, vociMenu } from "@/lib/seo/navigazione";
import { calcolaIndicatori } from "@/lib/seo-console/indicatori";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";
import { ambitoConCms } from "@/lib/seo/ambito";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Architettura" };

const PROD = { VERCEL: "1", VERCEL_ENV: "production" };
const COMUNI = new Set(["offerta", "tecnica", "gara", "gare", "appalto", "d'appalto", "servizi", "servizio", "relazione", "pubblici"]);
const parole = (t: string) => new Set(t.toLowerCase().replace(/[^a-zàèéìòù' ]/g, " ").split(/\s+/).filter((p) => p.length > 3 && !COMUNI.has(p)));

// Salute dell'architettura calcolata con le STESSE funzioni del sito (grafo-navigazione.ts, navigazione.ts, registro.ts).
// La cannibalizzazione si segnala solo con lo stesso intento E una sovrapposizione forte delle keyword: condividere una parola non basta.
export default async function PaginaArchitettura() {
  await richiediAdminPagina();
  // 86-bis: registro + contenuti del CMS pubblicati (stessa fonte della sitemap pubblica), senza doppi conteggi
  const { pubblicati } = await indiceSicuro();
  const reg = pubblicati.length ? ambitoConCms(pubblicati).registro : REGISTRO;
  const g = analisiGrafo(reg, PROD);
  const ind = calcolaIndicatori(new Date(), undefined, pubblicati);
  const menu = vociMenu(PROD);
  const piede = colonnePiede(PROD);
  const pubblicate = reg.filter((s) => s.stato === "pubblicata");
  const candidati: { a: string; b: string; s: number }[] = [];
  for (let i = 0; i < pubblicate.length; i++)
    for (let j = i + 1; j < pubblicate.length; j++) {
      const a = pubblicate[i];
      const b = pubblicate[j];
      if (a.intento !== b.intento) continue;
      const pa = parole([a.keywordPrincipale, ...a.keywordSecondarie].join(" "));
      const pb = parole([b.keywordPrincipale, ...b.keywordSecondarie].join(" "));
      const s = [...pa].filter((x) => pb.has(x)).length / Math.max(1, new Set([...pa, ...pb]).size);
      if (s >= 0.34) candidati.push({ a: a.url, b: b.url, s });
    }
  const dup = (k: "title" | "h1") => reg.length - new Set(reg.map((s) => s[k])).size;

  return (
    <>
      <TestataSeoGeo attiva="architettura" titolo="Architettura SEO" sottotitolo="Raggiungibilità, profondità, HUB, briciole, canonical, sitemap e navigazione globale: calcolati dal registro con le funzioni del sito." />
      <div className="cn-tessere">
        <Tessera etichetta="Pagine orfane" valore={ind.orfane.length} tono={ind.orfane.length ? "errore" : "ok"} dettaglio="registro e CMS: i contenuti sotto un HUB dinamico sono collegati dal loro indice" />
        <Tessera etichetta="Non raggiungibili" valore={ind.irraggiungibili.length} tono={ind.irraggiungibili.length ? "errore" : "ok"} />
        <Tessera etichetta="Profondità massima" valore={`${g.profonditaMassima} clic`} />
        <Tessera etichetta="Voci nel menu" valore={`${menu.length} / ${MASSIMO_VOCI_MENU}`} dettaglio="tetto fisso" />
        <Tessera etichetta="Voci nel piè di pagina" valore={piede.reduce((n, c) => n + c.voci.length, 0)} dettaglio={`4 colonne × al massimo ${MASSIMO_VOCI_COLONNA}`} />
        <Tessera etichetta="Title / H1 duplicati" valore={`${dup("title")} / ${dup("h1")}`} tono={dup("title") + dup("h1") ? "errore" : "ok"} />
      </div>

      <div className="cn-seo-griglia">
        <Pannello titolo="Possibile cannibalizzazione (da valutare, non automatica)">
          <div className="cn-pannello-corpo">
            {candidati.length === 0 ? (
              <p className="cn-vuoto">Nessuna coppia con lo stesso intento e keyword molto sovrapposte.</p>
            ) : (
              <table className="cn-tab">
                <tbody>
                  {candidati.map((c) => (
                    <tr key={c.a + c.b}>
                      <td className="mono">{c.a}</td>
                      <td className="mono">{c.b}</td>
                      <td className="num">{Math.round(c.s * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Pannello>
        <Pannello titolo="HUB e paginazione">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {ind.hub.map((h) => (
                  <tr key={h.id}>
                    <td className="mono">{h.url}</td>
                    <td className="num">
                      {h.figliePubblicate}/{h.figlieTotali}
                    </td>
                    <td><Badge tono="ok">{h.pagine === 1 ? "1 pagina" : `${h.pagine} pagine`} da {h.soglia}</Badge></td>
                  </tr>
                ))}
                {ind.hubDinamici.map((h) => (
                  <tr key={h.url}>
                    <td className="mono">{h.url} <small>(HUB dinamico)</small></td>
                    <td className="num">{h.contenuti}</td>
                    <td>{h.online ? <Badge tono="ok">online</Badge> : <Badge>non online</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cn-seo-fonte">Paginazione reale attiva (FASE 08 BIS): {"/<hub>/pagina/<n>"} con canonical su se stessa, numeri a finestra e, per le guide, sotto-HUB per categoria ({"/guide/categoria/<c>"}). Collaudata fino a 1.000 contenuti.</p>
          </div>
        </Pannello>
      </div>

      <div style={{ marginTop: 14 }}>
        <Pannello titolo="Pagine pubblicate">
          <div className="cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Briciole</th>
                  <th>Canonical</th>
                  <th>Indicizzabile</th>
                  <th>In sitemap</th>
                  <th className="num">Profondità</th>
                  <th className="num">Link in entrata</th>
                </tr>
              </thead>
              <tbody>
                {g.pagine.map((p) => {
                  const s = reg.find((x) => x.url === p.url)!;
                  return (
                    <tr key={p.url}>
                      <td className="mono">{p.url}</td>
                      <td>{["Home", ...briciole(s, reg).map((b) => b.nome)].join(" › ")}</td>
                      <td>{s.canonical === s.url ? <Badge tono="ok">sé stessa</Badge> : <Badge tono="avviso">{s.canonical}</Badge>}</td>
                      <td>{s.indicizzabile ? "sì" : "no"}</td>
                      <td>{daIndicizzare(s) ? "sì" : "no"}</td>
                      <td className="num">{p.profondita ?? "—"}</td>
                      <td className="num">{p.entranti}</td>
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
