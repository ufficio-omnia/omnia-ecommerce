import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import PageShell from "@/components/omnia-ai/page-shell";
import { hasActiveSubscription } from "@/lib/subscription";
import { getCurrentOmniaAiLegalDocuments } from "@/lib/omnia-ai-legal";
import { PIANI, formatEuroCifra, type PianoSlug } from "@/lib/omnia-ai-plans";
import { getCatalogoPiani } from "@/lib/omnia-ai-catalogo";
import { testoOfferta } from "@/lib/omnia-ai-catalogo-calcoli";
import AbbonatiPianoForm from "./abbonati-piano-form";
import { getOffertePianoLavoro, venditaAbbonamentoPianoLavoroAttiva } from "@/lib/piano-lavoro-offerta";
import { richiediTitolarePagina } from "@/lib/omnia-ai-account-guardie";

function isPianoSlug(value: string): value is PianoSlug {
  return value in PIANI;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ piano: string }>;
}): Promise<Metadata> {
  const { piano } = await params;
  const p = isPianoSlug(piano) ? PIANI[piano] : null;
  return {
    title: p ? `Abbonati — Piano ${p.nome} — OMNIA AI` : "Piano non trovato — OMNIA AI",
    // Passaggio dell'acquisto, linkato da /piani: la pagina da trovare è /piani. Noindex leggibile (robots.txt non la blocca più),
    // follow per non disperdere i collegamenti verso piani e condizioni.
    robots: { index: false, follow: true },
  };
}

// Indirizzo pensato per essere condiviso direttamente con un cliente
// (es. in una conversazione di vendita): piano già scelto in evidenza,
// nessuna scheda concorrente, un collegamento discreto per cambiare
// idea. Percorso di acquisto diretto, senza obbligo di registrazione
// preventiva — l'account si crea (o si aggancia, se l'email corrisponde
// a uno già esistente) dal webhook dopo il pagamento, si veda
// startOmniaAiSubscriptionCheckout.
export default async function AbbonatiPianoPage({
  params,
}: {
  params: Promise<{ piano: string }>;
}) {
  const { piano } = await params;
  if (!isPianoSlug(piano)) notFound();
  const p = (await getCatalogoPiani())[piano];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Chi ha una sessione deve essere un titolare: l'Ufficio Gare non può abbonarsi (creerebbe un secondo abbonamento
  // a suo nome); lo si rimanda alla dashboard. Chi non ha sessione (acquisto diretto dal sito) prosegue come sempre.
  if (user) {
    const sessione = await richiediTitolarePagina();
    if (!sessione) return null;
  }

  // Chi è già abbonato non ha motivo di vedere una pagina di acquisto:
  // il controllo server nell'azione lo bloccherebbe comunque, ma
  // reindirizzarlo subito evita di fargli compilare un modulo per
  // niente.
  if (user && (await hasActiveSubscription(user.id))) {
    redirect("/dashboard/omnia-ai");
  }

  const admin = createAdminClient();
  const legalDocuments = await getCurrentOmniaAiLegalDocuments(admin);
  // L'opzione «piano di lavoro» nell'abbonamento NON si offre (decisione del 09/11/2026: il piano di lavoro si compra solo dentro la singola gara):
  // il punto unico è venditaAbbonamentoPianoLavoroAttiva, spento da ABBONAMENTO_PIANO_LAVORO_OFFERTO.
  const offertaConPianoLavoro = (await venditaAbbonamentoPianoLavoroAttiva(admin)) ? (await getOffertePianoLavoro(admin))[piano] : null;

  return (
    <PageShell>
      <section className="omnia-pagina-hero">
        <h1>Abbonati al piano {p.nome}</h1>
        <p className="omnia-sotto" style={{ margin: "24px auto 0" }}>
          {p.sconto && <span className="omnia-prezzo-prima">{formatEuroCifra(p.prezzoListinoCentesimi)} € </span>}
          {formatEuroCifra(p.prezzoCentesimi)}€ al mese, IVA inclusa — {p.gareIncluse} gare incluse
          ogni mese. Rinnovo automatico, disdici quando vuoi.
        </p>
        {p.sconto && <p className="omnia-prezzo-offerta" style={{ textAlign: "center" }}>{testoOfferta(p.sconto, p.prezzoListinoCentesimi)}</p>}
        <p className="micro" style={{ marginTop: 12 }}>
          <Link href="/piani">← Cambia piano</Link>
        </p>
      </section>

      <section className="omnia-pagina-corpo">
        {legalDocuments ? (
          <AbbonatiPianoForm
            piano={piano}
            emailUtente={user?.email ?? null}
            condizioniVersion={legalDocuments.condizioniAbbonamento.version}
            privacyVersion={legalDocuments.privacyPolicy.version}
            allegatoVersion={legalDocuments.allegatoA?.version ?? null}
            offertaPianoLavoro={offertaConPianoLavoro ? { surplusCentesimi: offertaConPianoLavoro.surplusCentesimi, totaleCentesimi: offertaConPianoLavoro.prezzoCentesimi } : null}
          />
        ) : (
          <p className="omnia-messaggio-stato errore">
            Attivazione temporaneamente non disponibile. Riprova più tardi o contattaci.
          </p>
        )}
      </section>
    </PageShell>
  );
}
