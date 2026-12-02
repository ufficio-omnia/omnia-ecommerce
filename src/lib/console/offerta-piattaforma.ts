import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalogoPiani } from "@/lib/omnia-ai-catalogo";
import { schemaAssente } from "@/lib/omnia-ai-incassi";
import { PIANI_ORDINE, type PianoSlug } from "@/lib/omnia-ai-plans";
import { COLONNE_OFFERTA_PIATTAFORMA, COLONNE_PACCHETTO_GARE, offertaPiattaformaDaRiga, pacchettoGareDaRiga } from "@/lib/omnia-ai-offerta-piattaforma";
import type { OffertaPiattaforma, PacchettoGare } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";

// Letture per il riquadro «Offerta dedicata: piattaforma + pacchetti di gare» della scheda cliente (migrazione 0148): le offerte
// della piattaforma (la più recente prima) e tutti i pacchetti del cliente. Prima della migrazione: `disponibile: false`.

export type OffertaPiattaformaCliente = {
  disponibile: boolean;
  offerte: OffertaPiattaforma[];
  pacchetti: PacchettoGare[];
  nomi: Record<PianoSlug, string>;
};

export async function leggiOffertaPiattaformaCliente(userId: string): Promise<OffertaPiattaformaCliente> {
  const catalogo = await getCatalogoPiani();
  const nomi = Object.fromEntries(PIANI_ORDINE.map((p) => [p, catalogo[p].nome])) as Record<PianoSlug, string>;
  const admin = createAdminClient();

  const [offerte, pacchetti] = await Promise.all([
    admin.from("omnia_ai_offerte_piattaforma").select(COLONNE_OFFERTA_PIATTAFORMA).eq("user_id", userId).order("creata_il", { ascending: false }).limit(20).returns<Parameters<typeof offertaPiattaformaDaRiga>[0][]>(),
    admin.from("omnia_ai_pacchetti_gare").select(COLONNE_PACCHETTO_GARE).eq("user_id", userId).order("creato_il", { ascending: false }).limit(100).returns<Parameters<typeof pacchettoGareDaRiga>[0][]>(),
  ]);

  const errore = offerte.error ?? pacchetti.error;
  if (errore) {
    if (!schemaAssente(errore)) console.error("Console: lettura dell'offerta piattaforma fallita", errore.message);
    return { disponibile: false, offerte: [], pacchetti: [], nomi };
  }
  return {
    disponibile: true,
    offerte: (offerte.data ?? []).flatMap((r) => offertaPiattaformaDaRiga(r) ?? []),
    pacchetti: (pacchetti.data ?? []).flatMap((r) => pacchettoGareDaRiga(r) ?? []),
    nomi,
  };
}
