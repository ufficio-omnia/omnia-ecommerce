// Chiamate di rete ai fornitori SERP (FASE 09 M2, AUT-SERP BIS). Si raggiungono SOLO dopo motiviBlocco() vuoto E dopo la riserva atomica
// dell'operazione nel database (seo_rank_operazione_riserva): fornitore scelto e attivato da una persona, tetto > 0, credenziali
// nell'ambiente, costo massimo riservato entro il tetto. Le credenziali non vengono mai registrate, stampate o salvate.
// Nessun tentativo automatico: un timeout o un errore di rete DOPO l'invio produce lo stato «incerta» (la richiesta può essere stata
// eseguita e addebitata dal fornitore): si riconcilia a mano con il pannello del fornitore, mai con una seconda richiesta a pagamento.
import { leggiSerpApi, richiestaDataForSeo, richiestaSerpApi, serpSimulata, type IdFornitore } from "./fornitori";
import type { KeywordMonitorata } from "./modello";
import { ATTESO_ITALIA, valutaRispostaDataForSeo, type EsitoQualita } from "./qualita";

/** Tempo massimo di UNA chiamata Live (resolve_poisoned_results allunga la risposta): sta dentro maxDuration della pagina (300 s). */
export const TIMEOUT_CHIAMATA_MS = 90_000;
/** Keyword per invio dalla console (S6): gruppi ridotti, ogni keyword è un'operazione persistita (ripresa solo delle non elaborate). */
export const MAX_PER_INVIO = 5;

export type EsitoChiamata =
  | { tipo: "risposta"; esito: EsitoQualita }
  /** HTTP 4xx: richiesta RIFIUTATA prima dell'esecuzione (credenziali, formato, limiti): certamente non addebitata */
  | { tipo: "errore_http"; stato: number; esito: EsitoQualita }
  /** esito economico sconosciuto: timeout o errore di rete dopo l'invio, HTTP 5xx o altro non 2xx, corpo non leggibile */
  | { tipo: "incerta"; motivo: string };

const vuota = (k: Pick<KeywordMonitorata, "keyword" | "profondita">, errore: string): EsitoQualita => ({
  qualita: "errore",
  motivi: [errore],
  risultati: [],
  profonditaLetta: 0,
  costoUsd: 0,
  errore,
  meta: { taskId: null, keywordRichiesta: k.keyword, keywordRestituita: null, motore: "google", seDomain: null, locationCode: null, languageCode: null, dispositivo: null, profonditaRichiesta: k.profondita, organiciRestituiti: 0, pagine: null, elementi: null, checkUrl: null, rispostaIl: null, ripristinati: 0, redirectNonRisolti: 0, costoUsd: 0, costoComunicato: true, campioni: [] },
});

export async function interrogaFornitore(f: IdFornitore, k: Pick<KeywordMonitorata, "keyword" | "dispositivo" | "localita" | "profondita">, env: Record<string, string | undefined>, dominiNoti: string[], recupera: typeof fetch = fetch): Promise<EsitoChiamata> {
  if (f === "simulato") {
    const s = serpSimulata(k.keyword, k.profondita, dominiNoti);
    return { tipo: "risposta", esito: { ...vuota(k, ""), qualita: "valida", motivi: ["dati SIMULATI del collaudo locale"], errore: null, risultati: s.risultati, profonditaLetta: s.profonditaLetta } };
  }
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), TIMEOUT_CHIAMATA_MS);
  try {
    if (f === "dataforseo") {
      const auth = Buffer.from(`${env.SEO_DATAFORSEO_LOGIN}:${env.SEO_DATAFORSEO_PASSWORD}`).toString("base64");
      const r = await recupera("https://api.dataforseo.com/v3/serp/google/organic/live/advanced", { method: "POST", headers: { authorization: `Basic ${auth}`, "content-type": "application/json" }, body: JSON.stringify(richiestaDataForSeo(k)), signal: c.signal, cache: "no-store" });
      // 4xx: rifiutata prima dell'esecuzione → non addebitata. 5xx o altro: il task può essere stato eseguito → incerta, mai costo 0 presunto
      if (!r.ok) return r.status >= 400 && r.status < 500 ? { tipo: "errore_http", stato: r.status, esito: vuota(k, `HTTP ${r.status}: richiesta rifiutata dal fornitore, non addebitata`) } : { tipo: "incerta", motivo: `risposta HTTP ${r.status}` };
      let corpo: unknown;
      try {
        corpo = await r.json();
      } catch {
        return { tipo: "incerta", motivo: "risposta non leggibile" };
      }
      return { tipo: "risposta", esito: valutaRispostaDataForSeo(corpo, { keyword: k.keyword, profondita: k.profondita, dispositivo: k.dispositivo, ...ATTESO_ITALIA }) };
    }
    // SerpApi: 10 risultati per pagina → profondità/10 richieste (fornitore non configurato: nessun controllo di qualità dedicato)
    const pagine: unknown[] = [];
    for (let p = 0; p < Math.ceil(k.profondita / 10); p++) {
      const q = new URLSearchParams({ ...richiestaSerpApi(k, p), api_key: env.SEO_SERPAPI_KEY ?? "" });
      const r = await recupera(`https://serpapi.com/search.json?${q}`, { signal: c.signal, cache: "no-store" });
      if (!r.ok) {
        pagine.push({ error: `HTTP ${r.status}` });
        break;
      }
      pagine.push(await r.json());
    }
    const sa = leggiSerpApi(pagine, k.profondita);
    return { tipo: "risposta", esito: { ...vuota(k, sa.errore ?? ""), qualita: sa.errore && !sa.risultati.length ? "errore" : "valida", motivi: sa.errore ? [sa.errore] : [], errore: sa.errore, risultati: sa.risultati, profonditaLetta: sa.profonditaLetta } };
  } catch (e) {
    return { tipo: "incerta", motivo: (e as Error).name === "AbortError" ? "tempo scaduto" : "errore di rete" };
  } finally {
    clearTimeout(t);
  }
}
