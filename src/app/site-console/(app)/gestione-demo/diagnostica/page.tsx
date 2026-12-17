import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { configurazioneDeploy, leggiDiagnostica } from "@/lib/console/gestione-demo";
import { dataOraItaliana } from "@/lib/demo-promemoria/calcoli";
import { ETICHETTA_FONTE, statoDichiarato, tonoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { ETICHETTA_TIPO, type EventoRegistro } from "@/lib/demo-promemoria/tipi";
import { Badge, Pannello } from "../../../_componenti/elementi";
import { EsitoLettura, FasciaStato, TestataGestioneDemo } from "../../../_componenti/gestione-demo/comuni";

export const metadata: Metadata = { title: "Diagnostica · Gestione Demo" };
export const dynamic = "force-dynamic";

function TabellaEventi({ eventi }: { eventi: EventoRegistro[] }) {
  if (eventi.length === 0) return <p className="cn-vuoto">Nessun evento.</p>;
  return (
    <div className="cn-scorri">
      <table className="cn-tab">
        <thead>
          <tr>
            <th>Registrato il</th>
            <th>Fonte</th>
            <th>Evento</th>
            <th>Identificativo esterno</th>
          </tr>
        </thead>
        <tbody>
          {eventi.map((e) => (
            <tr key={String(e.id)}>
              <td className="nowrap">{dataOraItaliana(e.registratoIl, true)}</td>
              <td>{ETICHETTA_FONTE[e.fonte]}</td>
              <td className="mono">{e.tipo}</td>
              <td className="mono tronca">{e.idEsterno ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function PaginaDiagnostica() {
  await richiediAdminPagina();
  const lettura = await leggiDiagnostica();
  const conf = configurazioneDeploy();
  const adessoMs = new Date().getTime();
  if (lettura.stato !== "ok") {
    return (
      <>
        <TestataGestioneDemo attiva="diagnostica" sottotitolo="Stato del motore, eventi del provider, audit" />
        <EsitoLettura lettura={lettura} />
      </>
    );
  }
  const d = lettura.dati;
  return (
    <>
      <TestataGestioneDemo attiva="diagnostica" sottotitolo="Stato del motore, eventi del provider, audit delle operazioni amministrative" />
      <FasciaStato imp={d.impostazioni} conf={conf} />
      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Motore">
          <dl className="cn-dl">
            <div>
              <dt>Ultimo giro</dt>
              <dd>{d.stato.ultimoGiroIl ? dataOraItaliana(d.stato.ultimoGiroIl, true) : "mai"}</dd>
            </div>
            <div>
              <dt>Ultima sincronizzazione</dt>
              <dd>
                {dataOraItaliana(d.stato.ultimaSyncIl, true)} · riuscita {dataOraItaliana(d.stato.ultimaSyncRiuscitaIl, true)}
              </dd>
            </div>
            <div>
              <dt>Ultimo errore</dt>
              <dd>{d.stato.ultimoErrore ? <Badge tono="errore">{d.stato.ultimoErrore}</Badge> : "nessuno"}</dd>
            </div>
            <div>
              <dt>Sincronizzazione incrementale</dt>
              <dd>{d.stato.syncToken ? "attiva (token proprio del modulo)" : "non ancora avviata: la prossima lettura sarà completa"}</dd>
            </div>
            <div>
              <dt>Blocco del giro</dt>
              <dd>{d.stato.bloccoFinoA && Date.parse(d.stato.bloccoFinoA) > adessoMs ? `occupato fino alle ${dataOraItaliana(d.stato.bloccoFinoA, true)}` : "libero"}</dd>
            </div>
            <div>
              <dt>Ultima ricerca nei log di audit Google</dt>
              <dd>{conf.googleReports ? dataOraItaliana(d.stato.ultimaVerificaGoogleIl, true) : "non autorizzata (servono privilegi amministrativi Workspace)"}</dd>
            </div>
          </dl>
          {d.stato.ultimoGiroEsito && (
            <details className="cn-gd-carica" style={{ padding: "0 14px 12px" }}>
              <summary>Esito dell&apos;ultimo giro (solo numeri e motivi)</summary>
              <pre className="cn-gd-json">{JSON.stringify(d.stato.ultimoGiroEsito, null, 2)}</pre>
            </details>
          )}
        </Pannello>
        <Pannello titolo="Invii di prova recenti">
          {d.prove.length === 0 ? (
            <p className="cn-vuoto">Nessun invio di prova.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <tbody>
                  {d.prove.map((c) => (
                    <tr key={c.id}>
                      <td className="nowrap">{dataOraItaliana(c.creataIl)}</td>
                      <td>{ETICHETTA_TIPO[c.tipo]}</td>
                      <td>
                        <Badge tono={tonoDichiarato(c)}>{statoDichiarato(c)}</Badge>
                      </td>
                      <td className="mono tronca">{c.resendId ?? "—"}</td>
                      <td>
                        <a href={`/gestione-demo/email/${c.id}`} target="_blank" rel="noopener noreferrer">
                          Visualizza email
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      </div>
      <div className="cn-sezione">
        <Pannello titolo="Eventi dei provider (Resend, audit Google)">
          <TabellaEventi eventi={d.eventiProvider} />
        </Pannello>
      </div>
      <div className="cn-sezione">
        <Pannello titolo="Eventi del sistema e del calendario">
          <TabellaEventi eventi={d.eventiSistema} />
        </Pannello>
      </div>
      <div className="cn-sezione">
        <Pannello titolo="Audit delle operazioni amministrative">
          {d.audit.length === 0 ? (
            <p className="cn-vuoto">Nessuna operazione registrata.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Quando</th>
                    <th>Chi</th>
                    <th>Azione</th>
                    <th>Dettagli</th>
                  </tr>
                </thead>
                <tbody>
                  {d.audit.map((r, i) => (
                    <tr key={i}>
                      <td className="nowrap">{dataOraItaliana(r.quando, true)}</td>
                      <td className="tronca">{r.chiEmail}</td>
                      <td className="mono">{r.azione}</td>
                      <td className="mono tronca">{JSON.stringify(r.dettagli).slice(0, 300)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      </div>
    </>
  );
}
