// Verifica DETERMINISTICA dei fatti trovati dalla ricerca (FASE 09 TER). «Una fonte citata non costituisce da sola una verifica»:
// il codice rilegge la pagina della fonte (rete sicura, solo domini ammessi) e controlla che
//   1. la CITAZIONE riportata dal modello compaia davvero nel testo della fonte (confronto normalizzato; tollerati solo spazi,
//      maiuscole, accenti, apostrofi e virgolette tipografiche);
//   2. ogni elemento SOSTANZIALE dell'affermazione — numeri, importi, percentuali, articoli e atti normativi, date — compaia nella
//      citazione stessa (non basta che sia altrove nella pagina: l'affermazione deve dire ciò che dice la frase citata). Unica eccezione:
//      gli estremi della FONTE stessa (articolo e comma della pagina di Normattiva, sua data di vigenza, numero della sentenza), che il
//      codice ricava dalla pagina e dal suo indirizzo e confronta con quelli dichiarati.
// Esiti: verificato · non_corrispondente (con il motivo) · non_raggiungibile · fonte_non_ammessa. Nessun modello coinvolto.
import { numeriDi, normeDi } from "../motore/postprocesso";
import { fonteAmmessa, type FonteUfficiale } from "./fonti";

export type FattoDaVerificare = { testo: string; citazione: string; url: string };
export type EsitoVerifica = { esito: "verificato" | "non_corrispondente" | "non_raggiungibile" | "fonte_non_ammessa"; dettaglio: string };

// entità con nome più comuni nelle pagine italiane (le altre restano com'erano)
const ENTITA: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', apos: "'", rsquo: "'", lsquo: "'", sbquo: "'", ldquo: '"', rdquo: '"', bdquo: '"', laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…", deg: "°", euro: "€", sect: "§", ordm: "º", ordf: "ª", middot: "·", bull: "•", agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù", Agrave: "À", Egrave: "È", Eacute: "É", Igrave: "Ì", Ograve: "Ò", Ugrave: "Ù", lt: "<", gt: ">" };
/** Entità HTML → caratteri, in un solo passaggio (mai due: «&amp;lt;» resta «&lt;»). */
export function decodificaEntita(s: string): string {
  return s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]{2,8}));/g, (tutto, dec, esa, nome) => {
    if (nome) return ENTITA[nome] ?? tutto;
    const n = dec ? Number(dec) : parseInt(esa, 16);
    return n === 160 ? " " : n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
  });
}

