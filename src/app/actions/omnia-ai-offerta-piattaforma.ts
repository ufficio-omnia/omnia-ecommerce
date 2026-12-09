"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStripeClient } from "@/lib/stripe";
import { hasActiveSubscription } from "@/lib/subscription";
import { getCurrentOmniaAiLegalDocuments, validateOmniaAiAcceptance } from "@/lib/omnia-ai-legal";
import { getRequestMeta } from "@/lib/legal-acceptance";
import { getOmniaAiRequestOrigin } from "@/lib/omnia-ai-request";
import { richiediTitolareAzione } from "@/lib/omnia-ai-account-guardie";
import { leggiOffertaPiattaformaAperta, leggiPacchettoAcquistabile } from "@/lib/omnia-ai-offerta-piattaforma";
import { MESSAGGIO_PACCHETTO_OBBLIGATORIO, PIANO_TECNICO_PIATTAFORMA, testoGare, testoInclusiBreve } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";

// Offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148), lato cliente.
//
// 1. Primo abbonamento: UN pagamento Stripe con due voci, il canone mensile della sola piattaforma (ricorrente, al prezzo
//    dedicato) e il pacchetto di gare scelto (una tantum, solo nella prima fattura). La clausola «niente abbonamento senza
//    pacchetto» è controllata QUI, sul server: senza un pacchetto valido del cliente il pagamento non parte. Ai rinnovi Stripe
//    addebita solo il canone.
// 2. Pacchetti successivi: pagamento una tantum, solo con un abbonamento attivo (le gare si estinguono alla cessazione).
//
// Prezzi e gare si leggono dal database: dal browser arrivano solo gli identificativi. Lo stato vero (abbonamento, offerta
// acquistata, gare nel saldo) lo scrive solo il webhook.

export type StatoCheckoutOffertaPiattaforma = { error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function startOffertaPiattaformaCheckout(_stato: StatoCheckoutOffertaPiattaforma, formData: FormData): Promise<StatoCheckoutOffertaPiattaforma> {
  // Solo il titolare, con la sua sessione: l'offerta è legata al suo account.
  const guardia = await richiediTitolareAzione({ ancheSeSospeso: true });
  if (!guardia.ok) return { error: guardia.errore };
  const { user } = guardia;
  if (!user.email) return { error: "Sessione non valida: ricarica la pagina." };

  const acceptance = {
    condizioniEPrivacy: formData.get("acceptCondizioniPrivacy") === "on",
    clausoleSpecifiche: formData.get("acceptClausoleSpecifiche") === "on",
  };
  const acceptanceError = validateOmniaAiAcceptance(acceptance);
  if (acceptanceError) return { error: acceptanceError };

  const admin = createAdminClient();
  if (await hasActiveSubscription(user.id, admin)) return { error: "Hai già un abbonamento attivo." };

  const offertaId = String(formData.get("offertaId") ?? "");
  const offerta = UUID.test(offertaId) ? await leggiOffertaPiattaformaAperta(user.id, admin) : null;
  if (!offerta || offerta.id !== offertaId) return { error: "Questa offerta non è più disponibile: ricarica la pagina." };

  // La clausola: il primo abbonamento si attiva solo insieme a un pacchetto di gare.
  const pacchettoId = String(formData.get("pacchettoId") ?? "");
  if (!UUID.test(pacchettoId)) return { error: MESSAGGIO_PACCHETTO_OBBLIGATORIO };
  const pacchetto = await leggiPacchettoAcquistabile(user.id, pacchettoId, admin);
  if (!pacchetto) return { error: "Il pacchetto scelto non è più disponibile: ricarica la pagina." };

  const legalDocuments = await getCurrentOmniaAiLegalDocuments(admin);
  if (!legalDocuments) return { error: "Errore nel recupero dei documenti legali. Riprova." };

  const { ip, userAgent } = await getRequestMeta();
  const origin = await getOmniaAiRequestOrigin();

  // Gli stessi metadata dell'abbonamento di listino (il webhook crea l'abbonamento e registra le accettazioni allo stesso modo),
  // con il piano tecnico (vale solo per farlo riconoscere: le gare incluse sono zero) e in più l'offerta e il pacchetto.
  const metadata: Record<string, string> = {
    tipo: "omnia_ai_abbonamento",
    planSlug: PIANO_TECNICO_PIATTAFORMA,
    userId: user.id,
    offertaPiattaformaId: offerta.id,
    pacchettoGareId: pacchetto.id,
    acceptCondizioniPrivacy: String(acceptance.condizioniEPrivacy),
    acceptClausoleSpecifiche: String(acceptance.clausoleSpecifiche),
    acceptedAt: new Date().toISOString(),
    acceptIp: ip ?? "",
    acceptUserAgent: (userAgent ?? "").slice(0, 490),
    condizioniAbbonamentoDocId: legalDocuments.condizioniAbbonamento.id,
    condizioniAbbonamentoVersion: String(legalDocuments.condizioniAbbonamento.version),
    privacyPolicyDocId: legalDocuments.privacyPolicy.id,
    privacyPolicyVersion: String(legalDocuments.privacyPolicy.version),
  };
  if (legalDocuments.allegatoA) {
    metadata.allegatoADocId = legalDocuments.allegatoA.id;
    metadata.allegatoAVersion = String(legalDocuments.allegatoA.version);
  }

  const stripe = createStripeClient("omnia-ai");
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: user.email,
      billing_address_collection: "required",
      tax_id_collection: { enabled: true },
      line_items: [
        {
          // canone della sola piattaforma: ricorrente, al prezzo dedicato, anche ai rinnovi
          price_data: {
            currency: "eur",
            product_data: { name: "OMNIA AI — Piattaforma (offerta riservata)" },
            unit_amount: offerta.prezzoCentesimi,
            recurring: { interval: "month" },
          },
          quantity: 1,
        },
        {
          // pacchetto di gare: una tantum, solo nella prima fattura
          price_data: {
            currency: "eur",
            product_data: { name: `OMNIA AI — Pacchetto ${testoGare(pacchetto.gare)} (${testoInclusiBreve(pacchetto)})` },
            unit_amount: pacchetto.prezzoCentesimi,
          },
          quantity: 1,
        },
      ],
      subscription_data: { metadata },
      metadata,
      success_url: `${origin}/dashboard/omnia-ai?abbonamento=attivato`,
      cancel_url: `${origin}/dashboard/omnia-ai/abbonamento`,
    });
  } catch (err) {
    console.error("Errore creazione sessione Stripe (offerta piattaforma):", err);
    return { error: "Errore nell'avvio del pagamento. Riprova." };
  }

  if (!session.url) return { error: "Errore nell'avvio del pagamento. Riprova." };
  redirect(session.url);
}

