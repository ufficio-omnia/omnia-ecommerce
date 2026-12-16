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

/** Testo leggibile di una pagina HTML: un paragrafo per riga, parole originali intatte (le citazioni devono restare ritrovabili). */
export function testoPagina(html: string): string {
  return decodificaEntita(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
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
export async function leggiPagine(o: { candidate: { url: string; titolo?: string }[]; fonti: FonteUfficiale[]; leggi: Lettore; massimo: number; caratteriPagina: number; domanda: string; fermati: () => boolean }): Promise<{ pagine: PaginaLetta[]; scarti: string[] }> {
  const pagine: PaginaLetta[] = [];
  const scarti: string[] = [];
  const domini = o.fonti.map((f) => f.dominio);
  for (const c of o.candidate.slice(0, o.massimo * 2)) {
    if (pagine.length >= o.massimo) break;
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
    if (r.blocco || r.stato !== 200) {
      no(r.blocco ?? `HTTP ${r.stato}`);
      continue;
    }
    const testo = testoPagina(r.testo);
    if (testo.length < MINIMO_TESTO_PAGINA) no("nessun testo leggibile");
    else if ((testo.match(/�/g) ?? []).length > testo.length / 1000) no("codifica dei caratteri non leggibile");
    else if (segnaliIniezione(testo).length) no("contiene istruzioni rivolte a un modello");
    else pagine.push({ url: c.url, titolo: c.titolo, testo: braniPertinenti(testo, o.domanda, o.caratteriPagina) });
  }
  return { pagine, scarti };
}
