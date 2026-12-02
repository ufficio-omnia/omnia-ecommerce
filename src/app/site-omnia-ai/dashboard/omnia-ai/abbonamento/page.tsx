import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOmniaAiAccessState } from "@/lib/omnia-ai-access";
import { getCurrentOmniaAiLegalDocuments } from "@/lib/omnia-ai-legal";
import { PIANI, PIANI_ORDINE, PACCHETTI_CREDITI, formatEuro, type PianoSlug } from "@/lib/omnia-ai-plans";
import { getCatalogoPiani } from "@/lib/omnia-ai-catalogo";
import { abbonamentoAttivoDedicato, leggiOffertaPiattaformaAperta, leggiPacchettiAcquistabili } from "@/lib/omnia-ai-offerta-piattaforma";
import { formattaEuroOfferta } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";
import PacchettiGareForm from "./pacchetti-gare-form";
import OffertaPiattaformaSezione from "@/components/omnia-ai/offerta-piattaforma-sezione";
import { leggiOffertaPilotAperta, leggiPilotAcquistato } from "@/lib/omnia-ai-pilot";
import { applicaPilotAlCatalogo, pilotInCorso, testoPilotInCorso } from "@/lib/omnia-ai-pilot-calcoli";
import { getConsumoPeriodoCorrente } from "@/lib/omnia-ai-consumo-periodo";
import ActivateSubscriptionForm from "../activate-subscription-form";
import AcquistaCreditiForm from "./acquista-crediti-form";
import DisdiciAbbonamentoButton from "./disdici-abbonamento-button";
import GestisciPagamentoButton from "./gestisci-pagamento-button";
import CambiaPianoForm from "./cambia-piano-form";
import AnnullaCambioPianoButton from "./annulla-cambio-piano-button";
import { richiediTitolarePagina } from "@/lib/omnia-ai-account-guardie";
import { surplusSeInVendita } from "@/lib/piano-lavoro-offerta";

type ConsumoRow = {
  gara_id: string | null;
  gara_titolo: string | null;
  tipo: "piano" | "credito";
  created_at: string;
};

type AcquistoCreditiRow = {
  id: string;
  pacchetto: string;
  crediti: number;
  importo_centesimi: number;
  created_at: string;
};

