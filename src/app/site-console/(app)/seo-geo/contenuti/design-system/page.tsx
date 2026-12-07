import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { catalogo } from "@/lib/seo-console/design-system";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Design system editoriale" };

const ORIGINE = { pagina: "generato dal sito", blocco: "blocco dell'editor", predisposto: "predisposto, non attivo" } as const;

// Design system editoriale (FASE 09 M1, punto 6): il catalogo unico dei componenti che un contenuto può usare. Solo lettura.
export default async function PaginaDesignSystem() {
  await richiediAdminPagina();
  const c = catalogo();
  return (
    <>
      <TestataSeoGeo
        attiva="contenuti"
        titolo="Design system editoriale"
        sottotitolo="I contenuti sono DATI strutturati: il sito li disegna con i propri componenti e il proprio stile. Nessun HTML, CSS, JavaScript o MDX scritto a mano o prodotto da un agente."
        azioni={<Link href="/seo-geo/contenuti">← Gestione contenuti</Link>}
      />
      <Pannello titolo={`${c.length} componenti`}>
        <div className="cn-pannello-corpo">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Componente</th>
                <th>Origine</th>
                <th>Uso</th>
                <th>Regole</th>
              </tr>
            </thead>
            <tbody>
              {c.map((x) => (
                <tr key={x.id}>
                  <td>
                    <strong>{x.nome}</strong>
                    <br />
                    <span className="mono">{x.id}</span>
                  </td>
                  <td>
                    <Badge tono={x.origine === "predisposto" ? "neutro" : x.origine === "pagina" ? "accento" : "ok"}>{ORIGINE[x.origine]}</Badge>
                  </td>
                  <td>{x.uso}</td>
                  <td>
                    <ul className="cn-seo-fonte">
                      {x.regole.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Pannello>
    </>
  );
}
