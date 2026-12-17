import Link from "next/link";
import type { DettaglioPrenotazione } from "@/lib/console/gestione-demo";
import { dataItaliana, dataOraItaliana, durataLeggibile, oraItaliana } from "@/lib/demo-promemoria/calcoli";
import { ETICHETTA_FONTE, ETICHETTA_TIPO_EVIDENZA, dettagliComunicazione, statoDichiarato, tonoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { ESITI_COMMERCIALI, ETICHETTA_ESITO, ETICHETTA_TIPO, NUMERO_COMUNICAZIONE, type Comunicazione, type EventoRegistro, type Evidenza } from "@/lib/demo-promemoria/tipi";
import { caricaEvidenza, salvaEsitoCommerciale } from "../../azioni/gestione-demo";
import { Badge, Pannello } from "../elementi";
import ModuloAzione from "../modulo-azione";

// Scheda di una prenotazione: dati letti da Google Calendar, timeline delle cinque comunicazioni con stato, evidenza, identificativi del
// provider e collegamenti «Visualizza email» / «Visualizza evidenza», versioni dell'appuntamento, esito commerciale (solo manuale: mai un
// «no-show» automatico), caricamento di evidenze manuali (dichiarate come tali) ed esportazione PDF/CSV.

function EventiComunicazione({ eventi }: { eventi: EventoRegistro[] }) {
  if (eventi.length === 0) return <p className="cn-nota-inline">Nessun evento registrato.</p>;
  return (
    <table className="cn-tab">
      <thead>
        <tr>
          <th>Data e ora</th>
          <th>Fonte</th>
          <th>Evento</th>
          <th>Identificativo esterno</th>
        </tr>
      </thead>
      <tbody>
        {eventi.map((e) => (
          <tr key={String(e.id)}>
            <td className="nowrap">{dataOraItaliana(e.occorsoIl, true)}</td>
            <td>{ETICHETTA_FONTE[e.fonte]}</td>
            <td className="mono">{e.tipo}</td>
            <td className="mono tronca">{e.idEsterno ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ElencoEvidenze({ evidenze }: { evidenze: Evidenza[] }) {
  if (evidenze.length === 0) return null;
  return (
    <ul className="cn-gd-evidenze">
      {evidenze.map((e) => (
        <li key={e.id}>
          <Badge tono="avviso">manuale</Badge> {ETICHETTA_TIPO_EVIDENZA[e.tipo]} — {e.descrizione} · provenienza: {e.provenienza} · caricata da {e.caricataDaEmail} il {dataOraItaliana(e.caricataIl)}
          {e.identificativoMessaggio && <> · identificativo: <code>{e.identificativoMessaggio}</code></>}
          {e.percorsoFile && (
            <>
              {" "}
              · <a href={`/gestione-demo/evidenza/${e.id}`}>Visualizza evidenza</a> <small className="mono">sha-256 {e.sha256?.slice(0, 16)}…</small>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function ModuloEvidenza({ c }: { c: Comunicazione }) {
  return (
    <details className="cn-gd-carica">
      <summary>Carica un&apos;evidenza manuale</summary>
      <ModuloAzione azione={caricaEvidenza} campi={{ comunicazioneId: c.id }} etichetta="Carica evidenza" etichettaInCorso="Carico…" messaggioOk="Evidenza registrata (manuale)." svuota classe="cn-modulo">
        <p className="cn-nota-inline">
          L&apos;evidenza resta marcata come MANUALE, con il tuo nome, la data e la provenienza dichiarata; non cambia lo stato della comunicazione e non si può modificare né cancellare. File ammessi: .eml, immagini, PDF, testo (massimo 10 MB).
        </p>
        <div className="cn-modulo-griglia">
          <div>
            <label className="cn-etichetta" htmlFor={`tipo-${c.id}`}>
              Tipo
            </label>
            <select className="cn-input" id={`tipo-${c.id}`} name="tipo" defaultValue={c.tipo === "conferma_google" ? "eml" : "esportazione_log"}>
              {Object.entries(ETICHETTA_TIPO_EVIDENZA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="cn-etichetta" htmlFor={`prov-${c.id}`}>
              Provenienza
            </label>
            <input className="cn-input" id={`prov-${c.id}`} name="provenienza" required maxLength={500} placeholder="es. inoltrata dal prospect il …" />
          </div>
          <div>
            <label className="cn-etichetta" htmlFor={`id-${c.id}`}>
              Identificativo (facoltativo)
            </label>
            <input className="cn-input mono-campo" id={`id-${c.id}`} name="identificativo" maxLength={500} placeholder="Message-ID" />
          </div>
          <div>
            <label className="cn-etichetta" htmlFor={`file-${c.id}`}>
              File (facoltativo)
            </label>
            <input className="cn-input" id={`file-${c.id}`} name="file" type="file" accept=".eml,message/rfc822,image/png,image/jpeg,image/webp,application/pdf,text/plain,text/csv,application/json" />
          </div>
        </div>
        <div>
          <label className="cn-etichetta" htmlFor={`desc-${c.id}`}>
            Descrizione
          </label>
          <input className="cn-input" id={`desc-${c.id}`} name="descrizione" required minLength={3} maxLength={2000} placeholder="Che cosa prova questo documento" />
        </div>
      </ModuloAzione>
    </details>
  );
}

function VoceTimeline({ numero, etichetta, c, eventi, evidenze }: { numero: string; etichetta: string; c: Comunicazione | null; eventi: EventoRegistro[]; evidenze: Evidenza[] }) {
  return (
    <li className={`cn-gd-voce ${c ? tonoDichiarato(c) : ""}`}>
      <div className="cn-gd-voce-testa">
        <span className="cn-gd-numero">{numero}</span>
        <strong>{etichetta}</strong>
        {c ? <Badge tono={tonoDichiarato(c)}>{statoDichiarato(c)}</Badge> : <Badge>non registrata</Badge>}
        {c?.simulata && <Badge tono="avviso">simulata</Badge>}
      </div>
      {c && (
        <>
          <dl className="cn-dl">
            {dettagliComunicazione(c).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className={/ID|Message|Chiave/.test(k) ? "mono" : undefined}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="cn-gd-azioni">
            <a href={`/gestione-demo/email/${c.id}`} target="_blank" rel="noopener noreferrer" className="cn-btn piccolo">
              Visualizza email
            </a>
          </div>
          <ElencoEvidenze evidenze={evidenze.filter((e) => e.comunicazioneId === c.id)} />
          <details className="cn-gd-carica">
            <summary>Eventi registrati ({eventi.filter((e) => e.comunicazioneId === c.id).length})</summary>
            <div className="cn-scorri">
              <EventiComunicazione eventi={eventi.filter((e) => e.comunicazioneId === c.id)} />
            </div>
          </details>
          <ModuloEvidenza c={c} />
        </>
      )}
    </li>
  );
}

export default function PrenotazioneVista({ d }: { d: DettaglioPrenotazione }) {
  const a = d.appuntamento;
  const eventiAppuntamento = d.eventi.filter((e) => !e.comunicazioneId);
  const precedenti = d.cinque.flatMap((x) => x.precedenti);
  return (
    <>
      <Link href="/gestione-demo/prenotazioni" className="cn-indietro">
        ← Prenotazioni
      </Link>
      <div className="cn-testata">
        <div>
          <h1>
            Demo del {dataItaliana(a.inizio)} alle {oraItaliana(a.inizio)}
          </h1>
          <p>
            {a.stato === "annullato" ? "Annullata su Google Calendar" : "Confermata su Google Calendar"} · versione {a.versione}
            {a.prova ? " · PROVA" : ""}
            {a.origine === "storico" ? " · dato storico, nessun promemoria" : ""}
          </p>
        </div>
        <div className="cn-azioni-testata" style={{ display: "flex", gap: 8 }}>
          <a className="cn-btn piccolo" href={`/gestione-demo/esporta?formato=pdf&appuntamento=${a.id}`}>
            Esporta PDF
          </a>
          <a className="cn-btn piccolo" href={`/gestione-demo/esporta?formato=csv&appuntamento=${a.id}`}>
            Esporta CSV
          </a>
        </div>
      </div>

      <div className="cn-colonne">
        <Pannello titolo="Prenotazione (da Google Calendar)">
          <dl className="cn-dl">
            <div>
              <dt>Inizio</dt>
              <dd>{dataOraItaliana(a.inizio)} (ora italiana)</dd>
            </div>
            <div>
              <dt>Durata</dt>
              <dd>{durataLeggibile(a.durataMinuti) ?? "—"}</dd>
            </div>
            <div>
              <dt>Destinatario</dt>
              <dd>
                {a.destinatarioNome ? `${a.destinatarioNome} · ` : ""}
                {a.destinatarioEmail ?? a.problemaDestinatario ?? "—"}
              </dd>
            </div>
            <div>
              <dt>Link Google Meet</dt>
              <dd className="mono">{a.meetLink ?? <Badge tono="avviso">{a.problemaMeet ?? "assente"}</Badge>}</dd>
            </div>
            <div>
              <dt>Prenotata il</dt>
              <dd>{dataOraItaliana(a.prenotatoIl)}</dd>
            </div>
            <div>
              <dt>Ultima modifica su Google</dt>
              <dd>{dataOraItaliana(a.aggiornatoGoogleIl)}</dd>
            </div>
            <div>
              <dt>Titolo dell&apos;evento</dt>
              <dd>{a.titolo ?? "—"}</dd>
            </div>
          </dl>
        </Pannello>

        <Pannello titolo="Esito commerciale (manuale)">
          <div className="cn-pannello-corpo">
            <ModuloAzione azione={salvaEsitoCommerciale} campi={{ id: a.id }} etichetta="Salva" etichettaInCorso="Salvo…" classe="cn-modulo">
              <div>
                <label className="cn-etichetta" htmlFor="esito">
                  Esito
                </label>
                <select className="cn-input" id="esito" name="esito" defaultValue={a.esitoCommerciale}>
                  {ESITI_COMMERCIALI.map((e) => (
                    <option key={e} value={e}>
                      {ETICHETTA_ESITO[e]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cn-etichetta" htmlFor="note">
                  Note interne
                </label>
                <textarea className="cn-input cn-testo" id="note" name="note" rows={4} maxLength={4000} defaultValue={a.noteInterne ?? ""} />
              </div>
            </ModuloAzione>
            <p className="cn-nota-inline" style={{ marginTop: 8 }}>
              L&apos;esito si imposta solo a mano: il sistema non deduce mai una «mancata presentazione» dai promemoria.
            </p>
          </div>
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo="Comunicazioni 01–05">
          <ol className="cn-gd-timeline">
            {d.cinque.map((x) => (
              <VoceTimeline key={x.tipo} numero={x.numero} etichetta={x.etichetta} c={x.corrente} eventi={d.eventi} evidenze={d.evidenze} />
            ))}
          </ol>
        </Pannello>
      </div>

      {precedenti.length > 0 && (
        <div className="cn-sezione">
          <details className="cn-dettagli">
            <summary>Comunicazioni delle versioni precedenti ({precedenti.length})</summary>
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>N.</th>
                    <th>Comunicazione</th>
                    <th>Versione</th>
                    <th>Stato</th>
                    <th>ID email Resend</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {precedenti.map((c) => (
                    <tr key={c.id}>
                      <td>{NUMERO_COMUNICAZIONE[c.tipo]}</td>
                      <td>{ETICHETTA_TIPO[c.tipo]}</td>
                      <td>{c.versione}</td>
                      <td>
                        <Badge tono={tonoDichiarato(c)}>{statoDichiarato(c)}</Badge> {c.motivo}
                      </td>
                      <td className="mono">{c.resendId ?? "—"}</td>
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
          </details>
        </div>
      )}

      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Versioni dell'appuntamento">
          <div className="cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Versione</th>
                  <th>Rilevata il</th>
                  <th>Inizio</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {d.versioni.map((v) => (
                  <tr key={v.versione}>
                    <td>{v.versione}</td>
                    <td className="nowrap">{dataOraItaliana(v.rilevataIl)}</td>
                    <td className="nowrap">{dataOraItaliana(v.inizio)}</td>
                    <td>{v.motivo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Eventi dell'appuntamento">
          <div className="cn-scorri">
            <EventiComunicazione eventi={eventiAppuntamento} />
          </div>
        </Pannello>
      </div>
    </>
  );
}
