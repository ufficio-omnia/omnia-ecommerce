import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { archivioCms, archivioDisponibile } from "@/lib/seo-console/cms/contesto";
import { paginaInventario } from "@/lib/seo-console/inventario";
import { STATI_CMS, ETICHETTE_STATO, TIPI_CMS } from "@/lib/seo-console/cms/tipi";
import { creaContenuto, riprendiPubblicazione } from "../../../azioni/seo-cms";
import { Badge, Pannello } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import { intero, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Contenuti" };

const tonoStato = (s: string) => (s === "pubblicata" || s === "pubblicato" ? "ok" : s === "in_revisione" || s === "in_approvazione" || s === "verifica" || s === "approvato" ? "avviso" : "neutro");

// Inventario: pagine del Master Registry (nel codice, sola lettura qui) + contenuti del CMS. Paginazione lato server su entrambe le fonti.
export default async function PaginaContenuti({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string).slice(0, 60) : undefined);
  const { archivio, origine } = await archivioCms();
  const nonDisponibile = await archivioDisponibile(archivio);
  const filtri = { tipo: s("tipo"), stato: s("stato"), origine: s("origine"), q: s("q"), pagina: Number(s("pagina")) || 1 };
  const r = await paginaInventario(nonDisponibile ? null : archivio, filtri, new Date());
  const aperte = nonDisponibile ? [] : await archivio.pubblicazioniAperte();
  const link = (pagina: number) => `/seo-geo/contenuti?${new URLSearchParams({ ...Object.fromEntries(Object.entries(filtri).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])), pagina: String(pagina) })}`;

  return (
    <>
      <TestataSeoGeo attiva="contenuti" titolo="Gestione contenuti" sottotitolo="Inventario delle pagine: Master Registry (pubblicate dal codice) e CMS (nuovi contenuti, con workflow, versioni, anteprima e pubblicazione)." azioni={<span><Link href="/seo-geo/contenuti/design-system">Design system</Link> · <Link href="/seo-geo/contenuti/revisione">Pagine in revisione</Link> · <Link href="/seo-geo/contenuti/trasferimenti">Trasferimento dal registro al CMS →</Link></span>} />
      {nonDisponibile && (
        <p className="cn-seo-problemi" style={{ marginBottom: 14 }}>
          {nonDisponibile} Il registro resta consultabile.
        </p>
      )}
      {aperte.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <Pannello titolo={`Operazioni sul sito da completare · ${aperte.length}`}>
            <div className="cn-pannello-corpo">
              <p className="cn-seo-fonte">La transazione nel database è riuscita, ma l&apos;aggiornamento della cache o la verifica dell&apos;URL pubblico non sono confermati. Riprova: l&apos;operazione è idempotente.</p>
              <table className="cn-tab">
                <tbody>
                  {aperte.slice(0, 10).map((a) => (
                    <tr key={a.id}>
                      <td className="mono">{a.url}</td>
                      <td>{a.operazione}</td>
                      <td>
                        cache <Badge tono={a.cache === "invalidata" ? "ok" : "avviso"}>{a.cache}</Badge> · verifica <Badge tono={a.verifica === "ok" ? "ok" : "avviso"}>{a.verifica}</Badge>
                      </td>
                      <td>{a.dettaglio ?? ""}</td>
                      <td>
                        <FormAzione azione={riprendiPubblicazione} etichetta="Riprova" secondario>
                          <input type="hidden" name="pubblicazione" value={a.id} />
                          <input type="hidden" name="contenuto" value={a.contenutoId} />
                        </FormAzione>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Pannello>
        </div>
      )}
      <div className="cn-seo-griglia" style={{ marginTop: 0, marginBottom: 14 }}>
        <Pannello titolo="Fonte di verità">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>
                <b>Registro</b>: pagine nel codice, versionate con git e pubblicate dai lotti approvati. Si leggono qui, si modificano nel codice.
              </li>
              <li>
                <b>CMS</b> ({intero(r.totaleCms)} contenuti, archivio: {origine}): guide e voci di glossario con editor visuale, workflow, versioni e pubblicazione controllata.
              </li>
              <li>Un URL appartiene a una sola delle due fonti: un doppione è un errore bloccante.</li>
            </ul>
          </div>
        </Pannello>
        <Pannello titolo="Nuovo contenuto">
          <div className="cn-pannello-corpo">
            {nonDisponibile ? (
              <p className="cn-seo-fonte">Archivio del CMS non disponibile.</p>
            ) : (
              <FormAzione azione={creaContenuto} etichetta="Crea (pianificato)">
                <label>
                  Tipo
                  <select name="tipo" defaultValue="guida">
                    {Object.entries(TIPI_CMS).map(([k, t]) => (
                      <option key={k} value={k}>
                        {t.etichetta} ({t.prefisso}…)
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Slug (minuscole, cifre e trattini)
                  <input name="slug" placeholder="nuova-guida" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" />
                </label>
                <label>
                  Titolo principale (H1)
                  <input name="h1" required maxLength={160} />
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
                  Data prevista
                  <input name="data" type="date" />
                </label>
              </FormAzione>
            )}
          </div>
        </Pannello>
      </div>

      <Pannello titolo={`Inventario · ${intero(r.totale)} contenuti (${intero(r.totaleRegistro)} registro · ${intero(r.totaleCms)} CMS)`}>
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
                {["guida", "glossario", "hub", "settore", "strumento", "soluzione", "funzionalita", "istituzionale"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Stato
              <select name="stato" defaultValue={s("stato") ?? ""}>
                <option value="">tutti</option>
                <option value="pubblicata">pubblicata (registro)</option>
                <option value="in_revisione">in revisione (registro)</option>
                {STATI_CMS.map((t) => (
                  <option key={t} value={t}>
                    {ETICHETTE_STATO[t]} (CMS)
                  </option>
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
                  <th>Online</th>
                  <th>Origine</th>
                  <th>HUB</th>
                  <th>Keyword principale</th>
                  <th>Pr.</th>
                  <th>Pubblicata</th>
                  <th>Aggiornata</th>
                  <th>Navigazione</th>
                  <th>Criticità</th>
                </tr>
              </thead>
              <tbody>
                {r.righe.map((x) => (
                  <tr key={`${x.origine}:${x.id}`}>
                    <td className="mono">
                      <Link href={`/seo-geo/contenuti/${x.id}`} prefetch={false}>
                        {x.url}
                      </Link>
                    </td>
                    <td>{x.tipo}</td>
                    <td>
                      <Badge tono={tonoStato(x.stato)}>{x.stato}</Badge>
                    </td>
                    <td>{x.online ? "sì" : "no"}</td>
                    <td>{x.origine === "registro" ? `registro${x.lotto ? ` · ${x.lotto}` : ""}` : "CMS"}</td>
                    <td>{x.hub ?? "—"}</td>
                    <td>{x.keywordPrincipale}</td>
                    <td>{x.priorita}</td>
                    <td className="nowrap">{x.pubblicataIl ?? "—"}</td>
                    <td className="nowrap">{x.aggiornataIl}</td>
                    <td>{[x.menu ? "menu" : "", x.piede ? "piè di pagina" : ""].filter(Boolean).join(", ") || "HUB e contesto"}</td>
                    <td>{x.criticita.length ? <Badge tono={x.criticita[0].startsWith("ERRORE") ? "errore" : "avviso"}>{x.criticita[0]}</Badge> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="cn-seo-paginazione" aria-label="Pagine dell'inventario">
            {r.pagina > 1 && (
              <Link className="cn-btn" href={link(r.pagina - 1)} prefetch={false}>
                ← Precedente
              </Link>
            )}
            <span>
              Pagina {r.pagina} di {r.pagine}
            </span>
            {r.pagina < r.pagine && (
              <Link className="cn-btn" href={link(r.pagina + 1)} prefetch={false}>
                Successiva →
              </Link>
            )}
          </nav>
        </div>
      </Pannello>
    </>
  );
}
