// Pagine delle fonti per la ricerca a COSTO LIMITATO (16/12): le legge il NOSTRO server (rete sicura, solo domini ammessi, nessun costo AI)
// e al modello arrivano solo i brani pertinenti, entro un massimo di caratteri deciso prima. Tutto deterministico, nessun modello.
import { segnaliIniezione } from "../rete-sicura";
import { fonteAmmessa, type FonteUfficiale } from "./fonti";
import { decodificaEntita, normalizzaPerConfronto, radiciDi, type Lettore } from "./verifica";

/** Caratteri per token usati per TAGLIARE le pagine: prudente (l'italiano sta di solito sopra 3); il conteggio vero si fa prima dell'invio. */
export const CARATTERI_PER_TOKEN = 2.5;
/** Sotto questa misura la pagina non ha testo utile (per esempio contenuto caricato solo dal browser). */
export const MINIMO_TESTO_PAGINA = 200;
const OMISSIS = "[…]";

/**
 * Parte utile della pagina: su Normattiva il riquadro dell'articolo (con «Testo in vigore dal»), altrove <main> se c'è, sempre senza menu,
 * testata e piè di pagina. Le voci di menu costano token e possono finire tra i brani «pertinenti».
 */
export function contenutoPrincipale(html: string): string {
  const senzaMenu = (h: string) => h.replace(/<(nav|aside)\b[\s\S]*?<\/\1>/gi, " ");
  const n = /<div[^>]*\bid\s*=\s*"testoNormalizzato"[^>]*>/i.exec(html);
  if (n) {
    const resto = html.slice(n.index + n[0].length);
    const fine = resto.search(/<div[^>]*\bid\s*=\s*"mySidebarRight"|<footer\b/i);
    return fine < 0 ? resto : resto.slice(0, fine);
  }
  const m = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(html);
  if (m) return senzaMenu(m[1]);
  return senzaMenu(html).replace(/<(header|footer)\b[\s\S]*?<\/\1>/gi, " ");
}

// ───── articoli di legge su Normattiva: link permanenti pubblici (la pagina dell'atto contiene solo l'indice e il primo articolo) ─────
/** Articoli di legge letti al massimo per ricerca, oltre alle pagine (stesso spazio complessivo di testo). */
export const MAX_ARTICOLI = 8;
const ATTO = /^(decreto\.legislativo|decreto\.legge|legge|decreto\.del\.presidente\.della\.repubblica):\d{4}-\d{2}-\d{2};\d{1,4}$/;
/** Codici dei contratti abrogati: i loro articoli non si leggono come norme vigenti. */
const ATTI_SUPERATI = ["decreto.legislativo:2016-04-18;50", "decreto.legislativo:2006-04-12;163"];
const ARTICOLO = /^\d{1,3}(bis|ter|quater|quinquies|sexies|septies|octies)?$/;
/** Link permanente all'articolo nella versione VIGENTE; null se l'atto o il numero non hanno la forma prevista (mai URL composti dal modello). */
export function urlArticolo(atto: unknown, numero: unknown): string | null {
  const a = String(atto ?? "").toLowerCase().replace(/^urn:nir:stato:/, "").trim();
  const n = String(numero ?? "").toLowerCase().replace(/^art(icolo|\.)?\s*/, "").replace(/[\s-]/g, "");
  return ATTO.test(a) && !ATTI_SUPERATI.includes(a) && ARTICOLO.test(n) ? `https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:${a}~art${n}!vig=` : null;
}
const articoloSuperato = (url: string) => ATTI_SUPERATI.some((a) => url.toLowerCase().includes(`${a}~art`));
/** Pagina di un atto INTERO su Normattiva (senza articolo): non contiene gli articoli, quindi non si legge quando ne sono indicati. */
export const attoIntero = (url: string) => /^https:\/\/([a-z0-9-]+\.)*normattiva\.it\//i.test(url) && !/~art\d/i.test(url);
/** Il testo letto è davvero quell'articolo (Normattiva potrebbe rispondere con un altro contenuto). */
function eArticolo(url: string, testo: string): boolean {
  const n = /~art(\d+)([a-z]*)/i.exec(url);
  return !n || new RegExp(`\\bart(icolo|\\.)?\\s*${n[1]}[\\s-]*${n[2]}(?![\\da-z])`, "i").test(testo.slice(0, 1500));
}

/**
 * Pagina che tratta SOLO di un Codice dei contratti superato (d.lgs. 50/2016 o 163/2006) e mai di quello vigente (d.lgs. 36/2023): vera e
 * ufficiale, ma le sue regole non sono più quelle applicabili.
 */
export function codiceSuperato(testo: string): string | null {
  const t = normalizzaPerConfronto(testo);
  const cita = (giorno: string, numero: string, anno: string) => new RegExp(`${giorno} ${anno},? n\\.? ?${numero}\\b|\\b${numero}/${anno}\\b`).test(t);
  if (cita("31 marzo", "36", "2023")) return null;
  return cita("18 aprile", "50", "2016") ? "d.lgs. 50/2016" : cita("12 aprile", "163", "2006") ? "d.lgs. 163/2006" : null;
}

