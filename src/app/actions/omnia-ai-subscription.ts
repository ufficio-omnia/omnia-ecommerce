"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStripeClient } from "@/lib/stripe";
import { hasActiveSubscription } from "@/lib/subscription";
import { PIANI, type PianoSlug } from "@/lib/omnia-ai-plans";
import {
  getCurrentOmniaAiLegalDocuments,
  validateOmniaAiAcceptance,
} from "@/lib/omnia-ai-legal";
import { getRequestMeta } from "@/lib/legal-acceptance";
import { createHash } from "crypto";
import { getStripePrezzoAttivoOfferta } from "@/lib/omnia-ai-stripe-prices";
import { leggiSurplusPianoLavoro, venditaAbbonamentoPianoLavoroAttiva } from "@/lib/piano-lavoro-offerta";
import { MESSAGGIO_ABBONAMENTO_PIANO_LAVORO_NON_OFFERTO } from "@/lib/piano-lavoro-testi";
import { prezzoConPianoLavoro } from "@/lib/piano-lavoro-offerta-calcoli";
import { VERSIONE_CONDIZIONI_PIANO_LAVORO, testoCanonicoCondizioniPianoLavoro } from "@/lib/piano-lavoro-acquisto-calcoli";
import { getCatalogoPiani } from "@/lib/omnia-ai-catalogo";
import { assicuraCoupon, idCouponSconto } from "@/lib/omnia-ai-stripe-sconti";
import { leggiOffertaPilotAperta } from "@/lib/omnia-ai-pilot";
import { risparmioPilot as calcolaRisparmioPilot } from "@/lib/omnia-ai-pilot-calcoli";
import { getOmniaAiRequestOrigin } from "@/lib/omnia-ai-request";
import { disdiciSuStripe } from "@/lib/omnia-ai-disdetta";
import { richiediTitolareAzione } from "@/lib/omnia-ai-account-guardie";

export type OmniaAiCheckoutState = { error?: string };

