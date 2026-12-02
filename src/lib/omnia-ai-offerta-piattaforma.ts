import { createAdminClient } from "@/lib/supabase/admin";
import { schemaAssente } from "@/lib/omnia-ai-incassi";
import { PIANI_ORDINE, type PianoSlug } from "@/lib/omnia-ai-plans";
import {
  PACCHETTO_REGISTRO_DEDICATO,
  abbonamentoDellOfferta,
  oggiRoma,
  pacchettoAcquistabile,
  statoDopoAcquisto,
  type OffertaPiattaforma,
  type PacchettoGare,
} from "@/lib/omnia-ai-offerta-piattaforma-calcoli";

// Offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148): letture per l'area riservata, la console e il
// checkout, e le registrazioni del webhook Stripe. Sempre con la chiave di servizio dal server, sempre filtrando per il
// cliente. Prima della migrazione le tabelle non ci sono: nessuna offerta, nessun errore.

type Admin = ReturnType<typeof createAdminClient>;

type RigaOfferta = {
  id: string;
  user_id: string;
  piano_base: string;
  prezzo_centesimi: number;
  nota: string | null;
  stato: string;
  creata_il: string;
  creata_da_email: string;
  chiusa_il: string | null;
  chiusa_da_email: string | null;
  acquistata_il: string | null;
  stripe_subscription_id: string | null;
};

type RigaPacchetto = {
  id: string;
  user_id: string;
  gare: number;
  prezzo_centesimi: number;
  ripetibile: boolean;
  scade_il: string | null;
  nota: string | null;
  stato: string;
  creato_il: string;
  creato_da_email: string;
  chiuso_il: string | null;
  chiuso_da_email: string | null;
  acquisti: number;
  ultimo_acquisto_il: string | null;
};

export const COLONNE_OFFERTA_PIATTAFORMA = "id, user_id, piano_base, prezzo_centesimi, nota, stato, creata_il, creata_da_email, chiusa_il, chiusa_da_email, acquistata_il, stripe_subscription_id";
export const COLONNE_PACCHETTO_GARE = "id, user_id, gare, prezzo_centesimi, ripetibile, scade_il, nota, stato, creato_il, creato_da_email, chiuso_il, chiuso_da_email, acquisti, ultimo_acquisto_il";

export function offertaPiattaformaDaRiga(r: RigaOfferta): OffertaPiattaforma | null {
  if (!PIANI_ORDINE.includes(r.piano_base as PianoSlug) || !["attiva", "acquistata", "revocata"].includes(r.stato)) {
    console.error("Offerta piattaforma: riga non riconosciuta, ignorata", r.id);
    return null;
  }
  return {
    id: r.id,
    userId: r.user_id,
    pianoBase: r.piano_base as PianoSlug,
    prezzoCentesimi: r.prezzo_centesimi,
    nota: r.nota,
    stato: r.stato as OffertaPiattaforma["stato"],
    creataIl: r.creata_il,
    creataDa: r.creata_da_email,
    chiusaIl: r.chiusa_il,
    chiusaDa: r.chiusa_da_email,
    acquistataIl: r.acquistata_il,
    stripeSubscriptionId: r.stripe_subscription_id,
  };
}

export function pacchettoGareDaRiga(r: RigaPacchetto): PacchettoGare | null {
  if (!["attivo", "acquistato", "revocato"].includes(r.stato)) return null;
  return {
    id: r.id,
    userId: r.user_id,
    gare: r.gare,
    prezzoCentesimi: r.prezzo_centesimi,
    ripetibile: r.ripetibile,
    scadeIl: r.scade_il,
    nota: r.nota,
    stato: r.stato as PacchettoGare["stato"],
    creatoIl: r.creato_il,
    creatoDa: r.creato_da_email,
    chiusoIl: r.chiuso_il,
    chiusoDa: r.chiuso_da_email,
    acquisti: r.acquisti,
    ultimoAcquistoIl: r.ultimo_acquisto_il,
  };
}

function registraErrore(contesto: string, error: { code?: string; message?: string } | null) {
  if (error && !schemaAssente(error)) console.error(`Offerta piattaforma: ${contesto}`, error.code, error.message);
}

