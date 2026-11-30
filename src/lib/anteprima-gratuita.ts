import { createAdminClient } from "@/lib/supabase/admin";

// Anteprima gratuita della Relazione Tecnica (pagina /offerta-tecnica-gare-appalto-pulizia).
// Il PDF sta nel bucket privato «documents» sotto un percorso fisso: la pagina pubblica lo
// raggiunge solo con un signed URL generato dopo il modulo; la console lo sostituisce.
export const ANTEPRIMA_BUCKET = "documents";
export const ANTEPRIMA_PERCORSO = "lead-magnets/offerta-tecnica-pulizia-anteprima.pdf";
// copia del file sostituito, tenuta per poter tornare indietro dalla console
export const ANTEPRIMA_PERCORSO_PRECEDENTE = "lead-magnets/offerta-tecnica-pulizia-anteprima-precedente.pdf";
// cartella dei caricamenti in corso dalla console (il browser carica qui, poi il server lo mette al posto giusto)
export const ANTEPRIMA_CARTELLA_CARICAMENTI = "lead-magnets/caricamenti";
export const ANTEPRIMA_NOME_DOWNLOAD = "Offerta-tecnica-anteprima-OMNIA.pdf";
export const ANTEPRIMA_LIMITE_BYTE = 50 * 1024 * 1024;

// Oggetto delle email di notifica a info@ (usato anche per ritrovarle nello storico di Resend).
export const OGGETTO_NOTIFICA_ANTEPRIMA = "Nuovo download anteprima";

export type DownloadAnteprima = {
  id: string;
  email: string;
  azienda: string | null;
  gara: string | null;
  consenso_commerciale: boolean | null;
  scaricato_il: string;
  provenienza: "sito" | "storico_resend" | "importazione";
};

export type NuovoDownload = {
  email: string;
  azienda: string | null;
  gara: string | null;
  consenso_commerciale: boolean | null;
  scaricato_il: string;
  provenienza: DownloadAnteprima["provenienza"];
  resend_id?: string | null;
};

function taglia(valore: string | null | undefined, massimo: number): string | null {
  const v = (valore ?? "").trim();
  return v ? v.slice(0, massimo) : null;
}

export function normalizzaDownload(d: NuovoDownload): NuovoDownload {
  return {
    email: d.email.trim().toLowerCase().slice(0, 320),
    azienda: taglia(d.azienda, 300),
    gara: taglia(d.gara, 1000),
    consenso_commerciale: d.consenso_commerciale,
    scaricato_il: d.scaricato_il,
    provenienza: d.provenienza,
    resend_id: d.resend_id ?? null,
  };
}

// Scritto dal modulo pubblico dopo la risposta al browser: un errore qui non deve mai
// bloccare il download (resta comunque l'email a info@).
export async function registraDownloadAnteprima(d: NuovoDownload): Promise<void> {
  const { error } = await createAdminClient().from("anteprima_download").insert(normalizzaDownload(d));
  if (error) console.error("anteprima-download: registrazione nel database non riuscita", error.message);
}

// ───────────── lettura delle email di notifica (storico Resend) ─────────────