/** Testo leggibile di una pagina HTML: un paragrafo per riga, parole originali intatte (le citazioni devono restare ritrovabili). */
export const testoPagina = (html: string) => testoDi(contenutoPrincipale(html.replace(/<!--[\s\S]*?-->/g, " ")));
/** Testo dell'INTERA pagina, menu compresi: serve ai controlli di sicurezza, che non devono dipendere dal taglio dei menu. */
const testoIntero = (html: string) => testoDi(html.replace(/<!--[\s\S]*?-->/g, " "));
function testoDi(html: string): string {
  return decodificaEntita(
    html
      .replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/<\/?(p|div|li|ul|ol|tr|table|h[1-6]|section|article|header|footer|nav|main|br|dd|dt|blockquote|pre)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((r) => r.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** Brani più pertinenti entro `massimo` caratteri, nell'ordine originale; le parti saltate sono segnate con «[…]». */
export function braniPertinenti(testo: string, domanda: string, massimo: number): string {
  if (testo.length <= massimo) return testo;
  // blocchi da circa 900 caratteri: righe brevi unite, righe lunghe divise a fine frase
  const blocchi: string[] = [];
  let corrente = "";
  for (const riga of testo.split("\n").flatMap((r) => (r.length > 1200 ? (r.match(/[\s\S]{1,900}(?:[.;:]\s|$)|[\s\S]{1,900}/g) ?? [r]) : [r]))) {
    if (corrente && corrente.length + riga.length > 900) {
      blocchi.push(corrente);
      corrente = "";
    }
    corrente = corrente ? `${corrente}\n${riga.trim()}` : riga.trim();
  }
  if (corrente) blocchi.push(corrente);
  const radici = radiciDi(domanda);
  const numeri = [...new Set(domanda.match(/\b\d{1,4}\b/g) ?? [])].map((n) => new RegExp(`\\b${n}\\b`));
  const punti = blocchi.map((b) => {
    const r = radiciDi(b);
    const n = normalizzaPerConfronto(b);
    return [...radici].filter((x) => r.has(x)).length + numeri.filter((x) => x.test(n)).length;
  });
  const scelti = new Set<number>();
  let usati = 0;
  for (const i of blocchi.map((_, i) => i).sort((a, b) => punti[b] - punti[a] || a - b)) {
    const peso = blocchi[i].length + OMISSIS.length + 2; // spazio per l'eventuale segno di omissione
    if (usati + peso > massimo) continue;
    scelti.add(i);
    usati += peso;
  }
  let prima = -1;
  const parti: string[] = [];
  for (const i of [...scelti].sort((a, b) => a - b)) {
    if (i !== prima + 1) parti.push(OMISSIS);
    parti.push(blocchi[i]);
    prima = i;
  }
  return parti.join("\n").slice(0, massimo);
}

export type PaginaLetta = { url: string; titolo: string | undefined; testo: string };

/**
 * Legge fino a `massimo` pagine nell'ordine dato, UNA alla volta, senza mai insistere su una pagina che non risponde. Le pagine non
 * leggibili sono dichiarate in `scarti`, mai sostituite.
 */
export async function leggiPagine(o: { candidate: { url: string; titolo?: string }[]; fonti: FonteUfficiale[]; leggi: Lettore; massimo: number; caratteriPagina: number; caratteriTotali: number; domanda: string; fermati: () => boolean }): Promise<{ pagine: PaginaLetta[]; scarti: string[] }> {
  const pagine: PaginaLetta[] = [];
  const scarti: string[] = [];
  const domini = o.fonti.map((f) => f.dominio);
  let spazio = o.caratteriTotali;
  for (const c of o.candidate.slice(0, o.massimo * 2)) {
    if (pagine.length >= o.massimo || spazio < MINIMO_TESTO_PAGINA) break;
    if (o.fermati()) {
      scarti.push("letture interrotte: scadenza vicina");
      break;
    }
    const no = (motivo: string) => void scarti.push(`pagina non letta (${motivo}): ${c.url.slice(0, 160)}`);
    if (!fonteAmmessa(c.url, o.fonti)) {
      no("fuori dalle fonti ammesse");
      continue;
    }
    if (/\.(pdf|docx?|xlsx?|zip)$/i.test(new URL(c.url).pathname)) {
      no("documento non HTML: non verificabile dal codice");
      continue;
    }
    const r = await o.leggi(c.url, domini).catch(() => ({ stato: 0, testo: "", blocco: "rete" }));
    const antiRobot = /awsWafIntegration|verify that you're not a robot/i.test(r.testo);
    if (r.blocco || r.stato !== 200 || antiRobot) {
      no(r.blocco ?? (antiRobot ? "il sito chiede un controllo anti-robot: non si aggira" : `HTTP ${r.stato}`));
      continue;
    }
    const testo = testoPagina(r.testo);
    if (testo.length < MINIMO_TESTO_PAGINA) no("nessun testo leggibile");
    else if (!eArticolo(c.url, testo)) no("l'articolo richiesto non è nella pagina");
    // un articolo vigente può citare il vecchio Codice (norme transitorie): il controllo vale solo per le altre pagine
    else if (articoloSuperato(c.url) || (!/~art\d/i.test(c.url) && codiceSuperato(testo))) no(`tratta solo del Codice superato, ${codiceSuperato(testo) ?? "articolo abrogato"}`);
    else if ((testo.match(/\ufffd/g) ?? []).length > testo.length / 1000) no("codifica dei caratteri non leggibile");
    else if (segnaliIniezione(testoIntero(r.testo)).length) no("contiene istruzioni rivolte a un modello");
    else {
      const brani = braniPertinenti(testo, o.domanda, Math.min(o.caratteriPagina, spazio));
      spazio -= brani.length;
      pagine.push({ url: c.url, titolo: c.titolo, testo: brani });
    }
  }
  return { pagine, scarti };
}
