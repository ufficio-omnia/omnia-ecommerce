import { NextResponse } from "next/server";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { archivioConsole } from "@/lib/console/gestione-demo";
import { dataOraItaliana, meetValido } from "@/lib/demo-promemoria/calcoli";
import { statoDichiarato } from "@/lib/demo-promemoria/presentazione";
import { componiPromemoria } from "@/lib/demo-promemoria/template";
import { ETICHETTA_TIPO, type TipoPromemoria } from "@/lib/demo-promemoria/tipi";

// «Visualizza email» di una comunicazione. Se il contenuto è stato congelato (riserva dell'invio, simulazione, prova) si mostra ESATTAMENTE
// quello trasmesso o simulato; se il promemoria non è ancora partito si mostra un'ANTEPRIMA calcolata con i dati attuali, dichiarata in
// una fascia sopra l'email. La conferma 01 è di Google: OMNIA non ne ha una copia e lo dice. La pagina è servita in sandbox (nessuno
// script, nessun modulo), senza cache.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SICUREZZA = {
  "Content-Security-Policy": "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src https: data:; style-src 'unsafe-inline'",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function fascia(testo: string, colore: string): string {
  return `<div style="font:13px/1.45 Arial,sans-serif;background:${colore};color:#111;padding:10px 14px;border-bottom:1px solid #ccc">${testo}</div>`;
}

function pagina(titolo: string, corpo: string): string {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${esc(titolo)}</title></head><body style="margin:0;background:#f4f4f6">${corpo}</body></html>`;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Non trovata", { status: 404 });
  const a = archivioConsole();
  let c;
  try {
    c = await a.comunicazionePerId(id);
  } catch {
    return new NextResponse("Lettura non riuscita", { status: 500 });
  }
  if (!c) return new NextResponse("Non trovata", { status: 404 });
  const testo = new URL(request.url).searchParams.get("formato") === "testo";
  const intestazione = `${ETICHETTA_TIPO[c.tipo]} · stato: ${statoDichiarato(c)}`;

  if (c.tipo === "conferma_google") {
    const corpo = fascia(
      `<strong>${esc(intestazione)}</strong><br>La conferma della prenotazione è generata e inviata da Google Calendar: OMNIA AI non ne conserva una copia e non la invia. Un'eventuale copia (.eml) inoltrata o esportata si carica come evidenza manuale nella scheda della prenotazione.`,
      "#eef2ff",
    );
    return new NextResponse(pagina("Conferma Google Calendar", corpo), { headers: { "Content-Type": "text/html; charset=utf-8", ...SICUREZZA } });
  }

  if (c.html && c.testo) {
    const nota = c.simulata
      ? "SIMULAZIONE (DRY RUN): questo è il contenuto che sarebbe partito. Nessuna email è stata trasmessa."
      : c.prova
        ? "Invio di PROVA del modello con dati di esempio."
        : "Contenuto congelato al momento dell'invio: è esattamente quello consegnato a Resend.";
    if (testo) return new NextResponse(`${intestazione}\n${nota}\nOggetto: ${c.oggetto ?? ""}\n\n${c.testo}`, { headers: { "Content-Type": "text/plain; charset=utf-8", ...SICUREZZA } });
    const corpo = fascia(`<strong>${esc(intestazione)}</strong><br>${esc(nota)}<br>Oggetto: <strong>${esc(c.oggetto ?? "")}</strong> · destinatario: ${esc(c.destinatarioEmail ?? "—")}`, c.simulata ? "#fff4d6" : "#e9f8f1") + c.html;
    return new NextResponse(pagina(c.oggetto ?? "Email", corpo), { headers: { "Content-Type": "text/html; charset=utf-8", ...SICUREZZA } });
  }

  // Non ancora composta: anteprima con i dati attuali dell'appuntamento
  const ap = c.appuntamentoId ? await a.appuntamentoPerId(c.appuntamentoId).catch(() => null) : null;
  if (!ap) return new NextResponse("Appuntamento non trovato", { status: 404 });
  if (!meetValido(ap.meetLink)) {
    const corpo = fascia(`<strong>${esc(intestazione)}</strong><br>Nessuna email composta: il link Google Meet dell'evento non è disponibile o non è verificabile (${esc(ap.problemaMeet ?? "assente")}). In questa condizione il promemoria resta sospeso e non parte.`, "#fde8e8");
    return new NextResponse(pagina("Anteprima non disponibile", corpo), { headers: { "Content-Type": "text/html; charset=utf-8", ...SICUREZZA } });
  }
  const momento = c.programmataPer ?? new Date().toISOString();
  const email = componiPromemoria(c.tipo as TipoPromemoria, { nome: ap.destinatarioNome, inizio: ap.inizio, durataMinuti: ap.durataMinuti, meetLink: ap.meetLink, invioIl: momento, prova: null });
  const nota = `ANTEPRIMA: email NON ancora inviata (stato: ${statoDichiarato(c)}). Calcolata con i dati attuali dell'appuntamento come se partisse il ${dataOraItaliana(momento)}; il contenuto definitivo si congela al momento dell'invio, dopo una nuova verifica sul calendario.`;
  if (testo) return new NextResponse(`${nota}\nOggetto: ${email.oggetto}\n\n${email.testo}`, { headers: { "Content-Type": "text/plain; charset=utf-8", ...SICUREZZA } });
  const corpo = fascia(`<strong>${esc(intestazione)}</strong><br>${esc(nota)}<br>Oggetto: <strong>${esc(email.oggetto)}</strong>`, "#fff4d6") + email.html;
  return new NextResponse(pagina(email.oggetto, corpo), { headers: { "Content-Type": "text/html; charset=utf-8", ...SICUREZZA } });
}
