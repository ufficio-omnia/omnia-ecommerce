import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO } from "@/lib/seo/registro";
import { lottoDi } from "@/lib/seo/lotti";
import { ArchivioFile, MODIFICABILI, cartellaCms } from "@/lib/seo-console/cms/archivio";
import { ETICHETTE_STATO } from "@/lib/seo-console/cms/tipi";
import { controlliPubblicazione, passaggiPossibili, REGOLE } from "@/lib/seo-console/cms/workflow";
import { passaStato, ripristinaVersione, salvaContenuto } from "../../../../azioni/seo-geo";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Contenuto" };

// Scheda di un contenuto. Registro: sola lettura (si modifica nel codice). CMS: editor strutturato, controlli, passaggi di stato con le
// conferme, versioni con ripristino, registro delle operazioni, anteprima desktop e mobile.
export default async function PaginaContenuto({ params }: { params: Promise<{ id: string }> }) {
  const admin = await richiediAdminPagina();
  const { id } = await params;
  const dalRegistro = REGISTRO.find((s) => s.id === id);
  const dir = cartellaCms(process.env);
  const arch = dir ? new ArchivioFile(dir) : null;
  const c = arch?.leggi(id) ?? null;
  if (!dalRegistro && !c) notFound();

  if (dalRegistro) {
    const s = dalRegistro;
    return (
      <>
        <TestataSeoGeo attiva="contenuti" titolo={s.h1} sottotitolo={`${s.url} · pagina del Master Registry (gestita nel codice)`} />
        <div className="cn-seo-griglia" style={{ marginTop: 0 }}>
          <Pannello titolo="Metadati">
            <div className="cn-pannello-corpo">
              <table className="cn-tab">
                <tbody>
                  {[
                    ["Stato", s.stato],
                    ["Lotto", lottoDi(s.id) ?? "—"],
                    ["Tipo", s.tipo],
                    ["Cluster", s.cluster],
                    ["Keyword principale", s.keywordPrincipale],
                    ["Keyword secondarie", s.keywordSecondarie.join(", ") || "—"],
                    ["Intento", s.intento],
                    ["Title", s.title],
                    ["Description", s.description],
                    ["Canonical", s.canonical],
                    ["HUB", s.genitore ?? "—"],
                    ["Priorità", s.priorita],
                    ["Pubblicata il", s.pubblicataIl ?? "—"],
                    ["Aggiornata il", s.aggiornataIl],
                    ["Menu / piè di pagina", [s.navigazione?.menu ? "menu" : "", s.navigazione?.piede ? "piè di pagina" : ""].filter(Boolean).join(", ") || "no (HUB e contesto)"],
                    ["Approvazione", s.approvazioneAziendale ? `${s.approvazioneAziendale.da}, ${s.approvazioneAziendale.il}` : "non registrata"],
                    ["Controlli documentali", (s.controlli ?? []).map((x) => `${x.ambito} ${x.il}`).join("; ") || "—"],
                  ].map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Pannello>
          <Pannello titolo="Fonti e collegamenti">
            <div className="cn-pannello-corpo">
              <ul className="cn-seo-elenco">
                {s.fonti.map((f) => (
                  <li key={f.url + f.titolo}>
                    {f.titolo} · verificata il {f.verificataIl}
                  </li>
                ))}
                {s.fonti.length === 0 && <li>Nessuna fonte normativa citata.</li>}
              </ul>
              <p className="cn-seo-fonte">Collegamenti: {s.collegamenti.join(", ")}</p>
            </div>
          </Pannello>
        </div>
        <div style={{ marginTop: 14 }}>
          <Pannello titolo="Anteprima">
            <div className="cn-seo-anteprime">
              <iframe title="Anteprima desktop" src={`/anteprima-seo/${s.id}`} />
              <iframe title="Anteprima mobile" src={`/anteprima-seo/${s.id}`} />
            </div>
          </Pannello>
        </div>
      </>
    );
  }

  const cc = c!;
  const problemi = controlliPubblicazione(cc, arch!.elenca());
  const possibili = passaggiPossibili(cc.stato, { tipo: "amministratore", id: admin.userId, email: admin.email });
  return (
    <>
      <TestataSeoGeo attiva="contenuti" titolo={cc.h1 || cc.url} sottotitolo={`${cc.url} · CMS · versione ${cc.versione}${cc.collaudo ? " · dato di collaudo locale" : ""}`} azioni={<Badge tono="accento">{ETICHETTE_STATO[cc.stato]}</Badge>} />
      <div className="cn-seo-editor">
        <Pannello titolo="Editor (blocchi strutturati, nessun HTML)">
          <div className="cn-pannello-corpo">
            {MODIFICABILI.includes(cc.stato) ? (
              <FormAzione azione={salvaContenuto} etichetta="Salva bozza">
                <input type="hidden" name="id" value={cc.id} />
                <label>
                  Title
                  <input name="title" defaultValue={cc.title} maxLength={120} />
                </label>
                <label>
                  Description
                  <input name="description" defaultValue={cc.description} maxLength={300} />
                </label>
                <label>
                  H1
                  <input name="h1" defaultValue={cc.h1} maxLength={160} />
                </label>
                <label>
                  Keyword principale
                  <input name="keyword" defaultValue={cc.keywordPrincipale} maxLength={120} />
                </label>
                <label>
                  Contenuto (JSON dei blocchi: risposta, prosa, elenco, passi, celle, tabella, riquadro, faq, checklist, collegamenti, cta)
                  <textarea name="contenuto" defaultValue={JSON.stringify(cc.contenuto, null, 2)} spellCheck={false} />
                </label>
              </FormAzione>
            ) : (
              <fieldset disabled className="cn-seo-modulo cn-seo-sola-lettura">
                <input type="hidden" name="id" value={cc.id} />
                <label>
                  Title
                  <input name="title" defaultValue={cc.title} maxLength={120} />
                </label>
                <label>
                  Description
                  <input name="description" defaultValue={cc.description} maxLength={300} />
                </label>
                <label>
                  H1
                  <input name="h1" defaultValue={cc.h1} maxLength={160} />
                </label>
                <label>
                  Keyword principale
                  <input name="keyword" defaultValue={cc.keywordPrincipale} maxLength={120} />
                </label>
                <label>
                  Contenuto (JSON dei blocchi: risposta, prosa, elenco, passi, celle, tabella, riquadro, faq, checklist, collegamenti, cta)
                  <textarea name="contenuto" defaultValue={JSON.stringify(cc.contenuto, null, 2)} spellCheck={false} />
                </label>
                <p className="cn-nota">Un contenuto «{ETICHETTE_STATO[cc.stato]}» non si modifica: per cambiarlo riportalo in bozza dal workflow (nuova versione).</p>
              </fieldset>
            )}
          </div>
        </Pannello>
        <div style={{ display: "grid", gap: 14 }}>
          <Pannello titolo="Controlli prima della verifica">
            <div className="cn-pannello-corpo">
              {problemi.length === 0 ? (
                <Badge tono="ok">nessun problema</Badge>
              ) : (
                <ul className="cn-seo-problemi">
                  {problemi.slice(0, 20).map((p, i) => (
                    <li key={i}>
                      {p.percorso}: {p.messaggio}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Pannello>
          <Pannello titolo="Workflow">
            <div className="cn-pannello-corpo" style={{ display: "grid", gap: 8 }}>
              {possibili.map((a) => {
                const regola = REGOLE.find((r) => r.da.includes(cc.stato) && r.a === a);
                return (
                  <FormAzione key={a} azione={passaStato} etichetta={`→ ${ETICHETTE_STATO[a]}`} secondario={a === "archiviato" || a === "bozza"}>
                    <input type="hidden" name="id" value={cc.id} />
                    <input type="hidden" name="a" value={a} />
                    {regola?.conferma && <input name="conferma" placeholder={`scrivi ${regola.conferma}`} maxLength={12} />}
                  </FormAzione>
                );
              })}
              <p className="cn-seo-fonte">Un agente AI non può mandare in approvazione, approvare, pubblicare o archiviare. In pagina: «A cura di OMNIA AI».</p>
            </div>
          </Pannello>
          <Pannello titolo="Anteprima desktop e mobile">
            <div className="cn-seo-anteprime">
              <iframe title="Anteprima desktop" src={`/anteprima-seo/${cc.id}`} />
              <iframe title="Anteprima mobile" src={`/anteprima-seo/${cc.id}`} />
            </div>
          </Pannello>
        </div>
      </div>
      <div className="cn-seo-griglia">
        <Pannello titolo="Versioni">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {[...arch!.versioni(cc.id)].reverse().map((v) => (
                  <tr key={v.numero}>
                    <td className="num">v{v.numero}</td>
                    <td>{v.motivo}</td>
                    <td className="nowrap">{v.il.slice(0, 16).replace("T", " ")}</td>
                    <td>{v.da}</td>
                    <td>
                      {v.numero < cc.versione && (
                        <FormAzione azione={ripristinaVersione} etichetta="Ripristina" secondario>
                          <input type="hidden" name="id" value={cc.id} />
                          <input type="hidden" name="numero" value={v.numero} />
                        </FormAzione>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Registro delle operazioni">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {[...arch!.eventi(cc.id)].reverse().map((e, i) => (
                  <tr key={i}>
                    <td className="nowrap">{e.il.slice(0, 16).replace("T", " ")}</td>
                    <td>{e.azione}</td>
                    <td>{e.daStato && e.aStato ? `${e.daStato} → ${e.aStato}` : (e.aStato ?? "")}</td>
                    <td>{e.da}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
      </div>
    </>
  );
}