function decodificaHtml(testo: string): string {
  return testo
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// Le notifiche hanno una tabella a due colonne «etichetta | valore» (vedi
// src/app/actions/anteprima-download.ts). I valori sono già passati da escapeHtml.
export function leggiCampiNotifica(html: string): Record<string, string> {
  const campi: Record<string, string> = {};
  const riga = /<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g;
  for (const m of html.matchAll(riga)) {
    campi[decodificaHtml(m[1].trim())] = decodificaHtml(m[2].trim());
  }
  return campi;
}

export function downloadDaNotifica(html: string, inviataIl: string, resendId: string): NuovoDownload | null {
  const campi = leggiCampiNotifica(html);
  const email = (campi["Email"] ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const vuoto = (v: string | undefined) => (!v || v === "—" ? null : v);
  const consenso = campi["Consenso commerciale"];
  return {
    email,
    azienda: vuoto(campi["Azienda"]),
    gara: vuoto(campi["Per quale gara"]),
    consenso_commerciale: consenso === "Sì" ? true : consenso === "No" ? false : null,
    // la data di invio della notifica coincide (al secondo) con il download
    scaricato_il: new Date(inviataIl.replace(" ", "T").replace(/\+00$/, "Z")).toISOString(),
    provenienza: "storico_resend",
    resend_id: resendId,
  };
}

// ───────────── importazione a mano (righe incollate) ─────────────

const MESI: Record<string, number> = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
  luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12,
};

// Ora italiana → istante UTC (gestisce ora legale/solare senza librerie).
function daOraRoma(anno: number, mese: number, giorno: number, ore: number, minuti: number): Date | null {
  if (mese < 1 || mese > 12 || giorno < 1 || giorno > 31 || ore > 23 || minuti > 59) return null;
  const ipotesi = Date.UTC(anno, mese - 1, giorno, ore, minuti);
  const parti = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(ipotesi));
  const v = (tipo: string) => Number(parti.find((p) => p.type === tipo)?.value ?? "0");
  const comeRoma = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"));
  const risultato = new Date(ipotesi - (comeRoma - ipotesi));
  return Number.isNaN(risultato.getTime()) ? null : risultato;
}

// Accetta «30/11/2026 18:36», «30/11/2026», «2026-11-30 18:36», «30 novembre 2026 alle ore 18:36».
// Senza ora vale mezzogiorno (ora italiana), così il giorno resta quello giusto.
export function leggiDataImportata(testo: string): Date | null {
  const t = testo.trim().toLowerCase();
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ ,t]+(?:alle\s+(?:ore\s+)?)?(\d{1,2})[:.](\d{2}))?$/);
  if (m) return daOraRoma(+m[3], +m[2], +m[1], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0);
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ t](\d{1,2}):(\d{2}))?$/);
  if (m) return daOraRoma(+m[1], +m[2], +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0);
  m = t.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})(?:[ ,]+(?:alle\s+(?:ore\s+)?)?(\d{1,2})[:.](\d{2}))?$/);
  if (m && MESI[m[2]]) return daOraRoma(+m[3], MESI[m[2]], +m[1], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0);
  return null;
}

export type RigaImportata = { riga: number; download?: NuovoDownload; errore?: string };

// Una riga per download: «email ; data [; azienda [; gara]]» (separatore ; oppure tabulazione,
// come quando si copia da un foglio di calcolo). Ordine di email e data indifferente.
export function leggiRigheImportate(testo: string): RigaImportata[] {
  const risultati: RigaImportata[] = [];
  testo.split(/\r?\n/).forEach((grezza, indice) => {
    const riga = grezza.trim();
    if (!riga) return;
    const campi = riga.split(/\t|;/).map((c) => c.trim());
    const posEmail = campi.findIndex((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c));
    if (posEmail < 0) return risultati.push({ riga: indice + 1, errore: "email mancante o non valida" });
    const altri = campi.filter((_, i) => i !== posEmail);
    const posData = altri.findIndex((c) => leggiDataImportata(c) !== null);
    if (posData < 0) return risultati.push({ riga: indice + 1, errore: "data mancante o non leggibile" });
    const data = leggiDataImportata(altri[posData])!;
    if (data.getTime() > Date.now() + 60_000) return risultati.push({ riga: indice + 1, errore: "data nel futuro" });
    const resto = altri.filter((_, i) => i !== posData);
    risultati.push({
      riga: indice + 1,
      download: normalizzaDownload({
        email: campi[posEmail],
        azienda: resto[0] ?? null,
        gara: resto[1] ?? null,
        consenso_commerciale: null,
        scaricato_il: data.toISOString(),
        provenienza: "importazione",
      }),
    });
  });
  return risultati;
}
