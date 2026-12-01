import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronAutorizzato } from "@/lib/cron-autorizzato";
import { eseguiImportazioneRegionale } from "@/lib/radar/importa-regionali";
import { portaGiroProgrammato } from "@/lib/radar/giro-programmato";

// Tender Intelligence, Fase 2 (decisione dell'utente del 01/12: START in produzione): giri programmati da START Toscana (elenco pubblico
// delle procedure aperte) SOLO di notte, dentro la finestra del robots.txt di start.toscana.it («Visit-time: 2300-0400», in UTC): alle
// 23:20 e alle 02:20 UTC tutti i giorni (programmazione-calcoli.ts). Stessa forma della rotta di EmPULIA. Guardie in quest'ordine (48C
// §3.1), le prime quattro PRIMA di qualunque lettura del database: 1. segreto del cron; 2. RADAR_START_CRON=attivo (spento di base);
// 3. finestra del robots.txt in UTC (giroAmmessoStart); 4. orario del giro in UTC; poi nell'importatore: di nuovo la finestra, ambiente
// consentito (in produzione SOLO con RADAR_START_PRODUZIONE=autorizzata), fonte accesa dalla console (la 0137 la crea spenta, nascosta ai
// clienti e col semaforo 2099), doppio richiamo, un giro alla volta; nel lettore la struttura dell'elenco confermata
// (CANALE_START.confermato: con false nessuna richiesta) e la finestra prima di OGNI pagina; al più 5 pagine per giro (prima notte,
// LIMITI_START_PREDEFINITI).
// La risposta contiene solo numeri e motivi.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (!cronAutorizzato(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const porta = portaGiroProgrammato("start", process.env, new Date());
  if (!porta.passa) return NextResponse.json({ eseguita: false, motivo: porta.motivo }, { headers: { "Cache-Control": "no-store" } });
  let risultato: unknown;
  try {
    const esito = await eseguiImportazioneRegionale(createAdminClient(), "start", { tempoMassimoMs: 120_000 });
    risultato = esito.eseguita ? { eseguita: true, invariataAllaFonte: esito.invariataAllaFonte, sospesa: esito.sospesa, statistiche: esito.statistiche, durataMs: esito.durataMs, errore: esito.errore } : esito;
  } catch {
    risultato = { eseguita: false, motivo: "errore_imprevisto" };
  }
  return NextResponse.json(risultato, { headers: { "Cache-Control": "no-store" } });
}
