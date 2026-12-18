// Post-processing DETERMINISTICO di tutto ciò che scrive un agente (FASE 09 M4). Modulo PURO.
// Mai affidarsi solo al prompt: le regole del sito si applicano qui, in codice, a ogni uscita e alla bozza finale.
// - Fonti delle gare: mai nominate sul sito pubblico → «molte fonti ufficiali».
// - Marchio: sempre «OMNIA AI» (mai «Omnia AI», «OMNIA-AI»…), domini esclusi; mai nell'H1.
// - Firma: responsabilità editoriale solo aziendale, «A cura di OMNIA AI»; firme personali rimosse.
// - Promesse di risultato: segnalate come BLOCCANTI (non riscritte: decide una persona).
// - Numeri e riferimenti normativi assenti dai fatti e dalle fonti del contesto: segnalati «da verificare».
import { senzaSigle } from "../../seo/sigle";
import { promessaNonNegata } from "../promesse";
import type { Fatto, Rilievo } from "./tipi";

/** Nomi di piattaforme e fonti delle gare (sito pubblico: mai nominate). Case-sensitive dove il nome è una parola comune. */
const FONTI_GARE = ["Sintel", "SardegnaCAT", "TuttoGare", "SATER", "EmPULIA", "SIAPS", "Traspare", "ASMECOMM", "GIADA", "TED", "PVL", "START", "Net4market"];
const NOME_FONTE = `(?:${FONTI_GARE.join("|")})`;
// una o più fonti in fila: «Sintel», «SATER e TuttoGare», «Sintel, SATER o START»; «portale/piattaforma» davanti incluso
const FILA_FONTI = new RegExp(`(?:(?:il |la |i |le )?(?:portal[ei]|piattaform[ae]) )?\\b${NOME_FONTE}\\b(?:(?:, | e | o | ed )\\b${NOME_FONTE}\\b)*`, "g");

const MARCHIO = /\b(?:omnia[\s-]?ai)\b(?![.-]it)/gi;
// firma = formula + NOME PROPRIO (maiuscole, eventuale titolo): «scritto da una persona» non è una firma
const FIRMA_ESPLICITA = /\b(?:[Aa] cura di|[Ss]critto da|[Ff]irmato da|[Aa]utore:)\s+(?!OMNIA AI\b)(?:(?:[Dd]ott|[Dd]r|[Ii]ng|[Aa]vv|[Pp]rof)\.?\s+)?[A-ZÀ-Ü][a-zà-ù']+(?:\s+[A-ZÀ-Ü][a-zà-ù']+){0,2}/g;

const PROMESSE = /\b(garantiamo|garantit[oaie]|vincerai|vincerete|vittoria (?:certa|sicura|garantita)|aggiudicazione (?:certa|sicura|garantita)|primo posto su google|100\s?% di successo|successo assicurato|senza alcun rischio)\b/i;

export type EsitoPulizia = { testo: string; modifiche: string[] };

/** Regole di riscrittura deterministiche su UNA stringa di testo (mai su URL). */
export function pulisciTesto(s: string): EsitoPulizia {
  const modifiche: string[] = [];
  let t = s;
  const fonti = t.match(FILA_FONTI);
  if (fonti) {
    t = t.replace(FILA_FONTI, "molte fonti ufficiali");
    modifiche.push(`fonti delle gare sostituite con «molte fonti ufficiali» (${[...new Set(fonti)].join("; ")})`);
  }
  const marchio = t.match(MARCHIO)?.filter((m) => m !== "OMNIA AI");
  if (marchio?.length) modifiche.push(`marchio normalizzato in «OMNIA AI» (${[...new Set(marchio)].join(", ")})`);
  t = t.replace(MARCHIO, "OMNIA AI");
  const firme = [...(t.match(FIRMA_ESPLICITA) ?? [])];
  if (firme.length) {
    t = t.replace(FIRMA_ESPLICITA, "A cura di OMNIA AI");
    modifiche.push(`firma personale sostituita con «A cura di OMNIA AI» (${firme.join("; ")})`);
  }
  const pulito = senzaSigle(t);
  if (pulito !== t) {
    t = pulito;
    modifiche.push("sigle interne dei fatti («[R…]») tolte dal testo");
  }
  // ripetizioni create dalle sostituzioni («molte fonti ufficiali e molte fonti ufficiali»)
  t = t.replace(/molte fonti ufficiali(?:(?:, | e | o )molte fonti ufficiali)+/g, "molte fonti ufficiali");
  return { testo: t, modifiche };
}

