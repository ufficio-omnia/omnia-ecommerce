import Link from "next/link";
import type { Configurazione, Cruscotto } from "@/lib/console/gestione-demo";
import { dataOraItaliana } from "@/lib/demo-promemoria/calcoli";
import { cinqueComunicazioni, statoDichiarato, tonoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { ETICHETTA_TIPO, NUMERO_COMUNICAZIONE } from "@/lib/demo-promemoria/tipi";
import { Badge, Pannello, Tessera } from "../elementi";
import { formattaIntero } from "../formati";
import { FasciaStato, PallinoComunicazione } from "./comuni";

function ultimaSync(d: Cruscotto, adessoMs: number): { testo: string; tono: "ok" | "avviso" | "errore" | "neutro" } {
  if (!d.stato.ultimaSyncIl) return { testo: "mai eseguita", tono: "neutro" };
  const minuti = Math.round((adessoMs - Date.parse(d.stato.ultimaSyncRiuscitaIl ?? d.stato.ultimaSyncIl)) / 60_000);
  if (d.stato.ultimoErrore) return { testo: `ultimo errore: ${d.stato.ultimoErrore} · ultima riuscita ${d.stato.ultimaSyncRiuscitaIl ? `${minuti} min fa` : "mai"}`, tono: "errore" };
  return { testo: `riuscita ${minuti <= 0 ? "ora" : `${minuti} min fa`}`, tono: minuti > 15 ? "avviso" : "ok" };
}

export default function CruscottoVista({ d, conf, adessoMs }: { d: Cruscotto; conf: Configurazione; adessoMs: number }) {
  const c = d.conteggi;
  const sync = ultimaSync(d, adessoMs);
  const inviate = c.inviata + c.consegnata + c.non_recapitata + c.accettata;
  return (
    <>
      <FasciaStato imp={d.impostazioni} conf={conf} />

      <div className="cn-tessere">
        <Tessera etichetta="Demo prossimi 7 giorni" valore={formattaIntero(d.prossimi.length)} dettaglio="confermate su Google Calendar" />
        <Tessera etichetta="Demo ultimi 30 giorni" valore={formattaIntero(d.appuntamenti30)} dettaglio="già iniziate (escluse le prove)" />
        <Tessera etichetta="Promemoria consegnati" valore={formattaIntero(c.consegnata)} tono={c.consegnata > 0 ? "ok" : "neutro"} dettaglio={`su ${formattaIntero(inviate)} accettati da Resend · consegnato ≠ letto`} />
        <Tessera etichetta="Non recapitati / rifiutati" valore={formattaIntero(c.non_recapitata + c.rifiutata)} tono={c.non_recapitata + c.rifiutata > 0 ? "errore" : "ok"} dettaglio="rimbalzi, indirizzi soppressi, errori definitivi" />
        <Tessera etichetta="Incerti / sospesi" valore={formattaIntero(c.incerta + c.sospesa)} tono={c.incerta + c.sospesa > 0 ? "avviso" : "ok"} dettaglio="da guardare (link Meet, verifica, esito sconosciuto)" />
        <Tessera etichetta="Simulati (DRY RUN)" valore={formattaIntero(c.simulata)} tono={c.simulata > 0 ? "avviso" : "neutro"} dettaglio="nessuna email trasmessa" />
      </div>

      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Prossimi promemoria" azioni={<Link href="/gestione-demo/prenotazioni" className="cn-btn piccolo">Tutte le prenotazioni</Link>}>
          {d.prossimiPromemoria.length === 0 ? (
            <p className="cn-vuoto">Nessun promemoria programmato nei prossimi 7 giorni.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Previsto per</th>
                    <th>Comunicazione</th>
                    <th>Demo</th>
                    <th>Destinatario</th>
                    <th>Stato</th>
                  </tr>
                </thead>
                <tbody>
                  {d.prossimiPromemoria.map(({ appuntamento: a, comunicazione: x }) => (
                    <tr key={x.id} className={a.prova ? "cn-riga-prova" : undefined}>
                      <td className="nowrap">{dataOraItaliana(x.programmataPer)}</td>
                      <td>
                        {NUMERO_COMUNICAZIONE[x.tipo]} · {ETICHETTA_TIPO[x.tipo]}
                      </td>
                      <td className="nowrap">
                        <Link href={`/gestione-demo/prenotazioni/${a.id}`}>{dataOraItaliana(a.inizio)}</Link>
                      </td>
                      <td className="tronca">{a.destinatarioEmail ?? <Badge tono="avviso">assente</Badge>}</td>
                      <td>
                        <Badge tono={tonoDichiarato(x)}>{statoDichiarato(x)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>

        <Pannello titolo="Sistema">
          <table className="cn-tab">
            <tbody>
              <tr>
                <td>Sincronizzazione del calendario (sola lettura)</td>
                <td>
                  <Badge tono={sync.tono}>{sync.testo}</Badge>
                </td>
              </tr>
              <tr>
                <td>Ultimo giro del motore</td>
                <td>{d.stato.ultimoGiroIl ? dataOraItaliana(d.stato.ultimoGiroIl, true) : "mai"}</td>
              </tr>
              <tr>
                <td>Credenziali Google · webhook Resend</td>
                <td>
                  <Badge tono={conf.google ? "ok" : "errore"}>{conf.google ? "Google sì" : "Google no"}</Badge> <Badge tono={conf.webhookSegreto ? "ok" : "avviso"}>{conf.webhookSegreto ? "webhook sì" : "webhook senza segreto"}</Badge>
                </td>
              </tr>
              <tr>
                <td>Prova della conferma Google (audit Workspace)</td>
                <td>{conf.googleReports ? <Badge tono="ok">attiva</Badge> : <Badge>non autorizzata: conferme «senza evidenza»</Badge>}</td>
              </tr>
            </tbody>
          </table>
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo={`Da controllare (${d.problemi.length})`}>
          {d.problemi.length === 0 ? (
            <p className="cn-vuoto">Nessun promemoria sospeso, incerto, rifiutato o non recapitato.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Comunicazione</th>
                    <th>Demo</th>
                    <th>Stato</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {d.problemi.map(({ appuntamento: a, comunicazione: x }) => (
                    <tr key={x.id} className={x.stato === "sospesa" ? "cn-riga-avviso" : "cn-riga-errore"}>
                      <td>
                        {NUMERO_COMUNICAZIONE[x.tipo]} · {ETICHETTA_TIPO[x.tipo]}
                        {x.prova && <> <Badge>prova</Badge></>}
                      </td>
                      <td className="nowrap">{a ? <Link href={`/gestione-demo/prenotazioni/${a.id}`}>{dataOraItaliana(a.inizio)}</Link> : "invio di prova del modello"}</td>
                      <td>
                        <Badge tono={tonoDichiarato(x)}>{statoDichiarato(x)}</Badge>
                      </td>
                      <td>{x.ultimoErrore ?? x.motivo ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo="Prossime demo">
          {d.prossimi.length === 0 ? (
            <p className="cn-vuoto">Nessuna demo confermata nei prossimi 7 giorni.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Inizio (ora italiana)</th>
                    <th>Destinatario</th>
                    <th>Comunicazioni 01–05</th>
                  </tr>
                </thead>
                <tbody>
                  {d.prossimi.map(({ appuntamento: a, comunicazioni }) => (
                    <tr key={a.id} className={a.prova ? "cn-riga-prova" : undefined}>
                      <td className="nowrap">
                        <Link href={`/gestione-demo/prenotazioni/${a.id}`}>{dataOraItaliana(a.inizio)}</Link>
                        {a.prova && <> <Badge>prova</Badge></>}
                      </td>
                      <td className="tronca">{a.destinatarioNome ? `${a.destinatarioNome} · ` : ""}{a.destinatarioEmail ?? "—"}</td>
                      <td>
                        <span className="cn-gd-pallini">
                          {cinqueComunicazioni(a, comunicazioni).map((x) => (
                            <PallinoComunicazione key={x.tipo} numero={x.numero} c={x.corrente} />
                          ))}
                        </span>
                      </td>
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