// Raggiungibile sia da chi è attivo sia da chi è in sola lettura (il
// layout blocca del tutto l'accesso solo oltre i 30 giorni, mostrando la
// schermata di vendita): per la sola lettura questa pagina è proprio la
// destinazione del pulsante "Riattiva abbonamento" del banner, quindi
// mostra il modulo di attivazione invece della gestione (che presuppone
// un abbonamento attivo da leggere).
export default async function AbbonamentoPage() {
  const supabase = await createClient();
  // Solo il titolare: l'Ufficio Gare non vede questa pagina (la barra laterale non la mostra, il controllo vero è qui).
  const sessione = await richiediTitolarePagina();
  if (!sessione) return null;
  const { user } = sessione;

  const stato = await getOmniaAiAccessState(user.id, supabase);

  if (stato.stato !== "attivo") {
    const admin = createAdminClient();
    const legalDocuments = await getCurrentOmniaAiLegalDocuments(admin);
    const [catalogo, offertaPilot, offertaPiattaforma, pacchettiGare] = await Promise.all([getCatalogoPiani(), leggiOffertaPilotAperta(user.id), leggiOffertaPiattaformaAperta(user.id, admin), leggiPacchettiAcquistabili(user.id, admin)]);
    const vista = applicaPilotAlCatalogo(PIANI_ORDINE.map((slug) => catalogo[slug]), offertaPilot);

    // Cliente in prova: non c'è nessun abbonamento da «riattivare». Qui si spiega come funziona e
    // si sceglie il piano (stessa pagina e stesso modulo di chi si abbona per la prima volta).
    const inProva = stato.stato === "prova";

    return (
      <div className="omnia-app-shell">
        <h1 className="omnia-app-titolo">{inProva ? "Scegli il tuo abbonamento" : "Riattiva OMNIA AI"}</h1>
        <p className="omnia-app-sottotitolo">
          {inProva
            ? `${stato.gare.rimanenti > 0 ? `Hai ancora ${stato.gare.rimanenti} ${stato.gare.rimanenti === 1 ? "gara gratuita" : "gare gratuite"}: puoi continuare a usarle. ` : "Hai usato tutte le gare gratuite. "}Un abbonamento ti dà ogni mese un numero di gare incluse: una gara si consuma quando parte l'analisi dei documenti, e da lì generazioni e revisioni sulla stessa gara sono comprese. Si rinnova ogni mese e puoi disdirlo quando vuoi. Confronta i piani qui sotto e scegli quello più adatto al numero di gare a cui partecipi.`
            : "Scegli un piano per riattivare l'abbonamento. I crediti aggiuntivi eventualmente residui dell'abbonamento precedente non sono più disponibili: si sono estinti con la cessazione."}
        </p>

        {legalDocuments ? (
          offertaPiattaforma ? (
            <OffertaPiattaformaSezione offerta={offertaPiattaforma} pacchetti={pacchettiGare} documenti={{ condizioniVersion: legalDocuments.condizioniAbbonamento.version, privacyVersion: legalDocuments.privacyPolicy.version, allegatoVersion: legalDocuments.allegatoA?.version ?? null }}>
              <ActivateSubscriptionForm
                piani={vista.piani}
                pianoPredefinito={vista.pianoPredefinito}
                condizioniVersion={legalDocuments.condizioniAbbonamento.version}
                privacyVersion={legalDocuments.privacyPolicy.version}
                allegatoVersion={legalDocuments.allegatoA?.version ?? null}
                surplusPianoLavoro={await surplusSeInVendita()}
              />
            </OffertaPiattaformaSezione>
          ) : (
            <ActivateSubscriptionForm
              piani={vista.piani}
              pianoPredefinito={vista.pianoPredefinito}
              condizioniVersion={legalDocuments.condizioniAbbonamento.version}
              privacyVersion={legalDocuments.privacyPolicy.version}
              allegatoVersion={legalDocuments.allegatoA?.version ?? null}
              surplusPianoLavoro={await surplusSeInVendita()}
            />
          )
        ) : (
          <p className="omnia-messaggio-stato errore" style={{ marginTop: 24 }}>
            Attivazione temporaneamente non disponibile. Riprova più tardi o contattaci.
          </p>
        )}
      </div>
    );
  }

  const consumoPeriodo = await getConsumoPeriodoCorrente(user.id, supabase);

  if (!consumoPeriodo) return null;

  const { subscription, piano, gareIncluse, gareResidue, saldoCrediti } = consumoPeriodo;
  const inizioPeriodo = subscription.current_period_start ?? subscription.created_at;

  const { data: consumi } = await supabase
    .from("gara_consumi")
    .select("gara_id, gara_titolo, tipo, created_at")
    .eq("user_id", user.id)
    .gte("created_at", inizioPeriodo)
    .order("created_at", { ascending: false })
    .returns<ConsumoRow[]>();

  const { data: acquisti } = await supabase
    .from("omnia_ai_credit_purchases")
    .select("id, pacchetto, crediti, importo_centesimi, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .returns<AcquistoCreditiRow[]>();

  // Offerta dedicata «piattaforma + pacchetti» (migrazione 0148): nessuna gara inclusa, niente cambio di piano, i pacchetti
  // riservati al cliente al posto dei crediti di listino.
  const offertaDedicata = await abbonamentoAttivoDedicato(user.id);
  const pacchettiGare = offertaDedicata ? await leggiPacchettiAcquistabili(user.id) : [];

  // Prezzo pilot in corso: quanto dura e a quanto torna.
  const pilotAcquistato = await leggiPilotAcquistato(user.id);
  const pilotAttuale = pilotAcquistato && pilotInCorso(pilotAcquistato, new Date()) ? pilotAcquistato : null;
  // Le gare dedicate dall'offerta sono in vigore solo se il numero effettivo (già deciso in
  // getConsumoPeriodoCorrente) è diverso da quello del piano: se il cliente ha cambiato piano non lo sono più.
  const gareDedicateInVigore = pilotAttuale && piano && gareIncluse !== piano.gareIncluse ? gareIncluse : null;

  const dataRinnovo = subscription.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString("it-IT")
    : null;

  // In evidenza quando restano zero o una gara: è il momento in cui un
  // upgrade ha più senso di un credito singolo, non va nascosto in
  // fondo alla pagina insieme al resto.
  const gareQuasiEsaurite = offertaDedicata ? saldoCrediti <= 1 : gareResidue <= 1;
  // con l'offerta dedicata non si cambia piano: niente riquadro (e l'azione lo rifiuta comunque)
  const pianoRiconosciuto = offertaDedicata ? null : ((piano?.slug ?? null) as PianoSlug | null);
  // il piano di lavoro incluso nell'abbonamento, e quello dell'eventuale cambio programmato (colonne della migrazione 0101: se mancano, nulla)
  const { data: rigaPianoLavoro } = await supabase
    .from("subscriptions")
    .select("piano_lavoro, piano_lavoro_programmato")
    .eq("id", subscription.id)
    .maybeSingle<{ piano_lavoro: boolean | null; piano_lavoro_programmato: boolean | null }>();
  const pianoLavoroAttivo = rigaPianoLavoro?.piano_lavoro === true;
  const pianoLavoroProgrammato = typeof rigaPianoLavoro?.piano_lavoro_programmato === "boolean" ? rigaPianoLavoro.piano_lavoro_programmato : null;

  return (
    <div className="omnia-app-shell">
      <Link href="/dashboard/omnia-ai" className="omnia-torna">
        ← Torna alla dashboard
      </Link>

      <h1 className="omnia-app-titolo">Il tuo abbonamento</h1>
      <p className="omnia-app-sottotitolo">
        {offertaDedicata
          ? "Piattaforma con offerta riservata: gare dei pacchetti, consumo e pagamento."
          : `Piano ${piano?.nome ?? subscription.plan}: consumo del periodo, crediti aggiuntivi e pagamento.`}
      </p>

      {pilotAttuale && (
        <section className="omnia-riquadro" aria-label="Prezzo pilot">
          <span className="omnia-eyebrow">Il tuo prezzo</span>
          <p className="omnia-messaggio-stato" style={{ marginTop: 12 }}>
            {testoPilotInCorso({ ...pilotAttuale, gareIncluse: gareDedicateInVigore }, piano?.gareIncluse)}
          </p>
        </section>
      )}

      <section className="omnia-riquadro">
        <span className="omnia-eyebrow">Piano e rinnovo</span>
        <div className="omnia-dati-griglia">
          <div className="omnia-dato">
            <div className="omnia-dato-etichetta">{offertaDedicata ? "Abbonamento" : "Piano corrente"}</div>
            <div className="omnia-dato-valore">{offertaDedicata ? `Piattaforma — ${formattaEuroOfferta(offertaDedicata.prezzoCentesimi)}/mese` : (piano?.nome ?? subscription.plan)}</div>
            {offertaDedicata && (
              <div className="omnia-riquadro-nota" style={{ margin: "4px 0 0" }}>
                offerta riservata, funzioni del piano {piano?.nome ?? subscription.plan}
              </div>
            )}
            {pianoLavoroAttivo && (
              <div className="omnia-riquadro-nota" style={{ margin: "4px 0 0" }}>
                con piano di lavoro
              </div>
            )}
          </div>
          <div className="omnia-dato">
            <div className="omnia-dato-etichetta">Prossimo rinnovo</div>
            <div className="omnia-dato-valore">{dataRinnovo ?? "—"}</div>
          </div>
          {!offertaDedicata && (
            <div className={`omnia-dato${gareQuasiEsaurite ? " ambra" : ""}`}>
              <div className="omnia-dato-etichetta">Gare incluse residue</div>
              <div className="omnia-dato-valore">
                {gareResidue} / {gareIncluse}
              </div>
            </div>
          )}
          {offertaDedicata && gareIncluse > 0 && (
            <div className="omnia-dato">
              <div className="omnia-dato-etichetta">Gare in omaggio residue</div>
              <div className="omnia-dato-valore">
                {gareResidue} / {gareIncluse}
              </div>
            </div>
          )}
          <div className={`omnia-dato${offertaDedicata && gareQuasiEsaurite ? " ambra" : ""}`}>
            <div className="omnia-dato-etichetta">{offertaDedicata ? "Gare dei pacchetti disponibili" : "Crediti aggiuntivi"}</div>
            <div className="omnia-dato-valore">{saldoCrediti}</div>
          </div>
        </div>
        {dataRinnovo && offertaDedicata && (
          <p className="omnia-riquadro-nota">
            Il {dataRinnovo} l&apos;abbonamento si rinnova a {formattaEuroOfferta(offertaDedicata.prezzoCentesimi)}, solo per la piattaforma, salvo disdetta. Le gare dei
            pacchetti non scadono a fine mese: restano disponibili fino all&apos;utilizzo, e comunque fino alla cessazione dell&apos;abbonamento.
          </p>
        )}
        {offertaDedicata && gareQuasiEsaurite && (
          <p className="omnia-messaggio-stato avviso" style={{ marginTop: 16 }}>
            {saldoCrediti === 0 ? "Hai usato tutte le gare dei pacchetti" : "Ti resta una sola gara"}: per continuare acquista il pacchetto che preferisci qui sotto.
          </p>
        )}
        {dataRinnovo && !offertaDedicata && (
          <p className="omnia-riquadro-nota">
            Il {dataRinnovo} le gare incluse nel piano si azzerano e riparte un nuovo periodo di
            fatturazione, salvo disdetta. I crediti aggiuntivi non hanno scadenza mensile: restano
            disponibili fino all&apos;utilizzo, e comunque fino alla cessazione dell&apos;abbonamento.
          </p>
        )}
        {gareQuasiEsaurite && pianoRiconosciuto && pianoRiconosciuto !== "enterprise" && (
          <p className="omnia-messaggio-stato avviso" style={{ marginTop: 16 }}>
            Le gare incluse in questo periodo sono quasi esaurite: valuta un passaggio a un piano
            superiore qui sotto, oltre ai crediti aggiuntivi.
          </p>
        )}
      </section>

      {pianoRiconosciuto && (
        <section className="omnia-riquadro">
          <span className="omnia-eyebrow">Cambia piano</span>

          {subscription.piano_programmato ? (
            <>
              <p className="omnia-messaggio-stato avviso" style={{ marginTop: 12 }}>
                Cambio a <strong>{PIANI[subscription.piano_programmato as PianoSlug]?.nome ?? subscription.piano_programmato}</strong>
                {pianoLavoroProgrammato !== null && pianoLavoroProgrammato !== pianoLavoroAttivo ? (pianoLavoroProgrammato ? " con il piano di lavoro" : " senza il piano di lavoro") : ""}{" "}
                programmato dal{" "}
                {subscription.piano_programmato_da
                  ? new Date(subscription.piano_programmato_da).toLocaleDateString("it-IT")
                  : "prossimo rinnovo"}
                . Fino ad allora resti su {piano?.nome ?? subscription.plan}, con le sue gare
                residue.
              </p>
              <div style={{ marginTop: 12 }}>
                <AnnullaCambioPianoButton />
              </div>
            </>
          ) : (
            <>
              <p className="omnia-riquadro-nota">
                Un passaggio a un piano superiore è immediato, con conguaglio addebitato subito. Un
                passaggio a un piano inferiore decorre dal prossimo rinnovo, mai a metà di un
                periodo già pagato.
              </p>
              <div style={{ marginTop: 12 }}>
                <CambiaPianoForm pianoAttuale={pianoRiconosciuto} pianoLavoroAttuale={pianoLavoroAttivo} surplusPianoLavoro={await surplusSeInVendita()} />
              </div>
            </>
          )}
        </section>
      )}

      <section className="omnia-riquadro">
        <span className="omnia-eyebrow">{offertaDedicata ? "I tuoi pacchetti di gare" : "Acquista crediti aggiuntivi"}</span>
        <p className="omnia-riquadro-nota">
          {offertaDedicata
            ? "Pacchetti riservati a te: scegli quello che preferisci. Una gara si consuma quando parte l'analisi dei documenti; le gare acquistate si aggiungono a quelle che hai già."
            : "Si consumano solo dopo l'esaurimento delle gare incluse nel piano."}
        </p>
        {offertaDedicata ? <PacchettiGareForm pacchetti={pacchettiGare.map((p) => ({ id: p.id, gare: p.gare, prezzoCentesimi: p.prezzoCentesimi, scadeIl: p.scadeIl }))} /> : <AcquistaCreditiForm />}

        {acquisti && acquisti.length > 0 && (
          <div style={{ marginTop: 16 }}>
            {acquisti.map((a) => {
              const pacchetto =
                PACCHETTI_CREDITI[a.pacchetto as keyof typeof PACCHETTI_CREDITI];
              return (
                <div key={a.id} className="omnia-doc">
                  <span className="nome">
                    {pacchetto?.nome ?? (a.pacchetto === "dedicato" ? "Pacchetto riservato" : a.pacchetto)} ({a.crediti} {a.crediti === 1 ? "gara" : "gare"}
                    ) — {formatEuro(a.importo_centesimi)}
                  </span>
                  <span className="omnia-doc-azioni">
                    <span style={{ fontSize: 12, color: "var(--fioco)" }}>
                      {new Date(a.created_at).toLocaleDateString("it-IT")}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="omnia-riquadro">
        <span className="omnia-eyebrow">Gare consumate in questo periodo</span>
        {consumi && consumi.length > 0 ? (
          <div style={{ marginTop: 16 }}>
            {consumi.map((c, i) => (
              <div key={i} className="omnia-doc">
                <span className="nome">
                  {c.gara_id ? (
                    <Link href={`/dashboard/omnia-ai/gare/${c.gara_id}`}>
                      {c.gara_titolo ?? "Gara senza titolo"}
                    </Link>
                  ) : (
                    <>
                      {c.gara_titolo ?? "Gara senza titolo"}{" "}
                      <span className="omnia-badge rosso">Cancellata</span>
                    </>
                  )}
                </span>
                <span className="omnia-doc-azioni">
                  <span className={`omnia-badge ${c.tipo === "piano" ? "verde" : "ambra"}`}>
                    {c.tipo === "piano" ? (offertaDedicata ? "Omaggio" : "Piano") : offertaDedicata ? "Pacchetto" : "Credito"}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--fioco)" }}>
                    {new Date(c.created_at).toLocaleDateString("it-IT")}
                  </span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="omnia-elenco-vuoto" style={{ marginTop: 12 }}>
            Nessuna gara consumata in questo periodo.
          </p>
        )}
      </section>

      <section className="omnia-riquadro">
        <span className="omnia-eyebrow">Pagamento e disdetta</span>
        <p className="omnia-riquadro-nota">
          Cambia il metodo di pagamento senza disdire, o gestisci la disdetta.
        </p>

        <div style={{ marginTop: 16 }}>
          <GestisciPagamentoButton />
        </div>
        <p className="omnia-riquadro-nota" style={{ marginTop: 12 }}>
          I pagamenti, le ricevute di Stripe e le fatture sono nella pagina{" "}
          <Link href="/dashboard/omnia-ai/pagamenti">Pagamenti e fatture</Link>.
        </p>

        {subscription.cancel_at_period_end ? (
          <p className="omnia-messaggio-stato avviso" style={{ marginTop: 16 }}>
            Disdetta già richiesta: l&apos;abbonamento resta attivo fino al{" "}
            {dataRinnovo ?? "termine del periodo corrente"}, poi non si rinnova più.
          </p>
        ) : (
          <div style={{ marginTop: 16 }}>
            <DisdiciAbbonamentoButton dataRinnovo={dataRinnovo} cambioPianoProgrammato={!!subscription.piano_programmato} />
          </div>
        )}
      </section>
    </div>
  );
}
