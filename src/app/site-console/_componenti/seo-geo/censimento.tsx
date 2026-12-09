import Link from "next/link";
import { ETICHETTA_LIVELLO_EVIDENZA } from "@/lib/seo-console/concorrenti/contenuto";
import { censimento, coperturaCensimento, paginaDaRiga, type StatoEsplorazione } from "@/lib/seo-console/concorrenti/esplorazione";
import { ETICHETTE_TIPO_CONTENUTO, tipoContenuto } from "@/lib/seo-console/concorrenti/ingresso-crescita";
import { attendibilitaDi, ETICHETTE_ATTENDIBILITA, ETICHETTE_TIPO_PAGINA, linguaItaliana, tipoPagina, VERSIONE_TIPO_PAGINA } from "@/lib/seo-console/concorrenti/tipo-pagina";
import type { EsplorazioneDb, FiltroPagine, PaginaConcorrenteDb } from "@/lib/seo-console/intelligence-db";
import { Badge, Pannello, Tessera } from "../elementi";

const quando = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");
const ETICHETTE_ESCLUSIONE: Record<string, string> = {
  fuori_sezione: "fuori dalla sezione del perimetro",
  host_diverso: "su un altro host",
  percorso_escluso: "in un percorso escluso",
  url_non_valido: "URL non valido o con codifiche ambigue",
  vietato_robots: "vietate da robots.txt",
  redirect_fuori_perimetro: "redirect verso pagine fuori perimetro",
};

/**
 * AUT-1 BIS — censimento di un concorrente in console: sitemap e loro stato, URL dichiarati / acquisiti, pagine lette, errori,
 * esclusioni, copertura, limiti raggiunti, distribuzione per sezione, ultima acquisizione; elenco delle pagine con ricerca, filtri e
 * paginazione SUL SERVER (nessun aggiornamento automatico), dettaglio di una pagina, esportazione CSV con gli stessi filtri.
 */
