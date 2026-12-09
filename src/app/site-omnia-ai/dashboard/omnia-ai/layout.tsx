import { redirect } from "next/navigation";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOmniaAiAccessState } from "@/lib/omnia-ai-access";
import { getCurrentOmniaAiLegalDocuments } from "@/lib/omnia-ai-legal";
import { testoAvvisoProva, type GareGratuite } from "@/lib/omnia-ai-gare-gratuite";
import { getCatalogoPiani } from "@/lib/omnia-ai-catalogo";
import { PIANI, PIANI_ORDINE } from "@/lib/omnia-ai-plans";
import { leggiOffertaPiattaformaAperta, leggiPacchettiAcquistabili } from "@/lib/omnia-ai-offerta-piattaforma";
import OffertaPiattaformaSezione from "@/components/omnia-ai/offerta-piattaforma-sezione";
import { leggiOffertaPilotAperta, leggiPilotAcquistato } from "@/lib/omnia-ai-pilot";
import { applicaPilotAlCatalogo, promemoriaPilot, testoPromemoriaPilot, type PromemoriaPilot } from "@/lib/omnia-ai-pilot-calcoli";
import DashboardShell from "@/components/omnia-ai/dashboard-shell";
import PresenzaBattito from "@/components/omnia-ai/presenza-battito";
import ActivateSubscriptionForm from "./activate-subscription-form";
import { ErroreContestoAccount, type ContestoAccount } from "@/lib/omnia-ai-account";
import { leggiSessioneAccountPerPagina } from "@/lib/omnia-ai-account-guardie";
import {
  MESSAGGIO_UFFICIO_GARE_ABBONAMENTO_NON_ATTIVO,
  MESSAGGIO_UFFICIO_GARE_GARE_FINITE,
  MESSAGGIO_UFFICIO_GARE_SOSPESO,
  MESSAGGIO_UFFICIO_GARE_VERIFICA_NON_RIUSCITA,
  VOCI_MENU_TITOLARE,
  VOCI_MENU_UFFICIO_GARE,
  RADICE_AREA,
} from "@/lib/omnia-ai-account-calcoli";
import { NOTA_SOSPENSIONE_TITOLARE, NOTA_SOSPENSIONE_UFFICIO_GARE, TITOLO_ACCOUNT_SOSPESO, type SospensioneAccount } from "@/lib/omnia-ai-sospensione-calcoli";
import { radarNelMenu } from "@/lib/radar/visibilita";
import { vociConOpportunita } from "@/lib/radar/area-cliente";
import { ufficioGareRadarAttivo } from "@/lib/radar/interruttori-b4";
import { avvisaTitolareDopoLaRisposta } from "@/lib/omnia-ai-ufficio-gare-quota";
import { surplusSeInVendita } from "@/lib/piano-lavoro-offerta";
import type { User } from "@supabase/supabase-js";

// Avviso non bloccante ma ben visibile: il profilo azienda resta
// necessario al prodotto (contesto per l'AI in analisi/generazione), ma
// non è più un ostacolo all'acquisto (i dati di fatturazione li raccoglie
// Stripe stesso al checkout). Mostrato su ogni pagina finché il profilo
// resta vuoto — non c'è uno stato "già visto" da tracciare, deve restare
// visibile finché non è compilato, non sparire dopo una volta.
function ProfiloAziendaAvviso() {
  return (
    <div className="omnia-avviso-profilo">
      Il tuo profilo azienda è vuoto: compilalo per permettere a OMNIA AI di scrivere l&apos;offerta
      tecnica con i dati reali della tua impresa.{" "}
      {/* prefetch={false} sui collegamenti degli avvisi: sono in cima a ogni pagina, vedi sidebar-nav.tsx */}
      <Link href="/dashboard/omnia-ai/profilo-azienda" prefetch={false}>
        Compila il profilo azienda →
      </Link>
    </div>
  );
}

// Stessa logica del banner sopra (non bloccante, sempre visibile finché
// manca), ma per un motivo diverso e più stringente: senza codice
// destinatario o PEC non possiamo trasmettere la fattura allo SDI, quindi
// non possiamo fatturare l'abbonamento. Non blocca l'uso del servizio in
// generale — solo il download dei documenti generati, gate applicato
// server-side in downloadGaraMessaggioFile (src/app/actions/download.ts),
// non solo qui: un banner ignorabile non basta a impedire il download.
function FatturazioneAvviso() {
  return (
    <div className="omnia-avviso-profilo">
      Per poterti fatturare l&apos;abbonamento dobbiamo trasmettere la fattura allo SDI: completa il
      codice destinatario o la PEC nel profilo azienda. Finché mancano entrambi non potrai scaricare
      i documenti generati.{" "}
      <Link href="/dashboard/omnia-ai/profilo-azienda" prefetch={false}>
        Completa i dati di fatturazione →
      </Link>
    </div>
  );
}

