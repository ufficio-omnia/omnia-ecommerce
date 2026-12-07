// Verifica DETERMINISTICA dei fatti trovati dalla ricerca (FASE 09 TER). «Una fonte citata non costituisce da sola una verifica»:
// il codice rilegge la pagina della fonte (rete sicura, solo domini ammessi) e controlla che
//   1. la CITAZIONE riportata dal modello compaia davvero nel testo della fonte (confronto normalizzato; tollerati solo spazi,
//      maiuscole, accenti, apostrofi e virgolette tipografiche);
//   2. ogni elemento SOSTANZIALE dell'affermazione — numeri, importi, percentuali, articoli e atti normativi, date — compaia nella
//      citazione stessa (non basta che sia altrove nella pagina: l'affermazione deve dire ciò che dice la frase citata).
// Esiti: verificato · non_corrispondente (con il motivo) · non_raggiungibile · fonte_non_ammessa. Nessun modello coinvolto.
import { numeriDi, normeDi } from "../motore/postprocesso";
import { fonteAmmessa, type FonteUfficiale } from "./fonti";

export type FattoDaVerificare = { testo: string; citazione: string; url: string };
export type EsitoVerifica = { esito: "verificato" | "non_corrispondente" | "non_raggiungibile" | "fonte_non_ammessa"; dettaglio: string };

/** Testo confrontabile: senza markup, minuscolo, senza accenti, apostrofi e virgolette unificati, spazi compressi. */
export function normalizzaPerConfronto(s: string): string {
  return s
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’‚‛′`]/g, "'")
    .replace(/[“”„«»″]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const MESI = "gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre";
const DATA = new RegExp(`\\b(\\d{1,2})(?:°|º)?\\s+(${MESI})\\s+(\\d{4})\\b|\\b(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4})\\b`, "gi");
/** Date in forma canonica «g-m-aaaa» (1 luglio 2023 = 01/07/2023 = 1.7.2023). */
export function dateDi(t: string): string[] {
  const mesi = MESI.split("|");
  return [...normalizzaPerConfronto(t).matchAll(DATA)].map((m) => (m[1] ? `${Number(m[1])}-${mesi.indexOf(m[2]) + 1}-${m[3]}` : `${Number(m[4])}-${Number(m[5])}-${m[6]}`));
}

/** Elementi sostanziali dell'affermazione che DEVONO comparire nella citazione. */
export function elementiSostanziali(testo: string): { numeri: string[]; norme: string[]; date: string[] } {
  const date = dateDi(testo);
  // i numeri che fanno parte di una data o di un riferimento normativo si controllano come tali, non come numeri sciolti
  const senzaDateENorme = normalizzaPerConfronto(testo).replace(DATA, " ").replace(/\b(art(icolo|\.)?|d\.?\s?lgs\.?|decreto legislativo|legge|l\.|d\.?p\.?r\.?|d\.?m\.?)\s?[\d/., -]+(bis|ter|quater)?/gi, " ");
  return { numeri: [...new Set(numeriDi(senzaDateENorme).map((n) => n.replace(/\s/g, "")))], norme: [...new Set(normeDi(testo))], date: [...new Set(date)] };
}

/** Confronto della SOLA logica (testo della fonte già scaricato). */
export function confrontaFatto(f: FattoDaVerificare, testoFonte: string): EsitoVerifica {
  const fonte = normalizzaPerConfronto(testoFonte);
  const cit = normalizzaPerConfronto(f.citazione).replace(/^["'«]+|["'»]+$/g, "").trim();
  if (cit.length < 20) return { esito: "non_corrispondente", dettaglio: "citazione troppo breve per una verifica (almeno 20 caratteri)" };
  if (!fonte.includes(cit)) {
    // ellissi «…» o «[...]»: ogni frammento deve comparire, nell'ordine
    const pezzi = cit.split(/\s*(?:\.\.\.|…|\[\.\.\.\]|\(\.\.\.\))\s*/).filter((p) => p.length >= 12);
    let da = 0;
    const tutti = pezzi.length > 1 && pezzi.every((p) => {
      const i = fonte.indexOf(p, da);
      if (i < 0) return false;
      da = i + p.length;
      return true;
    });
    if (!tutti) return { esito: "non_corrispondente", dettaglio: "la citazione non compare nel testo della fonte" };
  }
  const el = elementiSostanziali(f.testo);
  const nella = elementiSostanziali(f.citazione);
  const mancanti = [
    ...el.numeri.filter((n) => !nella.numeri.includes(n)).map((n) => `numero ${n}`),
    ...el.norme.filter((n) => !nella.norme.includes(n)).map((n) => `riferimento «${n}»`),
    ...el.date.filter((d) => !nella.date.includes(d)).map((d) => `data ${d}`),
  ];
  if (mancanti.length) return { esito: "non_corrispondente", dettaglio: `l'affermazione contiene elementi assenti dalla citazione: ${mancanti.slice(0, 4).join(", ")}` };
  return { esito: "verificato", dettaglio: `citazione ritrovata nella fonte; ${el.numeri.length + el.norme.length + el.date.length} elementi sostanziali corrispondenti` };
}

export type Lettore = (url: string, domini: string[]) => Promise<{ stato: number; testo: string; blocco?: string }>;

/** Verifica completa: fonte ammessa → lettura sicura → confronto. */
export async function verificaFatto(f: FattoDaVerificare, fonti: FonteUfficiale[], leggi: Lettore): Promise<EsitoVerifica> {
  const fonte = fonteAmmessa(f.url, fonti);
  if (!fonte) return { esito: "fonte_non_ammessa", dettaglio: "dominio fuori dall'elenco delle fonti ufficiali configurate" };
  const r = await leggi(f.url, fonti.map((x) => x.dominio));
  if (r.blocco || r.stato !== 200 || !r.testo) return { esito: "non_raggiungibile", dettaglio: r.blocco ? `lettura bloccata (${r.blocco})` : `HTTP ${r.stato}` };
  return confrontaFatto(f, r.testo);
}