export async function startOmniaAiSubscriptionCheckout(
  _prevState: OmniaAiCheckoutState,
  formData: FormData,
): Promise<OmniaAiCheckoutState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Chi ha già una sessione deve essere un titolare: l'Ufficio Gare non può abbonarsi (creerebbe un secondo
  // abbonamento a suo nome). Chi non ha sessione (acquisto diretto dal sito) prosegue come sempre.
  if (user) {
    const guardia = await richiediTitolareAzione({ ancheSeSospeso: true });
    if (!guardia.ok) return { error: guardia.errore };
  }

  const planSlug = String(formData.get("planSlug") ?? "");
  if (!(planSlug in PIANI)) return { error: "Piano non valido." };

  const acceptance = {
    condizioniEPrivacy: formData.get("acceptCondizioniPrivacy") === "on",
    clausoleSpecifiche: formData.get("acceptClausoleSpecifiche") === "on",
  };

  const acceptanceError = validateOmniaAiAcceptance(acceptance);
  if (acceptanceError) return { error: acceptanceError };

  const admin = createAdminClient();

  // Abbonamento con il piano di lavoro: opzione del modulo, riverificata QUI. Oggi NON si offre (decisione del 09/11/2026: il piano di lavoro si
  // compra solo dentro la singola gara): chi la chiede comunque, con un modulo costruito a mano, riceve un errore e non parte nessun pagamento.
  // Se un domani si riaccende, valgono la vendita accesa e le avvertenze accettate.
  const pianoLavoro = formData.get("pianoLavoro") === "on";
  if (pianoLavoro) {
    if (!(await venditaAbbonamentoPianoLavoroAttiva(admin))) return { error: MESSAGGIO_ABBONAMENTO_PIANO_LAVORO_NON_OFFERTO };
    if (formData.get("acceptPianoLavoro") !== "on") return { error: "Per aggiungere il piano di lavoro devi accettare le avvertenze sul servizio." };
  }

  let email: string;
  let userId: string | null = null;

  if (user) {
    // Autenticato: l'email è quella della sessione, MAI quella
    // eventualmente inviata dal form — la regola "non modificabile" si
    // applica qui, nel controllo server, non nella UI (un campo
    // disabilitato nel browser non impedisce a nessuno di inviare
    // comunque un valore diverso).
    if (!user.email) return { error: "Sessione non valida: ricarica la pagina." };
    email = user.email;
    userId = user.id;

    if (await hasActiveSubscription(userId)) {
      return { error: "Hai già un abbonamento attivo." };
    }
  } else {
    // Anonimo: qui, e solo qui, l'email inserita nel form è la fonte —
    // non esiste una sessione da cui derivarla.
    email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!email) return { error: "Inserisci un indirizzo email." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { error: "Indirizzo email non valido." };
    }

    // Guardia anti-doppio-abbonamento: se l'email corrisponde a un
    // account che ha già un abbonamento attivo, il pagamento non deve
    // dare luogo a un secondo abbonamento — un cliente distratto non
    // deve ritrovarsi con due addebiti mensili sullo stesso servizio.
    const { data: existingUser } = await admin
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle<{ id: string }>();

    if (existingUser && (await hasActiveSubscription(existingUser.id, admin))) {
      return {
        error:
          "Esiste già un abbonamento attivo per questa email. Accedi al tuo account per gestirlo.",
      };
    }
  }

  const legalDocuments = await getCurrentOmniaAiLegalDocuments(admin);
  if (!legalDocuments) {
    return { error: "Errore nel recupero dei documenti legali. Riprova." };
  }

  // Catturati ORA (unico momento in cui abbiamo IP e user agent della
  // richiesta del cliente) e passati nei metadata della sessione, per
  // essere registrati dal webhook nella stessa operazione che crea la
  // riga subscriptions — stesso schema del checkout carta e-commerce.
  const { ip, userAgent } = await getRequestMeta();
  const acceptedAt = new Date().toISOString();

  const origin = await getOmniaAiRequestOrigin();
  const stripe = createStripeClient("omnia-ai");

  // userId assente nei metadata = percorso anonimo: il webhook lo
  // riconosce da qui e risolve/crea l'account per email, esattamente
  // come il checkout carta e-commerce.
  const metadata: Record<string, string> = {
    tipo: "omnia_ai_abbonamento",
    planSlug,
    acceptCondizioniPrivacy: String(acceptance.condizioniEPrivacy),
    acceptClausoleSpecifiche: String(acceptance.clausoleSpecifiche),
    acceptedAt,
    acceptIp: ip ?? "",
    acceptUserAgent: (userAgent ?? "").slice(0, 490),
    condizioniAbbonamentoDocId: legalDocuments.condizioniAbbonamento.id,
    condizioniAbbonamentoVersion: String(legalDocuments.condizioniAbbonamento.version),
    privacyPolicyDocId: legalDocuments.privacyPolicy.id,
    privacyPolicyVersion: String(legalDocuments.privacyPolicy.version),
  };
  // L'Allegato A viaggia insieme agli altri documenti: stesso id e stessa versione che il
  // cliente ha visto in questo checkout, non quelli vigenti quando arriva il webhook (se
  // una nuova versione entrasse in vigore nel frattempo, si registrerebbe quella sbagliata).
  if (legalDocuments.allegatoA) {
    metadata.allegatoADocId = legalDocuments.allegatoA.id;
    metadata.allegatoAVersion = String(legalDocuments.allegatoA.version);
  }
  if (userId) metadata.userId = userId;
  // Il piano di lavoro incluso, con la versione e l'impronta delle avvertenze accettate (la prova completa — data, indirizzo IP, browser — è
  // nelle accettazioni legali dell'abbonamento, registrate dal webhook).
  if (pianoLavoro) {
    metadata.pianoLavoro = "1";
    metadata.pianoLavoroCondizioniVersione = String(VERSIONE_CONDIZIONI_PIANO_LAVORO);
    metadata.pianoLavoroCondizioniHash = createHash("sha256").update(testoCanonicoCondizioniPianoLavoro()).digest("hex");
  }

  // Prezzo Stripe persistente (mai price_data creato al volo): un
  // eventuale cambio piano futuro, programmato tramite Subscription
  // Schedule, deve poter riferire lo stesso prezzo più volte nel tempo.
  let priceId: string;
  let discounts: { coupon: string }[] | undefined;
  try {
    const prezzoStripe = await getStripePrezzoAttivoOfferta(stripe, planSlug as PianoSlug, pianoLavoro);
    const voce = (await getCatalogoPiani())[planSlug as PianoSlug];
    // con il piano di lavoro l'importo del prezzo Stripe è il listino + il supplemento deciso dalla console
    const importoAtteso = pianoLavoro ? prezzoConPianoLavoro(voce.prezzoListinoCentesimi, (await leggiSurplusPianoLavoro(admin))[planSlug as PianoSlug]) : voce.prezzoListinoCentesimi;

    // Ciò che si addebita deve essere ciò che il cliente ha visto: il prezzo attivo su Stripe deve
    // coincidere col listino del catalogo (migrazione 0085), più il supplemento se c'è il piano di lavoro. Se non coincide (una modifica di
    // prezzo rimasta a metà) si ferma tutto, invece di addebitare un importo diverso da quello mostrato.
    if (prezzoStripe.unit_amount !== importoAtteso) {
      console.error("Checkout AI: prezzo Stripe diverso dal listino", planSlug, pianoLavoro ? "con piano di lavoro" : "", prezzoStripe.unit_amount, importoAtteso);
      return { error: "Il prezzo di questo piano è in aggiornamento: riprova tra qualche minuto o scrivici dalla pagina Contatti." };
    }
    priceId = prezzoStripe.id;

    // Offerta pilot riservata a QUESTO cliente (creata dalla console): ha la precedenza sugli sconti
    // pubblici. Stesso meccanismo: coupon a importo fisso (listino − prezzo pilot), per i mesi
    // indicati oppure per sempre (0); a fine pilot Stripe torna da solo al prezzo pieno. Vale solo per
    // il piano offerto e solo per un cliente autenticato (le offerte sono legate al suo utente).
    const pilot = userId ? await leggiOffertaPilotAperta(userId) : null;
    const risparmioPilot = pilot && pilot.piano === planSlug ? calcolaRisparmioPilot(voce.prezzoListinoCentesimi, pilot.prezzoCentesimi) : 0;

    if (pilot && risparmioPilot > 0) {
      const coupon = await assicuraCoupon(stripe, {
        id: idCouponSconto(pilot.id, risparmioPilot, pilot.mesi),
        risparmioCentesimi: risparmioPilot,
        durataMesi: pilot.mesi,
        nome: "Offerta riservata",
      });
      discounts = [{ coupon }];
      metadata.pilotOffertaId = pilot.id;
    } else if (voce.sconto) {
      // Sconto in corso: coupon a importo fisso, applicato alla sessione (stesso importo mostrato al cliente).
      const coupon = await assicuraCoupon(stripe, {
        id: idCouponSconto(voce.sconto.id, voce.sconto.risparmioCentesimi, voce.sconto.durataMesi),
        risparmioCentesimi: voce.sconto.risparmioCentesimi,
        durataMesi: voce.sconto.durataMesi,
        nome: voce.sconto.nome,
      });
      discounts = [{ coupon }];
      metadata.scontoId = voce.sconto.id;
    }
  } catch (err) {
    console.error("Errore recupero prezzo Stripe (abbonamento AI):", err);
    return { error: "Errore nell'avvio del pagamento. Riprova." };
  }

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: email,
      billing_address_collection: "required",
      tax_id_collection: { enabled: true },
      line_items: [{ price: priceId, quantity: 1 }],
      ...(discounts ? { discounts } : {}),
      // Scritta sia qui (letta da checkout.session.completed) sia su
      // subscription_data.metadata (letta da customer.subscription.*,
      // che non porta i metadata della sessione): nessuno dei due
      // webhook può restare senza userId (quando presente), qualunque
      // sia l'ordine di arrivo degli eventi.
      subscription_data: { metadata },
      metadata,
      // Autenticato: torna in dashboard, dove lo stato attivo sarà già
      // visibile appena il webhook ha processato l'evento. Anonimo: la
      // dashboard richiederebbe un login che il cliente non ha ancora —
      // pagina dedicata che spiega il passo successivo (email di
      // attivazione, o accesso diretto se l'account esisteva già). In
      // caso di annullamento, l'anonimo torna alla stessa pagina piano
      // da cui è partito (indirizzo pensato per essere condiviso), non
      // a una dashboard a cui non può comunque accedere.
      success_url: userId
        ? `${origin}/dashboard/omnia-ai?abbonamento=attivato`
        : `${origin}/abbonamento-attivato`,
      cancel_url: userId ? `${origin}/dashboard/omnia-ai` : `${origin}/abbonati/${planSlug}`,
    });
  } catch (err) {
    console.error("Errore creazione sessione Stripe (abbonamento AI):", err);
    return { error: "Errore nell'avvio del pagamento. Riprova." };
  }

  if (!session.url) {
    return { error: "Errore nell'avvio del pagamento. Riprova." };
  }

  redirect(session.url);
}