// In cima a ogni pagina, sopra gli altri avvisi (è il più urgente: quelli
// sopra riguardano dati mancanti, questo la perdita imminente e
// irreversibile dei contenuti). Il "sono già estinti" è deliberatamente
// sempre presente, non condizionato a un saldo residuo noto: è la cosa
// che un cliente meno si aspetta, meglio dirla qui che fargliela scoprire
// riattivando.
function SolaLetturaAvviso({ dataCancellazione }: { dataCancellazione: Date }) {
  return (
    <div className="omnia-avviso-profilo">
      Il tuo abbonamento non è più attivo: l&apos;area è in sola lettura. Puoi consultare le tue
      gare, aprire le chat esistenti e scaricare i documenti già generati, ma non puoi crearne di
      nuove, avviare analisi o generare contenuti. I crediti aggiuntivi eventualmente residui si
      sono già estinti con la cessazione. Se non riattivi l&apos;abbonamento, tutti i contenuti
      verranno cancellati in modo irreversibile il{" "}
      <strong>{dataCancellazione.toLocaleDateString("it-IT")}</strong>.{" "}
      <Link href="/dashboard/omnia-ai/abbonamento" prefetch={false}>
        Riattiva abbonamento →
      </Link>
    </div>
  );
}

// Cliente in prova (gare gratuite assegnate dalla console, nessun abbonamento mai avuto). In
// cima a ogni pagina, sopra gli altri avvisi: a gare finite è la cosa più importante da
// sapere, e il pulsante porta alla pagina Abbonamento, dove i piani sono spiegati.
// Ultimi 15 giorni del prezzo pilot: quando scade e a quanto torna l'abbonamento. Non c'è se il pilot non ha
// scadenza (mesi = 0) o non è nella finestra. Sta in cima a ogni pagina finché dura la finestra.
function PilotAvviso({ promemoria, prezzoPieno, gareDopo }: { promemoria: PromemoriaPilot; prezzoPieno: number; gareDopo?: number }) {
  return (
    <div className="omnia-avviso-profilo">
      {testoPromemoriaPilot(promemoria, prezzoPieno, gareDopo)}{" "}
      <Link href="/dashboard/omnia-ai/abbonamento" prefetch={false}>
        Vai all&apos;abbonamento →
      </Link>
    </div>
  );
}

function ProvaAvviso({ gare }: { gare: GareGratuite }) {
  const { esaurite, testo } = testoAvvisoProva(gare);
  return (
    <div className="omnia-avviso-profilo">
      {testo}{" "}
      <Link href="/dashboard/omnia-ai/abbonamento" prefetch={false}>
        {esaurite ? "Scegli un abbonamento →" : "Scopri i piani →"}
      </Link>
    </div>
  );
}

// Schermata a pagina intera per l'Ufficio Gare quando non può lavorare (accesso sospeso, abbonamento cessato,
// verifica non riuscita): nessuna barra laterale, solo il motivo e il pulsante per uscire.
function SchermataFermo({ email, titolo, testo }: { email: string; titolo: string; testo: string }) {
  return (
    <div className="omnia-app-shell">
      <form action={signOut} style={{ textAlign: "right" }}>
        <button type="submit" className="omnia-btn omnia-btn-s omnia-btn-esci">
          Esci ({email})
        </button>
      </form>
      <h1 className="omnia-app-titolo">{titolo}</h1>
      <p className="omnia-app-sottotitolo">{testo}</p>
    </div>
  );
}

// Account sospeso dalla console (migrazione 0150): una pagina vuota con il motivo scritto dall'amministratore, per il
// titolare e per tutti i suoi Uffici Gare. Al titolare resta aperta solo la pagina «Abbonamento»: qui sotto si disegna
// la pagina richiesta, che è vuota per ogni altro indirizzo: durante la sospensione le pagine del lavoro di gara non
// disegnano nulla e quelle amministrative riportano alla dashboard; solo la pagina Abbonamento passa.
function SchermataSospensione({ email, sospensione, titolare, children }: { email: string; sospensione: SospensioneAccount; titolare: boolean; children: React.ReactNode }) {
  return (
    <>
      <div className="omnia-app-shell" style={titolare ? { paddingBottom: 0 } : undefined}>
        <form action={signOut} style={{ textAlign: "right" }}>
          <button type="submit" className="omnia-btn omnia-btn-s omnia-btn-esci">
            Esci ({email})
          </button>
        </form>
        <h1 className="omnia-app-titolo">{TITOLO_ACCOUNT_SOSPESO}</h1>
        <p className="omnia-app-sottotitolo" style={{ whiteSpace: "pre-line" }}>
          {sospensione.motivo}
        </p>
        <p className="omnia-app-sottotitolo">
          {titolare ? NOTA_SOSPENSIONE_TITOLARE : NOTA_SOSPENSIONE_UFFICIO_GARE}
          {titolare && (
            <>
              {" "}
              <Link href={`${RADICE_AREA}/abbonamento`} prefetch={false}>Vai all&apos;abbonamento →</Link>
            </>
          )}
        </p>
      </div>
      {titolare && children}
    </>
  );
}

