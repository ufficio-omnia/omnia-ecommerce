import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { statoGa4 } from "@/lib/seo-console/google/configurazione";
import { lettoreCacheGoogle } from "@/lib/seo-console/google/contesto";
import { chiaveGa4, CONVERSIONI, EVENTI_INVIATI_DAL_SITO, righeGa4, tipologiaLanding, type RispostaGa4 } from "@/lib/seo-console/google/ga4";
import { intervalloRapido } from "@/lib/seo-console/google/search-console";
import { aggiornaGa4 } from "../../../azioni/seo-geo";
import { Badge, Pannello } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import { FonteDati, intero, NonConfigurata, percento, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Analytics" };

// GA4 in sola lettura: nessuna modifica a gtag, Consent Mode, GTM o Google Ads. Le conversioni sono solo quelle osservabili.
export default async function PaginaAnalytics({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const giorni = [7, 28, 90, 180, 365].find((g) => String(g) === p.periodo) ?? 28;
  const c = statoGa4(process.env);
  const i = intervalloRapido(giorni as 7, new Date());
  const lettore = await lettoreCacheGoogle();
  const landing = c.stato === "configurata" ? await lettore.leggi<RispostaGa4>(chiaveGa4(c.proprieta, i, { dimensioni: ["landingPagePlusQueryString"], soloOrganico: true })) : null;
  const perSezione = new Map<string, { sessioni: number; utenti: number }>();
  for (const r of landing?.ok ? righeGa4(landing.dati) : []) {
    const t = tipologiaLanding(String(r.landingPagePlusQueryString ?? ""));
    const v = perSezione.get(t) ?? { sessioni: 0, utenti: 0 };
    perSezione.set(t, { sessioni: v.sessioni + Number(r.sessions ?? 0), utenti: v.utenti + Number(r.activeUsers ?? 0) });
  }

  return (
    <>
      <TestataSeoGeo attiva="analytics" titolo="Analytics e conversioni" sottotitolo="Google Analytics 4 tramite Data API, in sola lettura. Dati osservati, attribuiti e non disponibili restano distinti." />
      {c.stato !== "configurata" ? (
        <NonConfigurata titolo="Google Analytics 4" mancanti={c.mancanti} />
      ) : (
        <div className="cn-seo-filtri">
          <FormAzione azione={aggiornaGa4} etichetta="Aggiorna da GA4">
            <input type="hidden" name="periodo" value={giorni} />
          </FormAzione>
        </div>
      )}

      <div className="cn-seo-griglia">
        <Pannello titolo="Traffico organico per sezione del sito">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Sezione</th>
                  <th className="num">Sessioni organiche</th>
                  <th className="num">Utenti</th>
                </tr>
              </thead>
              <tbody>
                {["home", "commerciale", "settore", "guida", "glossario", "strumento"].map((t) => (
                  <tr key={t}>
                    <td>{t}</td>
                    <td className="num">{perSezione.has(t) ? intero(perSezione.get(t)!.sessioni) : "—"}</td>
                    <td className="num">{perSezione.has(t) ? intero(perSezione.get(t)!.utenti) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <FonteDati fonte="GA4, canale «Organic Search»" intervallo={`${i.da} – ${i.a}`} aggiornatoIl={landing?.ok ? landing.acquisitoIl : null} />
          </div>
        </Pannello>

        <Pannello titolo="Conversioni commerciali">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Conversione</th>
                  <th>Fonte</th>
                  <th>Nota</th>
                </tr>
              </thead>
              <tbody>
                {CONVERSIONI.map((x) => (
                  <tr key={x.nome}>
                    <td>{x.nome}</td>
                    <td>{x.fonte === "non disponibile" ? <Badge tono="avviso">non disponibile</Badge> : <Badge>{x.fonte}</Badge>}</td>
                    <td>{x.nota}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cn-seo-fonte">
              Eventi che omnia-ai.it invia oggi a GA4 (verificati nel codice del tag): {EVENTI_INVIATI_DAL_SITO.join(", ")}. Nessuna somma tra GA4 e Stripe, nessuna vendita attribuita al traffico organico. Tasso di coinvolgimento medio: {percento(null)} finché GA4 non è configurato.
            </p>
          </div>
        </Pannello>
      </div>
    </>
  );
}
