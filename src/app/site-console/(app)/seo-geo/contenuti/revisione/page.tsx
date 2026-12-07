import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { pagineInRevisione } from "@/lib/seo-console/revisione";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Pagine in revisione" };

// Pagine del Master Registry in revisione (FASE 09 M1, punto 5.2): perché sono ferme, quali informazioni servono, come si modificano e
// che cosa le rende pubbliche. Solo lettura: nessuna azione qui pubblica o cambia lo stato di una pagina del registro.
export default async function PaginaRevisione() {
  await richiediAdminPagina();
  const pagine = pagineInRevisione();
  return (
    <>
      <TestataSeoGeo
        attiva="contenuti"
        titolo="Pagine in revisione"
        sottotitolo={`${pagine.length} pagine del Master Registry non pubblicate: in produzione rispondono 404 e non sono in sitemap. Nessun dato viene inventato e nessuna pagina si pubblica da sola.`}
        azioni={<Link href="/seo-geo/contenuti">← Gestione contenuti</Link>}
      />
      {pagine.length === 0 && (
        <Pannello titolo="Nessuna pagina in revisione">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Tutte le pagine del registro sono pubblicate.</p>
          </div>
        </Pannello>
      )}
      {pagine.map((p) => (
        <Pannello key={p.id} titolo={`${p.h1} · ${p.url}`}>
          <div className="cn-pannello-corpo">
            <p>
              <Badge tono="avviso">in revisione</Badge> {p.titoloLotto ?? "senza lotto"} ·{" "}
              {p.approvazioneRegistrata ? <Badge tono="ok">approvazione del lotto registrata</Badge> : <Badge tono="neutro">approvazione del lotto non registrata</Badge>}
            </p>
            <p>
              <strong>Perché è ferma:</strong> {p.motivo}
            </p>
            {p.informazioni.length > 0 && (
              <>
                <p>
                  <strong>Informazioni da fornire (dal titolare, mai stimate):</strong>
                </p>
                <ul className="cn-seo-fonte">
                  {p.informazioni.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </>
            )}
            <p>
              <strong>Come si modifica:</strong>{" "}
              {p.trasferibile ? (
                <>
                  trasferibile al CMS (copia fedele, versioni, approvazione) da <Link href="/seo-geo/contenuti/trasferimenti">Trasferimento dal registro al CMS</Link>; finché non è approvata resta non pubblicata.
                </>
              ) : (
                <>non trasferibile ({p.motiviNonTrasferibile.slice(0, 2).join("; ")}): il testo si aggiorna nel codice del registro.</>
              )}
            </p>
            <p className="cn-seo-fonte">
              <strong>Che cosa la rende pubblica:</strong> {p.percorso}
            </p>
          </div>
        </Pannello>
      ))}
    </>
  );
}
