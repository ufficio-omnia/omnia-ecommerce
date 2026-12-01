// Keyword Intelligence Engine 1.0 — importatore riutilizzabile delle esportazioni di Google Keyword Planner.
//
// Regge: UTF-16 (LE/BE, con o senza BOM) e UTF-8 (con o senza BOM), latin1 come ultima risorsa; separatori tabulazione, punto e
// virgola e virgola; intestazioni in inglese e in italiano (anche miste, come nelle esportazioni reali); numeri all'italiana
// («0,78», «1.300»), percentuali, «∞», «--», celle vuote; volumi esatti o a intervalli («1K – 10K»); righe di titolo e di periodo prima
// dell'intestazione. Funzioni pure: stesso input → stesso output (l'importazione è idempotente per costruzione).
import { createHash } from "node:crypto";
import type { Concorrenza, RigaKeyword, Volume } from "./tipi";

export type Decodifica = { testo: string; codifica: string };

export function decodifica(buf: Buffer): Decodifica {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return { testo: buf.subarray(2).toString("utf16le"), codifica: "UTF-16LE con BOM" };
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const scambiato = Buffer.from(buf.subarray(2));
    scambiato.swap16();
    return { testo: scambiato.toString("utf16le"), codifica: "UTF-16BE con BOM" };
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return { testo: buf.subarray(3).toString("utf8"), codifica: "UTF-8 con BOM" };
  // UTF-16 senza BOM: molti zeri nei byte dispari (LE) o pari (BE).
  const campione = buf.subarray(0, Math.min(buf.length, 400));
  let zeriDispari = 0;
  let zeriPari = 0;
  for (let i = 0; i < campione.length; i++) {
    if (campione[i] !== 0) continue;
    if (i % 2) zeriDispari++;
    else zeriPari++;
  }
  if (zeriDispari > campione.length / 4) return { testo: buf.toString("utf16le"), codifica: "UTF-16LE senza BOM" };
  if (zeriPari > campione.length / 4) {
    const scambiato = Buffer.from(buf.subarray(0, buf.length - (buf.length % 2)));
    scambiato.swap16();
    return { testo: scambiato.toString("utf16le"), codifica: "UTF-16BE senza BOM" };
  }
  const utf8 = buf.toString("utf8");
  if (!utf8.includes("�")) return { testo: utf8, codifica: "UTF-8" };
  return { testo: buf.toString("latin1"), codifica: "ISO-8859-1 (ripiego)" };
}

/** Separatore della riga d'intestazione: quello che compare più volte fuori dalle virgolette. */
export function separatore(riga: string): "\t" | ";" | "," {
  const conta = (c: string) => riga.replace(/"[^"]*"/g, "").split(c).length - 1;
  const t = conta("\t");
  const pv = conta(";");
  const v = conta(",");
  if (t >= pv && t >= v && t > 0) return "\t";
  return pv >= v ? ";" : ",";
}

/** Divide una riga CSV/TSV rispettando le virgolette («"0,78"», «""» = virgoletta). */
export function dividiRiga(riga: string, sep: string): string[] {
  const celle: string[] = [];
  let cella = "";
  let tra = false;
  for (let i = 0; i < riga.length; i++) {
    const c = riga[i];
    if (tra) {
      if (c === '"' && riga[i + 1] === '"') {
        cella += '"';
        i++;
      } else if (c === '"') tra = false;
      else cella += c;
    } else if (c === '"') tra = true;
    else if (c === sep) {
      celle.push(cella);
      cella = "";
    } else cella += c;
  }
  celle.push(cella);
  return celle.map((x) => x.trim());
}

// ───── Intestazioni localizzate ─────
type Campo =
  | "keyword"
  | "valuta"
  | "volume"
  | "trimestrale"
  | "annuale"
  | "concorrenza"
  | "indice"
  | "offertaMin"
  | "offertaMax"
  | "nellAccount"
  | "nelPiano";

