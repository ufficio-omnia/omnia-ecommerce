import { Fragment } from "react";
import Link from "next/link";
import { PIANI, PIANI_ORDINE, normalizzaPianoSlug, type PianoSlug } from "@/lib/omnia-ai-plans";
import type { OmaggiCliente } from "@/lib/console/gare-omaggio";
import { ETICHETTA_STATO_OMAGGIO, GARE_OMAGGIO_MAX, LIMITE_MOTIVO_OMAGGIO, testoGareOmaggio } from "@/lib/omnia-ai-gare-omaggio-calcoli";
import { regalaGareOmaggio, revocaGareOmaggio } from "../azioni/gare-omaggio";
import type { SchedaCliente } from "@/lib/console/utenti";
import { eAnonimizzato, etichettaAccettazione, etichettaDocumento, type AccettazioneScheda, type StatoProva } from "@/lib/console/utenti-calcoli";
import { anonimizzaUtente, eliminaUtente, impostaAbbonamentoManuale, rispondiAlCliente } from "../azioni/utenti";
import { modificaGareGratuite, resetPasswordCliente } from "../azioni/utenti-console";
import { creaOffertaPilot, revocaOffertaPilot } from "../azioni/pilot";
import { creaOffertaDedicataCliente, rettificaPacchettiCliente, revocaOffertaDedicataCliente } from "../azioni/pacchetti";
import { ETICHETTA_STATO_OFFERTA, revocabile } from "@/lib/console/offerte-calcoli";
import { ETICHETTA_MOVIMENTO, LIMITI_OFFERTA, SERVIZI, SERVIZI_PACCHETTO, formattaEuro as formattaEuroPacchetto, testoUnita, type MovimentoTipo } from "@/lib/pacchetti-servizi-calcoli";
import type { PilotCliente } from "@/lib/console/pilot";
import type { OffertaPiattaformaCliente } from "@/lib/console/offerta-piattaforma";
import OffertaPiattaformaPannello from "./offerta-piattaforma-pannello";
import type { CopertinaCliente } from "@/lib/console/copertina";
import { salvaImpostazioniCopertina } from "../azioni/copertina";
import { LIMITE_GARE_GRATIS, LIMITE_NOTA, descriviImpostazioniCopertina } from "@/lib/copertina-diritto-calcoli";
import { NOTA_CONSOLE_CONDIZIONI_COPERTINA } from "@/lib/copertina-acquisto-calcoli";
import { GARE_PILOT_MAX, statoOffertaPilot, testoGareIncluse, testoOffertaPilot } from "@/lib/omnia-ai-pilot-calcoli";
import { statoPasswordCliente } from "@/lib/console/utenti-console-calcoli";
import { MESSAGGIO_E_UN_UFFICIO_GARE } from "@/lib/console/ufficio-gare";
import type { ProvaCliente } from "@/lib/console/gare-gratuite";
import ModuloAzione from "./modulo-azione";
import { eliminaOrdine, ottieniLinkFattura } from "../azioni/ordini";
import AvvisoEsito, { type ParametriEsito } from "./avviso-esito";
import { Badge, Pannello, Tessera } from "./elementi";
import { CellaPresenza, PannelloPresenza } from "./presenza-vista";
import type { PresenzaUtente } from "@/lib/console/presenza";
import { formattaData, formattaDataOra, formattaEuro, formattaIntero } from "./formati";
import FormAbbonamentoManuale from "./form-abbonamento-manuale";
import FormRisposta from "./form-risposta";
import PulsanteAzione from "./pulsante-azione";
import PulsanteApriLink from "./pulsante-apri-link";
import SospensionePannello from "./sospensione-pannello";
import type { SospensioniCliente } from "@/lib/console/sospensione";

// Vista pura della scheda di un cliente: anagrafica, ordini e abbonamenti con le
// accettazioni legali registrate (data e ora al secondo, versione e impronta del
// documento, IP), crediti, incassi, messaggi e le azioni sull'account.

type SchedaOk = Extract<SchedaCliente, { stato: "ok" }>;
// riassunto del registro degli accessi ai dati del cliente; null se il registro non è disponibile
type AccessiCliente = { quanti: number; generali: number; ultimo: string | null } | null;

const STATO_ORDINE: Record<string, { etichetta: string; tono: "ok" | "avviso" | "neutro" | "errore" }> = {
  pagato: { etichetta: "pagato", tono: "ok" },
  in_attesa: { etichetta: "in attesa", tono: "avviso" },
};

const ETICHETTA_METODO: Record<string, string> = { bonifico: "Bonifico", carta: "Carta" };
const ETICHETTA_TIPO_INCASSO: Record<string, string> = { primo: "Primo pagamento", rinnovo: "Rinnovo", conguaglio: "Conguaglio" };
const ETICHETTA_STATO_FATTURA: Record<string, string> = { da_fatturare: "da fatturare", fatturata: "fatturata", non_dovuta: "non dovuta" };

function nomePiano(slug: string): string {
  return PIANI[slug as PianoSlug]?.nome ?? slug;
}

function breve(sha: string): string {
  return sha.length > 10 ? `${sha.slice(0, 10)}…` : sha;
}

