import Link from "next/link";
import type { SospensioniCliente } from "@/lib/console/sospensione";
import { LIMITE_MOTIVO_SOSPENSIONE } from "@/lib/omnia-ai-sospensione-calcoli";
import { riattivaAccount, sospendiAccount } from "../azioni/sospensione";
import { Badge, Pannello } from "./elementi";
import ModuloAzione from "./modulo-azione";
import PulsanteAzione from "./pulsante-azione";
import { formattaDataOra } from "./formati";

// Riquadro «Sospensione dell'account» della scheda cliente (migrazione 0150). Si sospende il titolare: vale anche per
// tutti i suoi Uffici Gare. Il motivo scritto qui è ESATTAMENTE quello che il cliente e i suoi Uffici Gare vedono
// entrando nell'area riservata; al titolare resta aperta solo la pagina «Abbonamento».
export default function SospensionePannello({
  userId,
  sospensioni,
  titolareDelMembro,
}: {
  userId: string;
  sospensioni: SospensioniCliente;
  // se questo utente è un Ufficio Gare: il suo titolare (la sospensione si mette lì)
  titolareDelMembro: { id: string; etichetta: string } | null;
}) {
  return (
    <Pannello titolo="Sospensione dell'account">
      <div className="cn-pannello-corpo">
        {titolareDelMembro ? (
          <p className="cn-nota-inline">
            Questo utente è un Ufficio Gare: non si sospende da solo. Sospendendo il titolare (
            <Link href={`/utenti/${titolareDelMembro.id}`}>{titolareDelMembro.etichetta}</Link>) si sospendono anche tutti i suoi Uffici Gare.
          </p>
        ) : !sospensioni.disponibile ? (
          <p className="cn-nota-inline">La sospensione non è disponibile: va prima eseguita la migrazione 0150.</p>
        ) : sospensioni.errore ? (
          <p className="cn-esito avviso" role="status">
            Lettura delle sospensioni non riuscita: ricarica la pagina.
          </p>
        ) : sospensioni.inCorso ? (
          <>
            <dl className="cn-dl">
              <div>
                <dt>Stato</dt>
                <dd>
                  <Badge tono="errore">sospeso</Badge>
                </dd>
              </div>
              <div>
                <dt>Motivo mostrato al cliente</dt>
                <dd style={{ whiteSpace: "pre-line" }}>{sospensioni.inCorso.motivo}</dd>
              </div>
              <div>
                <dt>Sospeso il</dt>
                <dd>
                  {formattaDataOra(sospensioni.inCorso.sospesoIl)} da {sospensioni.inCorso.sospesoDa}
                </dd>
              </div>
            </dl>
            <div style={{ marginTop: 12 }}>
              <PulsanteAzione
                azione={riattivaAccount}
                campi={{ id: sospensioni.inCorso.id }}
                conferma="Riattivare l'account? Il cliente e i suoi Uffici Gare tornano subito a usare tutta l'area riservata."
                etichetta="Riattiva l'account"
                etichettaInCorso="Riattivo…"
                variante="primario"
              />
            </div>
          </>
        ) : (
          <>
            <p className="cn-nota-inline" style={{ marginBottom: 10 }}>
              Account attivo. Sospendendolo, il cliente e tutti i suoi Uffici Gare vedranno entrando solo una pagina con il motivo qui sotto; al cliente resta aperta solo la
              pagina «Abbonamento». Non si cancella nulla e si può riattivare in ogni momento.
            </p>
            <ModuloAzione azione={sospendiAccount} campi={{ userId }} etichetta="Sospendi l'account" etichettaInCorso="Sospendo…" messaggioOk="Account sospeso." svuota classe="cn-modulo-linea">
              <div className="cn-campo" style={{ flex: "1 1 100%" }}>
                <label className="cn-etichetta" htmlFor="sospensione-motivo">
                  Motivo (lo vede il cliente)
                </label>
                <textarea className="cn-input" id="sospensione-motivo" name="motivo" required maxLength={LIMITE_MOTIVO_SOSPENSIONE} rows={3} placeholder="es. Pagamento dell'abbonamento non ricevuto: regolarizza dalla pagina Abbonamento." />
              </div>
            </ModuloAzione>
          </>
        )}

        {sospensioni.storico.length > 0 && (
          <details style={{ marginTop: 14 }}>
            <summary className="cn-nota-inline">Sospensioni precedenti ({sospensioni.storico.length})</summary>
            <ul className="cn-nota-inline">
              {sospensioni.storico.map((s) => (
                <li key={s.id}>
                  {formattaDataOra(s.sospesoIl)} → {s.riattivatoIl ? formattaDataOra(s.riattivatoIl) : "—"} · {s.motivo}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Pannello>
  );
}