const INTESTAZIONI: [Campo, RegExp][] = [
  ["keyword", /^(keyword|parola chiave|parole chiave)$/i],
  ["valuta", /^(currency|valuta)$/i],
  ["volume", /^(avg\.? monthly searches|media delle ricerche mensili|ricerche mensili medie)$/i],
  ["trimestrale", /^(three month change|modifica trimestrale|variazione trimestrale)$/i],
  ["annuale", /^(yoy change|year over year change|modifica su base annua|variazione su base annua)$/i],
  ["indice", /^(competition \(indexed value\)|concorrenza \(valore indicizzato\))$/i],
  ["concorrenza", /^(competition|concorrenza)$/i],
  ["offertaMin", /^(top of page bid \(low range\)|offerta per la parte superiore della pagina \(intervallo (basso|inferiore)\))$/i],
  ["offertaMax", /^(top of page bid \(high range\)|offerta per la parte superiore della pagina \(intervallo (alto|superiore)\))$/i],
  ["nellAccount", /^(in account\?|nell'account\?)$/i],
  ["nelPiano", /^(in plan\?|nel piano\?)$/i],
];

// Colonne che Keyword Planner riempie solo con un account collegato a Search Console o con campagne attive: si conservano nella riga
// grezza ma NON diventano dati del modello (una posizione organica media non va confusa con un'idea di keyword).
const IGNORATE = /^(ad impression share|organic impression share|organic average position|quota impressioni annuncio|quota impressioni organiche|posizione media organica)$/i;

const MESI: Record<string, number> = {
  jan: 1, gen: 1, january: 1, gennaio: 1, feb: 2, february: 2, febbraio: 2, mar: 3, march: 3, marzo: 3, apr: 4, april: 4, aprile: 4,
  may: 5, mag: 5, maggio: 5, jun: 6, giu: 6, june: 6, giugno: 6, jul: 7, lug: 7, july: 7, luglio: 7, aug: 8, ago: 8, august: 8, agosto: 8,
  sep: 9, set: 9, sept: 9, september: 9, settembre: 9, oct: 10, ott: 10, october: 10, ottobre: 10, nov: 11, november: 11, novembre: 11,
  dec: 12, dic: 12, december: 12, dicembre: 12,
};

/** «Searches: Nov 2025», «Ricerche: nov 2025», «Ricerche: novembre 2025» → «2025-11». */
export function meseColonna(intestazione: string): string | null {
  const m = intestazione.match(/^(?:searches|ricerche)\s*:\s*([a-zà-ù.]+)\s+(\d{4})$/i);
  if (!m) return null;
  const n = MESI[m[1].toLowerCase().replace(/\.$/, "")];
  return n ? `${m[2]}-${String(n).padStart(2, "0")}` : null;
}

/** «1 novembre 2025 - 31 ottobre 2026» o «November 1, 2025 - October 31, 2026» → { da: "2025-11", a: "2026-10" }. */
export function periodo(riga: string): { da: string; a: string } | null {
  const date = [...riga.toLowerCase().matchAll(/(?:(\d{1,2})\s+([a-zà-ù]+)\s+(\d{4}))|(?:([a-z]+)\s+(\d{1,2}),\s*(\d{4}))/g)].map((m) => {
    const nome = m[2] ?? m[4];
    const anno = m[3] ?? m[6];
    const mese = MESI[nome];
    return mese ? `${anno}-${String(mese).padStart(2, "0")}` : null;
  });
  return date.length === 2 && date[0] && date[1] ? { da: date[0], a: date[1] } : null;
}

// ───── Valori ─────
const VUOTI = new Set(["", "--", "-", "—", "n/a", "na"]);

/** Numero all'italiana o all'inglese: «0,78», «1.300», «1,300.50», «2.5». null se vuoto, «--» o non numerico. */
export function numero(s: string): number | null {
  const t = s.replace(/[€$\s ]/g, "").replace(/%$/, "");
  if (VUOTI.has(t.toLowerCase()) || t === "∞") return null;
  let n = t;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, "").replace(",", "."); // 1.300 / 1.300,5
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(n)) n = n.replace(/,/g, ""); // 1,300 / 1,300.5
  else n = n.replace(",", ".");
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

/** Percentuale: «133%» → 133; «∞» e «--» → null (variazione non calcolabile, non zero). */
export function percentuale(s: string): number | null {
  return numero(s);
}

function quantita(s: string): number | null {
  const m = s.trim().toLowerCase().match(/^([\d.,]+)\s*(k|mln|mio|m|mld|b)?$/);
  if (!m) return null;
  const base = numero(m[1]);
  if (base === null) return null;
  const molt = m[2] === "k" ? 1e3 : m[2] === "mln" || m[2] === "mio" || m[2] === "m" ? 1e6 : m[2] === "mld" || m[2] === "b" ? 1e9 : 1;
  return Math.round(base * molt);
}

/** Volume: «590» → esatto; «1K – 10K», «10-100», «100 – 1K» → intervallo; vuoto o «--» → null (non disponibile, non zero). */
export function volume(s: string): Volume | null {
  const t = s.trim();
  if (VUOTI.has(t.toLowerCase())) return null;
  const intervallo = t.split(/\s*[–—-]\s*/);
  if (intervallo.length === 2 && intervallo[0] && intervallo[1]) {
    const min = quantita(intervallo[0]);
    const max = quantita(intervallo[1]);
    if (min !== null && max !== null) return { tipo: "intervallo", min, max };
  }
  const v = quantita(t);
  return v === null ? null : { tipo: "esatto", valore: v };
}

export function concorrenza(s: string): Concorrenza {
  const t = s.trim().toLowerCase();
  if (t === "bassa" || t === "low") return "bassa";
  if (t === "media" || t === "medium") return "media";
  if (t === "alta" || t === "high") return "alta";
  return "sconosciuta";
}

function siNo(s: string): boolean | null {
  const t = s.trim().toLowerCase();
  if (t === "y" || t === "yes" || t === "sì" || t === "si" || t === "s") return true;
  if (t === "n" || t === "no") return false;
  return null;
}

export function sha256(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export type EsitoLettura = {
  codifica: string;
  separatore: "\t" | ";" | ",";
  titolo: string | null;
  periodo: { da: string; a: string } | null;
  periodoTesto: string | null;
  intestazioni: string[];
  colonneNonRiconosciute: string[];
  righe: RigaKeyword[];
  anomalie: string[];
};

/** Legge un'esportazione di Keyword Planner. Non lancia eccezioni su righe malformate: le segnala tra le anomalie. */
export function leggiEsportazione(buf: Buffer, fonteId: string): EsitoLettura {
  const { testo, codifica } = decodifica(buf);
  const linee = testo.replace(/\r\n?/g, "\n").split("\n");
  const anomalie: string[] = [];
  // L'intestazione è la prima riga che contiene la colonna della keyword; prima ci sono titolo e periodo.
  const iIntestazione = linee.findIndex((l) => /(^|[\t;,"])\s*(keyword|parola chiave|parole chiave)\s*($|[\t;,"])/i.test(l));
  if (iIntestazione < 0) throw new Error("intestazione non trovata (nessuna colonna «Keyword» o «Parola chiave»)");
  const sep = separatore(linee[iIntestazione]);
  const intestazioni = dividiRiga(linee[iIntestazione], sep);
  const prima = linee.slice(0, iIntestazione).map((l) => l.trim()).filter(Boolean);
  const titolo = prima[0] ?? null;
  const rigaPeriodo = prima.find((l) => periodo(l)) ?? null;
  const per = rigaPeriodo ? periodo(rigaPeriodo) : null;
  if (!per) anomalie.push("periodo di rilevazione non indicato nel file");

  const indice: Partial<Record<Campo, number>> = {};
  const mesi: { i: number; mese: string }[] = [];
  const nonRiconosciute: string[] = [];
  intestazioni.forEach((h, i) => {
    const campo = INTESTAZIONI.find(([, re]) => re.test(h))?.[0];
    if (campo && indice[campo] === undefined) indice[campo] = i;
    else {
      const m = meseColonna(h);
      if (m) mesi.push({ i, mese: m });
      else if (!IGNORATE.test(h)) nonRiconosciute.push(h);
    }
  });
  if (indice.keyword === undefined) throw new Error("colonna della keyword non riconosciuta");
  if (indice.volume === undefined) anomalie.push("colonna del volume medio mensile assente");

  const righe: RigaKeyword[] = [];
  const cella = (celle: string[], c: Campo) => (indice[c] === undefined ? "" : (celle[indice[c]!] ?? ""));
  for (let i = iIntestazione + 1; i < linee.length; i++) {
    if (!linee[i].trim()) continue;
    const celle = dividiRiga(linee[i], sep);
    const kw = cella(celle, "keyword").replace(/\s+/g, " ").trim();
    if (!kw) {
      anomalie.push(`riga ${i + 1}: keyword vuota, ignorata`);
      continue;
    }
    if (celle.length !== intestazioni.length) anomalie.push(`riga ${i + 1}: ${celle.length} colonne invece di ${intestazioni.length}`);
    const grezza: Record<string, string> = {};
    intestazioni.forEach((h, j) => (grezza[h] = celle[j] ?? ""));
    righe.push({
      fonteId,
      riga: i + 1,
      keywordOriginale: kw,
      valuta: cella(celle, "valuta") || null,
      volume: volume(cella(celle, "volume")),
      variazioneTrimestrale: percentuale(cella(celle, "trimestrale")),
      variazioneAnnuale: percentuale(cella(celle, "annuale")),
      concorrenzaAds: concorrenza(cella(celle, "concorrenza")),
      indiceConcorrenzaAds: numero(cella(celle, "indice")),
      offertaMinPaginaSuperiore: numero(cella(celle, "offertaMin")),
      offertaMaxPaginaSuperiore: numero(cella(celle, "offertaMax")),
      ricercheMensili: mesi.map(({ i: j, mese }) => ({ mese, valore: numero(celle[j] ?? "") })),
      nellAccount: siNo(cella(celle, "nellAccount")),
      nelPiano: siNo(cella(celle, "nelPiano")),
      grezza,
    });
  }
  return { codifica, separatore: sep, titolo, periodo: per, periodoTesto: rigaPeriodo, intestazioni, colonneNonRiconosciute: nonRiconosciute, righe, anomalie };
}