// L'area riservata vista dall'Ufficio Gare: stessa dashboard del titolare ma con il solo menu delle gare, senza
// campanella né menu del profilo, senza gli avvisi amministrativi (profilo azienda, fatturazione, pilot) e con
// l'abbonamento, le gare e i crediti letti sul TITOLARE (l'Ufficio Gare non ha accesso a quelle tabelle).
async function VistaUfficioGare({ user, contesto, children }: { user: User; contesto: ContestoAccount; children: React.ReactNode }) {
  const email = user.email ?? "";
  if (contesto.sospeso) {
    return <SchermataFermo email={email} titolo="Accesso sospeso" testo={MESSAGGIO_UFFICIO_GARE_SOSPESO} />;
  }

  const admin = createAdminClient();
  const stato = await getOmniaAiAccessState(contesto.accountId, admin);

  if (stato.stato === "cessato") {
    // Vicolo cieco: l'Ufficio Gare non può fare nulla finché il titolare non riattiva. Al titolare parte l'email.
    avvisaTitolareDopoLaRisposta({ contesto, emailUfficioGare: user.email, motivo: "abbonamento_non_attivo" });
    return <SchermataFermo email={email} titolo="Abbonamento non attivo" testo={MESSAGGIO_UFFICIO_GARE_ABBONAMENTO_NON_ATTIVO} />;
  }

  // Fase B4 (grado 2): con RADAR_UFFICIO_GARE acceso (staging o deploy di produzione, interruttori-b4.ts) e il Radar visibile per l'impresa, anche la voce «Opportunità». A
  // interruttore spento nessuna lettura in più; acceso, radarNelMenu passa dalla cache dei dati (come per il titolare).
  const [{ data: company }, conOpportunita] = await Promise.all([
    admin.from("companies").select("ragione_sociale").eq("user_id", contesto.accountId).maybeSingle<{ ragione_sociale: string | null }>(),
    ufficioGareRadarAttivo(process.env) ? radarNelMenu(contesto.accountId) : Promise.resolve(false),
  ]);

  const avviso =
    stato.stato === "sola_lettura"
      ? `${MESSAGGIO_UFFICIO_GARE_ABBONAMENTO_NON_ATTIVO} Se l'abbonamento non viene riattivato, tutti i contenuti verranno cancellati il ${stato.dataCancellazioneContenuti.toLocaleDateString("it-IT")}.`
      : stato.stato === "prova"
        ? stato.gare.rimanenti <= 0
          ? MESSAGGIO_UFFICIO_GARE_GARE_FINITE
          : testoAvvisoProva(stato.gare).testo
        : null;

  return (
    <DashboardShell
      nomeSaluto={email}
      email={email}
      nomeAzienda={company?.ragione_sociale ?? null}
      voci={conOpportunita ? vociConOpportunita(VOCI_MENU_UFFICIO_GARE) : VOCI_MENU_UFFICIO_GARE}
      ufficioGare
      avvisi={avviso ? <div className="omnia-avviso-profilo">{avviso}</div> : undefined}
    >
      {children}
    </DashboardShell>
  );
}