/** Applica pulisciTesto a ogni stringa di un oggetto (chiavi «url», «ancora» e simili escluse). */
export function pulisciOggetto<T>(x: T, modifiche: string[] = [], chiave = ""): T {
  if (typeof x === "string") {
    if (/^(url|ancora|riferimento|azioni|id|tipo|variante|schermata)$/.test(chiave) || /^https?:\/\//.test(x)) return x;
    const r = pulisciTesto(x);
    modifiche.push(...r.modifiche);
    return r.testo as T;
  }
  if (Array.isArray(x)) return x.map((v) => pulisciOggetto(v, modifiche, chiave)) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, pulisciOggetto(v, modifiche, k)])) as T;
  return x;
}

/** Tutte le stringhe di un oggetto, per i controlli. */
export function testiDi(x: unknown, chiave = ""): string[] {
  if (typeof x === "string") return /^(url|ancora|riferimento|id|tipo|variante|schermata)$/.test(chiave) || /^https?:\/\//.test(x) ? [] : [x];
  if (Array.isArray(x)) return x.flatMap((v) => testiDi(v, chiave));
  if (x && typeof x === "object") return Object.entries(x).flatMap(([k, v]) => testiDi(v, k));
  return [];
}

export function promesseVietate(testi: string[], agente: string): Rilievo[] {
  return testi.flatMap((t) => {
    const m = promessaNonNegata(t, PROMESSE);
    return m ? [{ agente, livello: "bloccante" as const, messaggio: `promessa di risultato: «${m}» in «${t.slice(0, 90)}»` }] : [];
  });
}

// ───── Numeri e riferimenti normativi ─────
const NORMA = /\b(?:art(?:icolo|\.)\s?\d+(?:[-\s]?(?:bis|ter|quater))?|(?:D\.\s?Lgs\.?|d\.lgs\.?|decreto legislativo|D\.M\.|D\.P\.R\.|legge|L\.)\s?(?:\d{1,2}\s\w+\s)?\d{4}(?:,?\s?n\.\s?\d+)?|n\.\s?\d+\/\d{4})/gi;
const NUMERO = /(?<![\w/])(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s?(%|€|euro|giorni|mesi|anni|pagine|ore)?(?![\w/])/gi;

const normalizza = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/articolo/g, "art.").replace(/art\.\s?/g, "art. ").replace(/decreto legislativo/g, "d.lgs.").trim();
const cifre = (s: string) => s.replace(/[.\s]/g, "").replace(",", ".");

/** Numeri «significativi» di un testo: percentuali, importi, durate e numeri di almeno due cifre (gli elenchi «1, 2, 3» no). */
export function numeriDi(t: string): string[] {
  const out: string[] = [];
  for (const m of t.matchAll(NUMERO)) {
    const n = m[1];
    if (!m[2] && n.replace(/\D/g, "").length < 2) continue;
    out.push(cifre(n));
  }
  return out;
}
export const normeDi = (t: string) => [...t.matchAll(NORMA)].map((m) => normalizza(m[0]));

/** Numeri e norme di un testo che NON compaiono nei fatti o nei titoli delle fonti del contesto. */
export function datiNonVerificati(testo: string, fatti: Fatto[], titoliFonti: string[]) {
  const base = [...fatti.map((f) => f.testo), ...titoliFonti].join(" \n ");
  const numeriNoti = new Set(numeriDi(base));
  const normeNote = normalizza(base);
  // i numeri dentro un riferimento normativo («art. 101») si valutano come norma, non due volte
  const numeri = [...new Set(numeriDi(testo.replace(NORMA, " ")).filter((n) => !numeriNoti.has(n)))];
  const norme = [...new Set(normeDi(testo).filter((n) => !normeNote.includes(n)))];
  return { numeri, norme };
}

/** I fatti che una frase usa: quelli di cui riprende almeno un numero o una norma. */
export function fattiUsati(frase: string, fatti: Fatto[]): string[] {
  const n = new Set(numeriDi(frase));
  const r = normeDi(frase);
  return fatti.filter((f) => numeriDi(f.testo).some((x) => n.has(x)) || r.some((x) => normalizza(f.testo).includes(x))).map((f) => f.id);
}

/** Tronca alla parola, senza puntini (title e description hanno limiti rigidi). */
export function taglia(s: string, max: number): string {
  if (s.length <= max) return s;
  const t = s.slice(0, max + 1);
  return (t.lastIndexOf(" ") > max * 0.6 ? t.slice(0, t.lastIndexOf(" ")) : s.slice(0, max)).replace(/[\s,;:–-]+$/, "");
}

/** L'H1 descrive l'argomento: mai il marchio (regola SEO del sito). */
export function h1SenzaMarchio(h1: string): string {
  return h1.replace(/\s*[-–—|:]?\s*\bOMNIA AI\b\s*[-–—|:]?\s*/g, " ").replace(/\s{2,}/g, " ").trim();
}

export const FIRMA_SITO = "A cura di OMNIA AI";
