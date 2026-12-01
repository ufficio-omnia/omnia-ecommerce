import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { AGENTI, BUDGET, STATI_JOB, STATI_SCRIVIBILI_DA_AGENTE } from "@/lib/seo-console/futuro";
import { Pannello } from "../../../_componenti/elementi";
import { SezioneFutura, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Motore multiagente" };

// Motore multiagente: SOLO contratti (futuro.ts). Nessun job, nessuna chiamata a modelli, budget a zero, separato da Titanium,
// Tender Intelligence e Newsletter.
export default async function PaginaMotore() {
  await richiediAdminPagina();
  return (
    <>
      <TestataSeoGeo attiva="motore" titolo="Motore multiagente SEO & GEO" sottotitolo="Architettura predisposta: agenti, stati dei job, permessi e budget. Nessun agente attivo." />
      <SezioneFutura>
        <p>
          Motore spento: budget per job {BUDGET.perJobUsd} USD, mensile {BUDGET.mensileUsd} USD. Gli agenti scrivono solo negli stati {STATI_SCRIVIBILI_DA_AGENTE.join(", ")} del CMS e non possono mai approvare né pubblicare.
        </p>
      </SezioneFutura>
      <div className="cn-seo-griglia">
        <Pannello titolo="Agenti previsti">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {AGENTI.map((a) => (
                  <tr key={a.id}>
                    <td>{a.nome}</td>
                    <td>{a.produce}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Stati dei job e regole">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Stati: {STATI_JOB.join(" → ")}.</p>
            <ul className="cn-seo-elenco">
              <li>Ogni job ha ingresso e uscita tipizzati, versione dell&apos;agente, tentativi, costo stimato ed effettivo.</li>
              <li>Un job che supera il budget non parte; un errore non ripete all&apos;infinito (tentativi limitati).</li>
              <li>L&apos;uscita entra nel CMS come bozza o rilievo: approvazione e pubblicazione restano agli amministratori.</li>
              <li>Nessun accesso alla knowledge base dei clienti né a Titanium, Tender Intelligence o Newsletter.</li>
            </ul>
          </div>
        </Pannello>
      </div>
    </>
  );
}
