import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { REGISTRO, visibile } from "@/lib/seo/registro";
import { lottoDi } from "@/lib/seo/lotti";
import { ETICHETTE_CATEGORIE } from "@/lib/seo/categorie";
import { CATEGORIE_MAGAZINE } from "@/lib/seo/magazine";
import { archivioCms, archivioDisponibile } from "@/lib/seo-console/cms/contesto";
import { ETICHETTE_STATO, hubDi, impronta, MESSAGGIO_PUBBLICAZIONE_SPENTA, online, onlineSulSito, pubblicazioneSulSitoAttiva, slugDi } from "@/lib/seo-console/cms/tipi";
import { confrontiDalRegistro, controlli, FRASE_ARCHIVIA, FRASE_PUBBLICA, FRASE_RIPUBBLICA, MODIFICABILI, passaggiPossibili, regola } from "@/lib/seo-console/cms/workflow";
import { archiviaContenuto, passaStato, pubblicaContenuto, riprendiPubblicazione, ripristinaVersione, ripubblicaVersione, salvaContenuto } from "../../../../azioni/seo-cms";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import EditorVisuale from "../../../../_componenti/seo-geo/editor-visuale";
import VerificaAutomatica from "../../../../_componenti/seo-geo/verifica-automatica";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Contenuto" };