// L'offerta che il cliente può ancora acquistare (una sola), o null.
export async function leggiOffertaPiattaformaAperta(userId: string, admin: Admin = createAdminClient()): Promise<OffertaPiattaforma | null> {
  const { data, error } = await admin.from("omnia_ai_offerte_piattaforma").select(COLONNE_OFFERTA_PIATTAFORMA).eq("user_id", userId).eq("stato", "attiva").maybeSingle<RigaOfferta>();
  if (error) {
    registraErrore("lettura dell'offerta aperta fallita", error);
    return null;
  }
  return data ? offertaPiattaformaDaRiga(data) : null;
}

// L'offerta acquistata da cui è nato QUESTO abbonamento Stripe, o null.
export async function leggiOffertaPiattaformaDellAbbonamento(userId: string, stripeSubscriptionId: string | null | undefined, admin: Admin = createAdminClient()): Promise<OffertaPiattaforma | null> {
  if (!stripeSubscriptionId) return null;
  const { data, error } = await admin
    .from("omnia_ai_offerte_piattaforma")
    .select(COLONNE_OFFERTA_PIATTAFORMA)
    .eq("user_id", userId)
    .eq("stato", "acquistata")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .maybeSingle<RigaOfferta>();
  if (error) {
    registraErrore("lettura dell'offerta dell'abbonamento fallita", error);
    return null;
  }
  const offerta = data ? offertaPiattaformaDaRiga(data) : null;
  return abbonamentoDellOfferta(offerta, stripeSubscriptionId) ? offerta : null;
}

// L'abbonamento attivo del cliente è quello della sola piattaforma? (Per l'area riservata: nasconde il cambio di piano
// e i pacchetti di listino.) Un errore di lettura vale «no».
export async function abbonamentoAttivoDedicato(userId: string, admin: Admin = createAdminClient()): Promise<OffertaPiattaforma | null> {
  const { data: sub } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id")
    .eq("user_id", userId)
    .eq("status", "attivo")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ stripe_subscription_id: string | null }>();
  return leggiOffertaPiattaformaDellAbbonamento(userId, sub?.stripe_subscription_id, admin);
}

// I pacchetti che il cliente può comprare adesso (attivi e non scaduti), dal più piccolo.
export async function leggiPacchettiAcquistabili(userId: string, admin: Admin = createAdminClient(), adesso: Date = new Date()): Promise<PacchettoGare[]> {
  const { data, error } = await admin.from("omnia_ai_pacchetti_gare").select(COLONNE_PACCHETTO_GARE).eq("user_id", userId).eq("stato", "attivo").order("gare", { ascending: true }).returns<RigaPacchetto[]>();
  if (error) {
    registraErrore("lettura dei pacchetti fallita", error);
    return [];
  }
  const oggi = oggiRoma(adesso);
  return (data ?? []).flatMap((r) => pacchettoGareDaRiga(r) ?? []).filter((p) => pacchettoAcquistabile(p, oggi));
}

// Un pacchetto preciso, solo se è del cliente e si può comprare adesso: il prezzo del pagamento viene da qui.
export async function leggiPacchettoAcquistabile(userId: string, pacchettoId: string, admin: Admin = createAdminClient(), adesso: Date = new Date()): Promise<PacchettoGare | null> {
  const { data, error } = await admin.from("omnia_ai_pacchetti_gare").select(COLONNE_PACCHETTO_GARE).eq("id", pacchettoId).eq("user_id", userId).maybeSingle<RigaPacchetto>();
  if (error) {
    registraErrore("lettura del pacchetto fallita", error);
    return null;
  }
  const p = data ? pacchettoGareDaRiga(data) : null;
  return p && pacchettoAcquistabile(p, oggiRoma(adesso)) ? p : null;
}

// ───── Dal webhook Stripe ─────

export class ErroreRegistrazioneOfferta extends Error {}