export function Censimento({
  id,
  ultima,
  conteggi,
  elenco,
  filtro,
  dettaglio,
}: {
  id: string;
  ultima: EsplorazioneDb | null;
  conteggi: { attive: number; lette: number; rimosse: number };
  elenco: { righe: PaginaConcorrenteDb[]; totale: number; disponibile: boolean };
  filtro: Required<Pick<FiltroPagine, "pagina" | "perPagina">> & FiltroPagine;
  dettaglio: PaginaConcorrenteDb | null;
}) {
  const r = ultima?.riepilogo ?? null;
  const cp = (ultima?.checkpoint ?? null) as StatoEsplorazione | null;
  const cens = cp ? censimento(cp) : null;
  const eventiSitemap = new Map((ultima?.eventi ?? []).filter((e) => e.tipo === "sitemap").map((e) => [e.url, e.esito]));
  const errori = new Map((cp?.errori ?? []).map((e) => [e.url, e.motivo]));
  // AUT-1 QUATER: copertura delle letture rispetto al PERIMETRO dell'ultima esplorazione, non all'archivio storico della cache
  const cop = coperturaCensimento(r, conteggi);
  const limiti = [
    cp?.sitemapNonLette ? `${cp.sitemapNonLette} sitemap non lette (limite sitemap)` : null,
    cp?.urlTroncati ? `elenco degli URL troncato (limite di ${ultima?.limiti?.maxUrl ?? "—"} URL)` : null,
    r && ultima?.limiti && r.pagineLette >= ultima.limiti.maxPagine ? `pagine lette al limite (${ultima.limiti.maxPagine})` : null,
  ].filter(Boolean) as string[];
  const pagine = Math.max(1, Math.ceil(elenco.totale / filtro.perPagina));
  const qs = (x: Partial<Record<string, string | number | undefined>>) => {
    const p = new URLSearchParams();
    const tutto = { q: filtro.q, famiglia: filtro.famiglia, stato: filtro.stato, pagina: String(filtro.pagina), ...x };
    for (const [k, v] of Object.entries(tutto)) if (v !== undefined && v !== "" && !(k === "stato" && v === "tutte") && !(k === "pagina" && v === "1")) p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  const esporta = `/seo-geo/concorrenti/${id}/esporta${qs({ pagina: undefined })}`;
  return (
    <>
      <Pannello titolo="Censimento del sito">
        <div className="cn-pannello-corpo">
          {!ultima ? (
            <p>Nessuna esplorazione completata: il censimento comparirà dopo la prima (che costituirà la baseline iniziale).</p>
          ) : (
            <>
              <div className="cn-tessere">
                <Tessera etichetta="Archivio storico complessivo" valore={cop.archivio} dettaglio={`URL attivi in cache da tutte le esplorazioni, anche fuori dal perimetro attuale; ${cop.archivioLette} con contenuto letto${conteggi.rimosse ? ` · ${conteggi.rimosse} rimossi` : ""}`} />
                <Tessera etichetta="URL nel perimetro corrente" valore={cop.perimetro} dettaglio={`nelle ${r?.sitemapLette ?? 0} sitemap lette dell'ultima esplorazione${r?.urlTroncati ? " (troncato)" : ""}`} />
                <Tessera etichetta="Pagine lette nell'esplorazione corrente" valore={cop.lette} dettaglio={`copertura ${cop.percentuale.toLocaleString("it-IT")}% degli URL nel perimetro corrente`} tono={cop.lette ? "ok" : "avviso"} />
                <Tessera etichetta="Pagine con evidenze aggiornate" valore={cop.conEvidenze ?? "—"} dettaglio={cop.conEvidenze === null ? "esplorazione precedente ad AUT-1 BIS: evidenze non disponibili" : "lette in questa esplorazione con le regole AUT-1 BIS (funzionalità con livello ed estratto)"} />
                <Tessera etichetta="Errori" valore={r?.errori ?? 0} dettaglio={`${r?.sitemapErrate ?? [...errori.keys()].filter((u) => cp?.sitemapLette.includes(u)).length} su sitemap`} tono={r?.errori ? "avviso" : "ok"} />
              </div>
              <ul className="cn-seo-elenco">
                <li>
                  Ultima acquisizione: {quando(ultima.completata_il)} · versione {ultima.versione} · perimetro: {r?.perimetro ?? "dominio intero"}
                </li>
                <li>
                  Censimento: {cens?.completo ? <Badge tono="ok">completo</Badge> : <Badge tono="avviso">incompleto</Badge>} {cens && !cens.completo && <span className="cn-seo-fonte">{cens.motivi.join("; ")}</span>}
                </li>
                <li>Limiti raggiunti: {limiti.length ? limiti.join(" · ") : "nessuno"}</li>
                <li>
                  Esclusioni:{" "}
                  {r?.esclusioni && Object.keys(r.esclusioni).length
                    ? Object.entries(r.esclusioni)
                        .map(([k, n]) => `${n} URL ${ETICHETTE_ESCLUSIONE[k] ?? k}`)
                        .join(" · ")
                    : r?.versione
                      ? "nessuna"
                      : "non registrate (esplorazione precedente ad AUT-1 BIS)"}
                </li>
              </ul>
              <details open={(cp?.sitemapLette.length ?? 0) <= 12}>
                <summary>Sitemap e loro stato ({cp?.sitemapLette.length ?? 0} lette{cp?.sitemapNonLette ? `, ${cp.sitemapNonLette} non lette` : ""})</summary>
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>Sitemap</th>
                      <th>Stato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(cp?.sitemapLette ?? []).map((u) => (
                      <tr key={u}>
                        <td className="mono">{u}</td>
                        <td>{errori.has(u) ? <Badge tono="avviso">errore: {errori.get(u)}</Badge> : <Badge tono="ok">{eventiSitemap.get(u) ?? "letta"}</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
              <details>
                <summary>Distribuzione per sezione ({r?.famiglie.length ?? 0} sezioni principali)</summary>
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>Sezione</th>
                      <th>Tipo di contenuto</th>
                      <th>URL</th>
                      <th>lastmod ultimi 90 gg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(r?.famiglie ?? []).map((f) => (
                      <tr key={f.famiglia}>
                        <td className="mono">{f.famiglia}</td>
                        <td>{ETICHETTE_TIPO_CONTENUTO[tipoContenuto(f.famiglia)]}</td>
                        <td>{f.url}</td>
                        <td>{f.ultimi90}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          )}
        </div>
      </Pannello>
      <Pannello titolo="Pagine del concorrente">
        <div className="cn-pannello-corpo">
          <form method="get" className="cn-seo-filtri" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
            <label>
              Cerca nell&apos;URL
              <input name="q" defaultValue={filtro.q ?? ""} maxLength={120} />
            </label>
            <label>
              Sezione
              <select name="famiglia" defaultValue={filtro.famiglia ?? ""}>
                <option value="">tutte</option>
                {(r?.famiglie ?? []).map((f) => (
                  <option key={f.famiglia} value={f.famiglia}>
                    {f.famiglia}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Stato
              <select name="stato" defaultValue={filtro.stato ?? "tutte"}>
                <option value="tutte">tutte</option>
                <option value="lette">lette</option>
                <option value="da_leggere">acquisite, non lette</option>
                <option value="rimosse">rimosse</option>
              </select>
            </label>
            <button className="cn-btn" type="submit">
              Filtra
            </button>
            <a className="cn-btn" href={esporta} rel="nofollow">
              Esporta CSV
            </a>
          </form>
          <p className="cn-seo-fonte">
            {elenco.disponibile ? `${elenco.totale} pagine trovate · pagina ${filtro.pagina} di ${pagine}` : "Elenco non disponibile."} Gli URL sono pubblici e NON pagine indicizzate da Google.
          </p>
          <table className="cn-tab">
            <thead>
              <tr>
                <th>URL</th>
                <th>Sezione</th>
                <th>Title</th>
                <th>lastmod</th>
                <th>Letta</th>
                <th>Stato</th>
              </tr>
            </thead>
            <tbody>
              {elenco.righe.map((x) => {
                const p = x.dati ? paginaDaRiga(x) : null;
                return (
                  <tr key={x.url}>
                    <td className="mono">
                      <Link href={`/seo-geo/concorrenti/${id}${qs({ url: x.url })}`} prefetch={false}>
                        {x.url}
                      </Link>
                    </td>
                    <td className="mono">{x.famiglia}</td>
                    <td>{p?.title ?? "—"}</td>
                    <td>{x.lastmod ?? "—"}</td>
                    <td>{quando(x.letta_il)}</td>
                    <td>{!x.attiva ? <Badge tono="avviso">rimossa</Badge> : x.iniezione.length ? <Badge tono="avviso">testo sospetto</Badge> : x.dati ? <Badge tono="ok">letta</Badge> : <Badge>acquisita</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            {filtro.pagina > 1 && (
              <Link className="cn-btn" href={`/seo-geo/concorrenti/${id}${qs({ pagina: filtro.pagina - 1 })}`} prefetch={false}>
                ← Precedenti
              </Link>
            )}
            {filtro.pagina < pagine && (
              <Link className="cn-btn" href={`/seo-geo/concorrenti/${id}${qs({ pagina: filtro.pagina + 1 })}`} prefetch={false}>
                Successive →
              </Link>
            )}
          </div>
        </div>
      </Pannello>
      {dettaglio && <DettaglioPagina id={id} riga={dettaglio} indietro={`/seo-geo/concorrenti/${id}${qs({})}`} />}
    </>
  );
}

function DettaglioPagina({ riga, indietro }: { id: string; riga: PaginaConcorrenteDb; indietro: string }) {
  const p = riga.dati ? paginaDaRiga(riga) : null;
  const voce = (etichetta: string, valore: React.ReactNode) => (
    <li>
      <b>{etichetta}:</b> {valore}
    </li>
  );
  return (
    <Pannello
      titolo="Dettaglio della pagina"
      azioni={
        <Link className="cn-btn" href={indietro} prefetch={false}>
          Chiudi
        </Link>
      }
    >
      <div className="cn-pannello-corpo">
        <ul className="cn-seo-elenco">
          {voce(
            "URL",
            <a href={riga.url} target="_blank" rel="noopener noreferrer nofollow" className="mono">
              {riga.url}
            </a>,
          )}
          {voce("Sezione", `${riga.famiglia} (${ETICHETTE_TIPO_CONTENUTO[tipoContenuto(riga.url)]})`)}
          {voce("lastmod dichiarato", riga.lastmod ?? "—")}
          {voce("Vista per la prima volta", quando(riga.prima_vista_il))}
          {voce("Letta il", quando(riga.letta_il))}
          {!riga.attiva && voce("Rimossa il", quando(riga.rimossa_il))}
          {!p ? (
            <li>Pagina acquisita dalla sitemap ma non ancora letta: nessun contenuto.</li>
          ) : (
            <>
              {voce("Title", p.title ?? "—")}
              {voce("H1", p.h1.join(" · ") || "—")}
              {voce("H2", p.h2.join(" · ") || "—")}
              {p.h3?.length ? voce("H3", p.h3.join(" · ")) : null}
              {voce("Description", p.description ?? "—")}
              {voce("Canonical", p.canonical ? `${p.canonical}${p.canonicalFuoriPerimetro ? " (fuori dal perimetro)" : ""}` : "—")}
              {voce("Lingua", p.lingua ?? "—")}
              {voce("Dati strutturati", p.jsonLd.join(", ") || "nessuno")}
              {voce("Link interni", p.linkInterni)}
              {p.evidenze ? voce("Parole del contenuto principale", p.parole) : voce("Parole (conteggio storico sul testo integrale della pagina, precedente ad AUT-1 BIS)", p.parole)}
              {(() => {
                const t = tipoPagina({ url: riga.url, title: p.title, h1: p.h1, jsonLd: p.jsonLd });
                const att = linguaItaliana(p.lingua) ? attendibilitaDi(t.tipo) : "non_attendibile";
                return voce("Tipologia della pagina", `${ETICHETTE_TIPO_PAGINA[t.tipo]} (${t.regola}) · evidenze: ${ETICHETTE_ATTENDIBILITA[att]}${linguaItaliana(p.lingua) ? "" : ` — lingua «${p.lingua}»`} · classificazione ${VERSIONE_TIPO_PAGINA}, derivata in lettura`);
              })()}
              {riga.iniezione.length > 0 && voce("Testo sospetto", <Badge tono="avviso">pagina esclusa dai modelli</Badge>)}
              <li>
                <b>Funzionalità ed evidenze testuali:</b>
                {p.evidenze ? (
                  p.evidenze.length ? (
                    <ul>
                      {p.evidenze.map((e) => (
                        <li key={e.nome}>
                          <Badge tono={e.livello === "verificabile" ? "ok" : e.livello === "menu" ? "neutro" : "accento"}>{ETICHETTA_LIVELLO_EVIDENZA[e.livello]}</Badge> {e.nome} — «{e.estratto}» <span className="cn-seo-fonte">({e.provenienza}, {e.data})</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    " nessuna"
                  )
                ) : (
                  <span className="cn-seo-fonte"> pagina letta prima di AUT-1 BIS: {p.funzionalita.length ? `conteggio di allora «${p.funzionalita.join(", ")}» (testo integrale con i menu, non attendibile)` : "nessuna"}; per i livelli serve una nuova acquisizione autorizzata.</span>
                )}
              </li>
            </>
          )}
        </ul>
      </div>
    </Pannello>
  );
}
