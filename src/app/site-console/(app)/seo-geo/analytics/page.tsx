import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { statoGa4 } from "@/lib/seo-console/google/configurazione";
import { lettoreCacheGoogle } from "@/lib/seo-console/google/contesto";
import { chiaveGa4, CONVERSIONI, EVENTI_INVIATI_DAL_SITO, REPORT_GA4, righeGa4, serieGiornaliera, tipologiaLanding, type NomeReportGa4, type RispostaGa4 } from "@/lib/seo-console/google/ga4";
import { intervalloRapido, periodoPrecedente } from "@/lib/seo-console/google/search-console";
import { aggiornaGa4 } from "../../../azioni/seo-geo";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import GraficoAndamento from "../../../_componenti/seo-geo/grafico-andamento";
import { FonteDati, intero, NonConfigurata, percento, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Analytics" };

const GIORNI = [7, 28, 90, 180, 365] as const;
const SEZIONI = ["home", "commerciale", "settore", "guida", "glossario", "strumento", "altro"] as const;

// GA4 in sola lettura (Data API): nessuna modifica a gtag, Consent Mode, GTM o Google Ads. Aprire la pagina non chiama Google: si leggono i
// report acquisiti con «Aggiorna da GA4». Le conversioni sono solo quelle osservabili; nessuna somma con Stripe.
export default async function PaginaAnalytics({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const giorni = GIORNI.find((g) => String(g) === p.periodo) ?? 28;
  const c = statoGa4(process.env);
  const i = intervalloRapido(giorni, new Date());
  const prec = periodoPrecedente(i);
  const lettore = await lettoreCacheGoogle();
  const configurata = c.stato === "configurata";
  const leggi = async (nome: NomeReportGa4, intervallo = i) => (configurata ? await lettore.leggi<RispostaGa4>(chiaveGa4(c.proprieta, intervallo, REPORT_GA4[nome])) : null);
  const [totSito, totOrg, andamento, andamentoPrec, landing, dispositivi, paesi, canali] = await Promise.all([
    leggi("totaleSito"),
    leggi("totaleOrganico"),
    leggi("andamento"),
    leggi("andamento", prec),
    leggi("landing"),
    leggi("dispositivi"),
    leggi("paesi"),
    leggi("canali"),
  ]);
  const righe = (r: typeof landing) => (r?.ok ? righeGa4(r.dati) : []);
  const tSito = righe(totSito)[0] ?? null;
  const tOrg = righe(totOrg)[0] ?? null;
  const num = (x: Record<string, string | number | null> | null, k: string) => (x && typeof x[k] === "number" ? (x[k] as number) : null);
  const perSezione = new Map<string, { sessioni: number; utenti: number }>();
  for (const r of righe(landing)) {
    const t = tipologiaLanding(String(r.landingPagePlusQueryString ?? ""));
    const v = perSezione.get(t) ?? { sessioni: 0, utenti: 0 };
    perSezione.set(t, { sessioni: v.sessioni + Number(r.sessions ?? 0), utenti: v.utenti + Number(r.activeUsers ?? 0) });
  }
  const ordina = (rs: Record<string, string | number | null>[]) => [...rs].sort((a, b) => Number(b.sessions ?? 0) - Number(a.sessions ?? 0));
  const sessioniOrg = num(tOrg, "sessions");
  const sessioniSito = num(tSito, "sessions");

  return (
    <>
      <TestataSeoGeo attiva="analytics" titolo="Analytics e conversioni" sottotitolo="Google Analytics 4 tramite Data API, in sola lettura. Dati osservati, attribuiti e non disponibili restano distinti." />
      {!configurata ? (
        <NonConfigurata titolo="Google Analytics 4" mancanti={c.mancanti} />
      ) : (
        <>
          <div className="cn-seo-filtri">
            <nav className="cn-filtri" aria-label="Periodo">
              {GIORNI.map((g) => (
                <Link key={g} href={`/seo-geo/analytics?periodo=${g}`} prefetch={false} aria-current={g === giorni ? "page" : undefined}>
                  {g === 180 ? "6 mesi" : g === 365 ? "12 mesi" : `${g} giorni`}
                </Link>
              ))}
            </nav>
            <FormAzione azione={aggiornaGa4} etichetta="Aggiorna da GA4">
              <input type="hidden" name="periodo" value={giorni} />
            </FormAzione>
          </div>
          <div className="cn-tessere">
            <Tessera etichetta="Sessioni organiche" valore={sessioniOrg === null ? "—" : intero(sessioniOrg)} dettaglio={sessioniSito !== null && sessioniOrg !== null && sessioniSito > 0 ? `${percento(sessioniOrg / sessioniSito)} delle sessioni del sito (${intero(sessioniSito)})` : "non acquisito"} />
            <Tessera etichetta="Utenti organici" valore={num(tOrg, "activeUsers") === null ? "—" : intero(num(tOrg, "activeUsers")!)} />
            <Tessera etichetta="Tasso di coinvolgimento (organico)" valore={percento(num(tOrg, "engagementRate"))} dettaglio="misurato da GA4" />
            <Tessera etichetta="Eventi chiave (organico)" valore={num(tOrg, "keyEvents") === null ? "—" : intero(num(tOrg, "keyEvents")!)} dettaglio="solo gli eventi chiave configurati nella proprietà" />
          </div>
          <FonteDati fonte="GA4 Data API" intervallo={`${i.da} – ${i.a}`} aggiornatoIl={totOrg?.ok ? totOrg.acquisitoIl : null} />
        </>
      )}

      {configurata && (
        <div style={{ marginTop: 14 }}>
          <Pannello titolo="Andamento delle sessioni organiche">
            <div className="cn-pannello-corpo">
              <GraficoAndamento
                titolo={`Sessioni organiche per giorno, ${i.da} – ${i.a}`}
                corrente={andamento?.ok ? serieGiornaliera(andamento.dati, "sessions", i) : []}
                precedente={andamentoPrec?.ok ? serieGiornaliera(andamentoPrec.dati, "sessions", prec) : []}
              />
            </div>
          </Pannello>
        </div>
      )}

      <div className="cn-seo-griglia">
        <Pannello titolo="Traffico organico per tipologia di pagina">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Tipologia</th>
                  <th className="num">Sessioni organiche</th>
                  <th className="num">Utenti</th>
                </tr>
              </thead>
              <tbody>
                {SEZIONI.map((t) => (
                  <tr key={t}>
                    <td>{t}</td>
                    <td className="num">{perSezione.has(t) ? intero(perSezione.get(t)!.sessioni) : "—"}</td>
                    <td className="num">{perSezione.has(t) ? intero(perSezione.get(t)!.utenti) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <FonteDati fonte="GA4, canale «Organic Search», per landing page" intervallo={`${i.da} – ${i.a}`} aggiornatoIl={landing?.ok ? landing.acquisitoIl : null} />
          </div>
        </Pannello>
        <Pannello titolo="Canali (tutto il sito)">
          <div className="cn-pannello-corpo">
            <TabellaDimensione righe={ordina(righe(canali))} dimensione="sessionDefaultChannelGroup" etichetta="Canale" />
          </div>
        </Pannello>
        <Pannello titolo="Dispositivi (organico)">
          <div className="cn-pannello-corpo">
            <TabellaDimensione righe={ordina(righe(dispositivi))} dimensione="deviceCategory" etichetta="Dispositivo" />
          </div>
        </Pannello>
        <Pannello titolo="Provenienza geografica (organico)">
          <div className="cn-pannello-corpo">
            <TabellaDimensione righe={ordina(righe(paesi)).slice(0, 15)} dimensione="country" etichetta="Paese" />
          </div>
        </Pannello>
      </div>

      <div style={{ marginTop: 14 }}>
        <Pannello titolo="Landing page organiche">
          <div className="cn-scorri">
            <TabellaDimensione righe={ordina(righe(landing)).slice(0, 50)} dimensione="landingPagePlusQueryString" etichetta="Landing page" mono />
          </div>
        </Pannello>
      </div>

      <div style={{ marginTop: 14 }}>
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
              Eventi che omnia-ai.it invia oggi a GA4 (verificati nel codice del tag): {EVENTI_INVIATI_DAL_SITO.join(", ")}. Nessuna somma tra GA4 e Stripe, nessuna vendita attribuita al traffico organico. Il tracciamento non si modifica da qui.
            </p>
          </div>
        </Pannello>
      </div>
    </>
  );
}

function TabellaDimensione({ righe, dimensione, etichetta, mono = false }: { righe: Record<string, string | number | null>[]; dimensione: string; etichetta: string; mono?: boolean }) {
  if (righe.length === 0) return <p className="cn-seo-fonte">Non acquisito: premi «Aggiorna da GA4».</p>;
  const totale = righe.reduce((a, r) => a + Number(r.sessions ?? 0), 0);
  return (
    <table className="cn-tab">
      <thead>
        <tr>
          <th>{etichetta}</th>
          <th className="num">Sessioni</th>
          <th className="num">Quota</th>
          <th className="num">Utenti</th>
          <th className="num">Coinvolgimento</th>
        </tr>
      </thead>
      <tbody>
        {righe.map((r) => (
          <tr key={String(r[dimensione])}>
            <td className={mono ? "mono" : undefined}>{String(r[dimensione] ?? "(non impostato)")}</td>
            <td className="num">{intero(Number(r.sessions ?? 0))}</td>
            <td className="num">{totale ? percento(Number(r.sessions ?? 0) / totale) : "—"}</td>
            <td className="num">{intero(Number(r.activeUsers ?? 0))}</td>
            <td className="num">{percento(typeof r.engagementRate === "number" ? r.engagementRate : null)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
