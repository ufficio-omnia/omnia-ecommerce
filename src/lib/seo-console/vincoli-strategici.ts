// VINCOLI STRATEGICI PERMANENTI del Growth Engine (AUT-1 BIS, decisione del titolare del 07/12/2026).
//
// «Il titolare NON intende adottare una strategia Programmatic SEO basata sulla pubblicazione delle singole gare d'appalto.»
// Quindi: nessuna pagina pubblica dedicata alle singole gare, nessun archivio pubblico delle gare, nessun URL SEO generato dai bandi
// acquisiti, Tender Intelligence mai usata come fonte per la pubblicazione massiva di schede gara, nessuna «FASE 10 Programmatic SEO»,
// nessuna raccomandazione futura in questa direzione. Tender Intelligence mantiene la propria finalità di scouting e intelligence.
// La strategia SEO & GEO si concentra ESCLUSIVAMENTE su contenuti originali (professionali, informativi, commerciali, normativi,
// settoriali) e sugli strumenti gratuiti.
//
// Il vincolo è applicato dal CODICE (post-processing deterministico) in ogni punto in cui nasce una proposta: regole del livello 1,
// validazione dell'analisi AI dei concorrenti, validazione della strategia AI, registrazione dei temi della ricerca. Il testo entra
// anche nei prompt, ma il prompt da solo non basta: una proposta che lo viola viene SCARTATA dal codice con il motivo.

export const DECISIONE_PROGRAMMATIC_SEO = "07/12/2026";
export const VINCOLO_NO_PROGRAMMATIC_SEO =
  "Vincolo permanente del titolare: NESSUNA Programmatic SEO basata sulle singole gare d'appalto. Vietate pagine pubbliche dedicate alle singole gare o ai singoli bandi, archivi o elenchi pubblici di gare, URL generati automaticamente dai bandi acquisiti, schede gara pubblicate in massa da Tender Intelligence. Proponi SOLO contenuti originali (professionali, informativi, commerciali, normativi, settoriali) e strumenti gratuiti.";

const GARA = String.raw`(gar[ae]|band[oi]|appalt[oi]|avvis[oi]|procedur[ae]|lott[oi]|cig)`;
const VIETATI: { re: RegExp; motivo: string }[] = [
  { re: /\bprogrammatic\s*seo\b|\bseo\s+programmatic[ao]\b/i, motivo: "Programmatic SEO" },
  { re: new RegExp(String.raw`\b(pagin[ae]|schede?|landing|url|articol[oi])\b[^.;]{0,40}\b(per|dedicat[ae]\s+(a|al|alla|alle|ai|agli)|su|di)\s+(ogni|ciascun[ao]?|singol[ae]|tutt[ie]\s+le|ognun[ao])\s+(${GARA})\b`, "i"), motivo: "pagine dedicate alle singole gare" },
  { re: new RegExp(String.raw`\b(singol[ae]|ogni|ciascun[ao])\s+${GARA}\b[^.;]{0,40}\b(pubblicat[aeio]|indicizzabil[ei]|indicizzat[aeio]|online|sul\s+sito|in\s+pagina)\b`, "i"), motivo: "pubblicazione delle singole gare" },
  { re: new RegExp(String.raw`\b(archivi[oa]|elenc[oh]i?|catalog[oh]i?|database|banca\s+dati|raccolta)\s+(pubblic[oaie]\s+)?(delle\s+|dei\s+|di\s+)?${GARA}\b`, "i"), motivo: "archivio pubblico delle gare" },
  { re: new RegExp(String.raw`\bschede?\s+(di\s+|delle\s+)?${GARA}\b`, "i"), motivo: "schede gara pubbliche" },
  { re: /\b(generazione|generare|creare|creazione|pubblicare|pubblicazione)\s+(automatic[ao]|in\s+automatico|in\s+massa|massiv[ao])\b[^.;]{0,40}\b(pagine|url|schede|contenuti)\b/i, motivo: "pagine generate automaticamente" },
  { re: new RegExp(String.raw`\b(pagine|url|schede|landing)\b[^.;]{0,30}\b(dai|dalle|dagli|da)\s+(${GARA})\s+(acquisit|raccolt|monitorat|scaricat|rilevat)`, "i"), motivo: "URL generati dai bandi acquisiti" },
  { re: /\b(tender\s+intelligence|radar\s+(delle\s+)?gare)\b[^.;]{0,60}\b(pubblic|indicizz|pagine\s+seo|schede)/i, motivo: "Tender Intelligence come fonte di pagine pubbliche" },
];
/** Percorsi pubblici che corrisponderebbero a pagine o archivi di gare. */
const URL_VIETATI = /^\/(gare|gara|bandi|bando|appalti|appalto|avvisi|tender|tenders|lotti|cig)(\/|$)|\/(gare|bandi|appalti)\/[^/]*\d{4,}/i;

export type ViolazioneStrategica = { motivo: string; estratto: string };
/** Una proposta (titolo, URL, motivazione, keyword…) viola il vincolo? Restituisce il primo motivo trovato, o null. */
export function violaVincoliStrategici(p: { titolo?: string | null; urlProposto?: string | null; testi?: (string | null | undefined)[] }): ViolazioneStrategica | null {
  const url = (p.urlProposto ?? "").trim();
  if (url && URL_VIETATI.test(url)) return { motivo: `URL riservato a pagine di singole gare (${url})`, estratto: url };
  for (const t of [p.titolo, ...(p.testi ?? [])]) {
    if (!t) continue;
    for (const v of VIETATI) {
      const m = v.re.exec(t);
      if (m) return { motivo: v.motivo, estratto: m[0].slice(0, 120) };
    }
  }
  return null;
}
/** Motivo di scarto leggibile, uguale in ogni punto del motore. */
export const motivoVincolo = (v: ViolazioneStrategica) => `vincolo strategico permanente (${DECISIONE_PROGRAMMATIC_SEO}): niente Programmatic SEO sulle singole gare — ${v.motivo} («${v.estratto}»)`;

/** Filtra un elenco di proposte: quelle che violano il vincolo escono con il motivo. */
export function applicaVincoli<T extends { titolo: string; urlProposto: string | null; keyword?: string | null; motivazione?: string | null; evidenze?: { testo: string }[] }>(proposte: T[]): { ammesse: T[]; scartate: { titolo: string; motivo: string }[] } {
  const ammesse: T[] = [];
  const scartate: { titolo: string; motivo: string }[] = [];
  for (const o of proposte) {
    // le evidenze sono DATI osservati (es. «il concorrente pubblica un archivio di bandi»): non si controllano, si controlla la proposta
    const v = violaVincoliStrategici({ titolo: o.titolo, urlProposto: o.urlProposto, testi: [o.keyword, o.motivazione] });
    if (v) scartate.push({ titolo: o.titolo.slice(0, 120), motivo: motivoVincolo(v) });
    else ammesse.push(o);
  }
  return { ammesse, scartate };
}