/** Testo confrontabile: senza markup, minuscolo, senza accenti, apostrofi e virgolette unificati, spazi compressi. */
export function normalizzaPerConfronto(s: string): string {
  return decodificaEntita(s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "))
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

// ───── estremi della fonte: ricavati dal codice, mai dal modello ─────
const SUFFISSI = "bis|ter|quater|quinquies|sexies|septies|octies|novies|decies";
const DLGS = /(?:\s*,?\s*(?:del\s+)?(?:d\.?\s?lgs\.?|decreto legislativo)\s*(?:n\.\s*)?(\d+)\/(\d{4}))?/.source;
/**
 * Toglie dall'affermazione gli estremi della fonte che la pagina CONFERMA, così il resto si confronta con la sola citazione. Un altro
 * articolo, un altro atto o un'altra data restano nell'affermazione (e devono comparire nella citazione); un comma diverso da quello in
 * cui si trova la citazione è un errore.
 */
export function senzaEstremiDellaFonte(f: FattoDaVerificare, html: string, pezzi: string[]): { testo: string; errore?: string } {
  let testo = f.testo;
  const art = /^https:\/\/(?:[a-z0-9-]+\.)*normattiva\.it\/.*urn:nir:stato:decreto\.legislativo:(\d{4})-\d{2}-\d{2};(\d+)~art(\d+)([a-z]*)/i.exec(f.url);
  if (art) {
    const [, anno, numero, n, suffisso] = art;
    // la pagina deve essere DAVVERO quell'articolo: lo dice la sua intestazione
    if (!new RegExp(`article-num-akn[^>]*>\\s*Articolo\\s+${n}[\\s-]*${suffisso}\\s*<`, "i").test(html)) return { testo };
    const A = `\\bart(?:icolo|\\.)?\\s*${n}${suffisso ? `[\\s-]*${suffisso}` : `(?![\\d]|[\\s-]*(?:${SUFFISSI})\\b)`}`;
    const C = `comma\\s+(\\d+(?:[\\s-]*(?:${SUFFISSI})\\b)?)`;
    const L = "(?:\\s*,?\\s*lett(?:era|\\.)\\s*[a-z]{1,2}\\)?)?";
    const commi: string[] = [];
    const via = (tutto: string, comma: string | undefined, nr: string | undefined, aa: string | undefined) => {
      if (nr && (nr !== numero || aa !== anno)) return tutto; // stesso articolo ma di un ALTRO atto
      if (comma) commi.push(comma.toLowerCase().replace(/\s+/g, "-"));
      return " ";
    };
    testo = testo
      .replace(new RegExp(`${A}(?:\\s*,?\\s*${C})?${L}${DLGS}`, "gi"), (t, c, nr, aa) => via(t, c, nr, aa))
      .replace(new RegExp(`${C}${L}\\s*,?\\s*(?:dell['’]\\s*)${A}${DLGS}`, "gi"), (t, c, nr, aa) => via(t, c, nr, aa));
    // commi della pagina: la citazione deve stare tutta nel comma dichiarato
    const parti = html.split(/comma-num-akn"?[^>]*>\s*(?:\(\()?\s*/i).slice(1).map((p) => ({ n: (/^(\d+(?:-[a-z]+)?)\s*\./i.exec(p)?.[1] ?? "").toLowerCase(), testo: normalizzaPerConfronto(`<i ${p}`.replace(/^<i (\d+(?:-[a-z]+)?\s*\.)?/i, "")) }));
    const suoi = pezzi.map((p) => p.replace(/^\d+(-[a-z]+)?\. /, ""));
    if (commi.length && parti.some((p) => p.n) && !commi.some((c) => parti.some((p) => p.n === c && suoi.every((x) => p.testo.includes(x))))) return { testo, errore: `la citazione non si trova nel comma indicato (${commi.join(", ")})` };
    // data di vigenza: solo nella forma «in vigore dal …» e solo se è quella scritta nella pagina
    const vigore = dateDi(/testo in vigore dal:?\s*([\d-]{8,10})/.exec(normalizzaPerConfronto(html))?.[1] ?? "")[0];
    if (vigore) testo = testo.replace(/\(?\s*(?:testo\s+)?(?:in vigore|vigente)\s+dal(?:l')?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}°?\s+[a-zà]+\s+\d{4})\s*\)?/gi, (t, d: string) => (dateDi(d)[0] === vigore ? " " : t));
    return { testo };
  }
  // sentenze della Giustizia amministrativa: numero e anno stanno nel nome del file (202505392 = n. 5392/2025)
  const sent = /^https:\/\/(?:[a-z0-9-]+\.)*giustizia-amministrativa\.it\/.*[?&;=]nomeFile=(\d{4})(\d{5})_/i.exec(f.url);
  if (sent) testo = testo.replace(new RegExp(`(?:\\bsent(?:enza|\\.)\\s*)?\\bn\\.\\s*0*${Number(sent[2])}\\/${sent[1]}\\b`, "gi"), " ");
  return { testo };
}

/** Confronto della SOLA logica (testo della fonte già scaricato). */
export function confrontaFatto(f: FattoDaVerificare, testoFonte: string): EsitoVerifica {
  const fonte = normalizzaPerConfronto(testoFonte);
  const cit = normalizzaPerConfronto(f.citazione).replace(/^["'«]+|["'»]+$/g, "").trim();
  if (cit.length < 20) return { esito: "non_corrispondente", dettaglio: "citazione troppo breve per una verifica (almeno 20 caratteri)" };
  let frammenti = [cit];
  if (!fonte.includes(cit)) {
    // ellissi «…» o «[...]»: ogni frammento, anche il più corto, deve comparire nell'ordine
    const pezzi = cit.split(/\s*(?:\[\s*(?:\.\.\.|…)\s*\]|\(\s*(?:\.\.\.|…)\s*\)|\.\.\.|…)\s*/).filter(Boolean);
    frammenti = pezzi;
    let da = 0;
    const tutti = pezzi.length > 1 && pezzi.every((p) => {
      const i = fonte.indexOf(p, da);
      if (i < 0) return false;
      da = i + p.length;
      return true;
    });
    if (!tutti) return { esito: "non_corrispondente", dettaglio: "la citazione non compare nel testo della fonte" };
  }
  const senza = senzaEstremiDellaFonte(f, testoFonte, frammenti);
  if (senza.errore) return { esito: "non_corrispondente", dettaglio: senza.errore };
  if (senza.testo !== f.testo && radiciDi(senza.testo).size < 2) return { esito: "non_corrispondente", dettaglio: "l'affermazione indica solo gli estremi della fonte" };
  const el = elementiSostanziali(senza.testo);
  const nella = elementiSostanziali(f.citazione);
  const mancanti = [
    ...el.numeri.filter((n) => !nella.numeri.includes(n)).map((n) => `numero ${n}`),
    ...el.norme.filter((n) => !nella.norme.includes(n)).map((n) => `riferimento «${n}»`),
    ...el.date.filter((d) => !nella.date.includes(d)).map((d) => `data ${d}`),
  ];
  if (mancanti.length) return { esito: "non_corrispondente", dettaglio: `l'affermazione contiene elementi assenti dalla citazione: ${mancanti.slice(0, 4).join(", ")}` };
  // AUT-2 BIS: la citazione deve sostenere anche il SIGNIFICATO dell'affermazione, non solo i suoi numeri
  const s = sostegnoSemantico(senza.testo, f.citazione);
  if (!s.ok) return { esito: "non_corrispondente", dettaglio: s.motivo };
  return { esito: "verificato", dettaglio: `citazione ritrovata nella fonte; ${el.numeri.length + el.norme.length + el.date.length} elementi sostanziali corrispondenti` };
}

// ───── AUT-2 BIS: sostegno del SIGNIFICATO (deterministico, nessun modello) ─────
const VUOTE = new Set("della delle degli dello dalla dalle dagli nella nelle negli sulla sulle sugli alla alle agli come anche sono essere viene vengono deve devono può possono questo questa questi queste quello quella quale quali loro sempre ogni tutti tutte tutto tutta dopo prima entro oltre secondo presso mentre quando quindi inoltre ovvero oppure invece della cioè perché poiché simulata".split(" "));
/** Radici delle parole di contenuto (≥ 4 lettere, non funzionali), troncate a 6 caratteri per tollerare flessioni (offerta/offerte). */
export function radiciDi(t: string): Set<string> {
  const parole = normalizzaPerConfronto(t).replace(/[^a-z0-9' ]/g, " ").split(/\s+/);
  return new Set(parole.filter((p) => p.length >= 4 && !/^\d+$/.test(p) && !VUOTE.has(p)).map((p) => p.replace(/^[a-z]+'/, "").slice(0, 6)));
}
const NEGAZIONE = /\b(non|mai|nessun[aoe]?|vietat[oaie]|divieto|esclus[oaie])\b/;
/**
 * La citazione SOSTIENE l'affermazione se ne contiene almeno metà delle parole di contenuto (radici) e, quando l'affermazione è negativa
 * («non», «vietato», «escluso»…), anche la citazione lo è. Non sostituisce la revisione umana: ferma le citazioni vere ma fuori tema.
 */
export function sostegnoSemantico(testo: string, citazione: string): { ok: true; copertura: number } | { ok: false; motivo: string } {
  const a = [...radiciDi(testo.replace(/^\[[^\]]*\]\s*/, ""))];
  const c = radiciDi(citazione);
  if (a.length >= 2) {
    const presenti = a.filter((r) => c.has(r)).length;
    const copertura = presenti / a.length;
    if (copertura < 0.5) return { ok: false, motivo: `la citazione non sostiene il significato dell'affermazione (solo ${presenti} parole chiave su ${a.length} in comune)` };
  }
  if (NEGAZIONE.test(normalizzaPerConfronto(testo)) && !NEGAZIONE.test(normalizzaPerConfronto(citazione))) return { ok: false, motivo: "l'affermazione è negativa (non, vietato, escluso…) ma la citazione no" };
  return { ok: true, copertura: a.length ? a.filter((r) => c.has(r)).length / a.length : 1 };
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
