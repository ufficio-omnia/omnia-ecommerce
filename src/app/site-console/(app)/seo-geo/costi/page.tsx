import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { AMBITI_LETTURA, credenzialiGoogle, statoGa4, statoSearchConsole, VARIABILI } from "@/lib/seo-console/google/configurazione";
import { cartellaKeyword } from "@/lib/seo-console/keyword/archivio";
import { TETTI_GIORNALIERI } from "@/lib/seo-console/google/chiamate";
import { lettoreCacheGoogle } from "@/lib/seo-console/google/contesto";
import { cartellaCms } from "@/lib/seo-console/cms/archivio";
import { BUDGET } from "@/lib/seo-console/futuro";
import { statoInstallazione } from "@/lib/seo-console/installazione";
import { Badge, Pannello } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Costi e configurazione" };

// Stato delle integrazioni (variabili per NOME, mai valori), quote delle API in questa istanza del server, costi e budget.
export default async function PaginaCosti() {
  await richiediAdminPagina();
  const gsc = statoSearchConsole(process.env);
  const ga4 = statoGa4(process.env);
  const lettore = await lettoreCacheGoogle();
  const quote = await lettore.quote();
  const presente = (n: string) => Boolean(process.env[n]?.trim());
  const metodo = credenzialiGoogle(process.env).metodo ?? null;
  const variabili = [
    VARIABILI.metodo,
    VARIABILI.serviceAccount,
    ...(metodo === "chiave" ? [VARIABILI.chiavePrivata] : [VARIABILI.numeroProgetto, VARIABILI.pool, VARIABILI.provider]),
    VARIABILI.proprietaSearchConsole,
    VARIABILI.proprietaGa4,
    "SEO_CMS_PUBBLICO",
    "SEO_VERIFICA_BASE",
    "SEO_KEYWORD_ARCHIVIO (solo locale)",
    "SEO_CMS_ARCHIVIO_LOCALE (solo locale)",
  ];
  const kw = cartellaKeyword(process.env) ? "file locale (sviluppo)" : "Supabase";
  const cms = cartellaCms(process.env) ? "file locale (sviluppo)" : "Supabase";
  const inst = cartellaCms(process.env) ? null : await statoInstallazione();
  return (
    <>
      <TestataSeoGeo attiva="costi" titolo="Costi e configurazione" sottotitolo="Integrazioni, permessi, quote e consumi. Nessun servizio a pagamento attivo." />
      <div className="cn-seo-griglia" style={{ marginTop: 0 }}>
        <Pannello titolo="Integrazioni">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                <tr>
                  <td>Search Console</td>
                  <td>{gsc.stato === "configurata" ? <Badge tono="ok">configurata</Badge> : <Badge tono="avviso">non configurata</Badge>}</td>
                </tr>
                <tr>
                  <td>Google Analytics 4</td>
                  <td>{ga4.stato === "configurata" ? <Badge tono="ok">configurata</Badge> : <Badge tono="avviso">non configurata</Badge>}</td>
                </tr>
                <tr>
                  <td>Autenticazione Google</td>
                  <td>
                    <Badge tono={metodo ? "ok" : "avviso"}>{metodo === "wif" ? "service account · Workload Identity Federation (senza chiavi)" : metodo === "chiave" ? "service account · chiave JSON" : "non scelta"}</Badge>
                  </td>
                </tr>
                <tr>
                  <td>Archivio keyword</td>
                  <td>
                    <Badge>{kw}</Badge>
                  </td>
                </tr>
                <tr>
                  <td>Archivio CMS</td>
                  <td>
                    <Badge>{cms}</Badge>
                  </td>
                </tr>
                <tr>
                  <td>Contenuti CMS sul sito pubblico</td>
                  <td>{process.env.SEO_CMS_PUBBLICO === "1" ? <Badge tono="ok">attivo (SEO_CMS_PUBBLICO=1)</Badge> : <Badge>spento: il sito mostra solo il Master Registry</Badge>}</td>
                </tr>
                <tr>
                  <td>Database SEO (dalle connessioni della console)</td>
                  <td>
                    {inst === null ? (
                      <Badge>archivio locale</Badge>
                    ) : "errore" in inst ? (
                      <Badge tono="avviso">{inst.errore}</Badge>
                    ) : (
                      <>
                        <Badge tono={inst.ambiente === "produzione" ? "ok" : "neutro"}>ambiente: {inst.ambiente ?? "non dichiarato"}</Badge>{" "}
                        <Badge tono={inst.puliziaCollaudoInstallata ? (inst.ambiente === "produzione" ? "errore" : "avviso") : "ok"}>
                          {inst.puliziaCollaudoInstallata ? "funzione di pulizia di collaudo PRESENTE" : "nessuna funzione di pulizia"}
                        </Badge>{" "}
                        <Badge tono={inst.contenutiCollaudo > 0 ? "avviso" : "ok"}>contenuti di collaudo: {inst.contenutiCollaudo}</Badge>
                      </>
                    )}
                  </td>
                </tr>
                <tr>
                  <td>Motore multiagente</td>
                  <td>
                    <Badge>spento · budget {BUDGET.mensileUsd} USD</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="cn-seo-fonte">Ambiti Google richiesti (sola lettura): {AMBITI_LETTURA.join(", ")}.</p>
          </div>
        </Pannello>
        <Pannello titolo="Variabili del server (solo nomi)">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {variabili.map((v) => (
                  <tr key={v}>
                    <td className="mono">{v}</td>
                    <td>{presente(v.split(" ")[0]) ? <Badge tono="ok">presente</Badge> : <Badge>assente</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Tentativi verso Google oggi (contatori interni condivisi, Europe/Rome)">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>API</th>
                  <th className="num">Chiamate</th>
                  <th className="num">Tetto prudenziale</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(TETTI_GIORNALIERI) as (keyof typeof TETTI_GIORNALIERI)[]).map((a) => (
                  <tr key={a}>
                    <td>{a}</td>
                    <td className="num">{quote ? quote[a].tentativi : "—"}</td>
                    <td className="num">{TETTI_GIORNALIERI[a]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="cn-seo-fonte">Nessun polling, nessun cron: si chiama Google solo con «Aggiorna» o «Ispeziona». Sono contatori INTERNI dei tentativi di questa console, condivisi tra le istanze: non indicano il consumo globale delle quote Google della proprietà. Le API di Search Console e GA4 Data sono gratuite entro le quote.</p>
          </div>
        </Pannello>
        <Pannello titolo="Costi e Disk IO">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Oggi la sezione non legge né scrive il database: zero Disk IO aggiuntivo.</li>
              <li>A regime: letture paginate lato server, cache dei dati Google in tabella (aggiornata a mano), nessun job frequente.</li>
              <li>Nessuna dipendenza o servizio a pagamento introdotto.</li>
            </ul>
          </div>
        </Pannello>
      </div>
    </>
  );
}