/** Operazione fatta nell'ultima ora (la verifica automatica vale solo per quelle appena fatte). Fuori dal componente: legge l'orologio. */
const recente = (il: string) => Date.now() - Date.parse(il) < 3_600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Scheda di un contenuto. Registro: sola lettura (si modifica nel codice). CMS: editor visuale e SEO, avvisi spiegati, workflow con le
// conferme, pubblicazione verificata, archiviazione, versioni con ripristino e ripubblicazione, registri, anteprime desktop e mobile.
export default async function PaginaContenuto({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  const dalRegistro = REGISTRO.find((s) => s.id === id);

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

  if (!UUID.test(id)) notFound();
  const { archivio } = await archivioCms();
  const nonDisponibile = await archivioDisponibile(archivio);
  if (nonDisponibile) return <p className="cn-seo-problemi">{nonDisponibile}</p>;
  const x = await archivio.leggi(id);
  if (!x) notFound();
  const c = x.contenuto;
  const [versioni, eventi, pubblicazioni, confronti] = await Promise.all([archivio.versioni(id), archivio.eventi(id), archivio.pubblicazioni(id), archivio.confronti()]);
  const avvisi = controlli(id, c.tipo, c.url, x.lavoro, [...confrontiDalRegistro(), ...confronti]);
  const bloccanti = avvisi.filter((a) => a.livello === "bloccante");
  const passaggi = passaggiPossibili(c.stato, { tipo: "amministratore", id: "", email: "" });
  const giaPubblicate = new Set(pubblicazioni.filter((p) => p.operazione !== "archiviazione").map((p) => p.versione));
  const pagine = [
    ...REGISTRO.filter((s) => visibile(s, process.env)).map((s) => ({ id: s.id, url: s.url, etichetta: s.etichetta })),
    { id: "/piani", url: "/piani", etichetta: "Piani e prezzi" },
    { id: "/demo", url: "/demo", etichetta: "Richiedi la demo" },
    { id: "/contatti", url: "/contatti", etichetta: "Contatti" },
  ];
  const improntaLavoro = impronta(x.lavoro);
  // FASE 08 RELEASE: con il CMS pubblico spento nessun contenuto del CMS è sul sito, qualunque cosa dica il registro delle versioni
  const sitoAttivo = pubblicazioneSulSitoAttiva();
  const sulSito = onlineSulSito(c, sitoAttivo);

  return (
    <>
      <TestataSeoGeo
        attiva="contenuti"
        titolo={x.lavoro.h1 || c.url}
        sottotitolo={`${c.url} · CMS · versione di lavoro ${c.versioneLavoro}${c.versionePubblicata ? (sitoAttivo ? ` · online la versione ${c.versionePubblicata}` : ` · v${c.versionePubblicata} registrata come pubblicata (CMS pubblico spento: NON è sul sito)`) : " · mai pubblicato"}${c.collaudo ? " · dato di collaudo" : ""}`}
        azioni={
          <>
            <Badge tono={c.stato === "pubblicato" ? "ok" : c.stato === "approvato" || c.stato === "in_approvazione" ? "avviso" : "accento"}>{ETICHETTE_STATO[c.stato]}</Badge> <Badge tono={sulSito ? "ok" : "neutro"}>{sulSito ? "online" : c.archiviatoIl ? "archiviato" : "non online"}</Badge>{" "}
            <Link className="cn-btn" href={`/seo-geo/contenuti/${c.id}/visual`} prefetch={false}>
              Visual e impaginazione
            </Link>
          </>
        }
      />
      <div className="cn-seo-editor">
        <Pannello titolo="Editor visuale">
          <div className="cn-pannello-corpo">
            <EditorVisuale
              azione={salvaContenuto}
              id={id}
              revisione={c.revisione}
              tipo={c.tipo}
              urlFisso={c.tipo === "pagina_registro" ? c.url : undefined}
              slug={slugDi(c.url)}
              slugBloccato={c.versionePubblicata !== null || c.tipo === "pagina_registro"}
              dati={x.lavoro}
              pagine={pagine}
              categorie={c.tipo === "magazine" ? CATEGORIE_MAGAZINE : ETICHETTE_CATEGORIE}
              modificabile={MODIFICABILI.includes(c.stato)}
            />
          </div>
        </Pannello>
        <div className="cn-seo-colonna">
          <Pannello titolo={`Avvisi SEO e di contenuto · ${bloccanti.length} bloccanti`}>
            <div className="cn-pannello-corpo">
              {avvisi.length === 0 && <Badge tono="ok">nessun avviso</Badge>}
              <ul className="cn-seo-avvisi">
                {avvisi.map((a, i) => (
                  <li key={i}>
                    <Badge tono={a.livello === "bloccante" ? "errore" : "avviso"}>{a.livello}</Badge> <b>{a.percorso}</b>: {a.messaggio}
                    <br />
                    <small>{a.perche}</small>
                  </li>
                ))}
              </ul>
            </div>
          </Pannello>
          <Pannello titolo="Workflow">
            <div className="cn-pannello-corpo">
              {passaggi.map((a) => {
                const r = regola(c.stato, a)!;
                return (
                  <FormAzione key={a} azione={passaStato} etichetta={`→ ${ETICHETTE_STATO[a]}`} secondario={a === "bozza"}>
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="revisione" value={c.revisione} />
                    <input type="hidden" name="a" value={a} />
                    {a === "approvato" && <input type="hidden" name="impronta" value={improntaLavoro} />}
                    {r.conferma && <input name="conferma" placeholder={`scrivi ${r.conferma}`} autoComplete="off" />}
                  </FormAzione>
                );
              })}
              {c.stato === "approvato" && c.versioneApprovata !== null && !sitoAttivo && <p className="cn-seo-fonte">{MESSAGGIO_PUBBLICAZIONE_SPENTA}</p>}
              {c.stato === "approvato" && c.versioneApprovata !== null && sitoAttivo && (
                <FormAzione azione={pubblicaContenuto} etichetta={`Pubblica la versione ${c.versioneApprovata}`}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="revisione" value={c.revisione} />
                  <input name="conferma" placeholder={`scrivi ${FRASE_PUBBLICA}`} autoComplete="off" />
                </FormAzione>
              )}
              <p className="cn-seo-fonte">
                Approvazione legata alla versione {c.versioneLavoro} (impronta <span className="mono">{improntaLavoro.slice(0, 12)}…</span>): ogni modifica crea una nuova versione e fa decadere l&apos;approvazione. Un agente AI non può mandare in approvazione, approvare, pubblicare, ripristinare né archiviare. In pagina: «A cura di OMNIA AI».
              </p>
              {c.stato !== "archiviato" && (
                <details>
                  <summary>Archivia</summary>
                  <FormAzione azione={archiviaContenuto} etichetta="Archivia" secondario>
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="revisione" value={c.revisione} />
                    <label>
                      Dopo l&apos;archiviazione l&apos;URL risponde
                      <select name="esito" defaultValue="404">
                        <option value="404">404 (pagina non più disponibile)</option>
                        <option value="redirect">308 verso una pagina pertinente</option>
                      </select>
                    </label>
                    <label>
                      Pagina di destinazione (solo per il 308; mai la home in automatico)
                      <input name="redirect" placeholder={hubDi(c.tipo, c.url)} />
                    </label>
                    <input name="conferma" placeholder={`scrivi ${FRASE_ARCHIVIA}`} autoComplete="off" />
                  </FormAzione>
                </details>
              )}
            </div>
          </Pannello>
          {pubblicazioni.length > 0 && (
            <Pannello titolo="Pubblicazioni sul sito">
              <div className="cn-pannello-corpo">
                <table className="cn-tab">
                  <tbody>
                    {pubblicazioni.map((p) => (
                      <tr key={p.id}>
                        <td className="nowrap">{p.il.slice(0, 16).replace("T", " ")}</td>
                        <td>
                          {p.operazione} v{p.versione ?? "—"}
                        </td>
                        <td>
                          <Badge tono={p.cache === "invalidata" ? "ok" : "avviso"}>cache {p.cache}</Badge> <Badge tono={p.verifica === "ok" ? "ok" : "avviso"}>URL {p.verifica}</Badge>
                          {p.dettaglio && <small> {p.dettaglio}</small>}
                        </td>
                        <td>
                          {/* fase 2: verifica automatica per le operazioni appena fatte (entro un'ora); le altre si riprendono a mano */}
                          {p.cache === "invalidata" && p.verifica === "da_verificare" && recente(p.il) && <VerificaAutomatica pubblicazione={p.id} contenuto={id} />}
                          {(p.cache !== "invalidata" || p.verifica === "errore" || (p.verifica === "da_verificare" && !recente(p.il))) && (
                            <FormAzione azione={riprendiPubblicazione} etichetta="Riprova" secondario>
                              <input type="hidden" name="pubblicazione" value={p.id} />
                              <input type="hidden" name="contenuto" value={id} />
                            </FormAzione>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Pannello>
          )}
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <Pannello titolo={`Anteprima della versione di lavoro (v${c.versioneLavoro}) · desktop e mobile`}>
          <div className="cn-seo-anteprime">
            <iframe title="Anteprima desktop" src={`/anteprima-seo/${id}`} />
            <iframe title="Anteprima mobile" src={`/anteprima-seo/${id}`} />
          </div>
          {c.versionePubblicata !== null && c.versionePubblicata !== c.versioneLavoro && (
            <p className="cn-seo-fonte" style={{ padding: "0 14px 14px" }}>
              {sitoAttivo ? "Online resta" : "Registrata come pubblicata (CMS pubblico spento: non è sul sito)"} la versione {c.versionePubblicata}: <a href={`/anteprima-seo/${id}?versione=${c.versionePubblicata}`}>apri l&apos;anteprima della versione online</a>.
            </p>
          )}
        </Pannello>
      </div>

      <div className="cn-seo-griglia" style={{ marginTop: 14 }}>
        <Pannello titolo={`Cronologia delle versioni · ${versioni.length}`}>
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {versioni.map((v) => (
                  <tr key={v.numero}>
                    <td>
                      v{v.numero}
                      {v.numero === c.versionePubblicata && (
                        <>
                          {" "}
                          <Badge tono={sitoAttivo ? "ok" : "neutro"}>{sitoAttivo ? "online" : "pubblicata nel CMS"}</Badge>
                        </>
                      )}
                      {v.numero === c.versioneApprovata && (
                        <>
                          {" "}
                          <Badge tono="avviso">approvata</Badge>
                        </>
                      )}
                    </td>
                    <td>
                      {v.motivo}
                      {v.derivataDa ? ` (copia della v${v.derivataDa})` : ""}
                    </td>
                    <td className="nowrap">{v.il.slice(0, 16).replace("T", " ")}</td>
                    <td>{v.da}</td>
                    <td className="mono">{v.impronta.slice(0, 10)}…</td>
                    <td>
                      {c.stato !== "archiviato" && v.numero !== c.versioneLavoro && (
                        <FormAzione azione={ripristinaVersione} etichetta="Ripristina" secondario>
                          <input type="hidden" name="id" value={id} />
                          <input type="hidden" name="revisione" value={c.revisione} />
                          <input type="hidden" name="numero" value={v.numero} />
                        </FormAzione>
                      )}
                      {sitoAttivo && giaPubblicate.has(v.numero) && (v.numero !== c.versionePubblicata || !online(c)) && (
                        <FormAzione azione={ripubblicaVersione} etichetta={`Rimetti online la v${v.numero}`} secondario>
                          <input type="hidden" name="id" value={id} />
                          <input type="hidden" name="revisione" value={c.revisione} />
                          <input type="hidden" name="numero" value={v.numero} />
                          <input name="conferma" placeholder={`scrivi ${FRASE_RIPUBBLICA}`} autoComplete="off" />
                        </FormAzione>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo={`Registro delle operazioni · ${eventi.length}`}>
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <tbody>
                {eventi.map((e, i) => (
                  <tr key={i}>
                    <td className="nowrap">{e.il.slice(0, 16).replace("T", " ")}</td>
                    <td>{e.azione}</td>
                    <td>{e.daStato && e.aStato ? `${e.daStato} → ${e.aStato}` : (e.aStato ?? (e.versione ? `v${e.versione}` : ""))}</td>
                    <td>{e.da}</td>
                    <td>{e.nota ?? ""}</td>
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
