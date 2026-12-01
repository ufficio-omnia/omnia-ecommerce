import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { ArchivioFile, cartellaCms } from "@/lib/seo-console/cms/archivio";
import { filtraInventario, inventario } from "@/lib/seo-console/inventario";
import { creaContenuto } from "../../../azioni/seo-geo";
import { Badge, Pannello } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import { intero, NonConfigurata, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Contenuti" };

const tonoStato = (s: string) => (s === "pubblicata" || s === "pubblicato" ? "ok" : s === "in_revisione" || s === "in_approvazione" || s === "verifica" ? "avviso" : "neutro");

// Inventario: pagine del Master Registry (nel codice, sola lettura qui) + contenuti del CMS (archivio locale di collaudo in questa fase).
export default async function PaginaContenuti({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string).slice(0, 60) : undefined);
  const dir = cartellaCms(process.env);
  const cms = dir ? new ArchivioFile(dir).elenca() : [];
  const tutto = inventario(cms, new Date());
  const r = filtraInventario(tutto, { tipo: s("tipo"), stato: s("stato"), origine: s("origine"), q: s("q"), pagina: Number(s("pagina")) || 1 });
  const tipi = [...new Set(tutto.map((x) => x.tipo))];
  const stati = [...new Set(tutto.map((x) => x.stato))];

  return (
    <>
      <TestataSeoGeo attiva="contenuti" titolo="Gestione contenuti" sottotitolo="Inventario delle pagine: Master Registry (pubblicate dal codice) e CMS (nuovi contenuti, con workflow, versioni e anteprima)." />
      <div className="cn-seo-griglia" style={{ marginTop: 0, marginBottom: 14 }}>
        <Pannello titolo="Fonte di verità">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>
                <b>Registro</b> ({intero(tutto.filter((x) => x.origine === "registro").length)} pagine): versionate con git, pubblicate dai lotti approvati. Si leggono qui, si modificano nel codice.
              </li>
              <li>
                <b>CMS</b> ({intero(cms.length)} contenuti): bozze e nuove pagine con workflow e versioni. Un URL appartiene a una sola delle due fonti.
              </li>
              <li>In questa fase il CMS è un archivio locale di collaudo: «pubblicato» non cambia il sito.</li>
            </ul>
          </div>
        </Pannello>
        <Pannello titolo="Nuovo contenuto">
          <div className="cn-pannello-corpo">
            {dir ? (
              <FormAzione azione={creaContenuto} etichetta="Crea (pianificato)">
                <label>
                  URL
                  <input name="url" placeholder="/guide/nuova-guida" required maxLength={120} />
                </label>
                <label>
                  Tipo
                  <select name="tipo" defaultValue="guida">
                    {["guida", "glossario", "settore", "strumento", "soluzione"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Keyword principale
                  <input name="keyword" maxLength={120} />
                </label>
                <label>
                  Title
                  <input name="title" maxLength={120} />
                </label>
                <label>
                  H1
                  <input name="h1" maxLength={160} />
                </label>
                <label>
                  Data prevista
                  <input name="data" type="date" />
                </label>
              </FormAzione>
            ) : (
              <NonConfigurata titolo="Archivio del CMS" mancanti={["SEO_CMS_ARCHIVIO_LOCALE (solo locale)"]} />
            )}
          </div>
        </Pannello>
      </div>

      <Pannello titolo={`Inventario · ${intero(r.totale)} contenuti`}>
        <div className="cn-pannello-corpo">
          <form className="cn-seo-filtri" method="get">
            <label>
              Cerca
              <input name="q" defaultValue={s("q")} maxLength={60} />
            </label>
            <label>
              Tipo
              <select name="tipo" defaultValue={s("tipo") ?? ""}>
                <option value="">tutti</option>
                {tipi.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Stato
              <select name="stato" defaultValue={s("stato") ?? ""}>
                <option value="">tutti</option>
                {stati.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Origine
              <select name="origine" defaultValue={s("origine") ?? ""}>
                <option value="">tutte</option>
                <option value="registro">registro</option>
                <option value="cms">CMS</option>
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
                  <th>URL</th>
                  <th>Tipo</th>
                  <th>Stato</th>
                  <th>Origine</th>
                  <th>HUB</th>
                  <th>Keyword principale</th>
                  <th>Pr.</th>
                  <th>Pubblicata</th>
                  <th>Aggiornata</th>
                  <th className="num">Fonti</th>
                  <th>Navigazione</th>
                  <th>Criticità</th>
                </tr>
              </thead>
              <tbody>
                {r.righe.map((x) => (
                  <tr key={x.id}>
                    <td className="mono">
                      <Link href={`/seo-geo/contenuti/${x.id}`} prefetch={false}>
                        {x.url}
                      </Link>
                    </td>
                    <td>{x.tipo}</td>
                    <td>
                      <Badge tono={tonoStato(x.stato)}>{x.stato}</Badge>
                    </td>
                    <td>{x.origine === "registro" ? `registro${x.lotto ? ` · ${x.lotto}` : ""}` : "CMS"}</td>
                    <td>{x.hub ?? "—"}</td>
                    <td>{x.keywordPrincipale}</td>
                    <td>{x.priorita}</td>
                    <td className="nowrap">{x.pubblicataIl ?? "—"}</td>
                    <td className="nowrap">{x.aggiornataIl}</td>
                    <td className="num">{x.fonti}</td>
                    <td>{[x.menu ? "menu" : "", x.piede ? "piè di pagina" : ""].filter(Boolean).join(", ") || "HUB e contesto"}</td>
                    <td>{x.criticita.length ? <Badge tono="avviso">{x.criticita[0]}</Badge> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cn-seo-paginazione">
            <span>
              Pagina {r.pagina} di {r.pagine}
            </span>
          </div>
        </div>
      </Pannello>
    </>
  );
}