// Non tocca lo stato locale: quello arriva solo dal webhook
// (customer.subscription.updated), mai da questa azione — stessa
// disciplina "unica fonte di verità" del resto della Tappa 4. Firma da
// useActionState (prevState/formData ignorati, non servono: nessun campo
// nel form di disdetta) per restare coerente con le altre azioni della
// zona AI invocate da un form.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function cancelOmniaAiSubscription(_prevState: { error?: string }, _formData: FormData): Promise<{ error?: string }> {
  // Solo il titolare: l'Ufficio Gare non può usare questa azione (la barra laterale nasconde la voce, il controllo vero è qui).
  const guardia = await richiediTitolareAzione({ ancheSeSospeso: true });
  if (!guardia.ok) return { error: guardia.errore };
  const { user } = guardia;

  const admin = createAdminClient();

  const { data: subscription } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id")
    .eq("user_id", user.id)
    .eq("status", "attivo")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ stripe_subscription_id: string | null }>();

  if (!subscription?.stripe_subscription_id) {
    return { error: "Nessun abbonamento attivo trovato." };
  }

  const stripe = createStripeClient("omnia-ai");
  try {
    // Con un cambio di piano programmato Stripe rifiuta la disdetta diretta: lo gestisce
    // disdiciSuStripe (annulla prima il cambio, poi registra la disdetta).
    await disdiciSuStripe(stripe, subscription.stripe_subscription_id);
  } catch (err) {
    console.error("Errore disdetta abbonamento Stripe:", err);
    return { error: "Errore nella disdetta. Riprova." };
  }

  return {};
}

