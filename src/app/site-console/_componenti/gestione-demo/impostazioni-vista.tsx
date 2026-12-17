import type { Configurazione } from "@/lib/console/gestione-demo";
import { FRASE_CONSERVAZIONE, FRASE_IDENTIFICAZIONE, FRASE_INVII_PROSPECT, FRASE_INVII_REALI, FRASE_RIPRESA } from "@/lib/console/gestione-demo-frasi";
import { dataOraItaliana, versoOraRomaLocale } from "@/lib/demo-promemoria/calcoli";
import { statoDichiarato, tonoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { ANTICIPO_MS, ETICHETTA_TIPO, MINUTO_MS, NUMERO_COMUNICAZIONE, TIPI_PROMEMORIA, TOLLERANZA_MS, type Comunicazione, type Impostazioni } from "@/lib/demo-promemoria/tipi";
import { eseguiConservazioneOra, impostaArrestoEmergenza, impostaIdentificazione, inviaProvaPromemoria, salvaInterruttori, salvaParametri } from "../../azioni/gestione-demo";
import { Badge, Pannello } from "../elementi";
import ModuloAzione from "../modulo-azione";
import { FasciaStato } from "./comuni";
import { PulsanteCollegamenti, PulsanteSincronizza } from "./pulsanti";

const durata = (ms: number) => (ms >= 60 * MINUTO_MS ? `${ms / (60 * MINUTO_MS)} ${ms === 60 * MINUTO_MS ? "ora" : "ore"}` : `${ms / MINUTO_MS} minuti`);

function Spunta({ nome, etichetta, spiegazione, acceso }: { nome: string; etichetta: string; spiegazione: string; acceso: boolean }) {
  return (
    <label className="cn-gd-spunta">
      <input type="checkbox" name={nome} defaultChecked={acceso} />
      <span>
        <strong>{etichetta}</strong>
        <small>{spiegazione}</small>
      </span>
    </label>
  );
}

function Si({ v }: { v: boolean }) {
  return v ? <Badge tono="ok">sì</Badge> : <Badge tono="avviso">no</Badge>;
}

export default function ImpostazioniVista({ imp, conf, modalita, prove }: { imp: Impostazioni; conf: Configurazione; modalita: { prospect: string; autorizzato: string }; prove: Comunicazione[] }) {
  return (
    <>
      <FasciaStato imp={imp} conf={conf} />
      <p className="cn-esito avviso" role="status" style={{ marginBottom: 14 }}>
        Oggi un promemoria dovuto a un prospect verrebbe: <strong>{modalita.prospect}</strong>. A un indirizzo autorizzato: <strong>{modalita.autorizzato}</strong>.
      </p>

      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Interruttori">
          <div className="cn-pannello-corpo">
            <ModuloAzione azione={salvaInterruttori} etichetta="Salva interruttori" etichettaInCorso="Salvo…" variante="primario" classe="cn-modulo">
              <Spunta nome="moduloAttivo" etichetta="Modulo attivo" spiegazione="Il motore legge il calendario (sola lettura) e pianifica i promemoria. Spento: nessuna elaborazione." acceso={imp.moduloAttivo} />
              <Spunta nome="dryRun" etichetta="DRY RUN (simulazione)" spiegazione="I promemoria dovuti si registrano come «simulati»: nessuna email esce. Vince sugli invii." acceso={imp.dryRun} />
              <Spunta nome="inviiAttivi" etichetta="Invii attivi" spiegazione="Con il DRY RUN spento, i promemoria partono davvero (se anche il deploy lo consente)." acceso={imp.inviiAttivi} />
              <Spunta nome="soloDestinatariAutorizzati" etichetta="Solo indirizzi autorizzati" spiegazione="Gli invii reali vanno SOLO agli indirizzi dell'elenco di collaudo. Fuori dalla produzione vale sempre." acceso={imp.soloDestinatariAutorizzati} />
              <div>
                <label className="cn-etichetta" htmlFor="frase">
                  Frase di conferma (solo per attivare invii reali)
                </label>
                <input className="cn-input" id="frase" name="frase" autoComplete="off" placeholder={`«${FRASE_INVII_REALI}» oppure «${FRASE_INVII_PROSPECT}»`} />
              </div>
            </ModuloAzione>
          </div>
        </Pannello>

        <Pannello titolo="Arresto di emergenza">
          <div className="cn-pannello-corpo">
            {imp.arrestoEmergenza ? (
              <ModuloAzione azione={impostaArrestoEmergenza} campi={{ attiva: "0" }} etichetta="Togli l'arresto" etichettaInCorso="…" classe="cn-modulo">
                <p className="cn-esito errore">Arresto attivo: nessun invio, nemmeno di prova. I promemoria restano programmati e scadono da soli se l&apos;orario passa.</p>
                <input className="cn-input" name="frase" autoComplete="off" placeholder={`digita «${FRASE_RIPRESA}»`} aria-label="Frase di conferma" />
              </ModuloAzione>
            ) : (
              <ModuloAzione azione={impostaArrestoEmergenza} campi={{ attiva: "1" }} etichetta="ATTIVA L'ARRESTO DI EMERGENZA" etichettaInCorso="Attivo…" classe="cn-modulo">
                <p className="cn-nota-inline">Ferma subito ogni invio (reale, simulato e di prova), dal giro successivo del motore. Non tocca Google Calendar.</p>
              </ModuloAzione>
            )}
          </div>
        </Pannello>
      </div>

      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Riconoscimento delle demo sul calendario">
          <div className="cn-pannello-corpo">
            <p className="cn-nota-inline">
              Sono demo gli eventi il cui titolo corrisponde a <code>{conf.titoloDemo}</code>, con UN solo partecipante esterno. Prima degli invii reali va controllato sul calendario vero (Diagnostica e Prenotazioni) che tutte e sole le
              demo siano riconosciute.
            </p>
            <p style={{ margin: "8px 0" }}>Stato: {imp.identificazioneVerificata ? <Badge tono="ok">verificata</Badge> : <Badge tono="avviso">non ancora verificata (invii reali bloccati)</Badge>}</p>
            {imp.identificazioneVerificata ? (
              <ModuloAzione azione={impostaIdentificazione} campi={{ verificata: "0" }} etichetta="Revoca la verifica" etichettaInCorso="…">
                <span />
              </ModuloAzione>
            ) : (
              <ModuloAzione azione={impostaIdentificazione} campi={{ verificata: "1" }} etichetta="Conferma la verifica" etichettaInCorso="…">
                <input className="cn-input" name="frase" autoComplete="off" placeholder={`digita «${FRASE_IDENTIFICAZIONE}»`} aria-label="Frase di conferma" style={{ width: 280 }} />
              </ModuloAzione>
            )}
          </div>
        </Pannello>

        <Pannello titolo="Parametri">
          <div className="cn-pannello-corpo">
            <ModuloAzione azione={salvaParametri} etichetta="Salva parametri" etichettaInCorso="Salvo…" classe="cn-modulo">
              <div>
                <label className="cn-etichetta" htmlFor="dal">
                  Promemoria OMNIA solo per le prenotazioni fatte dal (ora italiana)
                </label>
                <input className="cn-input" type="datetime-local" id="dal" name="promemoriaPerPrenotazioniDal" defaultValue={versoOraRomaLocale(imp.promemoriaPerPrenotazioniDal)} />
                <small className="cn-nota-inline">Evita doppi promemoria nel passaggio: le prenotazioni precedenti restano con i promemoria di Google. Vuoto = tutte.</small>
              </div>
              <div>
                <label className="cn-etichetta" htmlFor="mesi">
                  Conservazione del registro (mesi dopo la demo)
                </label>
                <input className="cn-input" type="number" id="mesi" name="conservazioneMesi" min={6} max={120} defaultValue={imp.conservazioneMesi} />
              </div>
            </ModuloAzione>
          </div>
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo="Tempistiche dei promemoria (non modificabili dalla console)">
          <div className="cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>N.</th>
                  <th>Promemoria</th>
                  <th>Anticipo sull&apos;inizio</th>
                  <th>Tolleranza (oltre non parte)</th>
                  <th>Modello</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>01</td>
                  <td>Conferma Google Calendar</td>
                  <td colSpan={2}>inviata da Google alla prenotazione: OMNIA non invia una seconda conferma</td>
                  <td>—</td>
                </tr>
                {TIPI_PROMEMORIA.map((t) => (
                  <tr key={t}>
                    <td>{NUMERO_COMUNICAZIONE[t]}</td>
                    <td>{ETICHETTA_TIPO[t]}</td>
                    <td>{durata(ANTICIPO_MS[t])}</td>
                    <td>{durata(TOLLERANZA_MS[t])}</td>
                    <td>
                      <a href={`/gestione-demo/modello/${t}`} target="_blank" rel="noopener noreferrer">
                        Anteprima
                      </a>{" "}
                      ·{" "}
                      <a href={`/gestione-demo/modello/${t}?formato=testo`} target="_blank" rel="noopener noreferrer">
                        testo
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cn-nota">Intervalli assoluti dall&apos;inizio effettivo (24 ore = 24 ore reali anche col cambio d&apos;ora). Prenotazione tardiva: nessun promemoria retroattivo e mai più promemoria insieme.</p>
        </Pannello>
      </div>

      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Invio di prova di un modello">
          <div className="cn-pannello-corpo">
            {conf.destinatariAutorizzati.length === 0 ? (
              <p className="cn-nota-inline">Nessun indirizzo autorizzato: impostare DEMO_PROMEMORIA_DESTINATARI_PROVA nel deploy.</p>
            ) : (
              <ModuloAzione azione={inviaProvaPromemoria} etichetta="Invia la prova" etichettaInCorso="Invio…" classe="cn-modulo-linea">
                <select className="cn-input" name="tipo" aria-label="Modello" defaultValue="promemoria_24h">
                  {TIPI_PROMEMORIA.map((t) => (
                    <option key={t} value={t}>
                      {ETICHETTA_TIPO[t]}
                    </option>
                  ))}
                </select>
                <select className="cn-input" name="destinatario" aria-label="Destinatario autorizzato">
                  {conf.destinatariAutorizzati.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </select>
              </ModuloAzione>
            )}
            <p className="cn-nota-inline" style={{ marginTop: 8 }}>
              Dati di ESEMPIO, «[PROVA]» nell&apos;oggetto e fascia «email di prova»; solo agli indirizzi autorizzati, mai ai prospect. Registrata a parte. Fuori da produzione/anteprima, o con DEMO_PROMEMORIA_INVII spento, è solo simulata.
            </p>
            {prove.length > 0 && (
              <table className="cn-tab" style={{ marginTop: 10 }}>
                <tbody>
                  {prove.map((c) => (
                    <tr key={c.id}>
                      <td className="nowrap">{dataOraItaliana(c.creataIl)}</td>
                      <td>{ETICHETTA_TIPO[c.tipo]}</td>
                      <td className="tronca">{c.destinatarioEmail}</td>
                      <td>
                        <Badge tono={tonoDichiarato(c)}>{statoDichiarato(c)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Pannello>

        <Pannello titolo="Collegamenti e configurazione del deploy">
          <div className="cn-pannello-corpo">
            <PulsanteCollegamenti />
            <div style={{ marginTop: 10 }}>
              <PulsanteSincronizza />
            </div>
          </div>
          <table className="cn-tab">
            <tbody>
              <tr>
                <td>DEMO_PROMEMORIA_ATTIVO (motore)</td>
                <td>
                  <Si v={conf.deployAttivo} />
                </td>
              </tr>
              <tr>
                <td>DEMO_PROMEMORIA_INVII (invii reali possibili)</td>
                <td>
                  <Si v={conf.inviiDeploy} /> {!conf.invioReale.possibile && <small>{conf.invioReale.motivo}</small>}
                </td>
              </tr>
              <tr>
                <td>Credenziali Google Calendar (sola lettura)</td>
                <td>
                  <Si v={conf.google} />
                </td>
              </tr>
              <tr>
                <td>Audit Google Workspace (prova della conferma 01)</td>
                <td>
                  <Si v={conf.googleReports} />
                </td>
              </tr>
              <tr>
                <td>Chiave Resend · segreto del webhook dedicato</td>
                <td>
                  <Si v={conf.resendChiave} /> <Si v={conf.webhookSegreto} />
                </td>
              </tr>
              <tr>
                <td>Segreto del cron</td>
                <td>
                  <Si v={conf.cronSegreto} />
                </td>
              </tr>
              <tr>
                <td>Indirizzi autorizzati al collaudo</td>
                <td>{conf.destinatariAutorizzati.length}</td>
              </tr>
              <tr>
                <td>Storico letto alla prima sincronizzazione</td>
                <td>{conf.giorniStorico} giorni</td>
              </tr>
            </tbody>
          </table>
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo="Conservazione dei dati">
          <div className="cn-pannello-corpo">
            <p className="cn-nota-inline">
              Ogni giorno alle 03:45 (ora italiana d&apos;inverno) il motore toglie le prenotazioni più vecchie di {imp.conservazioneMesi} mesi con tutto il loro registro (righe di audit escluse). Si può anche eseguire ora.
            </p>
            <ModuloAzione azione={eseguiConservazioneOra} etichetta="Esegui la conservazione ora" etichettaInCorso="Eseguo…" classe="cn-modulo-linea">
              <input className="cn-input" name="frase" autoComplete="off" placeholder={`digita «${FRASE_CONSERVAZIONE}»`} aria-label="Frase di conferma" style={{ width: 240 }} />
            </ModuloAzione>
          </div>
        </Pannello>
      </div>
    </>
  );
}
