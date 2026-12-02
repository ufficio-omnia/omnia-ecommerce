import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronAutorizzato } from "@/lib/cron-autorizzato";
import { eseguiImportazioneRegionale } from "@/lib/radar/importa-regionali";
import { portaGiroProgrammato } from "@/lib/radar/giro-programmato";

// Tender Intelligence, Fase 2, Traspare (01/12, decisione dell'utente: «modello EmPULIA», PEC inviata): giri programmati del connettore
// «SOLO ELENCO» di Traspare (le pagine pubbliche «Gare e Procedure in Corso» delle piattaforme degli enti, a turno tra le istanze; nessun
// dettaglio, nessun documento; fonte nascosta) alle 10:40, 14:40 e 18:40 ora di Roma nei giorni feriali e alle 14:40 il sabato e la
// domenica (programmazione-calcoli.ts). Stessa forma delle altre rotte regionali. Guardie in quest'ordine (48C §3.1), le prime tre PRIMA
// di qualunque lettura del database: 1. segreto del cron; 2. RADAR_TRASPARE_CRON=attivo (spento di base); 3. porta oraria di Roma; poi
// nell'importatore: ambiente consentito (in produzione SOLO con RADAR_TRASPARE_PRODUZIONE=autorizzata), fonte accesa dalla console (la
// 0146 la crea spenta, nascosta ai clienti e col semaforo 2099), doppio richiamo, un giro alla volta, al più 30 richieste per giro.
// La risposta contiene solo numeri e motivi.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (!cronAutorizzato(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const porta = portaGiroProgrammato("traspare", process.env, new Date());
  if (!porta.passa) return NextResponse.json({ eseguita: false, motivo: porta.motivo }, { headers: { "Cache-Control": "no-store" } });
  let risultato: unknown;
  try {
    const esito = await eseguiImportazioneRegionale(createAdminClient(), "traspare", { tempoMassimoMs: 120_000 });
    risultato = esito.eseguita ? { eseguita: true, invariataAllaFonte: esito.invariataAllaFonte, sospesa: esito.sospesa, statistiche: esito.statistiche, durataMs: esito.durataMs, errore: esito.errore } : esito;
  } catch {
    risultato = { eseguita: false, motivo: "errore_imprevisto" };
  }
  return NextResponse.json(risultato, { headers: { "Cache-Control": "no-store" } });
}
