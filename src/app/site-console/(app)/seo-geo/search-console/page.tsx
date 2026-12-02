import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { statoSearchConsole, AMBITI_LETTURA } from "@/lib/seo-console/google/configurazione";
import { lettoreCacheGoogle } from "@/lib/seo-console/google/contesto";
import { chiaveSa, intervalloRapido, linkSearchConsole, periodoPrecedente, totali, type RispostaGsc } from "@/lib/seo-console/google/search-console";
import { classificaQuery, ETICHETTE_CLASSI, REGOLE_QUERY, terminiMarchio, type ClasseQuery } from "@/lib/seo-console/classificazione-query";
import { leggiTerminiMarchio } from "@/lib/seo-console/marchio";
import { aggiornaSearchConsole, disattivaTermineMarchio, salvaTermineMarchio } from "../../../azioni/seo-geo";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import { FonteDati, intero, NonConfigurata, percento, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Search Console" };

const GIORNI = [7, 28, 90, 180, 365] as const;

// Search Console: aprire la pagina NON chiama Google. Si leggono i dati già acquisiti (cache); l'acquisizione parte solo con «Aggiorna».
export default async function PaginaSearchConsole({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const giorni = GIORNI.find((g) => String(g) === p.periodo) ?? 28;
  const c = statoSearchConsole(process.env);
  const intervallo = intervalloRapido(giorni, new Date());
  const prec = periodoPrecedente(intervallo);
  const lettore = await lettoreCacheGoogle();
  const cache = (dim: string, i = intervallo) => (c.stato === "configurata" ? lettore.leggi<RispostaGsc>(chiaveSa(c.proprieta, i, [dim])) : Promise.resolve(null));
  const [perQuery, perData, perDataPrec] = await Promise.all([cache("query"), cache("date"), cache("date", prec)]);
  const t = perData?.ok ? totali(perData.dati.rows ?? []) : null;
  const tp = perDataPrec?.ok ? totali(perDataPrec.dati.rows ?? []) : null;
  // FASE 09 M1: termini del marchio decisi dalla console + valori di partenza; «Da verificare» si conta a parte
  const marchio = await leggiTerminiMarchio();
  const termini = terminiMarchio(marchio.termini);
  const idConsole = new Map(marchio.termini.map((t) => [t.termine, t.id]));
  const classifica = (q: string) => classificaQuery(q, REGOLE_QUERY, termini);
  const classi = new Map<ClasseQuery, { clic: number; impressioni: number }>();
  for (const r of perQuery?.ok ? (perQuery.dati.rows ?? []) : []) {
    for (const k of classifica(r.keys?.[0] ?? "").classi) {
      const v = classi.get(k) ?? { clic: 0, impressioni: 0 };
      classi.set(k, { clic: v.clic + r.clicks, impressioni: v.impressioni + r.impressions });
    }
  }

  return (
    <>
      <TestataSeoGeo attiva="search-console" titolo="Search Console" sottotitolo="Clic, impressioni, CTR e posizione media dalle API ufficiali, in sola lettura. Nessuna chiamata all'apertura della pagina." />
      {c.stato !== "configurata" ? (
        <NonConfigurata titolo="Search Console" mancanti={c.mancanti}>
          <p className="cn-seo-fonte">Ambiti richiesti, solo lettura: {AMBITI_LETTURA.join(", ")}. Procedura di attivazione nel documento 41 di SEO_GEO_GROWTH_ENGINE.</p>
        </NonConfigurata>
      ) : (
        <>
          <div className="cn-seo-filtri">
            <nav className="cn-filtri" aria-label="Periodo">
              {GIORNI.map((g) => (
                <Link key={g} href={`/seo-geo/search-console?periodo=${g}`} prefetch={false}>
                  {g === 180 ? "6 mesi" : g === 365 ? "12 mesi" : `${g} giorni`}
                </Link>
              ))}
            </nav>
            <FormAzione azione={aggiornaSearchConsole} etichetta="Aggiorna da Google">
              <input type="hidden" name="periodo" value={giorni} />
            </FormAzione>
            <a className="cn-btn" href={linkSearchConsole(c.proprieta)} target="_blank" rel="noopener noreferrer">
              Apri Search Console
            </a>
          </div>
          <div className="cn-tessere">
            <Tessera etichetta="Clic" valore={t ? intero(t.clic) : "—"} dettaglio={tp ? `periodo precedente ${intero(tp.clic)}` : "non acquisito"} />
            <Tessera etichetta="Impressioni" valore={t ? intero(t.impressioni) : "—"} dettaglio={tp ? `periodo precedente ${intero(tp.impressioni)}` : "non acquisito"} />
            <Tessera etichetta="CTR" valore={t ? percento(t.ctr) : "—"} />
            <Tessera etichetta="Posizione media" valore={t?.posizioneMedia ? t.posizioneMedia.toFixed(1) : "—"} dettaglio="ponderata sulle impressioni" />
          </div>
          <FonteDati fonte="Google Search Console" intervallo={`${intervallo.da} – ${intervallo.a}`} aggiornatoIl={perData?.ok ? perData.acquisitoIl : null} />
          <p className="cn-seo-fonte">Le query rare sono anonimizzate da Google e non compaiono tra le righe: la somma per query è minore del totale del sito.</p>
        </>
      )}

      <div className="cn-seo-griglia">
        <Pannello titolo="Ricerche per classe">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Classe</th>
                  <th className="num">Clic</th>
                  <th className="num">Impressioni</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(ETICHETTE_CLASSI) as ClasseQuery[]).map((k) => (
                  <tr key={k}>
                    <td>{ETICHETTE_CLASSI[k]}</td>
                    <td className="num">{classi.has(k) ? intero(classi.get(k)!.clic) : "—"}</td>
                    <td className="num">{classi.has(k) ? intero(classi.get(k)!.impressioni) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cn-seo-fonte">Una query può stare in più classi. Brand, Non brand e «Da verificare» si escludono a vicenda e non si sommano tra loro. «—» = dati non acquisiti.</p>
          </div>
        </Pannello>
        <Pannello titolo="Marchio: varianti, termini ambigui, esclusioni">
          <div className="cn-pannello-corpo">
            {!marchio.disponibile && <p className="cn-seo-problemi">Tabella dei termini non ancora disponibile (migrazione della FASE 09 non applicata): valgono i soli valori di partenza.</p>}
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Termine</th>
                  <th>Tipo</th>
                  <th>Nota</th>
                  <th>Origine</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {termini.map((t) => (
                  <tr key={`${t.origine}:${t.termine}`}>
                    <td className="mono">{t.termine}</td>
                    <td>
                      <Badge tono={t.tipo === "variante" ? "ok" : t.tipo === "ambiguo" ? "avviso" : "neutro"}>{t.tipo === "variante" ? "variante (brand)" : t.tipo === "ambiguo" ? "da verificare" : "esclusione (non brand)"}</Badge>
                    </td>
                    <td>{t.nota ?? ""}</td>
                    <td>{t.origine === "console" ? "console" : "predefinito"}</td>
                    <td>
                      {t.origine === "console" && idConsole.has(t.termine) && (
                        <FormAzione azione={disattivaTermineMarchio} etichetta="Togli" secondario>
                          <input type="hidden" name="id" value={idConsole.get(t.termine)} />
                        </FormAzione>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cn-seo-fonte">
              Una variante vale anche scritta attaccata o con punteggiatura («omniaia», «omnia-ai.it»). La sola parola «omnia» non basta: è usata da altre aziende, quindi resta «da verificare» finché non la si classifica.
            </p>
            {marchio.disponibile && (
              <FormAzione azione={salvaTermineMarchio} etichetta="Salva il termine">
                <input name="termine" placeholder="termine (es. omnia gare)" maxLength={80} required />
                <select name="tipo" defaultValue="variante" aria-label="Tipo">
                  <option value="variante">variante del marchio (brand)</option>
                  <option value="ambiguo">termine ambiguo (da verificare)</option>
                  <option value="esclusione">esclusione (altra azienda: non brand)</option>
                </select>
                <input name="nota" placeholder="nota (facoltativa)" maxLength={200} />
              </FormAzione>
            )}
          </div>
        </Pannello>
        <Pannello titolo="Regole di classificazione (modificabili in classificazione-query.ts)">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {REGOLE_QUERY.map((r) => (
                  <tr key={r.classe}>
                    <td>{ETICHETTE_CLASSI[r.classe]}</td>
                    <td className="tronca" title={r.re.source}>
                      {r.nota}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>Non brand</td>
                  <td>ogni query senza varianti del marchio e senza termini ambigui (o con un&apos;esclusione)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Pannello>
      </div>

      {perQuery?.ok && (
        <div style={{ marginTop: 14 }}>
          <Pannello titolo="Query principali">
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Query</th>
                    <th>Classi</th>
                    <th className="num">Clic</th>
                    <th className="num">Impressioni</th>
                    <th className="num">CTR</th>
                    <th className="num">Posizione</th>
                  </tr>
                </thead>
                <tbody>
                  {(perQuery.dati.rows ?? []).slice(0, 100).map((r) => (
                    <tr key={r.keys?.[0]}>
                      <td>{r.keys?.[0]}</td>
                      <td>{classifica(r.keys?.[0] ?? "").classi.map((k) => ETICHETTE_CLASSI[k]).join(", ")}</td>
                      <td className="num">{intero(r.clicks)}</td>
                      <td className="num">{intero(r.impressions)}</td>
                      <td className="num">{percento(r.ctr)}</td>
                      <td className="num">{r.position.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Pannello>
        </div>
      )}
    </>
  );
}
