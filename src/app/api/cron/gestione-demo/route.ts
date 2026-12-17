import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronAutorizzato } from "@/lib/cron-autorizzato";
import { archivioSupabase } from "@/lib/demo-promemoria/archivio";
import { eseguiGiro } from "@/lib/demo-promemoria/motore";

// Gestione Demo — un giro del motore dei promemoria, chiamato OGNI MINUTO da Vercel Cron (vercel.json; piano Pro). Vercel non garantisce
// la puntualità e può saltare, ripetere o sovrapporre una chiamata: il motore lavora sotto un blocco nel database, con scritture
// condizionate e chiavi di idempotenza (src/lib/demo-promemoria/motore.ts). Senza DEMO_PROMEMORIA_ATTIVO=1 risponde subito senza leggere
// il database; con il modulo spento dalla console legge solo le impostazioni. La risposta contiene SOLO numeri e motivi, mai dati delle
// persone. Stessa autenticazione delle altre route cron.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!cronAutorizzato(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (process.env.DEMO_PROMEMORIA_ATTIVO !== "1") {
    return NextResponse.json({ eseguito: false, motivo: "spento_deploy" }, { headers: { "Cache-Control": "no-store" } });
  }
  let risultato: unknown;
  try {
    risultato = await eseguiGiro({ archivio: archivioSupabase(createAdminClient()), env: process.env, adessoMs: Date.now() });
  } catch (e) {
    console.error("Gestione Demo: giro non completato", e instanceof Error ? e.message.slice(0, 200) : "errore");
    risultato = { eseguito: false, motivo: "errore_imprevisto" };
  }
  return NextResponse.json(risultato, { headers: { "Cache-Control": "no-store" } });
}