// Prova di accettazione di un ordine o di un abbonamento: la tabella delle
// accettazioni registrate, oppure l'avviso che non ce ne sono.
function ProvaAccettazioni({ stato, accettazioni, oggetto }: { stato: StatoProva; accettazioni: AccettazioneScheda[]; oggetto: "ordine" | "abbonamento" }) {
  if (stato === "non_prevista") {
    return (
      <p className="cn-prova non-prevista">
        <Badge>nessuna accettazione prevista</Badge> Abbonamento creato a mano: non è passato da un checkout, quindi non c&apos;è nulla che il cliente abbia accettato online.
      </p>
    );
  }
  if (stato === "mancante") {
    return (
      <p className="cn-prova mancante">
        <Badge tono="errore">non registrata</Badge>{" "}
        {oggetto === "ordine"
          ? "Nessuna accettazione contrattuale registrata per questo ordine: precede la registrazione delle prove oppure è stato creato a mano."
          : "Nessuna accettazione registrata per questo abbonamento: precede la registrazione delle prove (migrazione 0057) oppure il checkout non l'ha salvata."}
      </p>
    );
  }
  return (
    <div className="cn-scorri cn-prova registrata">
      <table className="cn-tab cn-tab-annidata">
        <thead>
          <tr>
            <th>Accettato</th>
            <th>Documento e versione</th>
            <th>Data e ora (Roma)</th>
            <th>IP</th>
            <th>Browser</th>
            <th>Impronta (SHA-256)</th>
          </tr>
        </thead>
        <tbody>
          {accettazioni.map((a, i) => (
            <tr key={`${a.tipo}-${a.quando}-${i}`}>
              <td>{etichettaAccettazione(a.tipo)}</td>
              <td title={a.documento ? `In vigore dal ${formattaData(a.documento.inVigoreDal)}` : undefined}>
                {a.documento ? `${etichettaDocumento(a.documento.tipo)} · v${a.documento.versione}` : <Badge tono="avviso">documento non trovato</Badge>}
              </td>
              <td className="mono">{formattaDataOra(a.quando)}</td>
              <td className="mono">{a.ip ?? "—"}</td>
              <td className="tronca" title={a.userAgent ?? undefined}>
                {a.userAgent ?? "—"}
              </td>
              <td className="mono" title={a.documento?.sha256}>
                {a.documento ? breve(a.documento.sha256) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BadgeProva({ stato }: { stato: StatoProva }) {
  if (stato === "registrata") return <Badge tono="ok">accettazioni registrate</Badge>;
  if (stato === "mancante") return <Badge tono="errore">non registrata</Badge>;
  return <Badge>non prevista</Badge>;
}

export default function SchedaClienteVista({
  scheda,
  idSessione,
  esito,
  accessi,
  prova,
  pilot,
  offertaPiattaforma,
  copertina,
  presenza,
  presenzaUfficioGare,
  omaggi,
  sospensioni,
}: {
  scheda: SchedaCliente;
  // id dell'admin che sta guardando: non può eliminare né anonimizzare sé stesso
  idSessione: string;
  esito: ParametriEsito;
  accessi: AccessiCliente;
  // account creato dalla console e gare gratuite (migrazione 0084)
  prova: ProvaCliente;
  // offerte pilot del cliente (migrazione 0086)
  pilot: PilotCliente;
  // offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148)
  offertaPiattaforma: OffertaPiattaformaCliente;
  // copertina della relazione tecnica: impostazioni del cliente e generazioni (migrazione 0106)
  copertina: CopertinaCliente;
  // presenza nell'area riservata (migrazione 0094): dell'utente, e dell'Ufficio Gare se questo cliente ne ha uno
  presenza: PresenzaUtente;
  presenzaUfficioGare: PresenzaUtente[] | null;
  // gare in più rispetto al piano, per un periodo (migrazione 0131)
  omaggi: OmaggiCliente;
  // sospensione dell'account (migrazione 0150)
  sospensioni: SospensioniCliente;
}) {
  const indietro = (
    <Link href="/utenti" className="cn-indietro">
      ← Utenti
    </Link>
  );

  if (scheda.stato === "non_trovato") {
    return (
      <>
        {indietro}
        <div className="cn-testata">
          <div>
            <h1>Utente non trovato</h1>
            <p>Non esiste un utente con questo identificativo: potrebbe essere stato eliminato.</p>
          </div>
        </div>
      </>
    );
  }
  if (scheda.stato === "errore") {
    return (
      <>
        {indietro}
        <p className="cn-esito errore" role="alert">
          {scheda.messaggio}
        </p>
      </>
    );
  }

  return <SchedaOkVista s={scheda} idSessione={idSessione} esito={esito} indietro={indietro} accessi={accessi} prova={prova} pilot={pilot} offertaPiattaforma={offertaPiattaforma} copertina={copertina} presenza={presenza} presenzaUfficioGare={presenzaUfficioGare} omaggi={omaggi} sospensioni={sospensioni} />;
}

function SchedaOkVista({ s, idSessione, esito, indietro, accessi, prova, pilot, offertaPiattaforma, copertina, presenza, presenzaUfficioGare, omaggi, sospensioni }: { s: SchedaOk; idSessione: string; esito: ParametriEsito; indietro: React.ReactNode; accessi: AccessiCliente; prova: ProvaCliente; pilot: PilotCliente; offertaPiattaforma: OffertaPiattaformaCliente; copertina: CopertinaCliente; presenza: PresenzaUtente; presenzaUfficioGare: PresenzaUtente[] | null; omaggi: OmaggiCliente; sospensioni: SospensioniCliente }) {
  const anonimizzato = eAnonimizzato(s.utente.email);
  const ultimoAbb = s.abbonamenti[0] ?? null;
  const ordiniPagati = s.ordini.filter((o) => o.stato === "pagato");
  const pagatoLordo = ordiniPagati.reduce((somma, o) => somma + o.importo, 0);
  const mancanti = s.ordini.filter((o) => o.provaAccettazione === "mancante").length + s.abbonamenti.filter((a) => a.provaAccettazione === "mancante").length;
  const registrate = s.ordini.filter((o) => o.provaAccettazione === "registrata").length + s.abbonamenti.filter((a) => a.provaAccettazione === "registrata").length;
  const ultimoMessaggio = s.messaggi.length > 0 ? s.messaggi[s.messaggi.length - 1] : null;
  const daRispondere = ultimoMessaggio?.mittente === "cliente";
  const sonoIo = s.utente.id === idSessione;
  // un Ufficio Gare non è un cliente a sé: niente abbonamento a mano né gare gratuite (si fanno sul titolare)
  const eMembro = s.legameUfficioGare?.ruolo === "ufficio_gare";
  const elencoPiani = PIANI_ORDINE.map((slug) => ({ slug, nome: PIANI[slug].nome }));

  return (
    <>
      {indietro}

      <div className="cn-testata">
        <div>
          <h1>{s.utente.email}</h1>
          <p>
            Registrato il {formattaData(s.utente.registratoIl)}
            {" · "}
            {s.accesso.ultimoAccesso ? `ultimo accesso ${formattaDataOra(s.accesso.ultimoAccesso)}` : "non ha mai effettuato l'accesso"}
            {" · "}
            <span className="cn-mono-id" title="Identificativo dell'utente">
              {s.utente.id}
            </span>
          </p>
        </div>
        <div className="cn-testata-badge">
          {s.utente.ruolo === "admin" && <Badge tono="accento">amministratore</Badge>}
          {anonimizzato && <Badge>anonimizzato</Badge>}
          {s.accesso.bannato && !anonimizzato && <Badge tono="errore">accesso bloccato</Badge>}
          {sospensioni.inCorso && <Badge tono="errore">account sospeso</Badge>}
          {!s.accesso.emailConfermataIl && !anonimizzato && <Badge tono="avviso">email non confermata</Badge>}
        </div>
      </div>

      <AvvisoEsito {...esito} />

      {s.legameUfficioGareNonLetto && (
        <p className="cn-esito avviso" role="status" style={{ marginBottom: 14 }}>
          Non sono riuscito a controllare se questo utente ha un Ufficio Gare o lo è: riprova tra qualche istante.
        </p>
      )}
      {/* Sospensione dell'account (migrazione 0150): per i clienti (per un Ufficio Gare rimanda al titolare). */}
      {s.utente.ruolo === "cliente" && !anonimizzato && (
        <div className="cn-sezione">
          <SospensionePannello
            userId={s.utente.id}
            sospensioni={sospensioni}
            titolareDelMembro={eMembro && s.legameUfficioGare?.ruolo === "ufficio_gare" ? { id: s.legameUfficioGare.titolare.id, etichetta: s.legameUfficioGare.titolare.azienda ?? s.legameUfficioGare.titolare.email } : null}
          />
        </div>
      )}
      {/* Presenza nell'area riservata (migrazione 0094): per ogni utente che non sia un amministratore. */}
      {s.utente.ruolo !== "admin" && (
        <div className="cn-sezione">
          <PannelloPresenza presenza={presenza} />
        </div>
      )}
      {s.legameUfficioGare && (
        <div className="cn-sezione">
          <Pannello titolo="Ufficio Gare">
            <div className="cn-pannello-corpo">
              {s.legameUfficioGare.ruolo === "ufficio_gare" ? (
                <dl className="cn-dl">
                  <div>
                    <dt>Ruolo</dt>
                    <dd>
                      Ufficio Gare dell&apos;azienda <Link href={`/utenti/${s.legameUfficioGare.titolare.id}`}>{s.legameUfficioGare.titolare.azienda ?? s.legameUfficioGare.titolare.email}</Link>
                    </dd>
                  </div>
                  <div>
                    <dt>Titolare</dt>
                    <dd>{s.legameUfficioGare.titolare.email}</dd>
                  </div>
                  <div>
                    <dt>Stato</dt>
                    <dd>{s.legameUfficioGare.attivo ? <Badge tono="ok">attivo</Badge> : <Badge tono="errore">sospeso dal titolare</Badge>}</dd>
                  </div>
                  <div>
                    <dt>Creato il</dt>
                    <dd>{formattaDataOra(s.legameUfficioGare.creatoIl)}</dd>
                  </div>
                </dl>
              ) : (
                s.legameUfficioGare.uffici.map((ufficio, i) => {
                  const presenzaUfficio = presenzaUfficioGare?.[i];
                  return (
                    <dl className="cn-dl" key={ufficio.id} style={i > 0 ? { marginTop: 14 } : undefined}>
                      <div>
                        <dt>Ufficio Gare{s.legameUfficioGare?.ruolo === "titolare" && s.legameUfficioGare.uffici.length > 1 ? ` ${i + 1}` : ""}</dt>
                        <dd>
                          <Link href={`/utenti/${ufficio.id}`}>{ufficio.email}</Link>
                        </dd>
                      </div>
                      <div>
                        <dt>Stato</dt>
                        <dd>{!ufficio.attivo ? <Badge tono="errore">sospeso</Badge> : ufficio.ultimoAccesso ? <Badge tono="ok">attivo</Badge> : <Badge tono="avviso">in attesa del primo accesso</Badge>}</dd>
                      </div>
                      <div>
                        <dt>Creato il</dt>
                        <dd>{formattaDataOra(ufficio.creatoIl)}</dd>
                      </div>
                      <div>
                        <dt>Ultimo accesso</dt>
                        <dd>{ufficio.ultimoAccesso ? formattaDataOra(ufficio.ultimoAccesso) : "mai"}</dd>
                      </div>
                      <div>
                        <dt>Presenza</dt>
                        <dd>{presenzaUfficio?.disponibile ? <CellaPresenza p={presenzaUfficio.presenza} /> : "non ancora attiva"}</dd>
                      </div>
                    </dl>
                  );
                })
              )}
              <p className="cn-nota-inline" style={{ marginTop: 10 }}>
                {s.legameUfficioGare.ruolo === "ufficio_gare"
                  ? "Lavora sulle gare del titolare: consuma le sue gare e i suoi crediti. Non ha abbonamento, crediti né fatture propri: le operazioni commerciali si fanno sul titolare."
                  : "Gli Uffici Gare (fino a 3) lavorano sulle gare di questo cliente, consumano le sue gare e i suoi crediti, e vengono eliminati insieme a lui."}
              </p>
            </div>
          </Pannello>
        </div>
      )}

      <div className="cn-tessere">
        <Tessera
          etichetta="Ordini"
          valore={formattaIntero(s.ordini.length)}
          dettaglio={s.ordini.length === 0 ? "Nessun ordine" : `${ordiniPagati.length} ${ordiniPagati.length === 1 ? "pagato" : "pagati"}, ${formattaEuro(pagatoLordo)} IVA inclusa`}
        />
        <Tessera
          etichetta="Abbonamento AI"
          valore={ultimoAbb ? `${nomePiano(ultimoAbb.piano)}${ultimoAbb.pianoLavoro ? " + piano di lavoro" : ""}` : "—"}
          dettaglio={
            ultimoAbb
              ? `${ultimoAbb.stato === "sola_lettura" ? "sola lettura" : ultimoAbb.stato}${ultimoAbb.finePeriodo ? ` · fino al ${formattaData(ultimoAbb.finePeriodo)}` : ""}`
              : "Nessun abbonamento"
          }
          tono={ultimoAbb?.stato === "sola_lettura" ? "avviso" : "neutro"}
        />
        <Tessera etichetta="Crediti" valore={formattaIntero(s.saldoCrediti)} unita="gare" dettaglio={`${s.acquistiCrediti.length} acquisti`} />
        <Tessera
          etichetta="Accettazioni legali"
          valore={mancanti > 0 ? `${mancanti} mancano` : registrate > 0 ? "Registrate" : "—"}
          tono={mancanti > 0 ? "errore" : registrate > 0 ? "ok" : "neutro"}
          dettaglio={
            registrate > 0 || mancanti > 0
              ? `${registrate} con prova su ${registrate + mancanti}`
              : s.abbonamenti.length > 0
                ? "Abbonamento a mano: nessuna prevista"
                : "Nessun ordine né abbonamento"
          }
        />
        <Tessera etichetta="Messaggi" valore={formattaIntero(s.messaggi.length)} tono={daRispondere ? "avviso" : "neutro"} dettaglio={daRispondere ? "L'ultimo è del cliente: da rispondere" : s.messaggi.length > 0 ? "Risposto" : "Nessuna conversazione"} />
      </div>

      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo="Dati di fatturazione">
          {s.azienda ? (
            <dl className="cn-dl">
              <div>
                <dt>Tipo</dt>
                <dd>{s.azienda.buyer_type === "consumatore" ? "Consumatore" : s.azienda.buyer_type === "azienda" ? "Azienda / professionista" : "—"}</dd>
              </div>
              <div>
                <dt>Ragione sociale</dt>
                <dd>{s.azienda.ragione_sociale ?? "—"}</dd>
              </div>
              <div>
                <dt>Partita IVA</dt>
                <dd className="mono">{s.azienda.partita_iva ?? "—"}</dd>
              </div>
              <div>
                <dt>Codice fiscale</dt>
                <dd className="mono">{s.azienda.codice_fiscale ?? "—"}</dd>
              </div>
              <div>
                <dt>Indirizzo</dt>
                <dd>{s.azienda.indirizzo ?? "—"}</dd>
              </div>
              <div>
                <dt>Codice SDI</dt>
                <dd className="mono">{s.azienda.codice_sdi ?? "—"}</dd>
              </div>
              <div>
                <dt>PEC</dt>
                <dd>{s.azienda.pec ?? "—"}</dd>
              </div>
            </dl>
          ) : (
            <p className="cn-vuoto">{anonimizzato ? "Dati di fatturazione rimossi con l'anonimizzazione." : "Nessun dato di fatturazione inserito."}</p>
          )}
          <p className="cn-nota">Sola lettura: li modifica il cliente dalla sua area riservata.</p>
        </Pannello>

        <Pannello
          titolo="Costo e crediti"
          azioni={
            <Link href={`/costi/${s.utente.id}`} className="cn-btn piccolo">
              Costi del cliente →
            </Link>
          }
        >
          <dl className="cn-dl">
            <div>
              <dt>Saldo crediti</dt>
              <dd className="mono">{formattaIntero(s.saldoCrediti)}</dd>
            </div>
            <div>
              <dt>Crediti acquistati</dt>
              <dd className="mono">{formattaIntero(s.acquistiCrediti.reduce((somma, c) => somma + c.crediti, 0))}</dd>
            </div>
            <div>
              <dt>Pagato per i crediti</dt>
              <dd className="mono">{formattaEuro(s.acquistiCrediti.filter((c) => !c.prova).reduce((somma, c) => somma + c.lordo, 0))}</dd>
            </div>
            <div>
              <dt>Incassi abbonamento</dt>
              <dd className="mono">{s.incassiDisponibili ? formattaEuro(s.incassi.filter((i) => !i.prova).reduce((somma, i) => somma + i.lordo, 0)) : "—"}</dd>
            </div>
          </dl>
          <p className="cn-nota">Importi reali, IVA inclusa; le righe di prova sono escluse. Costo dei modelli e margine sono nella pagina dei costi del cliente.</p>
        </Pannello>
      </div>

      {/* ───── Abbonamenti OMNIA AI ───── */}
      <div className="cn-sezione">
        <Pannello titolo={`Abbonamenti OMNIA AI (${s.abbonamenti.length})`}>
          {s.abbonamenti.length === 0 ? (
            <p className="cn-vuoto">Nessun abbonamento.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Piano</th>
                    <th>Stato</th>
                    <th>Creato il</th>
                    <th>Periodo fino al</th>
                    <th>Origine</th>
                    <th>Accettazioni</th>
                  </tr>
                </thead>
                <tbody>
                  {s.abbonamenti.map((a) => (
                    <Fragment key={a.id}>
                      <tr>
                        <td>
                          <Badge tono="accento">{nomePiano(a.piano)}</Badge>
                        </td>
                        <td className="nowrap">
                          <Badge tono={a.stato === "attivo" ? "ok" : a.stato === "sola_lettura" ? "avviso" : "errore"}>{a.stato === "sola_lettura" ? "sola lettura" : a.stato}</Badge>
                          {a.inDisdetta && (
                            <>
                              {" "}
                              <Badge tono="avviso">in disdetta</Badge>
                            </>
                          )}
                        </td>
                        <td className="mono">{formattaData(a.creatoIl)}</td>
                        <td className="mono">{a.finePeriodo ? formattaData(a.finePeriodo) : "—"}</td>
                        <td className="nowrap">
                          {a.manuale ? <Badge>a mano</Badge> : <Badge tono="accento">Stripe</Badge>}
                          {a.prova && (
                            <>
                              {" "}
                              <Badge tono="avviso">prova</Badge>
                            </>
                          )}
                        </td>
                        <td>
                          <BadgeProva stato={a.provaAccettazione} />
                        </td>
                      </tr>
                      <tr className="cn-riga-prova">
                        <td colSpan={6}>
                          <ProvaAccettazioni stato={a.provaAccettazione} accettazioni={a.accettazioni} oggetto="abbonamento" />
                        </td>
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      </div>

      <div className="cn-sezione">
        <Pannello titolo="Abbonamento a mano">
          {eMembro ? (
            <p className="cn-nota" style={{ padding: 14 }}>
              {MESSAGGIO_E_UN_UFFICIO_GARE}
            </p>
          ) : s.abbonamentoGestitoDaStripe ? (
            <p className="cn-nota" style={{ padding: 14 }}>
              L&apos;abbonamento di questo cliente è gestito da Stripe (paga con carta): stato e scadenza si cambiano da Stripe, non da qui, altrimenti il database divergerebbe da ciò che Stripe addebita davvero.
            </p>
          ) : anonimizzato ? (
            <p className="cn-nota" style={{ padding: 14 }}>
              Account anonimizzato: non si assegnano abbonamenti.
            </p>
          ) : (
            <div className="cn-pannello-corpo">
              <FormAbbonamentoManuale
                userId={s.utente.id}
                piani={elencoPiani}
                attuale={ultimoAbb ? { piano: ultimoAbb.piano, stato: ultimoAbb.statoDb, scadenza: ultimoAbb.finePeriodo ? ultimoAbb.finePeriodo.slice(0, 10) : null } : null}
                azione={impostaAbbonamentoManuale}
              />
              <p className="cn-nota-inline" style={{ marginTop: 10 }}>
                Per accordi commerciali o prove concesse: non passa da Stripe, non genera incassi né accettazioni. L&apos;accesso vale fino alla fine del giorno indicato; senza data non scade.
              </p>
            </div>
          )}
        </Pannello>
      </div>

      {/* ───── Gare in omaggio (migrazione 0131) ───── */}
      <div className="cn-sezione">
        <Pannello titolo="Gare in omaggio">
          <div className="cn-pannello-corpo">
            {eMembro ? (
              <p className="cn-nota-inline">{MESSAGGIO_E_UN_UFFICIO_GARE}</p>
            ) : !omaggi.disponibile ? (
              <p className="cn-nota-inline">Le gare in omaggio non sono disponibili (migrazione 0131 non ancora eseguita).</p>
            ) : (
              <>
                <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                  Gare in più rispetto al piano, per un periodo: nei giorni indicati (compresi) le gare incluse del mese diventano quelle del piano più quelle regalate. Finito il periodo si torna da sole alle gare del piano; le gare già avviate restano del cliente. Valgono solo con un abbonamento attivo.
                </p>
                {omaggi.errore && (
                  <p className="cn-esito errore" role="alert">
                    Lettura degli omaggi non riuscita: ricarica la pagina.
                  </p>
                )}
                {(() => {
                  const attivo = s.abbonamenti.find((a) => a.stato === "attivo");
                  const slugAttivo = attivo ? normalizzaPianoSlug(attivo.piano) : null;
                  const gareDelPiano = slugAttivo ? PIANI[slugAttivo].gareIncluse : undefined;
                  return attivo ? (
                    <p className="cn-nota-inline">
                      Piano attuale: <strong>{nomePiano(attivo.piano)}</strong>
                      {gareDelPiano !== undefined && <> ({gareDelPiano} gare al mese)</>}
                      {omaggi.gareInCorso > 0 && (
                        <>
                          {" "}
                          — oggi in omaggio: <strong>{testoGareOmaggio(omaggi.gareInCorso)}</strong>
                        </>
                      )}
                      .
                    </p>
                  ) : (
                    <p className="cn-nota-inline">
                      <Badge tono="avviso">nessun abbonamento attivo</Badge> L&apos;omaggio si può registrare, ma conta solo nei giorni in cui il cliente ha un abbonamento attivo.
                    </p>
                  );
                })()}
                {anonimizzato ? (
                  <p className="cn-nota-inline">Account anonimizzato: non si regalano gare.</p>
                ) : s.utente.ruolo !== "cliente" ? (
                  <p className="cn-nota-inline">Le gare in omaggio sono solo per i clienti.</p>
                ) : (
                  <ModuloAzione azione={regalaGareOmaggio} campi={{ userId: s.utente.id }} etichetta="Regala" etichettaInCorso="Registro…" messaggioOk="Omaggio registrato." variante="primario" svuota classe="cn-modulo-linea">
                    <div>
                      <label className="cn-etichetta" htmlFor="omaggio-gare">
                        Gare in più
                      </label>
                      <input className="cn-input" id="omaggio-gare" name="gare" type="number" min={1} max={GARE_OMAGGIO_MAX} step={1} required defaultValue={1} style={{ maxWidth: 110 }} />
                    </div>
                    <div>
                      <label className="cn-etichetta" htmlFor="omaggio-dal">
                        Dal
                      </label>
                      <input className="cn-input" id="omaggio-dal" name="dal" type="date" min={omaggi.oggi} required defaultValue={omaggi.oggi} />
                    </div>
                    <div>
                      <label className="cn-etichetta" htmlFor="omaggio-al">
                        Al (compreso)
                      </label>
                      <input className="cn-input" id="omaggio-al" name="al" type="date" min={omaggi.oggi} required />
                    </div>
                    <div>
                      <label className="cn-etichetta" htmlFor="omaggio-motivo">
                        Motivo (facoltativo)
                      </label>
                      <input className="cn-input" id="omaggio-motivo" name="motivo" maxLength={LIMITE_MOTIVO_OMAGGIO} placeholder="es. gara urgente del cliente" />
                    </div>
                  </ModuloAzione>
                )}
                {omaggi.omaggi.length > 0 && (
                  <div className="cn-scorri" style={{ marginTop: 12 }}>
                    <table className="cn-tab">
                      <thead>
                        <tr>
                          <th className="num">Gare</th>
                          <th>Periodo</th>
                          <th>Stato</th>
                          <th>Motivo</th>
                          <th>Registrato da</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {omaggi.omaggi.map((o) => (
                          <tr key={o.id}>
                            <td className="num">+{o.gare}</td>
                            <td className="mono nowrap">
                              {formattaData(o.dal)} → {formattaData(o.al)}
                            </td>
                            <td className="nowrap">
                              <Badge tono={o.stato === "in_corso" ? "ok" : o.stato === "programmato" ? "accento" : o.stato === "revocato" ? "errore" : undefined}>{ETICHETTA_STATO_OMAGGIO[o.stato]}</Badge>
                              {o.revocatoIl && (
                                <div className="cn-nota-inline" style={{ marginTop: 4 }}>
                                  il {formattaDataOra(o.revocatoIl)} da {o.revocatoDa ?? "—"}
                                </div>
                              )}
                            </td>
                            <td>{o.motivo ?? "—"}</td>
                            <td>
                              {o.creatoDa}
                              <div className="cn-nota-inline" style={{ marginTop: 4 }}>
                                {formattaDataOra(o.creatoIl)}
                              </div>
                            </td>
                            <td>
                              {(o.stato === "in_corso" || o.stato === "programmato") && (
                                <PulsanteAzione
                                  azione={revocaGareOmaggio}
                                  campi={{ id: o.id }}
                                  conferma={`Revocare l'omaggio di ${testoGareOmaggio(o.gare)} (${formattaData(o.dal)} → ${formattaData(o.al)})? Da subito non vale più; le gare già avviate restano del cliente.`}
                                  etichetta="Revoca"
                                  etichettaInCorso="Revoco…"
                                  variante="pericolo"
                                />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </Pannello>
      </div>

      {/* ───── Ordini ───── */}
      <div className="cn-sezione">
        <Pannello titolo={`Ordini (${s.ordini.length})`}>
          {s.ordini.length === 0 ? (
            <p className="cn-vuoto">Nessun ordine.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Ordine</th>
                    <th>Prodotto</th>
                    <th>Stato</th>
                    <th className="num">Importo IVA incl.</th>
                    <th>Data</th>
                    <th>Fattura</th>
                    <th>Accettazioni</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {s.ordini.map((o) => {
                    const stato = STATO_ORDINE[o.stato] ?? { etichetta: o.stato, tono: "neutro" as const };
                    return (
                      <Fragment key={o.id}>
                        <tr className={o.provaAccettazione === "mancante" ? "cn-riga-errore" : undefined}>
                          <td className="mono" title={o.id}>
                            {o.id.slice(0, 8)}
                          </td>
                          <td>{o.prodotto ?? "—"}</td>
                          <td className="cn-cella-doppia">
                            <Badge tono={stato.tono}>{stato.etichetta}</Badge>
                            <small>{o.metodo ? (ETICHETTA_METODO[o.metodo] ?? o.metodo) : "metodo non indicato"}</small>
                          </td>
                          <td className="num">{formattaEuro(o.importo)}</td>
                          <td className="mono" title={o.pagatoIl ? `Pagato il ${formattaDataOra(o.pagatoIl)}` : undefined}>
                            {formattaData(o.creatoIl)}
                          </td>
                          <td>{o.fatturaCaricata ? <PulsanteApriLink azione={ottieniLinkFattura} campi={{ orderId: o.id }} /> : "—"}</td>
                          <td>
                            <BadgeProva stato={o.provaAccettazione} />
                          </td>
                          <td>
                            <PulsanteAzione
                              azione={eliminaOrdine}
                              campi={{ orderId: o.id, ritorno: `/utenti/${s.utente.id}` }}
                              conferma="Eliminare definitivamente questo ordine? L'operazione non è reversibile."
                              etichetta="Elimina"
                              etichettaInCorso="Elimino…"
                              variante="pericolo"
                            />
                          </td>
                        </tr>
                        <tr className="cn-riga-prova">
                          <td colSpan={8}>
                            <ProvaAccettazioni stato={o.provaAccettazione} accettazioni={o.accettazioni} oggetto="ordine" />
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="cn-nota">
            Un ordine con accettazioni contrattuali registrate non si può eliminare: la prova non deve sparire con l&apos;ordine. Gli acquisti di crediti non hanno un legame con le accettazioni.
          </p>
        </Pannello>
      </div>

      {/* ───── Incassi e crediti ───── */}
      <div className="cn-colonne cn-colonne-pari">
        <Pannello titolo={`Incassi abbonamento (${s.incassi.length})`}>
          {!s.incassiDisponibili ? (
            <p className="cn-vuoto">Registro degli incassi non ancora disponibile (migrazione 0078).</p>
          ) : s.incassi.length === 0 ? (
            <p className="cn-vuoto">Nessun incasso registrato.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Tipo</th>
                    <th className="num">Importo lordo</th>
                    <th>Fattura</th>
                  </tr>
                </thead>
                <tbody>
                  {s.incassi.map((i) => (
                    <tr key={i.id}>
                      <td className="mono">{formattaData(i.data)}</td>
                      <td>
                        {ETICHETTA_TIPO_INCASSO[i.tipo] ?? i.tipo}
                        {i.prova && (
                          <>
                            {" "}
                            <Badge tono="avviso">prova</Badge>
                          </>
                        )}
                      </td>
                      <td className="num">{formattaEuro(i.lordo)}</td>
                      <td>{i.statoFattura ? `${ETICHETTA_STATO_FATTURA[i.statoFattura] ?? i.statoFattura}${i.numeroFattura ? ` · ${i.numeroFattura}` : ""}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>

        <Pannello titolo={`Revisioni umane (${s.revisioni.length})`}>
          {s.revisioni.length === 0 ? (
            <p className="cn-vuoto">Nessuna revisione umana richiesta.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Gara</th>
                    <th className="num">Pagine</th>
                    <th className="num">Importo lordo</th>
                    <th>Fattura</th>
                  </tr>
                </thead>
                <tbody>
                  {s.revisioni.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{formattaData(r.data)}</td>
                      <td>
                        {r.garaTitolo}
                        {r.maggiorazione > 0 && (
                          <>
                            {" "}
                            <Badge tono="avviso">urgenza +{r.maggiorazione}%</Badge>
                          </>
                        )}
                        {r.prova && (
                          <>
                            {" "}
                            <Badge tono="avviso">prova</Badge>
                          </>
                        )}
                      </td>
                      <td className="num">{formattaIntero(r.pagine)}</td>
                      <td className="num">{formattaEuro(r.lordo)}</td>
                      <td>{r.statoFattura === "fatturata" ? `fatturata${r.numeroFattura ? ` ${r.numeroFattura}` : ""}` : r.statoFattura === "non_dovuta" ? "non dovuta" : "da fatturare"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>

        <Pannello titolo={`Piani di lavoro acquistati (${s.pianiLavoro.length})`}>
          {s.pianiLavoro.length === 0 ? (
            <p className="cn-vuoto">Nessun piano di lavoro acquistato.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Gara</th>
                    <th className="num">Importo lordo</th>
                    <th>Fattura</th>
                  </tr>
                </thead>
                <tbody>
                  {s.pianiLavoro.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{formattaData(p.data)}</td>
                      <td>
                        {p.garaTitolo}
                        {p.prova && (
                          <>
                            {" "}
                            <Badge tono="avviso">prova</Badge>
                          </>
                        )}
                      </td>
                      <td className="num">{formattaEuro(p.lordo)}</td>
                      <td>{p.statoFattura === "fatturata" ? `fatturata${p.numeroFattura ? ` ${p.numeroFattura}` : ""}` : p.statoFattura === "non_dovuta" ? "non dovuta" : "da fatturare"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>

        <Pannello titolo={`Copertine della relazione acquistate (${s.copertineAcquistate.length})`}>
          {s.copertineAcquistate.length === 0 ? (
            <p className="cn-vuoto">Nessuna copertina della relazione acquistata.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Gara</th>
                    <th className="num">Importo lordo</th>
                    <th>Fattura</th>
                  </tr>
                </thead>
                <tbody>
                  {s.copertineAcquistate.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{formattaData(c.data)}</td>
                      <td>
                        {c.garaTitolo}
                        {c.prova && (
                          <>
                            {" "}
                            <Badge tono="avviso">prova</Badge>
                          </>
                        )}
                      </td>
                      <td className="num">{formattaEuro(c.lordo)}</td>
                      <td>{c.statoFattura === "fatturata" ? `fatturata${c.numeroFattura ? ` ${c.numeroFattura}` : ""}` : c.statoFattura === "non_dovuta" ? "non dovuta" : "da fatturare"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>

        <Pannello titolo={`Acquisti di crediti (${s.acquistiCrediti.length})`}>
          {s.acquistiCrediti.length === 0 ? (
            <p className="cn-vuoto">Nessun acquisto di crediti.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Pacchetto</th>
                    <th className="num">Crediti</th>
                    <th className="num">Importo lordo</th>
                  </tr>
                </thead>
                <tbody>
                  {s.acquistiCrediti.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{formattaData(c.data)}</td>
                      <td>
                        {c.pacchetto}
                        {c.prova && (
                          <>
                            {" "}
                            <Badge tono="avviso">prova</Badge>
                          </>
                        )}
                      </td>
                      <td className="num">{formattaIntero(c.crediti)}</td>
                      <td className="num">{formattaEuro(c.lordo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      </div>

      {/* ───── Pacchetti prepagati di servizi aggiuntivi (migrazione 0104) ───── */}
      <div className="cn-sezione">
        <Pannello titolo={`Pacchetti di servizi (${s.pacchetti.acquisti.length} acquistati)`}>
          <div className="cn-pannello-corpo">
            {eMembro ? (
              <p className="cn-nota-inline">{MESSAGGIO_E_UN_UFFICIO_GARE}</p>
            ) : !s.pacchetti.disponibile ? (
              <p className="cn-nota-inline">I pacchetti non sono disponibili: manca la migrazione 0104 oppure la lettura non è riuscita.</p>
            ) : (
              <>
                <dl className="cn-dl">
                  {SERVIZI_PACCHETTO.filter((servizio) => SERVIZI[servizio].disponibile).map((servizio) => (
                    <div key={servizio}>
                      <dt>Unità residue: {SERVIZI[servizio].nome.toLowerCase()}</dt>
                      <dd className="mono">{formattaIntero(s.pacchetti.saldi.find((r) => r.servizio === servizio)?.saldo ?? 0)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="cn-nota" style={{ marginTop: 8 }}>
                  Le unità non scadono: si esauriscono man mano che il cliente le usa (una per gara). Se l&apos;abbonamento cessa le unità che restano si perdono, come i crediti: anche quelle che regali da qui.
                </p>

                <h3 className="cn-sottotitolo" style={{ marginTop: 16 }}>
                  Acquisti pagati
                </h3>
                {s.pacchetti.acquisti.length === 0 ? (
                  <p className="cn-vuoto">Nessun pacchetto acquistato.</p>
                ) : (
                  <div className="cn-scorri">
                    <table className="cn-tab">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Pacchetto</th>
                          <th className="num">Importo lordo</th>
                          <th>Fattura</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.pacchetti.acquisti.map((p) => (
                          <tr key={p.id}>
                            <td className="mono">{formattaData(p.data)}</td>
                            <td>
                              {SERVIZI_PACCHETTO.includes(p.servizio as never) ? `${SERVIZI[p.servizio as keyof typeof SERVIZI].nome}: ${testoUnita(p.quantita, p.servizio as keyof typeof SERVIZI)}` : `${p.servizio}: ${p.quantita}`}
                              {p.prova && (
                                <>
                                  {" "}
                                  <Badge tono="avviso">prova</Badge>
                                </>
                              )}
                            </td>
                            <td className="num">{formattaEuro(p.lordo)}</td>
                            <td>{p.statoFattura === "fatturata" ? `fatturata${p.numeroFattura ? ` ${p.numeroFattura}` : ""}` : p.statoFattura === "non_dovuta" ? "non dovuta" : "da fatturare"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h3 className="cn-sottotitolo" style={{ marginTop: 16 }}>
                  Ultimi movimenti
                </h3>
                {s.pacchetti.movimenti.length === 0 ? (
                  <p className="cn-vuoto">Nessun movimento.</p>
                ) : (
                  <div className="cn-scorri">
                    <table className="cn-tab">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Movimento</th>
                          <th className="num">Unità</th>
                          <th className="num">Saldo dopo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.pacchetti.movimenti.map((m) => (
                          <tr key={m.id}>
                            <td className="mono">{formattaDataOra(m.data)}</td>
                            <td className="cn-cella-doppia">
                              {ETICHETTA_MOVIMENTO[m.tipo as MovimentoTipo] ?? m.tipo}
                              {m.garaTitolo ? ` — ${m.garaTitolo}` : ""}
                              {(m.motivo || m.eseguitoDa) && (
                                <small>
                                  {m.motivo ?? ""}
                                  {m.eseguitoDa ? ` (${m.eseguitoDa})` : ""}
                                </small>
                              )}
                            </td>
                            <td className="num">
                              {m.delta > 0 ? "+" : ""}
                              {m.delta}
                            </td>
                            <td className="num">{m.saldoDopo}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <h3 className="cn-sottotitolo" style={{ marginTop: 16 }}>
                  Rettifica il saldo
                </h3>
                <p className="cn-nota-inline" style={{ marginBottom: 10 }}>
                  Aggiungi (numero positivo: un regalo, un rimborso in unità) o togli (numero negativo: una correzione) unità di un servizio: piani di lavoro o gare con copertina. Il motivo è obbligatorio e resta nel registro dei movimenti con la tua email; il saldo non può scendere sotto zero.
                </p>
                <ModuloAzione azione={rettificaPacchettiCliente} campi={{ userId: s.utente.id }} etichetta="Applica la rettifica" etichettaInCorso="Applico…" messaggioOk="Rettifica registrata." variante="primario" svuota classe="cn-modulo-linea">
                  <div>
                    <label className="cn-etichetta" htmlFor="servizio-pacchetti">
                      Servizio
                    </label>
                    <select className="cn-input" id="servizio-pacchetti" name="servizio" defaultValue="piano_lavoro">
                      {SERVIZI_PACCHETTO.filter((servizio) => SERVIZI[servizio].disponibile).map((servizio) => (
                        <option key={servizio} value={servizio}>
                          {SERVIZI[servizio].nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="delta-pacchetti">
                      Unità (+ aggiunge, − toglie)
                    </label>
                    <input className="cn-input" id="delta-pacchetti" name="delta" inputMode="numeric" required placeholder="es. 2 oppure -1" style={{ maxWidth: 150 }} autoComplete="off" />
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="motivo-pacchetti">
                      Motivo (obbligatorio)
                    </label>
                    <input className="cn-input" id="motivo-pacchetti" name="motivo" required minLength={2} maxLength={300} placeholder="es. regalo per un disservizio" />
                  </div>
                </ModuloAzione>

                <h3 className="cn-sottotitolo" style={{ marginTop: 16 }}>
                  Offerte dedicate a questo cliente
                </h3>
                {!s.pacchetti.offerte.disponibile ? (
                  <p className="cn-nota-inline">Le offerte dedicate sono disponibili dopo la migrazione 0105.</p>
                ) : (
                  <>
                    {s.pacchetti.offerte.elenco.length === 0 ? (
                      <p className="cn-vuoto">Nessuna offerta dedicata.</p>
                    ) : (
                      <div className="cn-scorri">
                        <table className="cn-tab">
                          <thead>
                            <tr>
                              <th>Pacchetto</th>
                              <th className="num">Prezzo</th>
                              <th>Valida fino al</th>
                              <th>Stato</th>
                              <th>Azione</th>
                            </tr>
                          </thead>
                          <tbody>
                            {s.pacchetti.offerte.elenco.map((o) => (
                              <tr key={o.id}>
                                <td className="cn-cella-doppia">
                                  {SERVIZI[o.servizio].nome}: {testoUnita(o.quantita, o.servizio)}
                                  <small>
                                    creata il {formattaDataOra(o.creataIl)} da {o.creataDa}
                                  </small>
                                  {o.nota && <small>Nota: {o.nota}</small>}
                                </td>
                                <td className="num">{formattaEuroPacchetto(o.prezzoCentesimi)}</td>
                                <td>{o.scadeIl ? formattaData(o.scadeIl) : "senza scadenza"}</td>
                                <td>
                                  <Badge tono={o.stato === "attiva" || o.stato === "acquistata" ? "ok" : "neutro"}>{ETICHETTA_STATO_OFFERTA[o.stato]}</Badge>
                                </td>
                                <td>
                                  {revocabile(o.stato) && (
                                    <ModuloAzione azione={revocaOffertaDedicataCliente} campi={{ id: o.id }} etichetta="Revoca" etichettaInCorso="Revoco…" messaggioOk="Revocata.">
                                      <></>
                                    </ModuloAzione>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <p className="cn-nota-inline" style={{ margin: "10px 0" }}>
                      Crea un pacchetto privato a prezzo e numero decisi da te: lo vede solo questo cliente (e il suo Ufficio Gare), si compra una volta sola ed è visibile solo con la vendita accesa. Prezzo totale IVA inclusa.
                    </p>
                    <ModuloAzione azione={creaOffertaDedicataCliente} campi={{ email: s.utente.email }} etichetta="Crea l'offerta dedicata" etichettaInCorso="Creo…" messaggioOk="Offerta creata: il cliente la vede nella sua area." variante="primario" svuota classe="cn-modulo-linea">
                      <div>
                        <label className="cn-etichetta" htmlFor="servizio-offerta">
                          Servizio
                        </label>
                        <select className="cn-input" id="servizio-offerta" name="servizio" defaultValue="piano_lavoro">
                          {SERVIZI_PACCHETTO.filter((servizio) => SERVIZI[servizio].disponibile).map((servizio) => (
                            <option key={servizio} value={servizio}>
                              {SERVIZI[servizio].nome}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="cn-etichetta" htmlFor="quantita-offerta">
                          Quante unità (piani di lavoro o gare con copertina)
                        </label>
                        <input className="cn-input" id="quantita-offerta" name="quantita" inputMode="numeric" required placeholder={`da ${LIMITI_OFFERTA.quantitaMinima} a ${LIMITI_OFFERTA.quantitaMassima}`} style={{ maxWidth: 150 }} autoComplete="off" />
                      </div>
                      <div>
                        <label className="cn-etichetta" htmlFor="prezzo-offerta">
                          Prezzo totale in euro (IVA inclusa)
                        </label>
                        <input className="cn-input" id="prezzo-offerta" name="prezzo" inputMode="decimal" required placeholder="es. 450" style={{ maxWidth: 150 }} autoComplete="off" />
                      </div>
                      <div>
                        <label className="cn-etichetta" htmlFor="scadenza-offerta">
                          Valida fino al (facoltativo)
                        </label>
                        <input className="cn-input" id="scadenza-offerta" name="scadeIl" type="date" />
                      </div>
                      <div>
                        <label className="cn-etichetta" htmlFor="nota-offerta">
                          Nota interna (facoltativa)
                        </label>
                        <input className="cn-input" id="nota-offerta" name="nota" maxLength={LIMITI_OFFERTA.notaMassima} placeholder="il cliente non la vede" />
                      </div>
                    </ModuloAzione>
                  </>
                )}
              </>
            )}
          </div>
        </Pannello>
      </div>

      {/* ───── Prova gratuita e account creato dalla console ───── */}
      <div className="cn-sezione">
        <Pannello titolo="Prova gratuita">
          <div className="cn-pannello-corpo">
            {eMembro ? (
              <p className="cn-nota-inline">{MESSAGGIO_E_UN_UFFICIO_GARE}</p>
            ) : !prova.disponibile ? (
              <p className="cn-nota-inline">Le gare gratuite non sono disponibili (migrazione 0084 non ancora eseguita).</p>
            ) : (
              <>
                {prova.creatoDaConsole && (
                  <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                    Account creato dalla console il {formattaData(prova.creatoDaConsole.creatoIl)} da {prova.creatoDaConsole.creatoDa}.
                  </p>
                )}
                {prova.gare ? (
                  <p className="cn-nota-inline" style={{ marginTop: prova.creatoDaConsole ? 6 : 0 }}>
                    Gare gratuite: <strong>{prova.gare.assegnate}</strong> assegnate, <strong>{prova.gare.usate}</strong> usate, <strong>{prova.gare.rimanenti}</strong> rimaste.
                  </p>
                ) : (
                  <p className="cn-nota-inline" style={{ marginTop: prova.creatoDaConsole ? 6 : 0 }}>
                    Nessuna gara gratuita assegnata.
                  </p>
                )}
                {prova.haAvutoAbbonamento ? (
                  <p className="cn-nota-inline">Ha avuto un abbonamento: le gare gratuite servono solo alla prova, prima del primo abbonamento, e non si modificano più.</p>
                ) : s.utente.ruolo === "admin" ? (
                  <p className="cn-nota-inline">È un amministratore: non ha gare gratuite.</p>
                ) : (
                  <ModuloAzione azione={modificaGareGratuite} campi={{ userId: s.utente.id }} etichetta="Applica" etichettaInCorso="Applico…" messaggioOk="Gare gratuite aggiornate." variante="primario" svuota classe="cn-modulo-linea">
                    <div>
                      <label className="cn-etichetta" htmlFor="delta">
                        Gare (+ assegna, − toglie)
                      </label>
                      <input className="cn-input" id="delta" name="delta" type="number" step={1} required placeholder="es. 2 oppure -1" style={{ maxWidth: 150 }} />
                    </div>
                    <div>
                      <label className="cn-etichetta" htmlFor="motivo-gare">
                        Motivo (facoltativo)
                      </label>
                      <input className="cn-input" id="motivo-gare" name="motivo" maxLength={300} placeholder="es. richiesta del cliente" />
                    </div>
                  </ModuloAzione>
                )}
                {prova.movimenti.length > 0 && (
                  <div className="cn-scorri" style={{ marginTop: 12 }}>
                    <table className="cn-tab">
                      <thead>
                        <tr>
                          <th>Quando</th>
                          <th className="num">Gare</th>
                          <th>Operatore</th>
                          <th>Motivo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prova.movimenti.map((m, i) => (
                          <tr key={i}>
                            <td>{formattaDataOra(m.creatoIl)}</td>
                            <td className="num">{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                            <td>{m.operatore}</td>
                            <td>{m.motivo ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </Pannello>
      </div>

      {/* ───── Copertina della relazione tecnica: condizioni particolari del cliente (gratis o prezzo suo); le regole generali sono nella pagina «Copertina» ───── */}
      {s.utente.ruolo !== "admin" && (
        <div className="cn-sezione">
          <Pannello titolo="Copertina della relazione tecnica">
            <div className="cn-pannello-corpo">
              {eMembro ? (
                <p className="cn-nota-inline">{MESSAGGIO_E_UN_UFFICIO_GARE}</p>
              ) : !copertina.disponibile ? (
                <p className="cn-nota-inline">Il servizio non è disponibile (migrazione 0106 non ancora eseguita).</p>
              ) : (
                (() => {
                  const imp = copertina.impostazioni;
                  const prezzoIniziale = imp?.prezzoCentesimi != null ? (imp.prezzoCentesimi / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : "";
                  return (
                    <>
                      <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                        Il cliente genera una copertina grafica A4 per la relazione tecnica (stile stilizzato o realistico, fino a 3 generazioni per stile e per gara). Per tutti valgono le <Link href="/copertina">regole generali della pagina Copertina</Link> (vendita, prezzo per gara, pacchetti, concessioni). Qui puoi dare a QUESTO cliente condizioni particolari, che prevalgono: <strong>gratis</strong> (con gare e scadenza facoltative) oppure un <strong>prezzo suo</strong> per gara (vale anche a vendita spenta).
                      </p>
                      <p className="cn-nota-inline">
                        {imp?.attivo ? <Badge tono="ok">condizioni particolari</Badge> : <Badge tono="neutro">regole generali</Badge>} {descriviImpostazioniCopertina(imp)}
                        {imp?.nota ? ` Nota: ${imp.nota}` : ""}
                      </p>
                      <p className="cn-nota-inline">
                        Gare gratis usate: <strong>{copertina.gareGratisUsate}</strong>
                        {imp?.attivo && imp.modalita === "gratis" && imp.gareMassime !== null ? ` su ${imp.gareMassime}` : ""} · Copertine generate: <strong>{copertina.generazioni.stilizzato}</strong> stilizzate, <strong>{copertina.generazioni.realistico}</strong> realistiche
                        {copertina.aggiornataIl ? ` · Impostazioni aggiornate il ${formattaDataOra(copertina.aggiornataIl)}${copertina.aggiornataDa ? ` da ${copertina.aggiornataDa}` : ""}` : ""}.
                      </p>

                      <ModuloAzione
                        key={copertina.aggiornataIl ?? "nuove"}
                        azione={salvaImpostazioniCopertina}
                        campi={{ userId: s.utente.id }}
                        etichetta="Salva le impostazioni"
                        etichettaInCorso="Salvo…"
                        messaggioOk="Impostazioni salvate."
                        variante="primario"
                        classe="cn-modulo-linea"
                      >
                        <div>
                          <label className="cn-etichetta" htmlFor="copertina-stato">
                            Condizioni particolari
                          </label>
                          <select className="cn-input" id="copertina-stato" name="stato" defaultValue={imp?.attivo ? "acceso" : "spento"}>
                            <option value="spento">Nessuna (regole generali)</option>
                            <option value="acceso">Attive</option>
                          </select>
                        </div>
                        <div>
                          <label className="cn-etichetta" htmlFor="copertina-modalita">
                            Modalità
                          </label>
                          <select className="cn-input" id="copertina-modalita" name="modalita" defaultValue={imp?.modalita ?? "gratis"}>
                            <option value="gratis">Gratis</option>
                            <option value="pagamento">A pagamento</option>
                          </select>
                        </div>
                        <div>
                          <label className="cn-etichetta" htmlFor="copertina-prezzo">
                            Prezzo dedicato per gara (€, IVA inclusa) — solo «a pagamento»
                          </label>
                          <input className="cn-input" id="copertina-prezzo" name="prezzo" inputMode="decimal" placeholder="es. 49" autoComplete="off" defaultValue={prezzoIniziale} style={{ maxWidth: 130 }} />
                        </div>
                        <div>
                          <label className="cn-etichetta" htmlFor="copertina-gare">
                            Gare gratis in tutto (vuoto = senza limite) — solo «gratis»
                          </label>
                          <input className="cn-input" id="copertina-gare" name="gareMassime" type="number" min={1} max={LIMITE_GARE_GRATIS} step={1} placeholder="es. 3" defaultValue={imp?.gareMassime ?? ""} style={{ maxWidth: 110 }} />
                        </div>
                        <div>
                          <label className="cn-etichetta" htmlFor="copertina-scadenza">
                            Gratis fino al (vuoto = senza scadenza) — solo «gratis»
                          </label>
                          <input className="cn-input" id="copertina-scadenza" name="scadeIl" type="date" defaultValue={imp?.scadeIl ?? ""} style={{ maxWidth: 170 }} />
                        </div>
                        <div>
                          <label className="cn-etichetta" htmlFor="copertina-nota">
                            Nota interna (facoltativa, il cliente non la vede)
                          </label>
                          <input className="cn-input" id="copertina-nota" name="nota" maxLength={LIMITE_NOTA} placeholder="es. prova concordata con il cliente" defaultValue={imp?.nota ?? ""} />
                        </div>
                      </ModuloAzione>
                      <p className="cn-nota-inline">
                        Una gara «usa» una gara gratis alla sua prima copertina; le altre copertine della stessa gara (fino a 3 per stile) non ne usano altre. Con «a pagamento» il titolare paga ogni gara con carta su Stripe, una volta, al prezzo qui indicato invece di quello generale (il prezzo si fissa al pagamento: cambiarlo vale solo per i prossimi); chi ha già pagato una gara la tiene anche se poi togli le condizioni. Le concessioni gratuite, i pacchetti e le offerte dedicate si gestiscono dalla pagina Copertina e dal riquadro dei pacchetti qui sopra. {NOTA_CONSOLE_CONDIZIONI_COPERTINA}
                      </p>
                    </>
                  );
                })()
              )}
            </div>
          </Pannello>
        </div>
      )}

      {/* ───── Password del cliente creato dalla console ───── */}
      {prova.creatoDaConsole && s.utente.ruolo !== "admin" && (
        <div className="cn-sezione">
          <Pannello titolo="Password">
            <div className="cn-pannello-corpo">
              {(() => {
                const statoPassword = statoPasswordCliente(prova.creatoDaConsole);
                if (statoPassword === "consegnata") {
                  return (
                    <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                      Il cliente ha scelto la sua password il {formattaDataOra(prova.creatoDaConsole.passwordConsegnataIl ?? "")}. <strong>Da qui la console non può più modificarla né azzerarla</strong>: se la dimentica usa «Password dimenticata» nella pagina di accesso.
                    </p>
                  );
                }
                return (
                  <>
                    <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                      {statoPassword === "iniziale"
                        ? "Il cliente usa ancora la password iniziale che hai scelto tu."
                        : `Hai azzerato la password iniziale il ${formattaDataOra(prova.creatoDaConsole.resetRichiestoIl ?? "")}: il cliente non ha ancora scelto la sua, la vecchia non funziona più.`}
                    </p>
                    <PulsanteAzione
                      azione={resetPasswordCliente}
                      campi={{ userId: s.utente.id }}
                      conferma={`${statoPassword === "iniziale" ? "Azzerare la password iniziale" : "Rinviare l'email e azzerare di nuovo la password"} di ${s.utente.email}? La password che hai scelto smette di funzionare e al cliente arriva un'email per sceglierne una sua. Dopo che l'avrà scelta, da qui non potrai più modificarla.`}
                      etichetta={statoPassword === "iniziale" ? "Reset password" : "Rinvia l'email di reset"}
                      etichettaInCorso="Invio…"
                      variante="neutro"
                    />
                    <p className="cn-nota-inline">
                      Il cliente riceve un link per scegliere la password; una volta scelta, nessuno di Omnia può vederla né modificarla.
                    </p>
                  </>
                );
              })()}
            </div>
          </Pannello>
        </div>
      )}

      {/* ───── Offerta dedicata: piattaforma + pacchetti di gare (migrazione 0148) ───── */}
      {s.utente.ruolo !== "admin" && s.legameUfficioGare?.ruolo !== "ufficio_gare" && (
        <OffertaPiattaformaPannello userId={s.utente.id} dati={offertaPiattaforma} abbonamentoAttivo={s.abbonamenti.some((a) => a.stato === "attivo")} />
      )}

      {/* ───── Offerta pilot: solo per i clienti creati dalla console ───── */}
      {prova.creatoDaConsole && s.utente.ruolo !== "admin" && (
        <div className="cn-sezione">
          <Pannello titolo="Offerta pilot">
            <div className="cn-pannello-corpo">
              {!pilot.disponibile ? (
                <p className="cn-nota-inline">L&apos;offerta pilot non è disponibile (migrazione 0086 o 0093 non ancora eseguita).</p>
              ) : (
                (() => {
                  const aperta = pilot.offerte.find((o) => statoOffertaPilot(o) === "aperta") ?? null;
                  const acquistata = pilot.offerte.find((o) => statoOffertaPilot(o) === "acquistata") ?? null;
                  const abbonamentoAttivo = s.abbonamenti.some((a) => a.stato === "attivo");
                  return (
                    <>
                      <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                        Un prezzo dedicato per un piano, per un numero di mesi (0 = sempre quel prezzo), e se vuoi anche un numero di gare incluse al mese diverso da quello del piano. Il cliente lo vede solo nella sua area riservata, che lo porta al pagamento su Stripe; dopo i mesi indicati il rinnovo torna da solo al prezzo pieno e alle gare del piano, e negli ultimi 15 giorni riceve un promemoria.
                      </p>

                      {aperta && (
                        <div style={{ marginTop: 10 }}>
                          <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                            <Badge tono="accento">offerta aperta</Badge> {testoOffertaPilot(aperta, pilot.nomi[aperta.piano], pilot.listini[aperta.piano], PIANI[aperta.piano].gareIncluse)} Creata il {formattaData(aperta.creataIl)} da {aperta.creataDa}: il cliente non l&apos;ha ancora acquistata.
                          </p>
                          <PulsanteAzione
                            azione={revocaOffertaPilot}
                            campi={{ id: aperta.id }}
                            conferma="Revocare l'offerta? Il cliente non la vedrà più nella sua area riservata."
                            etichetta="Revoca l'offerta"
                            etichettaInCorso="Revoco…"
                            variante="neutro"
                          />
                        </div>
                      )}

                      {acquistata && (
                        <p className="cn-nota-inline" style={{ marginTop: aperta ? 12 : 10 }}>
                          <Badge tono="ok">acquistata</Badge> Piano {pilot.nomi[acquistata.piano]} a {formattaEuro(acquistata.prezzoCentesimi / 100)} al mese{acquistata.gareIncluse !== null ? `, con ${testoGareIncluse(acquistata.gareIncluse)}` : ""}, acquistato il {formattaData(acquistata.acquistataIl ?? "")}.{" "}
                          {acquistata.mesi === 0 || !acquistata.scadeIl
                            ? "Il prezzo dedicato non ha scadenza."
                            : `Il prezzo pilot dura fino al ${formattaData(acquistata.scadeIl)}${acquistata.prezzoPienoCentesimi ? `, poi il rinnovo è a ${formattaEuro(acquistata.prezzoPienoCentesimi / 100)} al mese` : ""}${acquistata.gareIncluse !== null ? ` e le gare tornano a ${PIANI[acquistata.piano].gareIncluse} al mese` : ""}. ${acquistata.promemoriaInviatoIl ? `Promemoria dei 15 giorni inviato il ${formattaData(acquistata.promemoriaInviatoIl)}.` : "Il promemoria parte da solo 15 giorni prima della scadenza."}`}
                        </p>
                      )}

                      {abbonamentoAttivo ? (
                        <p className="cn-nota-inline">Il cliente ha già un abbonamento attivo: non si può offrire un nuovo pilot finché dura.</p>
                      ) : (
                        <div style={{ marginTop: 12 }}>
                          <p className="cn-nota-inline" style={{ marginTop: 0, marginBottom: 6 }}>
                            {aperta ? "Una nuova offerta sostituisce quella aperta." : "Offri un prezzo dedicato:"}
                          </p>
                          <ModuloAzione azione={creaOffertaPilot} campi={{ userId: s.utente.id }} etichetta="Offri al cliente" etichettaInCorso="Creo…" messaggioOk="Offerta creata." variante="primario" svuota classe="cn-modulo-linea">
                            <div>
                              <label className="cn-etichetta" htmlFor="pilot-piano">
                                Piano
                              </label>
                              <select className="cn-input" id="pilot-piano" name="piano" defaultValue="starter">
                                {PIANI_ORDINE.map((slug) => (
                                  <option key={slug} value={slug}>
                                    {pilot.nomi[slug]} (listino {formattaEuro(pilot.listini[slug] / 100)})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="cn-etichetta" htmlFor="pilot-prezzo">
                                Prezzo pilot (€ al mese, IVA inclusa)
                              </label>
                              <input className="cn-input" id="pilot-prezzo" name="prezzo" required inputMode="decimal" placeholder="es. 399" autoComplete="off" style={{ maxWidth: 130 }} />
                            </div>
                            <div>
                              <label className="cn-etichetta" htmlFor="pilot-mesi">
                                Mesi di pilot (0 = sempre)
                              </label>
                              <input className="cn-input" id="pilot-mesi" name="mesi" type="number" min={0} max={60} step={1} defaultValue={6} style={{ maxWidth: 110 }} />
                            </div>
                            <div>
                              <label className="cn-etichetta" htmlFor="pilot-gare">
                                Gare incluse al mese (vuoto = quelle del piano)
                              </label>
                              <input className="cn-input" id="pilot-gare" name="gare" type="number" min={1} max={GARE_PILOT_MAX} step={1} placeholder={`es. ${PIANI.starter.gareIncluse + 1}`} style={{ maxWidth: 110 }} />
                            </div>
                          </ModuloAzione>
                        </div>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          </Pannello>
        </div>
      )}

      {/* ───── Accessi ai suoi dati (registro promesso dal contratto) ───── */}
      <div className="cn-sezione">
        <Pannello titolo="Accessi del personale ai suoi dati">
          <div className="cn-pannello-corpo">
            {accessi === null ? (
              <p className="cn-nota-inline">Il registro non è disponibile (migrazione 0082 non ancora eseguita).</p>
            ) : (
              <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                {accessi.quanti === 0
                  ? "Nessun accesso registrato: nessuno ha guardato i dati di questo cliente."
                  : `${accessi.quanti} ${accessi.quanti === 1 ? "accesso registrato" : "accessi registrati"}${accessi.generali > 0 ? ` (${accessi.generali} generali al database)` : ""}, l'ultimo il ${formattaDataOra(accessi.ultimo ?? "")}.`}
              </p>
            )}
            <p className="cn-nota-inline">
              <Link href={`/accessi-dati/estratto/${s.utente.id}`}>Estratto per il cliente</Link> ·{" "}
              <Link href={`/accessi-dati?cliente=${encodeURIComponent(s.utente.email)}`}>Registra un accesso a questo cliente</Link>
            </p>
          </div>
        </Pannello>
      </div>

      {/* ───── Messaggi ───── */}
      <div className="cn-sezione">
        <Pannello titolo={`Messaggi (${s.messaggi.length})`}>
          <div className="cn-pannello-corpo">
            {s.messaggi.length === 0 ? (
              <p className="cn-vuoto">Nessun messaggio.</p>
            ) : (
              <div className="cn-conversazione">
                {s.messaggi.map((m) => (
                  <div key={m.id} className={`cn-messaggio ${m.mittente === "admin" ? "admin" : "cliente"}`}>
                    <div className="cn-messaggio-testo">{m.testo}</div>
                    <div className="cn-messaggio-meta">
                      {m.mittente === "admin" ? "OMNIA" : "Cliente"} · {formattaDataOra(m.creatoIl)}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <FormRisposta userId={s.utente.id} azione={rispondiAlCliente} disabilitato={anonimizzato} />
          </div>
        </Pannello>
      </div>

      {/* ───── Zona delicata ───── */}
      <div className="cn-sezione">
        <section className="cn-pannello cn-zona-pericolo">
          <div className="cn-pannello-testa">
            <h2>Eliminazione e anonimizzazione</h2>
          </div>
          <div className="cn-pannello-corpo">
            {sonoIo ? (
              <p className="cn-nota-inline">Questo è il tuo account: non puoi eliminarlo né anonimizzarlo da qui.</p>
            ) : s.utente.ruolo === "admin" ? (
              <p className="cn-nota-inline">È un altro amministratore: non si elimina né si anonimizza da qui.</p>
            ) : (
              <div className="cn-zona-azioni">
                <div>
                  <PulsanteAzione
                    azione={anonimizzaUtente}
                    campi={{ userId: s.utente.id }}
                    conferma={`Anonimizzare l'account di ${s.utente.email}? Email e dati di fatturazione vengono sostituiti con valori anonimi e l'accesso viene revocato; ordini, fatture e accettazioni contrattuali restano conservati. L'operazione non è reversibile.`}
                    etichetta={anonimizzato ? "Già anonimizzato" : "Anonimizza cliente"}
                    etichettaInCorso="Anonimizzo…"
                    variante="neutro"
                  />
                  <p className="cn-nota-inline">Per chi ha dati contabili da conservare: l&apos;account diventa irriconoscibile, la contabilità resta.</p>
                </div>
                <div>
                  <PulsanteAzione
                    azione={eliminaUtente}
                    campi={{ userId: s.utente.id }}
                    conferma={`Eliminare definitivamente l'account di ${s.utente.email}? Vengono cancellati anche i suoi ordini e le fatture. Si rifiuta da solo se ci sono ordini pagati, incassi o accettazioni contrattuali: in quel caso usa «Anonimizza». L'operazione non è reversibile.`}
                    etichetta="Elimina utente"
                    etichettaInCorso="Elimino…"
                    variante="pericolo"
                  />
                  <p className="cn-nota-inline">Solo per account senza storia contabile (registrazioni di prova, doppi account).</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