export async function startAcquistoPacchettoGare(_stato: StatoCheckoutOffertaPiattaforma, formData: FormData): Promise<StatoCheckoutOffertaPiattaforma> {
  const guardia = await richiediTitolareAzione({ ancheSeSospeso: true });
  if (!guardia.ok) return { error: guardia.errore };
  const { user } = guardia;
  if (!user.email) return { error: "Sessione non valida: ricarica la pagina." };

  const admin = createAdminClient();
  // Le gare si estinguono alla cessazione: si vendono solo a chi ha un abbonamento attivo.
  if (!(await hasActiveSubscription(user.id, admin))) return { error: "I pacchetti di gare si acquistano con un abbonamento attivo." };

  const pacchettoId = String(formData.get("pacchettoId") ?? "");
  const pacchetto = UUID.test(pacchettoId) ? await leggiPacchettoAcquistabile(user.id, pacchettoId, admin) : null;
  if (!pacchetto) return { error: "Questo pacchetto non è più disponibile: ricarica la pagina." };

  const origin = await getOmniaAiRequestOrigin();
  const stripe = createStripeClient("omnia-ai");
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: user.email,
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: { name: `OMNIA AI — Pacchetto ${testoGare(pacchetto.gare)} (${testoInclusiBreve(pacchetto)})` },
            unit_amount: pacchetto.prezzoCentesimi,
          },
          quantity: 1,
        },
      ],
      metadata: { tipo: "omnia_ai_pacchetto_gare", userId: user.id, pacchettoGareId: pacchetto.id },
      success_url: `${origin}/dashboard/omnia-ai/abbonamento?pacchetto=acquistato`,
      cancel_url: `${origin}/dashboard/omnia-ai/abbonamento`,
    });
  } catch (err) {
    console.error("Errore creazione sessione Stripe (pacchetto gare):", err);
    return { error: "Errore nell'avvio del pagamento. Riprova." };
  }

  if (!session.url) return { error: "Errore nell'avvio del pagamento. Riprova." };
  redirect(session.url);
}
