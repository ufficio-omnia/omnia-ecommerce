import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { filtroRegistroDaParametri, leggiRegistro } from "@/lib/console/gestione-demo";
import { dataOraItaliana } from "@/lib/demo-promemoria/calcoli";
import { ETICHETTA_STATO_BREVE, sistemaDi, statoDichiarato, tonoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { ETICHETTA_LIVELLO, ETICHETTA_TIPO, NUMERO_COMUNICAZIONE, STATI_COMUNICAZIONE } from "@/lib/demo-promemoria/tipi";
import { Badge, Pannello } from "../../../_componenti/elementi";
import { EsitoLettura, TestataGestioneDemo } from "../../../_componenti/gestione-demo/comuni";

export const metadata: Metadata = { title: "Registro comunicazioni · Gestione Demo" };
export const dynamic = "force-dynamic";

export default async function PaginaRegistro({ searchParams }: { searchParams: Promise<{ dal?: string; al?: string; stato?: string; prova?: string }> }) {
  await richiediAdminPagina();
  const parametri = await searchParams;
  const filtro = filtroRegistroDaParametri(parametri);
  const lettura = await leggiRegistro(filtro, new Date().getTime());
  const query = new URLSearchParams(Object.entries({ dal: filtro.dal ?? "", al: filtro.al ?? "", stato: filtro.stato ?? "", prova: filtro.prova ? "1" : "" }).filter(([, v]) => v !== "")).toString();
  return (
    <>
      <TestataGestioneDemo attiva="registro" sottotitolo="Tutte le comunicazioni con stato, livello di evidenza e identificativi del provider" />
      <form method="get" className="cn-modulo-linea" style={{ marginBottom: 14 }}>
        <div>
          <label className="cn-etichetta" htmlFor="dal">
            Demo dal
          </label>
          <input className="cn-input" type="date" id="dal" name="dal" defaultValue={filtro.dal ?? ""} />
        </div>
        <div>
          <label className="cn-etichetta" htmlFor="al">
            al
          </label>
          <input className="cn-input" type="date" id="al" name="al" defaultValue={filtro.al ?? ""} />
        </div>
        <div>
          <label className="cn-etichetta" htmlFor="stato">
            Stato
          </label>
          <select className="cn-input" id="stato" name="stato" defaultValue={filtro.stato ?? ""}>
            <option value="">tutti</option>
            {STATI_COMUNICAZIONE.map((s) => (
              <option key={s} value={s}>
                {ETICHETTA_STATO_BREVE[s]}
              </option>
            ))}
          </select>
        </div>
        <label className="cn-etichetta-inline" style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" name="prova" value="1" defaultChecked={filtro.prova} /> comprese le prove
        </label>
        <button type="submit" className="cn-btn piccolo">
          Filtra
        </button>
        <a className="cn-btn piccolo" href={`/gestione-demo/esporta?formato=csv&registro=1${query ? `&${query}` : ""}`}>
          Esporta CSV
        </a>
        <a className="cn-btn piccolo" href={`/gestione-demo/esporta?formato=pdf&registro=1${query ? `&${query}` : ""}`}>
          Esporta PDF
        </a>
      </form>
      <p className="cn-nota-inline" style={{ marginBottom: 10 }}>
        Senza date: demo degli ultimi 90 giorni e dei prossimi 60. «Programmata» non è mai una prova di invio; «consegnata» non è una prova di lettura.
      </p>
      {lettura.stato !== "ok" ? (
        <EsitoLettura lettura={lettura} />
      ) : (
        <Pannello titolo={`Comunicazioni (${lettura.dati.length})`}>
          {lettura.dati.length === 0 ? (
            <p className="cn-vuoto">Nessuna comunicazione con questi filtri.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Demo</th>
                    <th>N.</th>
                    <th>Comunicazione</th>
                    <th>Sistema</th>
                    <th>Destinatario</th>
                    <th>Stato</th>
                    <th>Evidenza</th>
                    <th>Programmata / invio / consegna</th>
                    <th>ID email Resend · Message-ID</th>
                  </tr>
                </thead>
                <tbody>
                  {lettura.dati.map(({ appuntamento: a, comunicazione: c }) => (
                    <tr key={c.id} className={c.prova ? "cn-riga-prova" : undefined}>
                      <td className="nowrap">{a ? <Link href={`/gestione-demo/prenotazioni/${a.id}`}>{dataOraItaliana(a.inizio)}</Link> : <Badge>prova modello</Badge>}</td>
                      <td>{NUMERO_COMUNICAZIONE[c.tipo]}</td>
                      <td>
                        {ETICHETTA_TIPO[c.tipo]}
                        {c.versione > 1 && <> <Badge>v{c.versione}</Badge></>}
                      </td>
                      <td>{sistemaDi(c)}</td>
                      <td className="tronca">{c.destinatarioEmail ?? a?.destinatarioEmail ?? "—"}</td>
                      <td>
                        <Badge tono={tonoDichiarato(c)}>{statoDichiarato(c)}</Badge>
                      </td>
                      <td>{ETICHETTA_LIVELLO[c.livelloEvidenza]}</td>
                      <td className="nowrap">
                        {c.tipo === "conferma_google" ? (
                          "—"
                        ) : (
                          <>
                            {dataOraItaliana(c.programmataPer)}
                            <br />
                            <small>
                              invio {c.inviataIl ? dataOraItaliana(c.inviataIl) : "—"} · consegna {c.consegnataIl ? dataOraItaliana(c.consegnataIl) : "—"}
                            </small>
                          </>
                        )}
                      </td>
                      <td className="mono tronca">
                        {c.resendId ?? "—"}
                        {c.messageId && (
                          <>
                            <br />
                            <small>{c.messageId}</small>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      )}
    </>
  );
}