// L'offerta diventa «acquistata» e si lega all'abbonamento Stripe: da quel momento le gare incluse del mese sono zero.
// Idempotente. Se il database non risponde si lancia un errore: il webhook risponde 500 e Stripe riprova (meglio che
// lasciare un abbonamento della sola piattaforma con le gare del piano).
export async function registraAcquistoOffertaPiattaforma(params: { admin: Admin; offertaId: string; userId: string; stripeSubscriptionId: string }): Promise<void> {
  const { admin, offertaId, userId, stripeSubscriptionId } = params;
  const { data: riga, error } = await admin.from("omnia_ai_offerte_piattaforma").select(COLONNE_OFFERTA_PIATTAFORMA).eq("id", offertaId).eq("user_id", userId).maybeSingle<RigaOfferta>();
  if (error) throw new ErroreRegistrazioneOfferta(`lettura dell'offerta ${offertaId}: ${error.message}`);
  if (!riga) {
    console.error("Webhook Stripe (offerta piattaforma): offerta non trovata per questo cliente", offertaId);
    return;
  }
  if (riga.stato === "acquistata") {
    if (riga.stripe_subscription_id !== stripeSubscriptionId) console.error("Webhook Stripe (offerta piattaforma): offerta già acquistata con un altro abbonamento", offertaId);
    return;
  }
  // Anche un'offerta revocata nel frattempo si registra: il cliente ha pagato quel prezzo e Stripe lo rinnova.
  if (riga.stato === "revocata") console.error("Webhook Stripe (offerta piattaforma): pagata un'offerta revocata nel frattempo, la registro comunque", offertaId);

  const { error: errore } = await admin
    .from("omnia_ai_offerte_piattaforma")
    .update({ stato: "acquistata", acquistata_il: new Date().toISOString(), stripe_subscription_id: stripeSubscriptionId, chiusa_il: new Date().toISOString() })
    .eq("id", offertaId)
    .neq("stato", "acquistata");
  if (errore) throw new ErroreRegistrazioneOfferta(`registrazione dell'offerta ${offertaId}: ${errore.message}`);
}

// Accredita le gare di un pacchetto pagato: una riga nel registro delle ricariche (unica per sessione Stripe, quindi un
// evento ripetuto non accredita due volte), poi l'incremento atomico del saldo, poi lo stato del pacchetto. Il numero di
// gare e il prezzo sono quelli del pacchetto nel database, non dei metadata. Ritorna le gare accreditate (0 = già fatto).
export async function accreditaPacchettoGare(params: { admin: Admin; userId: string; pacchettoId: string; stripeSessionId: string }): Promise<number> {
  const { admin, userId, pacchettoId, stripeSessionId } = params;
  const { data: riga, error } = await admin.from("omnia_ai_pacchetti_gare").select(COLONNE_PACCHETTO_GARE).eq("id", pacchettoId).eq("user_id", userId).maybeSingle<RigaPacchetto>();
  if (error) throw new ErroreRegistrazioneOfferta(`lettura del pacchetto ${pacchettoId}: ${error.message}`);
  const pacchetto = riga ? pacchettoGareDaRiga(riga) : null;
  if (!pacchetto) {
    console.error("Webhook Stripe (pacchetto gare): pacchetto non trovato per questo cliente", pacchettoId);
    return 0;
  }

  const { error: erroreRegistro } = await admin.from("omnia_ai_credit_purchases").insert({
    user_id: userId,
    pacchetto: PACCHETTO_REGISTRO_DEDICATO,
    crediti: pacchetto.gare,
    importo_centesimi: pacchetto.prezzoCentesimi,
    stripe_session_id: stripeSessionId,
    pacchetto_gare_id: pacchetto.id,
  });
  if (erroreRegistro) {
    // la stessa sessione è già stata registrata: niente doppio accredito
    if (erroreRegistro.code === "23505") return 0;
    throw new ErroreRegistrazioneOfferta(`registro della ricarica del pacchetto ${pacchettoId}: ${erroreRegistro.message}`);
  }

  const { error: erroreSaldo } = await admin.rpc("increment_credits", { p_user_id: userId, p_amount: pacchetto.gare });
  if (erroreSaldo) console.error("Webhook Stripe (pacchetto gare): ricarica registrata ma saldo NON incrementato, da sistemare a mano", pacchettoId, stripeSessionId, erroreSaldo.message);

  const { error: erroreStato } = await admin
    .from("omnia_ai_pacchetti_gare")
    .update({ acquisti: pacchetto.acquisti + 1, ultimo_acquisto_il: new Date().toISOString(), stato: statoDopoAcquisto(pacchetto), ...(pacchetto.ripetibile ? {} : { chiuso_il: new Date().toISOString() }) })
    .eq("id", pacchetto.id);
  if (erroreStato) console.error("Webhook Stripe (pacchetto gare): stato del pacchetto non aggiornato", pacchettoId, erroreStato.message);

  return pacchetto.gare;
}
