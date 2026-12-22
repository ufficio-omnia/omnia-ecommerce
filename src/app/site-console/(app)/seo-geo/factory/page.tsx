import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { elencoLotti } from "@/lib/seo-console/factory/server";
import { FUORI_A1, LOTTI_PROPOSTI, totaliProposta } from "@/lib/seo-console/factory/primo-lotto";
import { descrizioneHero, descrizioniTroppoSimili } from "@/lib/seo-console/visual/piano";
import { DIMENSIONI_LOTTO, ETICHETTA_GENERE, MARGINE_PAGINA_PREDEFINITO, PREVENTIVO_GENERE, riservaVoce, scenari, titoloPulito } from "@/lib/seo-console/factory/regole";
import { approvaOpportunitaProposta, creaLottoDaProposta, creaLottoPersonalizzato } from "../../../azioni/seo-factory";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Editorial Factory" };

const usd = (n: number) => `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
const quando = (s: string | null) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");
const TONO: Record<string, "ok" | "avviso" | "errore" | "neutro"> = { preparato: "neutro", in_corso: "ok", fermato: "avviso", concluso: "neutro", annullato: "neutro" };
const ETICHETTA: Record<string, string> = { preparato: "preparato (nessuna spesa)", in_corso: "in corso", fermato: "fermato", concluso: "concluso", annullato: "annullato" };

// EDITORIAL FACTORY (report 85): lotti editoriali da 5, 10, 20, 50 pagine o personalizzati. Un lotto nasce «preparato» (nessuna spesa);
// la persona autorizza il tetto; l'esecutore lavora da solo (cron) un passo alla volta; fatti, figure e pagine si approvano nel centro
// di revisione del lotto; la pubblicazione è una decisione ancora separata.
export default async function PaginaFactory() {
  await richiediAdminPagina();
  const db = await createClient();
  const { disponibile, lotti } = await elencoLotti(db);
  const { data: opp } = disponibile ? await db.from("seo_opportunita").select("id, titolo, tipo, url_proposto, keyword, priorita").eq("stato", "pianificata").not("url_proposto", "is", null).order("priorita").limit(200) : { data: [] };
  const approvate = (opp ?? []) as { id: string; titolo: string; tipo: string; url_proposto: string; keyword: string | null; priorita: string }[];
  const t = totaliProposta();
  const cron = process.env.SEO_LOTTI_CRON === "1";
  return (
    <>
      <TestataSeoGeo
        attiva="factory"
        titolo="Editorial Factory"
        sottotitolo="Produzione editoriale a lotti: l'esecutore avanza da solo, anche a browser chiuso; le persone autorizzano la spesa, approvano fatti, figure e pagine e decidono la pubblicazione, in tre passaggi separati."
      />
      {!disponibile && (
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle dei lotti non sono presenti in questo database: la migrazione 0156 non è applicata.</p>
        </div>
      )}
      <div className="cn-tessere">
        <Tessera etichetta="Esecutore automatico" valore={cron ? "acceso" : "spento"} dettaglio={cron ? "un giro al minuto (Vercel Cron)" : "SEO_LOTTI_CRON non impostata: i lotti non avanzano"} tono={cron ? "neutro" : "avviso"} />
        <Tessera etichetta="Lotti in corso" valore={lotti.filter((l) => l.stato === "in_corso").length} dettaglio={`${lotti.length} lotti in tutto`} />
        <Tessera etichetta="Pagine concluse" valore={lotti.reduce((s, l) => s + l.concluse, 0)} dettaglio="bozze pronte per la revisione" />
        <Tessera etichetta="Spesa dei lotti" valore={usd(lotti.reduce((s, l) => s + l.speso, 0))} dettaglio="stime finché non arriva il costo effettivo" />
      </div>

      <Pannello titolo={`Lotti (${lotti.length})`}>
        <div className="cn-pannello-corpo">
          {lotti.length === 0 ? (
            <p className="cn-seo-fonte">Nessun lotto. Creane uno da una proposta qui sotto o dalle opportunità approvate.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Lotto</th>
                    <th>Stato</th>
                    <th className="num">Pagine</th>
                    <th className="num">Concluse</th>
                    <th className="num">Riserva</th>
                    <th className="num">Tetto</th>
                    <th className="num">Spesa</th>
                    <th>Ultimo giro</th>
                  </tr>
                </thead>
                <tbody>
                  {lotti.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <Link href={`/seo-geo/factory/${l.id}`} prefetch={false}>
                          {l.titolo}
                        </Link>
                        {l.motivo_stato ? <div className="cn-seo-fonte">{l.motivo_stato.slice(0, 160)}</div> : null}
                      </td>
                      <td>
                        <Badge tono={TONO[l.stato]}>{ETICHETTA[l.stato]}</Badge>
                      </td>
                      <td className="num">{l.voci}</td>
                      <td className="num">{l.concluse}</td>
                      <td className="num">{usd(l.stima_usd)}</td>
                      <td className="num">{l.tetto_usd ? usd(l.tetto_usd) : "—"}</td>
                      <td className="num">{usd(l.speso)}</td>
                      <td>{quando(l.ultimo_giro_il)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Pannello>

      <Pannello titolo={`Proposta dei primi lotti: ${t.nuove} pagine nuove + ${t.miglioramenti} miglioramenti (${t.interventi} interventi)`}>
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">
            Dall&apos;allegato A del report 83, ricontrollata il 20/12/2026 sulle opportunità rilevate. Nessun lotto nasce da sé: per ognuno servono l&apos;approvazione delle sue opportunità (elencate), poi la creazione,
            poi l&apos;autorizzazione della spesa. Vincolo V1: nessuna pagina dedicata a singole gare.
          </p>
          {LOTTI_PROPOSTI.map((p) => {
            const stime = p.voci.map((v) => PREVENTIVO_GENERE[v.genere]);
            const sc = scenari(stime);
            const simili = descrizioniTroppoSimili(p.voci.filter((v) => v.genere !== "glossario" && v.genere !== "revisione_registro").map((v) => ({ url: v.url, descrizione: descrizioneHero(v.titolo, { keyword: v.keyword, url: v.url }) })));
            return (
              <details key={p.chiave} className="cn-seo-stato" style={{ display: "block" }}>
                <summary>
                  <strong>{p.titolo}</strong> · {p.voci.length} pagine · realistico {usd(sc.realistico)} · prudenziale {usd(sc.prudenziale)} · massimo {usd(sc.massimo)} · riserva prudente (tetto minimo) {usd(p.voci.reduce((s, v) => s + riservaVoce(v.genere, MARGINE_PAGINA_PREDEFINITO), 0))}
                </summary>
                <p className="cn-seo-fonte">{p.obiettivo}</p>
                {simili.length > 0 && (
                  <p className="cn-seo-fonte">
                    <Badge tono="avviso">immagini simili</Badge> {simili.map((x) => `${x.a} ↔ ${x.b} (${Math.round(x.somiglianza * 100)}%)`).join(" · ")}
                  </p>
                )}
                <div className="cn-scorri">
                  <table className="cn-tab">
                    <thead>
                      <tr>
                        <th>Pagina</th>
                        <th>Tipo</th>
                        <th>Keyword</th>
                        <th className="num">Pr.</th>
                        <th>Visual</th>
                        <th className="num">Realistico</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.voci.map((v) => (
                        <tr key={v.url}>
                          <td>
                            {v.titolo}
                            <div className="cn-seo-codice">{v.url}</div>
                            {v.nota ? <div className="cn-seo-fonte">{v.nota}</div> : null}
                          </td>
                          <td>{ETICHETTA_GENERE[v.genere]}</td>
                          <td>{v.keyword}</td>
                          <td className="num">P{v.priorita}</td>
                          <td>{v.visual}</td>
                          <td className="num">{usd(PREVENTIVO_GENERE[v.genere])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {p.chiave === "commerciale" && <p className="cn-seo-fonte">Fuori dal percorso A1: {FUORI_A1.map((f) => `${f.url} — ${f.motivo}`).join("; ")}.</p>}
                <div className="cn-seo-griglia">
                  <FormAzione azione={approvaOpportunitaProposta} etichetta="Approva le opportunità di questo lotto" secondario>
                    <input type="hidden" name="proposta" value={p.chiave} />
                    <label>
                      Conferma (la frase con il numero esatto compare al primo invio)
                      <input name="conferma" autoComplete="off" />
                    </label>
                  </FormAzione>
                  <FormAzione azione={creaLottoDaProposta} etichetta="Crea questo lotto (nessuna spesa)">
                    <input type="hidden" name="proposta" value={p.chiave} />
                    <label>
                      Pagine elaborate insieme
                      <select name="concorrenza" defaultValue="2">
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                      </select>
                    </label>
                  </FormAzione>
                </div>
              </details>
            );
          })}
        </div>
      </Pannello>

      <Pannello titolo={`Lotto personalizzato dalle opportunità approvate (${approvate.length})`}>
        <div className="cn-pannello-corpo">
          <FormAzione azione={creaLottoPersonalizzato} etichetta="Crea il lotto (nessuna spesa)">
            <label>
              Titolo
              <input name="titolo" required maxLength={160} />
            </label>
            <label>
              Obiettivo
              <input name="obiettivo" maxLength={1000} />
            </label>
            <label>
              Dimensione
              <select name="dimensione" defaultValue="5">
                {DIMENSIONI_LOTTO.map((n) => (
                  <option key={n} value={n}>
                    {n} pagine
                  </option>
                ))}
                {Array.from({ length: 50 }, (_, i) => i + 1)
                  .filter((n) => !(DIMENSIONI_LOTTO as readonly number[]).includes(n))
                  .map((n) => (
                    <option key={n} value={n}>
                      {n} (personalizzato)
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Pagine elaborate insieme
              <select name="concorrenza" defaultValue="2">
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </label>
            {approvate.length === 0 ? (
              <p className="cn-seo-fonte">Nessuna opportunità approvata con un URL proposto.</p>
            ) : (
              <div className="cn-scorri">
                <table className="cn-tab">
                  <tbody>
                    {approvate.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <input type="checkbox" name="opportunita" value={o.id} aria-label={titoloPulito(o.titolo)} />
                        </td>
                        <td>
                          {titoloPulito(o.titolo)}
                          <div className="cn-seo-codice">{o.url_proposto}</div>
                        </td>
                        <td>{o.keyword ?? "—"}</td>
                        <td>{o.priorita}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </FormAzione>
        </div>
      </Pannello>
    </>
  );
}
