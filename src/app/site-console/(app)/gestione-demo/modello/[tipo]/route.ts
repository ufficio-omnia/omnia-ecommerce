import { NextResponse } from "next/server";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { componiPromemoria, datiEsempio } from "@/lib/demo-promemoria/template";
import { TIPI_PROMEMORIA, type TipoPromemoria } from "@/lib/demo-promemoria/tipi";

// Anteprima di un modello di promemoria con DATI DI ESEMPIO (fascia «email di prova» compresa, come nell'invio di prova). Nessun dato
// reale, nessun invio. Servita in sandbox, senza cache.
export async function GET(request: Request, { params }: { params: Promise<{ tipo: string }> }) {
  await richiediAdminPagina();
  const { tipo } = await params;
  if (!TIPI_PROMEMORIA.includes(tipo as TipoPromemoria)) return new NextResponse("Modello non trovato", { status: 404 });
  const email = componiPromemoria(tipo as TipoPromemoria, datiEsempio(tipo as TipoPromemoria, Date.now()));
  const testo = new URL(request.url).searchParams.get("formato") === "testo";
  const intestazioni = {
    "Content-Security-Policy": "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src https: data:; style-src 'unsafe-inline'",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  };
  if (testo) return new NextResponse(`Oggetto: ${email.oggetto}\n\n${email.testo}`, { headers: { "Content-Type": "text/plain; charset=utf-8", ...intestazioni } });
  return new NextResponse(email.html, { headers: { "Content-Type": "text/html; charset=utf-8", ...intestazioni } });
}
