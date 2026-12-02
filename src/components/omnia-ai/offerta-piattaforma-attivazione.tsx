"use client";

import { useActionState, useState } from "react";
import { startOffertaPiattaformaCheckout, type StatoCheckoutOffertaPiattaforma } from "@/app/actions/omnia-ai-offerta-piattaforma";
import ConsensiAbbonamento from "@/components/omnia-ai/consensi-abbonamento";
import { formattaEuroOfferta, giornoItaliano, testoGare, testoPacchetto, totalePrimoPagamento } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";

// Offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148) nell'area riservata di chi non è ancora abbonato:
// il canone dedicato della piattaforma, la scelta OBBLIGATORIA del primo pacchetto di gare, le accettazioni di sempre e un
// solo pagamento. La clausola la fa rispettare il server; qui il pulsante resta spento finché non c'è un pacchetto scelto.

export type PacchettoVista = { id: string; gare: number; prezzoCentesimi: number; scadeIl: string | null };

const initialState: StatoCheckoutOffertaPiattaforma = {};

export default function OffertaPiattaformaAttivazione({
  offerta,
  pacchetti,
  condizioniVersion,
  privacyVersion,
  allegatoVersion,
}: {
  offerta: { id: string; prezzoCentesimi: number; nomePianoBase: string; vociPianoBase: string[] };
  pacchetti: PacchettoVista[];
  condizioniVersion: number;
  privacyVersion: number;
  allegatoVersion: number | null;
}) {
  const [state, formAction, pending] = useActionState(startOffertaPiattaformaCheckout, initialState);
  const [pacchettoId, setPacchettoId] = useState<string>(pacchetti.length === 1 ? pacchetti[0].id : "");
  const [acceptCondizioniPrivacy, setAcceptCondizioniPrivacy] = useState(false);
  const [acceptClausoleSpecifiche, setAcceptClausoleSpecifiche] = useState(false);

  const scelto = pacchetti.find((p) => p.id === pacchettoId) ?? null;
  const canSubmit = Boolean(scelto) && acceptCondizioniPrivacy && acceptClausoleSpecifiche;
  // le voci del piano di riferimento tranne quella delle gare incluse: qui le gare vengono solo dai pacchetti
  const funzioni = offerta.vociPianoBase.filter((v) => !/gare incluse/i.test(v));

  return (
    <form action={formAction}>
      <input type="hidden" name="offertaId" value={offerta.id} />
      <input type="hidden" name="pacchettoId" value={pacchettoId} />

      <section className="omnia-riquadro" aria-label="La tua offerta riservata">
        <span className="omnia-eyebrow">La tua offerta riservata</span>
        <h2 style={{ margin: "10px 0 0", fontSize: 20, lineHeight: 1.3 }}>
          Piattaforma OMNIA AI a {formattaEuroOfferta(offerta.prezzoCentesimi)} al mese
        </h2>
        <p className="omnia-riquadro-nota">
          L&apos;abbonamento mensile ti dà l&apos;accesso alla piattaforma, comprese le Opportunità, con le funzioni del piano {offerta.nomePianoBase}
          {funzioni.length > 0 ? ` (${funzioni.join("; ")})` : ""}. Le gare non sono incluse nel canone: le usi dai pacchetti di gare riservati a te, che non scadono a fine mese e restano
          disponibili finché l&apos;abbonamento è attivo.
        </p>
      </section>

      <section className="omnia-riquadro" aria-label="Scegli il primo pacchetto di gare">
        <span className="omnia-eyebrow">1. Scegli il primo pacchetto di gare</span>
        <p className="omnia-riquadro-nota">Per attivare l&apos;abbonamento è obbligatorio acquistare insieme un pacchetto di gare.</p>
        {pacchetti.length === 0 ? (
          <p className="omnia-messaggio-stato avviso" style={{ marginTop: 12 }}>
            Il tuo pacchetto di gare è in preparazione: lo troverai qui appena pronto. Per informazioni scrivici dalla pagina Contatti.
          </p>
        ) : (
          <div className="omnia-piani-scelta" style={{ marginTop: 12 }}>
            {pacchetti.map((p) => (
              <label key={p.id} className={`omnia-piano-scelta${pacchettoId === p.id ? " selezionato" : ""}`}>
                <input type="radio" name="pacchettoRadio" value={p.id} checked={pacchettoId === p.id} onChange={() => setPacchettoId(p.id)} />
                <div className="nome">Pacchetto {testoGare(p.gare)}</div>
                <div className="prezzo">
                  <span className="cifra">{formattaEuroOfferta(p.prezzoCentesimi).replace(" €", "")}</span>
                  <span className="simbolo">€</span>
                </div>
                <p className="omnia-prezzo-offerta">{testoPacchetto(p)}</p>
                {p.scadeIl && <p className="omnia-prezzo-nota">Acquistabile fino al {giornoItaliano(p.scadeIl)}</p>}
              </label>
            ))}
          </div>
        )}
      </section>

      {scelto && (
        <section className="omnia-riquadro" aria-label="Riepilogo del pagamento">
          <span className="omnia-eyebrow">2. Riepilogo</span>
          <p className="omnia-riquadro-nota">
            Oggi paghi <strong>{formattaEuroOfferta(totalePrimoPagamento(offerta.prezzoCentesimi, scelto.prezzoCentesimi))}</strong>: il primo mese della piattaforma (
            {formattaEuroOfferta(offerta.prezzoCentesimi)}) e il pacchetto di {testoGare(scelto.gare)} ({formattaEuroOfferta(scelto.prezzoCentesimi)}). Dal mese successivo il rinnovo
            automatico è di <strong>{formattaEuroOfferta(offerta.prezzoCentesimi)} al mese</strong>, solo per la piattaforma. Quando avrai usato le gare, potrai acquistare il pacchetto che
            preferisci dalla pagina Abbonamento.
          </p>
        </section>
      )}

      <ConsensiAbbonamento
        condizioniVersion={condizioniVersion}
        privacyVersion={privacyVersion}
        allegatoVersion={allegatoVersion}
        condizioniAccettate={acceptCondizioniPrivacy}
        onCondizioniChange={setAcceptCondizioniPrivacy}
        clausoleApprovate={acceptClausoleSpecifiche}
        onClausoleChange={setAcceptClausoleSpecifiche}
        margineSuperiore={24}
      />

      <p className="omnia-riquadro-nota" style={{ marginTop: 16 }}>
        Rinnovo automatico mensile finché non disdici: puoi farlo in qualsiasi momento dalla tua area abbonamento, con effetto dalla fine del periodo in corso. Le gare dei pacchetti non
        ancora usate si estinguono con la cessazione dell&apos;abbonamento.
      </p>

      {state.error && (
        <p className="omnia-messaggio-stato errore" style={{ marginTop: 12 }}>
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending || !canSubmit} className="omnia-btn omnia-btn-p" style={{ marginTop: 16 }}>
        {pending ? "Attivazione in corso..." : scelto ? `Attiva la piattaforma con il pacchetto di ${testoGare(scelto.gare)}` : "Scegli un pacchetto per attivare"}
      </button>
    </form>
  );
}
