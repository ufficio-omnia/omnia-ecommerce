import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { createStripeClient } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { recordLegalAcceptances, type BuyerType } from "@/lib/legal-acceptance";
import { recordOmniaAiLegalAcceptances } from "@/lib/omnia-ai-legal";
import { PACCHETTI_CREDITI, type PacchettoCreditiSlug } from "@/lib/omnia-ai-plans";
import { offertaDaLookupKey } from "@/lib/omnia-ai-stripe-prices";
import { rilevaCambioPianoLavoro } from "@/lib/piano-lavoro-offerta-calcoli";
import { notificaCambioPianoLavoroAbbonamento } from "@/lib/omnia-ai-email-piano-lavoro";
import { getOmniaAiBaseUrl } from "@/lib/omnia-ai-request";
import { creaNotifica } from "@/lib/omnia-ai-notifiche";
import { registraAcquistoPilot } from "@/lib/omnia-ai-pilot";
import { accreditaPacchettoGare, registraAcquistoOffertaPiattaforma } from "@/lib/omnia-ai-offerta-piattaforma";
import { collegaIncassiASubscription, registraIncassoDaFattura, schemaAssente } from "@/lib/omnia-ai-incassi";
import {
  notificaCambioMetodoPagamento,
  notificaCambioProgrammato,
  notificaCreditiAcquistati,
  notificaMancatoPagamento,
  notificaNuovoAbbonamento,
  notificaPagamentoRicevuto,
  notificaVariazioniAbbonamento,
} from "@/lib/omnia-ai-email-webhook";
import { nuovoMetodoDaAbbonamento, nuovoMetodoDaCliente } from "@/lib/omnia-ai-email-eventi-calcoli";
import { notificaRevisioneUmana, type RigaRevisione } from "@/lib/omnia-ai-email-revisione";
import { registraPagamentoPianoLavoro } from "@/lib/piano-lavoro-acquisto";
import { registraPagamentoCopertina } from "@/lib/copertina-acquisto";
import { estinguiPacchetti, registraPagamentoPacchetto } from "@/lib/pacchetti-servizi";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  // Un solo endpoint, due account Stripe (e-commerce live, OMNIA AI di
  // prova): la firma va verificata con IL secret giusto per chi ha
  // davvero mandato l'evento, e non c'è modo di saperlo prima di
  // verificarla. constructEvent è una verifica HMAC pura sul secret, non
  // una chiamata API — funziona con qualunque client, il tentativo con
  // l'altro secret dopo un fallimento non ha effetti collaterali.
  const stripe = createStripeClient();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    try {
      event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET_OMNIA_AI!);
    } catch (err) {
      console.error("Firma webhook Stripe non valida:", err);
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }
  }

  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session, event.id);
      break;
    // Questo account Stripe crea una Subscription SOLO per gli
    // abbonamenti OMNIA AI: l'e-commerce è sempre mode:"payment", non
    // genera mai questi due eventi. Nessuna discriminazione necessaria.
    case "customer.subscription.updated":
      await handleOmniaAiSubscriptionUpdated(event.data.object as Stripe.Subscription, event.livemode, event.id, event.data.previous_attributes as Partial<Stripe.Subscription> | undefined);
      break;
    // Il cliente cambia il metodo di pagamento dal portale di Stripe: l'evento arriva sul cliente
    // (metodo predefinito per le fatture) e/o sull'abbonamento. Conta solo se prima ce n'era un altro:
    // l'impostazione iniziale, nel checkout, non è un cambio. Un'email sola, anche se arrivano entrambi.
    case "customer.updated": {
      const cliente = event.data.object as Stripe.Customer;
      const metodoId = nuovoMetodoDaCliente(cliente, event.data.previous_attributes as Partial<Stripe.Customer> | undefined);
      if (metodoId) {
        await notificaCambioMetodoPagamento({ admin: createAdminClient(), livemode: event.livemode, eventoId: event.id, stripeCustomerId: cliente.id, metodoId });
      }
      break;
    }
    case "customer.subscription.deleted":
      await handleOmniaAiSubscriptionDeleted(event.data.object as Stripe.Subscription, event.livemode);
      break;
    // Cambio piano programmato (downgrade, mai immediato): questi tre
    // eventi coprono la creazione della schedule, ogni sua modifica (compresa
    // l'entrata nella nuova fase, che aggiorna anche la Subscription — vedi
    // sopra) e l'annullamento prima che scatti.
    case "subscription_schedule.created":
    case "subscription_schedule.updated":
    case "subscription_schedule.released":
      await handleOmniaAiSubscriptionScheduleEvent(event.data.object as Stripe.SubscriptionSchedule, event.livemode, event.id);
      break;
    // Evento in tempo reale (non una verifica giornaliera come le
    // scadenze): un tentativo di addebito del rinnovo fallito. Lo stato
    // locale della subscription (scaduto/past_due) arriva comunque, a
    // parte, da customer.subscription.updated — qui serve solo avvisare
    // il cliente subito.
    case "invoice.payment_failed":
      await handleOmniaAiInvoicePaymentFailed(event.data.object as Stripe.Invoice, event.livemode, event.id);
      break;
    // Un pagamento di abbonamento andato a buon fine (primo pagamento, rinnovo,
    // conguaglio di cambio piano): diventa una riga di omnia_ai_incassi, base dei
    // ricavi e della fatturazione nella console. Ogni evento è una richiesta
    // a sé: un errore qui non tocca gli altri eventi. Un errore transitorio del
    // database risponde 500 così Stripe riprova (la riga è idempotente per
    // fattura); una tabella non ancora creata (migrazione 0078) NO, altrimenti
    // Stripe riproverebbe per giorni — gli incassi mancanti si recuperano col
    // backfill (scripts/backfill-incassi-stripe.ts).
    case "invoice.paid": {
      const esito = await registraIncassoDaFattura(createAdminClient(), event.data.object as Stripe.Invoice, event.livemode);
      if (esito.stato === "errore") {
        console.error("Webhook Stripe (incasso AI): registrazione non riuscita", esito.messaggio);
        return NextResponse.json({ error: "Incasso non registrato" }, { status: 500 });
      }
      if (esito.stato === "tabella_assente") {
        console.error("Webhook Stripe (incasso AI): tabella omnia_ai_incassi assente, eseguire la migrazione 0078. Incasso non registrato:", (event.data.object as Stripe.Invoice).id);
      }
      // Al cliente: pagamento ricevuto (primo pagamento, rinnovi e conguagli). Mai bloccante, e mai
      // doppia (registro delle email): un evento reinviato da Stripe non rimanda l'email.
      await notificaPagamentoRicevuto({ admin: createAdminClient(), livemode: event.livemode, eventoId: event.id, invoice: event.data.object as Stripe.Invoice });
      break;
    }
  }

  return NextResponse.json({ received: true });
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session, eventoId: string) {
  // Discriminatore esplicito nei metadata: un abbonamento OMNIA AI ha un
  // percorso di creazione completamente diverso (mode:"subscription",
  // nessun productId/buyerType/dati di fatturazione propri — quelli li
  // raccoglie Stripe). Il ramo e-commerce sotto resta invariato.
  if (session.metadata?.tipo === "omnia_ai_abbonamento") {
    await handleOmniaAiSubscriptionCheckoutCompleted(session, eventoId);
    return;
  }

  // Revisione umana della relazione tecnica (pagamento una tantum): la richiesta diventa «pagata» solo qui.
  if (session.metadata?.tipo === "omnia_ai_revisione") {
    await handleOmniaAiRevisioneCompleted(session, eventoId);
    return;
  }

  // Acquisto singolo del piano di lavoro di una gara (pagamento una tantum): l'acquisto diventa «pagato» solo qui.
  if (session.metadata?.tipo === "omnia_ai_piano_lavoro") {
    await registraPagamentoPianoLavoro({ admin: createAdminClient(), sessione: session, eventoId });
    return;
  }

  // Acquisto della copertina della relazione tecnica di una gara (pagamento una tantum): l'acquisto diventa «pagato» solo qui.
  if (session.metadata?.tipo === "omnia_ai_copertina") {
    await registraPagamentoCopertina({ admin: createAdminClient(), sessione: session, eventoId });
    return;
  }

  // Pacchetto prepagato di servizi aggiuntivi (pagamento una tantum): l'acquisto diventa «pagato» e le unità si accreditano solo qui.
  // Se il database non risponde (registrazione o accredito non riusciti) si risponde 500 e Stripe riprova: l'accredito è idempotente.
  if (session.metadata?.tipo === "omnia_ai_pacchetto") {
    const esito = await registraPagamentoPacchetto({ admin: createAdminClient(), sessione: session, eventoId });
    if (esito.esito === "errore") throw new Error(`Pacchetto non registrato (${esito.motivo ?? "errore"}): Stripe riprova`);
    return;
  }

  // Pacchetto di gare dedicato (offerta «piattaforma + pacchetti», migrazione 0148), comprato dopo il primo abbonamento: le gare
  // vanno nel saldo crediti. Se il database non risponde si lancia un errore (500) e Stripe riprova: l'accredito è idempotente.
  if (session.metadata?.tipo === "omnia_ai_pacchetto_gare") {
    const userId = session.metadata.userId;
    const pacchettoGareId = session.metadata.pacchettoGareId;
    if (!userId || !pacchettoGareId) {
      console.error("Webhook Stripe (pacchetto gare): dati mancanti nella sessione", session.id);
      return;
    }
    await accreditaPacchettoGare({ admin: createAdminClient(), userId, pacchettoId: pacchettoGareId, stripeSessionId: session.id });
    return;
  }

  // Stesso discriminatore, per l'acquisto una tantum di crediti
  // aggiuntivi (mode:"payment", non subscription): nessun productId né
  // dati di fatturazione propri, li raccoglie lo stesso checkout
  // dell'abbonamento a monte.
  if (session.metadata?.tipo === "omnia_ai_crediti") {
    await handleOmniaAiCreditsCheckoutCompleted(session, eventoId);
    return;
  }

  const email = session.customer_email?.trim().toLowerCase();
  const metadata = session.metadata;

  if (!email || !metadata?.productId) {
    console.error("Webhook Stripe: dati mancanti nella sessione", session.id);
    return;
  }

  const {
    productId,
    ragioneSociale,
    partitaIva,
    codiceFiscale,
    indirizzo,
    codiceSdi,
    pec,
    buyerType: buyerTypeRaw,
    acceptCondizioniPrivacy,
    acceptEsecuzioneImmediata,
    acceptClausoleSpecifiche,
    acceptedAt,
    acceptIp,
    acceptUserAgent,
    condizioniVenditaDocId,
    condizioniVenditaVersion,
    privacyPolicyDocId,
    privacyPolicyVersion,
  } = metadata;

  const buyerType: BuyerType = buyerTypeRaw === "consumatore" ? "consumatore" : "azienda";

  const admin = createAdminClient();

  // Idempotenza: Stripe può reinviare lo stesso evento più volte.
  const { data: existingOrder } = await admin
    .from("orders")
    .select("id")
    .eq("stripe_session_id", session.id)
    .maybeSingle();

  if (existingOrder) return;

  const { data: product } = await admin
    .from("products")
    .select("id, title")
    .eq("id", productId)
    .single();

  if (!product) {
    console.error("Webhook Stripe: prodotto non trovato", productId);
    return;
  }

  // L'importo da registrare è quello effettivamente addebitato da Stripe
  // (bloccato al momento della creazione della sessione, con l'eventuale
  // sconto già applicato allora), non il prezzo attuale del prodotto —
  // che nel frattempo potrebbe essere cambiato.
  const amountCharged = (session.amount_total ?? 0) / 100;

  const { error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: false,
  });

  if (createError && !/already.*registered|already exists/i.test(createError.message)) {
    console.error("Webhook Stripe: errore creazione account", createError);
    return;
  }

  const { data: profile, error: profileError } = await admin
    .from("users")
    .select("id")
    .eq("email", email)
    .single();

  if (profileError || !profile) {
    console.error("Webhook Stripe: errore recupero profilo", profileError);
    return;
  }

  const { data: authUser } = await admin.auth.admin.getUserById(profile.id);
  const needsActivation = !authUser?.user?.email_confirmed_at;

  await admin.from("companies").upsert(
    {
      user_id: profile.id,
      buyer_type: buyerType,
      ragione_sociale: ragioneSociale,
      partita_iva: buyerType === "azienda" ? partitaIva : null,
      codice_fiscale: buyerType === "consumatore" ? codiceFiscale : null,
      indirizzo,
      codice_sdi: codiceSdi || null,
      pec: pec || null,
    },
    { onConflict: "user_id" },
  );

  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      user_id: profile.id,
      product_id: product.id,
      status: "pagato",
      payment_method: "carta",
      total_amount: amountCharged,
      stripe_session_id: session.id,
    })
    .select("id")
    .single();

  if (orderError || !order) {
    console.error("Webhook Stripe: errore creazione ordine", orderError);
    return;
  }

  // L'accettazione era stata catturata (IP, user agent, versioni dei
  // documenti) al momento del checkout, prima del redirect a Stripe: qui
  // la registriamo nella stessa operazione che crea l'ordine carta, che
  // per il pagamento con carta è proprio questo webhook.
  if (
    condizioniVenditaDocId &&
    condizioniVenditaVersion &&
    privacyPolicyDocId &&
    privacyPolicyVersion
  ) {
    const acceptanceResult = await recordLegalAcceptances({
      admin,
      orderId: order.id,
      userId: profile.id,
      buyerType,
      input: {
        condizioniEPrivacy: acceptCondizioniPrivacy === "true",
        esecuzioneImmediata: acceptEsecuzioneImmediata === "true",
        clausoleSpecifiche: acceptClausoleSpecifiche === "true",
      },
      documents: {
        condizioniVendita: {
          id: condizioniVenditaDocId,
          version: Number(condizioniVenditaVersion),
        },
        privacyPolicy: {
          id: privacyPolicyDocId,
          version: Number(privacyPolicyVersion),
        },
      },
      ip: acceptIp || null,
      userAgent: acceptUserAgent || null,
      acceptedAt: acceptedAt || new Date().toISOString(),
    });

    if (acceptanceResult.error) {
      console.error(
        "Webhook Stripe: errore registrazione accettazioni legali",
        acceptanceResult.error,
        "ordine",
        order.id,
      );
    }
  } else {
    console.error(
      "Webhook Stripe: metadata accettazioni legali mancanti per l'ordine",
      order.id,
    );
  }

  await sendEmail({
    to: ADMIN_EMAIL,
    subject: `Nuovo ordine (carta): ${product.title}`,
    html: `
      <p><strong>Nuovo ordine ricevuto</strong></p>
      <p>Numero ordine: ${order.id.slice(0, 8)}</p>
      <p>Metodo di pagamento: carta (Stripe)</p>
      <p>Documento acquistato: ${product.title}</p>
      <p>Importo (IVA inclusa): ${amountCharged.toLocaleString("it-IT", { style: "currency", currency: "EUR" })}</p>
      <p><strong>Cliente</strong></p>
      <p>Email: ${email}</p>
      <p>Tipo acquirente: ${buyerType === "azienda" ? "Azienda/libero professionista" : "Privato consumatore"}</p>
      <p>Ragione sociale/Nome: ${ragioneSociale}</p>
      <p>Partita IVA: ${partitaIva || "—"}</p>
      <p>Codice fiscale: ${codiceFiscale || "—"}</p>
      <p>Indirizzo: ${indirizzo}</p>
      <p>Codice SDI: ${codiceSdi || "—"}</p>
      <p>PEC: ${pec || "—"}</p>
    `,
  });

  const legalNote =
    condizioniVenditaVersion && privacyPolicyVersion
      ? `<p style="margin-top:16px;">Hai accettato le
          <a href="${siteUrl}/documenti-legali/condizioni-vendita/${condizioniVenditaVersion}">Condizioni generali di vendita (versione ${condizioniVenditaVersion})</a>
          e preso visione della
          <a href="${siteUrl}/documenti-legali/privacy-policy/${privacyPolicyVersion}">Privacy policy (versione ${privacyPolicyVersion})</a>.
          ${
            buyerType === "consumatore"
              ? "Hai inoltre richiesto espressamente l'esecuzione immediata della fornitura, con conseguente perdita del diritto di recesso."
              : ""
          }
        </p>`
      : "";

  if (needsActivation) {
    const { error: otpError } = await admin.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${siteUrl}/auth/callback?next=/imposta-password`,
      },
    });

    if (otpError) {
      console.error("Webhook Stripe: errore invio email di attivazione", otpError);
    }
  } else {
    await sendEmail({
      to: email,
      subject: "Il tuo documento è pronto per il download",
      html: `<p>Il pagamento è stato confermato.</p><p>Il documento <strong>${product.title}</strong> è ora disponibile nella tua area riservata.</p><p><a href="${siteUrl}/dashboard">Vai alla dashboard</a></p>${legalNote}`,
    });
  }
}

// L'enum locale subscription_status ha solo attivo/scaduto/annullato,
// nessun valore "sospeso" dedicato: past_due/unpaid/incomplete/paused
// (pagamento fallito, in fase di riaddebito) ricadono su "scaduto", la
// lettura più vicina — hasActiveSubscription() nega l'accesso finché lo
// stato non torna "attivo", producendo la sospensione richiesta dalla
// clausola 8 delle condizioni di abbonamento senza bisogno di un nuovo
// valore enum.
function mapStripeSubscriptionStatus(
  status: Stripe.Subscription.Status,
): "attivo" | "scaduto" | "annullato" {
  if (status === "active" || status === "trialing") return "attivo";
  if (status === "canceled") return "annullato";
  return "scaduto";
}

async function handleOmniaAiSubscriptionCheckoutCompleted(session: Stripe.Checkout.Session, eventoId: string) {
  const metadata = session.metadata;
  const planSlug = metadata?.planSlug;
  const stripeSubscriptionId =
    typeof session.subscription === "string" ? session.subscription : session.subscription?.id;

  if (!planSlug || !stripeSubscriptionId) {
    console.error(
      "Webhook Stripe (abbonamento AI): dati mancanti nella sessione",
      session.id,
    );
    return;
  }

  const admin = createAdminClient();

  // Idempotenza granulare: un evento rielaborato (retry Stripe, o
  // riprocessato a mano dopo un problema transitorio — es. la
  // registrazione delle accettazioni fallita per una tabella non ancora
  // esistente) non deve limitarsi a saltare tutto se la riga subscriptions
  // esiste già. Va comunque ritentata la registrazione delle accettazioni
  // legali: perderla in modo permanente per un problema temporaneo non è
  // accettabile su un dato che prova il consenso contrattuale. Se la riga
  // esiste già, anche user_id viene da lì — mai da metadata, che per il
  // percorso anonimo non lo porta affatto.
  const { data: existing } = await admin
    .from("subscriptions")
    .select("id, user_id")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .maybeSingle<{ id: string; user_id: string }>();

  let subscriptionRowId = existing?.id;
  let userId = existing?.user_id ?? metadata?.userId;

  // Attivazione dell'account inviata SOLO al momento della creazione
  // (mai su un evento rielaborato: l'account a quel punto esiste già,
  // rimandare la stessa email non avrebbe senso).
  let justCreatedEmail: string | null = null;
  // per l'email all'ufficio: questa consegna ha creato la riga dell'abbonamento (non è un evento
  // rielaborato) e, se sì, anche l'account del cliente
  let abbonamentoCreatoOra = false;
  let accountCreatoOra = false;

  if (!subscriptionRowId) {
    if (!userId) {
      // Percorso anonimo: nessun account già collegato in metadata —
      // stesso identico schema di handleCheckoutCompleted sopra
      // (e-commerce), crea l'account se non esiste, altrimenti lo trova.
      const email = session.customer_email?.trim().toLowerCase();
      if (!email) {
        console.error(
          "Webhook Stripe (abbonamento AI): email mancante per il percorso anonimo",
          session.id,
        );
        return;
      }

      // email_confirm: true (non false come nell'e-commerce): qui non
      // vogliamo l'email nativa "Confirm signup" di Supabase — il suo
      // link usa sempre il Site URL del progetto, un valore fisso unico
      // per tutto il progetto (impostato su app.omniaitalia.com), non
      // consapevole di zona. Per la zona AI usiamo sempre e solo la
      // nostra email di attivazione (signInWithOtp più sotto, costruita
      // con getOmniaAiBaseUrl) — bug reale osservato in pratica: il
      // cliente riceveva ENTRAMBE le email e cliccando quella nativa
      // finiva su app.omniaitalia.com invece che su omnia-ai.it.
      const { error: createError } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
      });

      // createUser non modifica un utente già esistente: se fallisce per
      // questo motivo, isAccountNuovo resta false e più sotto si ricade
      // sul controllo di email_confirmed_at dell'account preesistente.
      let isAccountNuovo = false;

      if (createError) {
        if (!/already.*registered|already exists/i.test(createError.message)) {
          console.error("Webhook Stripe (abbonamento AI): errore creazione account", createError);
          return;
        }
      } else {
        isAccountNuovo = true;
      }

      const { data: profile, error: profileError } = await admin
        .from("users")
        .select("id")
        .eq("email", email)
        .single<{ id: string }>();

      if (profileError || !profile) {
        console.error("Webhook Stripe (abbonamento AI): errore recupero profilo", profileError);
        return;
      }

      userId = profile.id;

      // Un account appena creato con email_confirm:true ha
      // email_confirmed_at già valorizzato (nessuna vera conferma
      // avvenuta, solo la soppressione dell'email nativa) — non è quindi
      // un segnale utilizzabile per capire se serve l'attivazione:
      // isAccountNuovo lo sostituisce in quel caso. Per un account
      // preesistente (mai toccato da questa creazione) resta invece il
      // segnale giusto: nullo finché non ha mai impostato una password.
      accountCreatoOra = isAccountNuovo;
      const { data: authUser } = await admin.auth.admin.getUserById(userId);
      const needsActivation = isAccountNuovo || !authUser?.user?.email_confirmed_at;
      if (needsActivation) justCreatedEmail = email;
    }

    if (!userId) return;

    // Mai fidarsi solo del payload dell'evento per stato/periodo: si
    // rilegge la subscription da Stripe. items.data[0] perché c'è sempre
    // un solo line item (un piano, quantity 1) — current_period_start/end
    // in Stripe non sono più sull'oggetto Subscription, vivono qui.
    const stripe = createStripeClient("omnia-ai");
    const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    const item = subscription.items.data[0];
    const stripeCustomerId =
      typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;

    const rigaSubscription = {
      user_id: userId,
      plan: planSlug,
      status: mapStripeSubscriptionStatus(subscription.status),
      stripe_subscription_id: stripeSubscriptionId,
      stripe_customer_id: stripeCustomerId,
      current_period_start: item ? new Date(item.current_period_start * 1000).toISOString() : null,
      current_period_end: item ? new Date(item.current_period_end * 1000).toISOString() : null,
      cancel_at_period_end: subscription.cancel_at_period_end,
    };

    // Il piano di lavoro incluso nell'abbonamento (opzione del checkout), con la versione e l'impronta delle avvertenze accettate: colonne
    // della migrazione 0101. Il prezzo Stripe resta la fonte vera (lo riscrive customer.subscription.updated).
    const pianoLavoroIncluso = metadata?.pianoLavoro === "1";
    const colonnePianoLavoro = pianoLavoroIncluso
      ? {
          piano_lavoro: true,
          piano_lavoro_condizioni_versione: Number(metadata?.pianoLavoroCondizioniVersione) || null,
          piano_lavoro_condizioni_hash: metadata?.pianoLavoroCondizioniHash || null,
        }
      : {};

    // livemode: l'abbonamento è di prova? (colonna della migrazione 0078; se non
    // è ancora stata eseguita si crea la riga come sempre, senza.)
    let creazione = await admin
      .from("subscriptions")
      .insert({ ...rigaSubscription, livemode: session.livemode, ...colonnePianoLavoro })
      .select("id")
      .single();
    if (creazione.error && schemaAssente(creazione.error) && pianoLavoroIncluso) {
      // migrazione 0101 non eseguita: l'abbonamento si crea lo stesso (il cliente ha pagato), ma si dice che il piano di lavoro non è registrato
      console.error("Webhook Stripe (abbonamento AI): migrazione 0101 non eseguita, il piano di lavoro dell'abbonamento NON è stato registrato", stripeSubscriptionId);
      creazione = await admin
        .from("subscriptions")
        .insert({ ...rigaSubscription, livemode: session.livemode })
        .select("id")
        .single();
    }
    if (creazione.error && schemaAssente(creazione.error)) {
      creazione = await admin.from("subscriptions").insert(rigaSubscription).select("id").single();
    }
    const { data: sub, error: subError } = creazione;

    if (subError || !sub) {
      console.error("Webhook Stripe (abbonamento AI): errore creazione subscription", subError);
      return;
    }

    subscriptionRowId = sub.id;
    abbonamentoCreatoOra = true;

    // Il primo pagamento (invoice.paid) può essere arrivato prima di questa
    // riga: i suoi incassi restano senza utente finché non si agganciano qui.
    await collegaIncassiASubscription(admin, stripeSubscriptionId, userId);
  }

  if (!subscriptionRowId || !userId) return;

  // Offerta pilot: se la sessione nasceva da un'offerta riservata (metadata scritti dal checkout), la si
  // segna acquistata, con la fine del prezzo pilot letta da Stripe. Idempotente, e un errore qui non
  // deve impedire di registrare le accettazioni legali qui sotto.
  if (metadata?.pilotOffertaId) {
    try {
      await registraAcquistoPilot({ stripe: createStripeClient("omnia-ai"), offertaId: metadata.pilotOffertaId, userId, stripeSubscriptionId });
    } catch (e) {
      console.error("Webhook Stripe (abbonamento AI): registrazione dell'offerta pilot fallita", e instanceof Error ? e.message : e);
    }
  }

  // Offerta dedicata «piattaforma + pacchetti» (migrazione 0148): l'offerta si lega a questo abbonamento (da qui le gare
  // incluse del mese sono zero) e le gare del pacchetto pagato insieme vanno nel saldo. Un errore del database NON ferma il
  // resto (accettazioni legali, email): si rilancia alla fine, così il webhook risponde 500 e Stripe riprova (tutto idempotente).
  let erroreOffertaPiattaforma: unknown = null;
  if (metadata?.offertaPiattaformaId) {
    try {
      await registraAcquistoOffertaPiattaforma({ admin, offertaId: metadata.offertaPiattaformaId, userId, stripeSubscriptionId });
      if (metadata.pacchettoGareId) await accreditaPacchettoGare({ admin, userId, pacchettoId: metadata.pacchettoGareId, stripeSessionId: session.id });
    } catch (e) {
      console.error("Webhook Stripe (abbonamento AI): registrazione dell'offerta piattaforma fallita, Stripe riproverà", e instanceof Error ? e.message : e);
      erroreOffertaPiattaforma = e;
    }
  }

  const {
    condizioniAbbonamentoDocId,
    condizioniAbbonamentoVersion,
    privacyPolicyDocId,
    privacyPolicyVersion,
    allegatoADocId,
    allegatoAVersion,
    acceptedAt,
    acceptIp,
    acceptUserAgent,
  } = metadata;

  if (
    condizioniAbbonamentoDocId &&
    condizioniAbbonamentoVersion &&
    privacyPolicyDocId &&
    privacyPolicyVersion
  ) {
    const acceptanceResult = await recordOmniaAiLegalAcceptances({
      admin,
      subscriptionId: subscriptionRowId,
      userId,
      documents: {
        condizioniAbbonamento: {
          id: condizioniAbbonamentoDocId,
          version: Number(condizioniAbbonamentoVersion),
        },
        privacyPolicy: { id: privacyPolicyDocId, version: Number(privacyPolicyVersion) },
        // assente nelle sessioni di checkout create prima della v2 delle condizioni
        allegatoA: allegatoADocId && allegatoAVersion ? { id: allegatoADocId, version: Number(allegatoAVersion) } : null,
      },
      ip: acceptIp || null,
      userAgent: acceptUserAgent || null,
      acceptedAt: acceptedAt || new Date().toISOString(),
    });

    if (acceptanceResult.error) {
      console.error(
        "Webhook Stripe (abbonamento AI): errore registrazione accettazioni legali",
        acceptanceResult.error,
        "subscription",
        subscriptionRowId,
      );
    }
  } else {
    console.error(
      "Webhook Stripe (abbonamento AI): metadata accettazioni legali mancanti per l'abbonamento",
      subscriptionRowId,
    );
  }

  // Terzo tentativo, dopo due bug reali osservati in test: prima
  // l'email nativa di Supabase (dominio fisso), poi signInWithOtp +
  // /auth/callback (redirect_to consegnato come frammento URL, leggibile
  // solo da un client configurato per flusso "implicit" — il nostro
  // client browser condiviso è configurato "pkce" per gli altri flussi,
  // GoTrue scarta il frammento perché in contrasto col flusso atteso).
  //
  // generateLink non invia nulla da solo (a differenza di
  // signInWithOtp): restituisce hashed_token, che usiamo per costruire
  // NOI il link verso /attiva-account, dentro una email NOSTRA — stesso
  // schema che Supabase raccomanda per le email di attivazione
  // personalizzate. /attiva-account chiama poi verifyOtp({token_hash,
  // type}) direttamente: nessun frammento, nessun code PKCE, nessuna
  // dipendenza dal flowType del client — token_hash viaggia come normale
  // parametro di query.
  if (justCreatedEmail) {
    const baseUrl = getOmniaAiBaseUrl();
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: justCreatedEmail,
    });

    if (linkError || !linkData?.properties?.hashed_token) {
      console.error(
        "Webhook Stripe (abbonamento AI): errore generazione link di attivazione",
        linkError,
      );
    } else {
      const activationUrl = `${baseUrl}/attiva-account?token_hash=${encodeURIComponent(linkData.properties.hashed_token)}&type=magiclink&next=${encodeURIComponent("/imposta-password")}`;

      await sendEmail({
        to: justCreatedEmail,
        from: "OMNIA AI <noreply@omniaitalia.com>",
        subject: "Attiva il tuo account OMNIA AI",
        html: `
          <p>Grazie per esserti abbonato a OMNIA AI.</p>
          <p>Segui il link qui sotto per attivare l'account e impostare la password.</p>
          <p><a href="${activationUrl}">Attiva l'account</a></p>
        `,
      });
    }
  }

  // All'ufficio: nuovo cliente (solo alla prima elaborazione dell'evento; mai bloccante).
  if (abbonamentoCreatoOra) {
    await notificaNuovoAbbonamento({
      admin,
      livemode: session.livemode,
      eventoId,
      session,
      stripeSubscriptionId,
      planSlug,
      pianoLavoro: metadata?.pianoLavoro === "1",
      userId,
      accountNuovo: accountCreatoOra,
    });
  }

  if (erroreOffertaPiattaforma) throw erroreOffertaPiattaforma;
}

async function handleOmniaAiSubscriptionUpdated(
  subscription: Stripe.Subscription,
  livemode: boolean,
  eventoId: string,
  precedenti: Partial<Stripe.Subscription> | undefined,
) {
  const admin = createAdminClient();
  const item = subscription.items.data[0];

  // La riga locale PRIMA dell'aggiornamento: serve a capire che cosa è cambiato (cambio piano, disdetta)
  // per le email; senza una riga (abbonamento non ancora registrato) non si può dire.
  const { data: prima } = await admin
    .from("subscriptions")
    .select("user_id, plan, piano_programmato, cancel_at_period_end")
    .eq("stripe_subscription_id", subscription.id)
    .maybeSingle<{ user_id: string; plan: string | null; piano_programmato: string | null; cancel_at_period_end: boolean | null }>();

  const update: Record<string, unknown> = {
    status: mapStripeSubscriptionStatus(subscription.status),
    current_period_start: item ? new Date(item.current_period_start * 1000).toISOString() : null,
    current_period_end: item ? new Date(item.current_period_end * 1000).toISOString() : null,
    cancel_at_period_end: subscription.cancel_at_period_end,
  };

  // item.price arriva già espanso (non solo l'id) sugli item di una
  // Subscription: nessuna chiamata aggiuntiva a Stripe serve per
  // risalire al piano. Un cambio piano (upgrade immediato, o l'entrata
  // nella nuova fase di un downgrade programmato) passa sempre da qui —
  // è l'unico punto che aggiorna subscriptions.plan dopo la creazione.
  const offertaAggiornata = item ? offertaDaLookupKey(item.price.lookup_key) : null;
  const pianoAggiornato = offertaAggiornata?.piano ?? null;
  if (pianoAggiornato) {
    update.plan = pianoAggiornato;
  }

  // Il piano di lavoro dell'abbonamento prima dell'aggiornamento (colonna della migrazione 0101: letta a parte, così senza la migrazione
  // tutto il resto continua a funzionare). null = non si sa.
  const { data: rigaPianoLavoro } = await admin.from("subscriptions").select("piano_lavoro").eq("stripe_subscription_id", subscription.id).maybeSingle<{ piano_lavoro: boolean | null }>();
  const pianoLavoroPrima = typeof rigaPianoLavoro?.piano_lavoro === "boolean" ? rigaPianoLavoro.piano_lavoro : null;

  // Colonne della migrazione 0078. La data della disdetta è quella che Stripe
  // dichiara (canceled_at: l'istante della richiesta, stabile a ogni evento
  // successivo); si azzera solo se l'abbonamento è tornato attivo senza
  // disdetta — mai su uno già concluso, altrimenti si perderebbe la data.
  const nuoveColonne: Record<string, unknown> = { livemode };
  // il piano di lavoro lo dice il prezzo Stripe dell'abbonamento (chiave «_pdl»): colonna della migrazione 0101, se manca la riga si aggiorna come sempre
  if (offertaAggiornata) nuoveColonne.piano_lavoro = offertaAggiornata.pianoLavoro;
  // il piano di lavoro appena aggiunto con un cambio di piano: versione e impronta delle avvertenze accettate (metadata scritti dall'azione)
  if (offertaAggiornata?.pianoLavoro && pianoLavoroPrima === false && subscription.metadata?.pianoLavoroCondizioniVersione) {
    nuoveColonne.piano_lavoro_condizioni_versione = Number(subscription.metadata.pianoLavoroCondizioniVersione) || null;
    nuoveColonne.piano_lavoro_condizioni_hash = subscription.metadata.pianoLavoroCondizioniHash || null;
  }
  if (subscription.cancel_at_period_end) {
    if (subscription.canceled_at) nuoveColonne.disdetta_richiesta_il = new Date(subscription.canceled_at * 1000).toISOString();
  } else if (subscription.status === "active" || subscription.status === "trialing") {
    nuoveColonne.disdetta_richiesta_il = null;
  }

  let { error } = await admin
    .from("subscriptions")
    .update({ ...update, ...nuoveColonne })
    .eq("stripe_subscription_id", subscription.id);

  // Migrazione 0078 non ancora eseguita: si aggiorna come sempre.
  if (error && schemaAssente(error)) {
    ({ error } = await admin.from("subscriptions").update(update).eq("stripe_subscription_id", subscription.id));
  }

  if (error) {
    console.error("Webhook Stripe (abbonamento AI): errore aggiornamento subscription", error);
  }

  // Email: cambio piano e disdetta (ufficio; il cliente riceve la conferma di disdetta) e cambio del
  // metodo di pagamento (cliente). Mai bloccanti, mai doppie. Dopo l'aggiornamento: lo stato di Stripe
  // è quello vero anche se la scrittura locale fosse fallita.
  if (prima) {
    await notificaVariazioniAbbonamento({ admin, livemode, eventoId, subscription, userId: prima.user_id, prima, nuovoPiano: pianoAggiornato });
    // il piano di lavoro aggiunto o tolto (anche a parità di piano) lo sa l'ufficio con una email a parte
    const cambioPianoLavoro = offertaAggiornata ? rilevaCambioPianoLavoro(pianoLavoroPrima, offertaAggiornata.pianoLavoro) : null;
    if (cambioPianoLavoro) {
      await notificaCambioPianoLavoroAbbonamento({ admin, livemode, eventoId, stripeSubscriptionId: subscription.id, userId: prima.user_id, piano: pianoAggiornato ?? prima.plan, cambio: cambioPianoLavoro, dal: null });
    }
    const metodoId = nuovoMetodoDaAbbonamento(subscription, precedenti);
    if (metodoId) {
      const stripeCustomerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
      await notificaCambioMetodoPagamento({ admin, livemode, eventoId, stripeCustomerId, metodoId });
    }
  }
}

async function handleOmniaAiSubscriptionDeleted(subscription: Stripe.Subscription, livemode: boolean) {
  const admin = createAdminClient();

  // terminata_il e livemode sono colonne della migrazione 0078: se non è ancora
  // stata eseguita si annulla come sempre, senza.
  const base = { status: "annullato" as const, cancel_at_period_end: false };
  let aggiornamento = await admin
    .from("subscriptions")
    .update({ ...base, terminata_il: new Date((subscription.ended_at ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(), livemode })
    .eq("stripe_subscription_id", subscription.id)
    .select("user_id")
    .maybeSingle<{ user_id: string }>();
  if (aggiornamento.error && schemaAssente(aggiornamento.error)) {
    aggiornamento = await admin
      .from("subscriptions")
      .update(base)
      .eq("stripe_subscription_id", subscription.id)
      .select("user_id")
      .maybeSingle<{ user_id: string }>();
  }
  const { data: sub, error } = aggiornamento;

  if (error) {
    console.error("Webhook Stripe (abbonamento AI): errore cancellazione subscription", error);
    return;
  }

  // I crediti aggiuntivi residui si estinguono con la cessazione, senza
  // diritto a riattivazione successiva (clausola 5/8 delle condizioni di
  // abbonamento): azzerati qui, al momento in cui Stripe conferma che
  // l'abbonamento è davvero terminato — non al 30° giorno (troppo tardi,
  // un cliente potrebbe riabbonarsi ben prima e ritrovarseli ancora
  // spendibili) né alla sola richiesta di disdetta (troppo presto, resta
  // pienamente utilizzabile fino alla fine del periodo pagato). Il job
  // di cancellazione automatica a 30 giorni ripete comunque questo
  // azzeramento come rete di sicurezza, nel caso questo evento non
  // arrivi mai (es. impostazioni di riaddebito Stripe diverse da "Cancel
  // the subscription").
  if (sub?.user_id) {
    const { error: creditiError } = await admin
      .from("credits")
      .update({ balance: 0 })
      .eq("user_id", sub.user_id);

    if (creditiError) {
      console.error("Webhook Stripe (abbonamento AI): errore azzeramento crediti", creditiError);
    }

    // Stessa regola per le unità residue dei pacchetti di servizi aggiuntivi (piani di lavoro...): si perdono con la cessazione, come i
    // crediti. Mai un errore per chi chiama; il controllo giornaliero lo ripete come rete di sicurezza.
    await estinguiPacchetti(admin, sub.user_id);
  }
}

async function handleOmniaAiInvoicePaymentFailed(invoice: Stripe.Invoice, livemode: boolean, eventoId: string) {
  // API drift verificata su node_modules/stripe: dalla versione in uso
  // Invoice non ha più un campo "subscription" diretto, è annidato sotto
  // parent.subscription_details.subscription.
  const subscriptionRef = invoice.parent?.subscription_details?.subscription;
  const stripeSubscriptionId = typeof subscriptionRef === "string" ? subscriptionRef : subscriptionRef?.id;

  if (!stripeSubscriptionId) return;

  const admin = createAdminClient();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("user_id, plan, cancel_at_period_end")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .maybeSingle<{ user_id: string; plan: string | null; cancel_at_period_end: boolean | null }>();

  // Deduplicata sull'id della fattura Stripe: un nuovo tentativo di
  // addebito sulla STESSA fattura (comune, Stripe ne fa più di uno prima
  // di arrendersi) rimanda lo stesso evento più volte, non deve
  // generare una notifica per ogni ritentativo.
  if (sub) {
    await creaNotifica({
      userId: sub.user_id,
      tipo: "pagamento_fallito",
      garaId: null,
      titolo: "Pagamento non riuscito",
      corpo: "L'addebito per il rinnovo del tuo abbonamento non è andato a buon fine. Verifica il metodo di pagamento dalla pagina Abbonamento.",
      chiaveDedup: invoice.id ?? stripeSubscriptionId,
    });
  }

  // All'ufficio: mancato pagamento di un abbonamento senza disdetta (al primo tentativo fallito e, se
  // Stripe si arrende, all'ultimo). Mai bloccante, mai doppia.
  await notificaMancatoPagamento({ admin, livemode, eventoId, invoice, prima: sub ?? null, userId: sub?.user_id ?? null });
}

// Il cambio piano immediato (upgrade) passa dalla Subscription stessa
// (vedi handleOmniaAiSubscriptionUpdated). Un downgrade invece è sempre
// gestito da una Subscription Schedule a due fasi: questo handler legge
// la fase successiva a quella corrente (se esiste) per capire se c'è un
// cambio in programma, a quale piano e da quando — mai scritto
// dall'azione che lo richiede, solo da qui.
async function handleOmniaAiSubscriptionScheduleEvent(schedule: Stripe.SubscriptionSchedule, livemode: boolean, eventoId: string) {
  // Al rilascio Stripe svuota "subscription" e sposta l'id in
  // "released_subscription" (la schedule non gestisce più nulla, ma
  // l'abbonamento sottostante resta) — senza questo fallback l'evento
  // "released" non troverebbe a chi appartiene, e piano_programmato
  // resterebbe scritto per sempre dopo un annullamento.
  const stripeSubscriptionId =
    (typeof schedule.subscription === "string" ? schedule.subscription : schedule.subscription?.id) ??
    schedule.released_subscription ??
    undefined;

  if (!stripeSubscriptionId) return;

  const admin = createAdminClient();

  // La riga locale PRIMA dell'aggiornamento: serve a capire se un cambio di piano programmato è nuovo.
  const { data: prima } = await admin
    .from("subscriptions")
    .select("user_id, plan, piano_programmato")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .maybeSingle<{ user_id: string; plan: string | null; piano_programmato: string | null }>();

  let pianoProgrammato: string | null = null;
  let pianoProgrammatoDa: string | null = null;
  // se l'offerta della fase successiva include il piano di lavoro (null = nessun cambio programmato)
  let pianoLavoroProgrammato: boolean | null = null;

  const rilasciata = schedule.status === "released" || schedule.status === "canceled";

  if (!rilasciata && schedule.current_phase) {
    // La fase che inizia esattamente dove finisce quella corrente: nel
    // nostro modello a due fasi è sempre e solo l'eventuale downgrade
    // programmato, non serve assumere un ordine nell'array.
    const faseSuccessiva = schedule.phases.find((f) => f.start_date === schedule.current_phase!.end_date);
    const itemSuccessivo = faseSuccessiva?.items[0];

    if (itemSuccessivo) {
      const priceId = typeof itemSuccessivo.price === "string" ? itemSuccessivo.price : itemSuccessivo.price.id;
      try {
        const stripe = createStripeClient("omnia-ai");
        const price = await stripe.prices.retrieve(priceId);
        const offertaSuccessiva = offertaDaLookupKey(price.lookup_key);
        if (offertaSuccessiva) {
          pianoProgrammato = offertaSuccessiva.piano;
          pianoLavoroProgrammato = offertaSuccessiva.pianoLavoro;
          pianoProgrammatoDa = new Date(faseSuccessiva.start_date * 1000).toISOString();
        }
      } catch (err) {
        console.error("Webhook Stripe (schedule AI): errore recupero prezzo fase successiva", err);
      }
    }
  }

  const { error } = await admin
    .from("subscriptions")
    .update({
      stripe_schedule_id: rilasciata ? null : schedule.id,
      piano_programmato: pianoProgrammato,
      piano_programmato_da: pianoProgrammatoDa,
    })
    .eq("stripe_subscription_id", stripeSubscriptionId);

  if (error) {
    console.error("Webhook Stripe (schedule AI): errore aggiornamento subscription", error);
  }

  // Il piano di lavoro dell'offerta programmata (colonna della migrazione 0101): a parte, così senza la migrazione il resto si aggiorna comunque.
  // Il piano di lavoro dell'abbonamento di oggi si legge prima, per capire se il cambio programmato lo aggiunge o lo toglie.
  const { data: rigaPianoLavoro } = await admin.from("subscriptions").select("piano_lavoro, piano_lavoro_programmato").eq("stripe_subscription_id", stripeSubscriptionId).maybeSingle<{ piano_lavoro: boolean | null; piano_lavoro_programmato: boolean | null }>();
  const programmatoPrima = typeof rigaPianoLavoro?.piano_lavoro_programmato === "boolean" ? rigaPianoLavoro.piano_lavoro_programmato : null;
  if (rigaPianoLavoro) {
    const { error: errorePianoLavoro } = await admin.from("subscriptions").update({ piano_lavoro_programmato: pianoProgrammato ? pianoLavoroProgrammato : null }).eq("stripe_subscription_id", stripeSubscriptionId);
    if (errorePianoLavoro && !schemaAssente(errorePianoLavoro)) console.error("Webhook Stripe (schedule AI): errore aggiornamento del piano di lavoro programmato", errorePianoLavoro);
  }
  // all'ufficio: il piano di lavoro che sparirà (o comparirà) al prossimo rinnovo, solo la prima volta che il cambio compare
  if (prima && !rilasciata && pianoProgrammato && pianoLavoroProgrammato !== null && typeof rigaPianoLavoro?.piano_lavoro === "boolean") {
    const cambio = rilevaCambioPianoLavoro(rigaPianoLavoro.piano_lavoro, pianoLavoroProgrammato);
    if (cambio && programmatoPrima !== pianoLavoroProgrammato) {
      await notificaCambioPianoLavoroAbbonamento({
        admin,
        livemode,
        eventoId,
        stripeSubscriptionId,
        userId: prima.user_id,
        piano: pianoProgrammato,
        cambio,
        dal: pianoProgrammatoDa ? new Date(pianoProgrammatoDa) : null,
      });
    }
  }

  // All'ufficio: il cliente ha chiesto un cambio di piano (downgrade). Solo quando compare, non a
  // ogni evento della schedule; mai bloccante, mai doppia.
  if (prima && !rilasciata && pianoProgrammato) {
    await notificaCambioProgrammato({
      admin,
      livemode,
      eventoId,
      stripeSubscriptionId,
      userId: prima.user_id,
      prima,
      pianoProgrammato,
      dal: pianoProgrammatoDa ? new Date(pianoProgrammatoDa) : null,
    });
  }
}

async function handleOmniaAiCreditsCheckoutCompleted(session: Stripe.Checkout.Session, eventoId: string) {
  const metadata = session.metadata;
  const userId = metadata?.userId;
  const pacchettoSlug = metadata?.pacchetto;

  if (!userId || !pacchettoSlug || !(pacchettoSlug in PACCHETTI_CREDITI)) {
    console.error(
      "Webhook Stripe (crediti AI): dati mancanti o pacchetto non valido nella sessione",
      session.id,
    );
    return;
  }

  const pacchetto = PACCHETTI_CREDITI[pacchettoSlug as PacchettoCreditiSlug];
  const admin = createAdminClient();

  // Idempotenza: Stripe può reinviare lo stesso evento più volte — stesso
  // meccanismo già usato per orders.stripe_session_id nel ramo
  // e-commerce. La riga qui sotto è anche il registro delle ricariche
  // richiesto per la tappa 6 (data di acquisto compresa).
  const { data: existing } = await admin
    .from("omnia_ai_credit_purchases")
    .select("id")
    .eq("stripe_session_id", session.id)
    .maybeSingle<{ id: string }>();

  if (existing) return;

  const importoCentesimi = session.amount_total ?? pacchetto.prezzoCentesimi;

  const { error: insertError } = await admin.from("omnia_ai_credit_purchases").insert({
    user_id: userId,
    pacchetto: pacchettoSlug,
    crediti: pacchetto.crediti,
    importo_centesimi: importoCentesimi,
    stripe_session_id: session.id,
  });

  if (insertError) {
    // Violazione unique(stripe_session_id): un'altra consegna concorrente
    // dello stesso evento ha già registrato questa ricarica — idempotente,
    // non incrementiamo il saldo una seconda volta.
    if (insertError.code === "23505") return;
    console.error("Webhook Stripe (crediti AI): errore registrazione ricarica", insertError);
    return;
  }

  // Incremento atomico (insert...on conflict dentro la funzione, non una
  // lettura+scrittura qui): protegge anche dalla ricarica concorrente di
  // un pacchetto DIVERSO per lo stesso cliente, un caso che il solo
  // vincolo unique sopra non copre.
  const { error: incrementError } = await admin.rpc("increment_credits", {
    p_user_id: userId,
    p_amount: pacchetto.crediti,
  });

  if (incrementError) {
    console.error("Webhook Stripe (crediti AI): errore incremento saldo crediti", incrementError);
  }

  // Email: all'ufficio l'acquisto, al cliente il pagamento ricevuto. Solo alla prima elaborazione
  // dell'evento (le consegne ripetute escono prima, sopra); mai bloccante.
  await notificaCreditiAcquistati({
    admin,
    livemode: session.livemode,
    eventoId,
    sessionId: session.id,
    userId,
    pacchettoSlug: pacchettoSlug as PacchettoCreditiSlug,
    importoCentesimi,
  });
}

// Revisione umana pagata: la richiesta passa a «pagata» (idempotente: Stripe può rimandare l'evento) e
// partono le email, all'ufficio con il Word della relazione in allegato e la conferma al cliente. Le email
// hanno il loro registro contro i doppioni, quindi si richiamano anche per un evento rimandato: così
// un'email che non era partita riparte.
async function handleOmniaAiRevisioneCompleted(session: Stripe.Checkout.Session, eventoId: string) {
  const revisioneId = session.metadata?.revisioneId;
  if (!revisioneId) {
    console.error("Webhook Stripe (revisione umana): revisioneId mancante nella sessione", session.id);
    return;
  }
  if (session.payment_status !== "paid") {
    console.error("Webhook Stripe (revisione umana): sessione non pagata", session.id, session.payment_status);
    return;
  }

  const admin = createAdminClient();
  const { data: riga, error } = await admin
    .from("omnia_ai_revisioni")
    .select("*")
    .eq("id", revisioneId)
    .maybeSingle<RigaRevisione & { stato: string; stripe_session_id: string | null; messaggio_id: string | null }>();
  if (error || !riga) {
    console.error("Webhook Stripe (revisione umana): richiesta non trovata", revisioneId, error?.message);
    return;
  }
  // la richiesta deve essere quella di QUESTO pagamento e di QUESTO cliente
  if (riga.stripe_session_id && riga.stripe_session_id !== session.id) {
    console.error("Webhook Stripe (revisione umana): la sessione non corrisponde alla richiesta", revisioneId, session.id);
    return;
  }
  if (session.metadata?.userId && riga.user_id && session.metadata.userId !== riga.user_id) {
    console.error("Webhook Stripe (revisione umana): il cliente non corrisponde alla richiesta", revisioneId);
    return;
  }

  let revisione: RigaRevisione = riga;
  if (riga.stato !== "pagata") {
    const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
    const { data: aggiornata, error: erroreAggiornamento } = await admin
      .from("omnia_ai_revisioni")
      .update({
        stato: "pagata",
        pagata_il: new Date().toISOString(),
        stripe_session_id: session.id,
        stripe_payment_intent_id: paymentIntentId,
        importo_pagato_centesimi: session.amount_total,
        livemode: session.livemode,
        dati_stripe: session.customer_details ?? null,
        // un pagamento di prova (Stripe in modalità test) non va mai fatturato
        ...(session.livemode ? {} : { stato_fattura: "non_dovuta", note_fattura: "Pagamento di prova (Stripe in modalità test): nessuna fattura da emettere" }),
      })
      .eq("id", riga.id)
      .eq("stato", "in_attesa_pagamento")
      .select("*")
      .maybeSingle<RigaRevisione>();
    if (erroreAggiornamento) {
      console.error("Webhook Stripe (revisione umana): errore registrazione del pagamento", erroreAggiornamento.message);
      return;
    }
    if (aggiornata) revisione = aggiornata;
  }

  // Un altro pagamento già registrato per la stessa relazione (due schede di pagamento aperte insieme)?
  let pagamentoDoppio = false;
  if (riga.messaggio_id) {
    const { count } = await admin
      .from("omnia_ai_revisioni")
      .select("id", { count: "exact", head: true })
      .eq("messaggio_id", riga.messaggio_id)
      .eq("stato", "pagata")
      .neq("id", riga.id)
      .lt("pagata_il", revisione.pagata_il ?? new Date().toISOString());
    pagamentoDoppio = (count ?? 0) > 0;
  }

  await notificaRevisioneUmana({ admin, livemode: session.livemode, eventoId, revisione, sessione: session, pagamentoDoppio });
}
