import { NextResponse, type NextRequest } from "next/server";
import { cronAutorizzato } from "@/lib/cron-autorizzato";
import { conServizio } from "@/lib/seo-console/esecuzione-servizio";
import { giro } from "@/lib/seo-console/factory/esecutore";
import { portaSupabase } from "@/lib/seo-console/factory/porta-supabase";
import { eseguiProgrammate } from "@/lib/seo-console/factory/server";
import { createAdminClient } from "@/lib/supabase/admin";

// EDITORIAL FACTORY (report 85, L3) — esecutore AUTONOMO dei lotti editoriali, chiamato ogni minuto da Vercel Cron (vercel.json).
// Lavora anche a browser chiuso: nessuna orchestrazione nel browser. Ogni chiamata è un GIRO limitato (nuovi passi solo nei primi 60 s,
// un passo dura al massimo 720 s, la funzione 800 s). Turno esclusivo per lotto nel database, chiave di idempotenza per ogni passo,
// arresto del lotto per anomalie economiche o di sistema, nessun nuovo tentativo dopo un esito incerto (src/lib/seo-console/factory).
//
// INTERRUTTORE DI RILASCIO: senza SEO_LOTTI_CRON=1 risponde subito senza leggere il database (spento di base). L'accensione è una
// decisione separata del titolare, DOPO la migrazione 0156 e il collaudo. Spegnere = togliere la variabile (o «bloccaElaborazioni»).
// Il servizio NON approva fatti, figure o versioni e NON pubblica di sua iniziativa: esegue solo le pubblicazioni PROGRAMMATE da una
// persona, all'ora indicata, se la versione approvata è ancora quella. La risposta contiene solo numeri e motivi.
export const dynamic = "force-dynamic";
export const maxDuration = 800;

export async function GET(request: NextRequest) {
  if (!cronAutorizzato(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (process.env.SEO_LOTTI_CRON !== "1") {
    return NextResponse.json({ eseguito: false, motivo: "spento_deploy" }, { headers: { "Cache-Control": "no-store" } });
  }
  const db = createAdminClient();
  let lotti: unknown = null;
  let programmate: unknown = null;
  try {
    lotti = (await conServizio(db, () => giro(portaSupabase(db)))).map((r) => ({ titolo: r.titolo.slice(0, 80), turno: r.turno, passi: r.passi, concluse: r.concluse, bloccate: r.bloccate, inAttesa: r.parcheggiate, rinviate: r.rinviate, stato: r.stato, fermato: r.fermato?.slice(0, 200) ?? null }));
  } catch (e) {
    console.error("EDITORIAL FACTORY: giro non completato", e instanceof Error ? e.message.slice(0, 200) : "errore");
    lotti = { errore: "giro non completato" };
  }
  try {
    programmate = await conServizio(db, () => eseguiProgrammate(db));
  } catch (e) {
    console.error("EDITORIAL FACTORY: pubblicazioni programmate non eseguite", e instanceof Error ? e.message.slice(0, 200) : "errore");
    programmate = { errore: "non eseguite" };
  }
  return NextResponse.json({ eseguito: true, lotti, programmate }, { headers: { "Cache-Control": "no-store" } });
}
