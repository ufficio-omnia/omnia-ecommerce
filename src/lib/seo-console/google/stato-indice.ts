// Stato nell'indice di Google per URL e stato delle sitemap (FASE 09, M1). Modulo PURO: nessuna rete, collaudabile con risposte di esempio.
//
// Causa del difetto corretto (02/12): la cache conserva la RISPOSTA GREZZA di URL Inspection ({ inspectionResult: { indexStatusResult } }),
// mentre la pagina la trattava come già interpretata: colonne vuote anche con l'ispezione riuscita. Qui la risposta si interpreta sempre.
//
// Regole:
//  - il successo della CHIAMATA non è il successo dell'indicizzazione: conta il verdetto restituito da Google;
//  - l'errore conta solo se è PIÙ RECENTE dell'ultimo dato acquisito (la tabella conserva l'ultimo errore anche dopo un successo);
//  - nessun dato inventato: ciò che Google non restituisce resta «—».
import { leggiIspezione, type EsitoIspezione, type SitemapGsc } from "./search-console";

/** Una riga della cache come la vede la console: dato (se acquisito) e ultimo errore (se c'è stato). */
export type StatoVoce = { dati?: unknown; acquisitoIl?: string | null; scadeIl?: string | null; errore?: string | null; erroreIl?: string | null };

export type StatoIndice = "indicizzata" | "non_indicizzata" | "non_verificata" | "dati_non_disponibili" | "errore";

export const ETICHETTE_STATO_INDICE: Record<StatoIndice, string> = {
  indicizzata: "Indicizzata",
  non_indicizzata: "Non indicizzata",
  non_verificata: "Non verificata",
  dati_non_disponibili: "Dati non disponibili",
  errore: "Errore di ispezione",
};

export type ClassificazioneIspezione = {
  stato: StatoIndice;
  etichetta: string;
  /** testo restituito da Google (stato di copertura), se presente */
  copertura: string | null;
  dettaglio: EsitoIspezione | null;
  acquisitoIl: string | null;
  errore: string | null;
  erroreIl: string | null;
  /** true se il canonical scelto da Google è diverso da quello dichiarato */
  canonicalDiverso: boolean;
  scaduto: boolean;
};

const piuRecente = (a?: string | null, b?: string | null) => !!a && (!b || Date.parse(a) > Date.parse(b));

export function classificaIspezione(v: StatoVoce | null | undefined, adesso = Date.now()): ClassificazioneIspezione {
  const base = { copertura: null, dettaglio: null, acquisitoIl: v?.acquisitoIl ?? null, errore: v?.errore ?? null, erroreIl: v?.erroreIl ?? null, canonicalDiverso: false, scaduto: false };
  const con = (stato: StatoIndice, extra: Partial<ClassificazioneIspezione> = {}): ClassificazioneIspezione => ({ ...base, stato, etichetta: ETICHETTE_STATO_INDICE[stato], ...extra });
  if (!v || (v.dati === undefined && !v.errore)) return con("non_verificata");
  // errore più recente del dato (o nessun dato): l'ultima ispezione è fallita
  if (v.errore && (v.dati === undefined || v.dati === null || piuRecente(v.erroreIl, v.acquisitoIl))) return con("errore");
  if (v.dati === undefined || v.dati === null) return con("non_verificata");
  const d = leggiIspezione(v.dati);
  const scaduto = !!v.scadeIl && Date.parse(v.scadeIl) <= adesso;
  const canonicalDiverso = !!d.canonicalGoogle && !!d.canonicalDichiarato && d.canonicalGoogle !== d.canonicalDichiarato;
  const extra = { dettaglio: d, copertura: d.statoCopertura, canonicalDiverso, scaduto };
  return con(statoDaVerdetto(d.verdetto), extra);
}

/** Verdetto di Google → stato. PASS = nell'indice; NEUTRAL (escluso), FAIL, PARTIAL = non nell'indice; assente = dati non disponibili. */
export function statoDaVerdetto(verdetto: string | null | undefined): Exclude<StatoIndice, "non_verificata" | "errore"> {
  if (!verdetto || verdetto === "VERDICT_UNSPECIFIED") return "dati_non_disponibili";
  return verdetto === "PASS" ? "indicizzata" : "non_indicizzata";
}

export type StatoSitemap =
  | { stato: "non_acquisito" }
  | { stato: "errore"; errore: string; permessi: boolean; il: string | null }
  | { stato: "acquisito"; sitemap: SitemapGsc[]; acquisitoIl: string | null; scaduto: boolean };

export function classificaSitemap(v: StatoVoce | null | undefined, adesso = Date.now()): StatoSitemap {
  if (!v || (v.dati === undefined && !v.errore)) return { stato: "non_acquisito" };
  if (v.errore && (v.dati === undefined || v.dati === null || piuRecente(v.erroreIl, v.acquisitoIl))) {
    return { stato: "errore", errore: v.errore, permessi: /accesso negato|403/i.test(v.errore), il: v.erroreIl ?? null };
  }
  if (v.dati === undefined || v.dati === null) return { stato: "non_acquisito" };
  const sitemap = Array.isArray((v.dati as { sitemap?: unknown }).sitemap) ? ((v.dati as { sitemap: SitemapGsc[] }).sitemap) : [];
  return { stato: "acquisito", sitemap, acquisitoIl: v.acquisitoIl ?? null, scaduto: !!v.scadeIl && Date.parse(v.scadeIl) <= adesso };
}

/** Istante corrente per le pagine del server (fuori dal render: la regola sulle funzioni impure lo richiede). */
export const istanteCorrente = () => Date.now();

/** Riepilogo per la selezione dell'ispezione multipla. */
export function riepilogoStati(stati: StatoIndice[]): Record<StatoIndice, number> {
  const r: Record<StatoIndice, number> = { indicizzata: 0, non_indicizzata: 0, non_verificata: 0, dati_non_disponibili: 0, errore: 0 };
  for (const s of stati) r[s]++;
  return r;
}
