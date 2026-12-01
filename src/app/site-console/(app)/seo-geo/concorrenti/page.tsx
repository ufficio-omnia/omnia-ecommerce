import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { CONCORRENTI_NOTI } from "@/lib/seo-console/futuro";
import { Pannello } from "../../../_componenti/elementi";
import { SezioneFutura, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Concorrenti" };

// Competitor Intelligence: registro dei concorrenti e regole. Nessuno scraping, nessun servizio a pagamento, nessun monitoraggio attivo.
export default async function PaginaConcorrenti() {
  await richiediAdminPagina();
  return (
    <>
      <TestataSeoGeo attiva="concorrenti" titolo="Competitor Intelligence" sottotitolo="Registro dei concorrenti e osservazioni su dati pubblici. La rilevazione operativa è una fase successiva." />
      <SezioneFutura>
        <p>Nessuna rilevazione attiva. URL pubblici ≠ URL indicizzati; traffico, fatturato e posizionamenti dei concorrenti non si stimano.</p>
      </SezioneFutura>
      <div className="cn-seo-griglia">
        <Pannello titolo="Registro dei concorrenti">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Domini</th>
                  <th>Note</th>
                  <th>Rilevato il</th>
                </tr>
              </thead>
              <tbody>
                {CONCORRENTI_NOTI.map((c) => (
                  <tr key={c.id}>
                    <td>{c.nome}</td>
                    <td className="mono">{c.domini.join(", ")}</td>
                    <td>{c.note}</td>
                    <td>{c.rilevatoIl}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Che cosa si osserverà, e come">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Sitemap pubbliche e pagine pubbliche, lette con moderazione e nel rispetto di robots.txt, senza aggirare protezioni o accessi.</li>
              <li>Famiglie di contenuti, cluster tematici, nuovi contenuti, gap editoriali rispetto al nostro piano.</li>
              <li>Keyword pubblicamente osservabili (titoli e intestazioni), con fonte e data di rilevamento.</li>
            </ul>
          </div>
        </Pannello>
      </div>
    </>
  );
}