// Apre il portale clienti Stripe (solo cambio metodo di pagamento e dati
// di fatturazione, disdetta e cambio piano disattivati lì: li gestiamo
// nel nostro flusso, non vogliamo due percorsi diversi per la stessa
// cosa). stripe_customer_id manca sulle subscription create prima di
// questa colonna: recuperato al volo da Stripe tramite
// stripe_subscription_id e scritto qui per le volte successive.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function openOmniaAiBillingPortal(_prevState: { error?: string }, _formData: FormData): Promise<{ error?: string }> {
  // Solo il titolare: l'Ufficio Gare non può usare questa azione (la barra laterale nasconde la voce, il controllo vero è qui).
  const guardia = await richiediTitolareAzione({ ancheSeSospeso: true });
  if (!guardia.ok) return { error: guardia.errore };
  const { user } = guardia;

  const admin = createAdminClient();

  const { data: subscription } = await admin
    .from("subscriptions")
    .select("id, stripe_subscription_id, stripe_customer_id")
    .eq("user_id", user.id)
    .eq("status", "attivo")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{
      id: string;
      stripe_subscription_id: string | null;
      stripe_customer_id: string | null;
    }>();

  if (!subscription?.stripe_subscription_id) {
    return { error: "Nessun abbonamento attivo trovato." };
  }

  const stripe = createStripeClient("omnia-ai");
  let customerId = subscription.stripe_customer_id;

  if (!customerId) {
    try {
      const stripeSub = await stripe.subscriptions.retrieve(subscription.stripe_subscription_id);
      customerId = typeof stripeSub.customer === "string" ? stripeSub.customer : stripeSub.customer.id;
    } catch (err) {
      console.error("Errore recupero customer Stripe per il portale:", err);
      return { error: "Errore nell'apertura del portale pagamenti. Riprova." };
    }

    await admin.from("subscriptions").update({ stripe_customer_id: customerId }).eq("id", subscription.id);
  }

  const origin = await getOmniaAiRequestOrigin();

  let portalSession;
  try {
    portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${origin}/dashboard/omnia-ai/abbonamento`,
    });
  } catch (err) {
    console.error("Errore creazione sessione portale Stripe:", err);
    return { error: "Errore nell'apertura del portale pagamenti. Riprova." };
  }

  redirect(portalSession.url);
}
