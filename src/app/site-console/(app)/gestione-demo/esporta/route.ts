import { NextResponse } from "next/server";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { archivioConsole, filtroDaParametri, filtroRegistroDaParametri, leggiPrenotazioni, leggiRegistro, type RigaRegistro } from "@/lib/console/gestione-demo";
import { creaPdfRegistro, type BloccoRegistro } from "@/lib/console/gestione-demo-pdf";
import { SchemaAssente } from "@/lib/demo-promemoria/archivio";
import { dataOraItaliana } from "@/lib/demo-promemoria/calcoli";
import { csvDa, rigaCsv } from "@/lib/demo-promemoria/presentazione";
import type { Appuntamento } from "@/lib/demo-promemoria/tipi";

// Esportazione del registro: PDF «Registro comunicazioni – Demo OMNIA AI» o CSV (separatore «;», formule neutralizzate), per UNA
// prenotazione (?appuntamento=<id>), per una vista dell'elenco (?vista=…) o per il registro filtrato (?registro=1&dal=&al=&stato=&prova=).
// Ogni esportazione lascia una riga di audit (contiene dati personali dei prospect). Sempre come allegato, senza cache.

export const maxDuration = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MASSIMO_PDF = 100;

export async function GET(request: Request) {
  const sessione = await richiediAdminPagina();
  const p = new URL(request.url).searchParams;
  const formato = p.get("formato") === "pdf" ? "pdf" : "csv";
  const a = archivioConsole();
  const adesso = new Date();
  const timbro = adesso.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  try {
    let appuntamenti: Appuntamento[] = [];
    let righe: RigaRegistro[] | null = null;
    let ambito = "";
    const id = p.get("appuntamento");
    if (id) {
      if (!UUID.test(id)) return new NextResponse("Prenotazione non valida", { status: 400 });
      const ap = await a.appuntamentoPerId(id);
      if (!ap) return new NextResponse("Prenotazione non trovata", { status: 404 });
      appuntamenti = [ap];
      ambito = `prenotazione del ${dataOraItaliana(ap.inizio)}`;
    } else if (p.get("registro") === "1") {
      const filtro = filtroRegistroDaParametri({ dal: p.get("dal") ?? undefined, al: p.get("al") ?? undefined, stato: p.get("stato") ?? undefined, prova: p.get("prova") ?? undefined });
      const l = await leggiRegistro(filtro, adesso.getTime());
      if (l.stato !== "ok") return new NextResponse(l.stato === "schema_assente" ? "Migrazione 0155 non eseguita" : "Lettura non riuscita", { status: 503 });
      righe = l.dati;
      const visti = new Map<string, Appuntamento>();
      for (const r of righe) if (r.appuntamento) visti.set(r.appuntamento.id, r.appuntamento);
      appuntamenti = [...visti.values()];
      ambito = `registro ${filtro.dal ?? "ultimi 90 giorni"} – ${filtro.al ?? "prossimi 60 giorni"}${filtro.stato ? `, stato ${filtro.stato}` : ""}${filtro.prova ? ", comprese le prove" : ""}`;
    } else {
      const filtro = filtroDaParametri({ vista: p.get("vista") ?? undefined, q: p.get("q") ?? undefined });
      const l = await leggiPrenotazioni(filtro, adesso.getTime());
      if (l.stato !== "ok") return new NextResponse(l.stato === "schema_assente" ? "Migrazione 0155 non eseguita" : "Lettura non riuscita", { status: 503 });
      appuntamenti = l.dati.map((r) => r.appuntamento);
      ambito = `prenotazioni, vista «${filtro.vista}»${filtro.testo ? `, ricerca «${filtro.testo}»` : ""}`;
    }

    if (formato === "csv") {
      const elenco = righe ?? (await a.comunicazioniDi(appuntamenti.map((x) => x.id))).map((c) => ({ appuntamento: appuntamenti.find((x) => x.id === c.appuntamentoId) ?? null, comunicazione: c }));
      elenco.sort((x, y) => Date.parse(x.appuntamento?.inizio ?? x.comunicazione.creataIl) - Date.parse(y.appuntamento?.inizio ?? y.comunicazione.creataIl) || x.comunicazione.tipo.localeCompare(y.comunicazione.tipo) || x.comunicazione.versione - y.comunicazione.versione);
      const csv = csvDa(elenco.map((r) => rigaCsv(r.appuntamento, r.comunicazione)));
      await a.registraAudit(sessione.userId, sessione.email, "esportazione", { formato, ambito, righe: elenco.length });
      return new NextResponse(csv, {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="registro-comunicazioni-demo-${timbro}.csv"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }

    const scelti = [...appuntamenti].sort((x, y) => Date.parse(x.inizio) - Date.parse(y.inizio)).slice(0, MASSIMO_PDF);
    const comunicazioni = await a.comunicazioniDi(scelti.map((x) => x.id));
    const evidenze = await a.evidenzeDi(comunicazioni.map((c) => c.id));
    const blocchi: BloccoRegistro[] = [];
    for (const ap of scelti) {
      const sue = comunicazioni.filter((c) => c.appuntamentoId === ap.id);
      blocchi.push({ appuntamento: ap, comunicazioni: sue, eventi: await a.eventiDiAppuntamento(ap.id), evidenze: evidenze.filter((e) => sue.some((c) => c.id === e.comunicazioneId)) });
    }
    const prove = righe ? righe.filter((r) => !r.appuntamento).map((r) => r.comunicazione) : [];
    const pdf = await creaPdfRegistro({ ambito: appuntamenti.length > MASSIMO_PDF ? `${ambito} (prime ${MASSIMO_PDF} di ${appuntamenti.length}: restringere il filtro)` : ambito, generatoIl: adesso, operatore: sessione.email, blocchi, prove });
    await a.registraAudit(sessione.userId, sessione.email, "esportazione", { formato, ambito, prenotazioni: blocchi.length });
    return new NextResponse(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="registro-comunicazioni-demo-${timbro}.pdf"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    if (e instanceof SchemaAssente) return new NextResponse("Migrazione 0155 non eseguita", { status: 503 });
    console.error("Gestione Demo: esportazione non riuscita", e instanceof Error ? e.message.slice(0, 200) : "errore");
    return new NextResponse("Esportazione non riuscita", { status: 500 });
  }
}
