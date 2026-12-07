import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { pubblicazioneSulSitoAttiva } from "@/lib/seo-console/cms/tipi";
import { censimentoTrasferibili, confrontaCopia, copiaDalRegistro } from "@/lib/seo-console/trasferimento";
import { annullaTrasferimento, attivaTrasferimento, preparaTrasferimento } from "../../../../azioni/seo-trasferimento";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Trasferimento dal registro al CMS" };

type RigaTrasferimento = { url: string; id_registro: string; contenuto_id: string | null; stato: "preparato" | "attivo" | "annullato"; revisione: number; preparato_da: string; preparato_il: string; attivato_il: string | null; annullato_il: string | null };

// Trasferimento CONTROLLATO delle pagine del Master Registry al CMS (FASE 09 M1, punto 5.1): una pagina alla volta, copia fedele,
// anteprima comparativa, attivazione solo dopo approvazione e pubblicazione nel CMS, rollback immediato. Nessuna migrazione massiva.
export default async function PaginaTrasferimenti({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const scelto = typeof p.url === "string" ? p.url : null;
  const censimento = censimentoTrasferibili();
  const { data, error } = await (await createClient()).from("seo_trasferimenti").select("url, id_registro, contenuto_id, stato, revisione, preparato_da, preparato_il, attivato_il, annullato_il").limit(200);
  const disponibile = !error;
  const trasferimenti = new Map(((data ?? []) as RigaTrasferimento[]).map((t) => [t.url, t]));
  const sitoAttivo = pubblicazioneSulSitoAttiva();

  // anteprima comparativa della pagina scelta: registro di oggi ↔ versione di lavoro (e pubblicata) del CMS
  const t = scelto ? trasferimenti.get(scelto) : undefined;
  const voce = scelto ? censimento.find((c) => c.url === scelto) : undefined;
  let confronto: { lavoro: ReturnType<typeof confrontaCopia>; pubblicata: ReturnType<typeof confrontaCopia> | null; versioni: string } | null = null;
  if (t?.contenuto_id && voce) {
    try {
      const { archivio } = await archivioCms();
      const x = await archivio.leggi(t.contenuto_id);
      const reg = copiaDalRegistro(voce.id);
      if (x && reg)
        confronto = {
          lavoro: confrontaCopia(reg.dati, x.lavoro),
          pubblicata: x.pubblicata ? confrontaCopia(reg.dati, x.pubblicata) : null,
          versioni: `lavoro v${x.contenuto.versioneLavoro} · approvata ${x.contenuto.versioneApprovata ? `v${x.contenuto.versioneApprovata}` : "nessuna"} · pubblicata ${x.contenuto.versionePubblicata ? `v${x.contenuto.versionePubblicata}` : "nessuna"} · stato ${x.contenuto.stato}`,
        };
    } catch {
      confronto = null;
    }
  }
  const trasferibili = censimento.filter((c) => c.trasferibile).length;

  return (
    <>
      <TestataSeoGeo
        attiva="contenuti"
        titolo="Trasferimento dal registro al CMS"
        sottotitolo={`${trasferibili} pagine del Master Registry trasferibili su ${censimento.length}. Una pagina alla volta, copia fedele, nessuna migrazione automatica. CMS pubblico ${sitoAttivo ? "ACCESO" : "SPENTO: il sito serve sempre il registro"}.`}
        azioni={<Link href="/seo-geo/contenuti">← Gestione contenuti</Link>}
      />
      {!disponibile && (
        <Pannello titolo="Non disponibile">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">La tabella dei trasferimenti non esiste in questo database: la migrazione della FASE 09 non è applicata. Il censimento qui sotto resta consultabile.</p>
          </div>
        </Pannello>
      )}
      <Pannello titolo="Come funziona">
        <div className="cn-pannello-corpo">
          <ol className="cn-seo-fonte">
            <li>«Prepara»: il CMS riceve una copia FEDELE della pagina (stessi testi, blocchi, fonti, collegamenti). Il sito continua a servire il registro.</li>
            <li>Nella scheda del contenuto: revisione, approvazione e pubblicazione (frase «PUBBLICA», solo con il CMS pubblico acceso).</li>
            <li>«Attiva»: da quel momento il sito serve la versione pubblicata del CMS allo STESSO URL, con la data di pubblicazione originale.</li>
            <li>«Annulla»: rollback immediato, il sito torna al registro. La copia nel CMS resta con il suo storico.</li>
          </ol>
          <p className="cn-seo-fonte">Strumenti e indici non si trasferiscono. Una pagina con blocchi che l&apos;editor non gestisce non è trasferibile: i motivi sono elencati, nulla viene adattato in silenzio. Trasferire una pagina non ne cambia la visibilità: una pagina in revisione resta non pubblicata.</p>
        </div>
      </Pannello>

      {confronto && t && (
        <Pannello titolo={`Anteprima comparativa · ${t.url}`}>
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">{confronto.versioni}</p>
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Campo</th>
                  <th>Registro (oggi)</th>
                  <th>CMS · versione di lavoro</th>
                  <th>Esito</th>
                </tr>
              </thead>
              <tbody>
                {confronto.lavoro.map((d) => (
                  <tr key={d.campo}>
                    <td>{d.campo}</td>
                    <td>{d.registro.slice(0, 160)}</td>
                    <td>{d.cms.slice(0, 160)}</td>
                    <td>{d.uguale ? <Badge tono="ok">uguale</Badge> : <Badge tono="avviso">diverso</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {confronto.pubblicata && (
              <p className="cn-seo-fonte">
                Versione pubblicata: {confronto.pubblicata.filter((d) => !d.uguale).length} differenze rispetto al registro (
                {confronto.pubblicata
                  .filter((d) => !d.uguale)
                  .map((d) => d.campo)
                  .slice(0, 8)
                  .join(", ") || "nessuna"}
                ).
              </p>
            )}
            {t.contenuto_id && <Link href={`/seo-geo/contenuti/${t.contenuto_id}`}>Apri il contenuto nel CMS →</Link>}
          </div>
        </Pannello>
      )}

      <Pannello titolo="Pagine del Master Registry">
        <div className="cn-pannello-corpo">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>URL</th>
                <th>Tipo · stato</th>
                <th>Trasferimento</th>
                <th>Azioni</th>
              </tr>
            </thead>
            <tbody>
              {censimento.map((c) => {
                const tr = trasferimenti.get(c.url);
                return (
                  <tr key={c.id}>
                    <td className="mono">{c.url}</td>
                    <td>
                      {c.tipo} · {c.stato}
                    </td>
                    <td>
                      {!c.trasferibile ? (
                        <>
                          <Badge tono="neutro">non trasferibile</Badge>
                          <br />
                          <small>{c.motivi.slice(0, 2).join("; ")}</small>
                        </>
                      ) : !tr ? (
                        <>
                          <Badge tono="neutro">nel registro</Badge>
                          {c.daCorreggere.length > 0 && (
                            <>
                              <br />
                              <small>Da correggere nel CMS prima di pubblicare: {c.daCorreggere.slice(0, 2).join("; ")}</small>
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          <Badge tono={tr.stato === "attivo" ? "ok" : tr.stato === "preparato" ? "avviso" : "neutro"}>{tr.stato}</Badge>
                          <br />
                          <small>
                            preparato da {tr.preparato_da} il {tr.preparato_il.slice(0, 16).replace("T", " ")}
                            {tr.stato === "attivo" && tr.attivato_il ? ` · attivato il ${tr.attivato_il.slice(0, 16).replace("T", " ")}` : ""}
                            {tr.stato === "annullato" && tr.annullato_il ? ` · annullato il ${tr.annullato_il.slice(0, 16).replace("T", " ")}` : ""} ·{" "}
                            <Link href={`?url=${encodeURIComponent(c.url)}`}>confronta</Link>
                          </small>
                        </>
                      )}
                    </td>
                    <td>
                      {c.trasferibile && disponibile && (!tr || tr.stato === "annullato") && (
                        <FormAzione azione={preparaTrasferimento} etichetta="Prepara" secondario>
                          <input type="hidden" name="id" value={c.id} />
                          <input name="conferma" placeholder="TRASFERISCI" aria-label={`Conferma il trasferimento di ${c.url}`} required />
                        </FormAzione>
                      )}
                      {tr?.stato === "preparato" && (
                        <FormAzione azione={attivaTrasferimento} etichetta="Attiva" secondario>
                          <input type="hidden" name="url" value={c.url} />
                          <input type="hidden" name="revisione" value={tr.revisione} />
                          <input name="conferma" placeholder="ATTIVA" aria-label={`Conferma l'attivazione di ${c.url}`} required />
                        </FormAzione>
                      )}
                      {tr && tr.stato !== "annullato" && (
                        <FormAzione azione={annullaTrasferimento} etichetta="Annulla" secondario>
                          <input type="hidden" name="url" value={c.url} />
                          <input type="hidden" name="revisione" value={tr.revisione} />
                          <input name="conferma" placeholder="ANNULLA" aria-label={`Conferma l'annullamento di ${c.url}`} required />
                        </FormAzione>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Pannello>
    </>
  );
}