// Il layout vero e proprio (chi è, che schermata mostrare). Lo avvolge OmniaAiLayout, che aggiunge il segnale di presenza.
async function LayoutInterno({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  // Chi è: il titolare (tutto come sempre) o l'Ufficio Gare (vista ridotta). Un errore nel capirlo NON si
  // tratta come «titolare»: si ferma, per non aprire le pagine amministrative a chi non deve vederle.
  let sessione;
  try {
    sessione = await leggiSessioneAccountPerPagina();
  } catch (e) {
    if (e instanceof ErroreContestoAccount) {
      return <SchermataFermo email="" titolo="Verifica non riuscita" testo={MESSAGGIO_UFFICIO_GARE_VERIFICA_NON_RIUSCITA} />;
    }
    throw e;
  }
  if (!sessione) {
    redirect("/login");
  }
  const { user, contesto } = sessione;

  // Account sospeso: prima di tutto il resto (anche dell'abbonamento cessato e della vista dell'Ufficio Gare).
  if (sessione.sospensione) {
    return (
      <SchermataSospensione email={user.email ?? ""} sospensione={sessione.sospensione} titolare={contesto.ruolo === "titolare"}>
        {children}
      </SchermataSospensione>
    );
  }

  if (contesto.ruolo === "ufficio_gare") {
    return (
      <VistaUfficioGare user={user} contesto={contesto}>
        {children}
      </VistaUfficioGare>
    );
  }

  // Tre letture indipendenti in parallelo invece che una dopo l'altra (ogni lettura è un giro fino al database): stato
  // dell'abbonamento, dati dell'azienda per saluto e avvisi, offerta pilot acquistata. Il pilot si legge sempre ma vale
  // solo con l'abbonamento attivo (come prima); la lettura non solleva mai errori (in caso di problemi restituisce null).
  // La quarta lettura (voce «Opportunità» di Tender Intelligence) passa dalla cache dei dati: a modulo spento non tocca il database.
  const [conOpportunita, stato, { data: company }, pilotAcquistato] = await Promise.all([
    radarNelMenu(user.id),
    getOmniaAiAccessState(user.id, supabase),
    supabase
      .from("companies")
      .select("ragione_sociale, partita_iva, indirizzo, codice_sdi, pec")
      .eq("user_id", user.id)
      .maybeSingle<{
        ragione_sociale: string | null;
        partita_iva: string | null;
        indirizzo: string | null;
        codice_sdi: string | null;
        pec: string | null;
      }>(),
    leggiPilotAcquistato(user.id),
  ]);

  if (stato.stato === "cessato") {
    const admin = createAdminClient();
    const legalDocuments = await getCurrentOmniaAiLegalDocuments(admin);
    const [catalogo, offertaPilot, offertaPiattaforma, pacchettiGare] = await Promise.all([getCatalogoPiani(), leggiOffertaPilotAperta(user.id), leggiOffertaPiattaformaAperta(user.id, admin), leggiPacchettiAcquistabili(user.id, admin)]);
    // se c'è un'offerta riservata a questo cliente, il suo piano mostra il prezzo pilot
    const vista = applicaPilotAlCatalogo(PIANI_ORDINE.map((slug) => catalogo[slug]), offertaPilot);

    return (
      <div className="omnia-app-shell">
        {/* In questa pagina non c'è né la barra laterale né il menu del profilo: senza questo
            pulsante un cliente senza abbonamento non avrebbe modo di uscire. */}
        <form action={signOut} style={{ textAlign: "right" }}>
          <button type="submit" className="omnia-btn omnia-btn-s omnia-btn-esci">
            Esci ({user.email})
          </button>
        </form>
        <h1 className="omnia-app-titolo">
          {stato.avevaAbbonamento ? "Riattiva OMNIA AI" : "Attiva OMNIA AI"}
        </h1>
        <p className="omnia-app-sottotitolo">
          {stato.avevaAbbonamento
            ? "Il tuo precedente abbonamento è cessato e i contenuti sono stati cancellati. Scegli un piano per ricominciare."
            : "Scegli il piano più adatto al numero di gare a cui partecipi ogni mese. L'abbonamento si rinnova automaticamente; puoi disdirlo quando vuoi dalla tua area riservata."}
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

  // Offerta pilot acquistata: negli ultimi 15 giorni un promemoria sempre visibile.
  const pilot = stato.stato === "attivo" ? pilotAcquistato : null;
  const promemoriaDelPilot = pilot ? promemoriaPilot(pilot, new Date()) : null;

  const profiloIncompleto =
    !company?.ragione_sociale || !company?.partita_iva || !company?.indirizzo;
  const fatturazioneIncompleta = !company?.codice_sdi && !company?.pec;

  return (
    <DashboardShell
      nomeSaluto={company?.ragione_sociale || user.email || ""}
      email={user.email ?? ""}
      nomeAzienda={company?.ragione_sociale ?? null}
      voci={conOpportunita ? vociConOpportunita(VOCI_MENU_TITOLARE) : undefined}
      avvisi={
        <>
          {pilot && promemoriaDelPilot && pilot.prezzoPienoCentesimi !== null && <PilotAvviso promemoria={promemoriaDelPilot} prezzoPieno={pilot.prezzoPienoCentesimi} gareDopo={pilot.gareIncluse !== null ? PIANI[pilot.piano].gareIncluse : undefined} />}
          {stato.stato === "prova" && <ProvaAvviso gare={stato.gare} />}
          {stato.stato === "sola_lettura" && (
            <SolaLetturaAvviso dataCancellazione={stato.dataCancellazioneContenuti} />
          )}
          {fatturazioneIncompleta && <FatturazioneAvviso />}
          {profiloIncompleto && <ProfiloAziendaAvviso />}
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}

// Segnale di presenza (migrazione 0094): UN solo punto, per tutte le schermate dell'area riservata (titolare, Ufficio Gare,
// schermata di attivazione, schermate «ferme»). Non mostra niente.
export default function OmniaAiLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PresenzaBattito />
      <LayoutInterno>{children}</LayoutInterno>
    </>
  );
}
