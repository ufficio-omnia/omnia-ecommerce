import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { archivioSupabase } from "@/lib/demo-promemoria/archivio";
import { gestisciEventoWebhook, verificaFirma, type EventoWebhook } from "@/lib/demo-promemoria/webhook";

// Gestione Demo — webhook DEDICATO di Resend per i promemoria delle demo: https://app.omniaitalia.com/api/webhooks/resend-demo.
// Segreto proprio (RESEND_DEMO_WEBHOOK_SECRET), distinto da quello della newsletter: senza segreto o con firma errata → 401 e nessuna
// lettura del database. Con l'interruttore del deploy spento (DEMO_PROMEMORIA_ATTIVO≠1) risponde 200 senza leggere nulla.
// La risposta contiene solo l'esito, mai dati delle persone. Eventi di email che non sono promemoria delle demo: ignorati, nulla salvato.
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const corpo = await request.text();
  const id = request.headers.get("svix-id");
  const ok = verificaFirma(corpo, { id, timestamp: request.headers.get("svix-timestamp"), firma: request.headers.get("svix-signature") }, process.env.RESEND_DEMO_WEBHOOK_SECRET);
  if (!ok || !id) return NextResponse.json({ error: "firma non valida" }, { status: 401 });
  if (process.env.DEMO_PROMEMORIA_ATTIVO !== "1") return NextResponse.json({ esito: "modulo spento" });
  let evento: EventoWebhook;
  try {
    evento = JSON.parse(corpo) as EventoWebhook;
  } catch {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }
  try {
    const esito = await gestisciEventoWebhook(archivioSupabase(createAdminClient()), id.slice(0, 200), evento, process.env.VERCEL_ENV, Date.now());
    // 500 → Resend riprova più tardi (l'evento è registrato una sola volta grazie a svix-id)
    if (esito === "da_ripetere") return NextResponse.json({ esito }, { status: 500 });
    return NextResponse.json({ esito });
  } catch (e) {
    console.error("Gestione Demo: evento del webhook non registrato", e instanceof Error ? e.message.slice(0, 200) : "errore");
    return NextResponse.json({ error: "errore" }, { status: 500 });
  }
}
