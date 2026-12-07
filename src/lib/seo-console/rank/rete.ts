// Chiamate di rete ai fornitori SERP (FASE 09 M2). Si raggiungono SOLO dopo motiviBlocco() vuoto: fornitore scelto e attivato da una
// persona, tetto > 0, credenziali nell'ambiente. Oggi nessun fornitore è configurato: questo codice non è mai stato eseguito contro un
// servizio reale (nessuna chiamata a pagamento). Le credenziali non vengono mai registrate, stampate o salvate.
import { leggiDataForSeo, leggiSerpApi, richiestaDataForSeo, richiestaSerpApi, serpSimulata, type IdFornitore } from "./fornitori";
import type { KeywordMonitorata, RisultatoSerp } from "./modello";

export type EsitoSerp = { risultati: RisultatoSerp[]; profonditaLetta: number; costoUsd: number; errore: string | null };

export async function interrogaFornitore(f: IdFornitore, k: Pick<KeywordMonitorata, "keyword" | "dispositivo" | "localita" | "profondita">, env: Record<string, string | undefined>, dominiNoti: string[]): Promise<EsitoSerp> {
  if (f === "simulato") return { ...serpSimulata(k.keyword, k.profondita, dominiNoti), costoUsd: 0, errore: null };
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 60_000);
  try {
    if (f === "dataforseo") {
      const auth = Buffer.from(`${env.SEO_DATAFORSEO_LOGIN}:${env.SEO_DATAFORSEO_PASSWORD}`).toString("base64");
      const r = await fetch("https://api.dataforseo.com/v3/serp/google/organic/live/advanced", { method: "POST", headers: { authorization: `Basic ${auth}`, "content-type": "application/json" }, body: JSON.stringify(richiestaDataForSeo(k)), signal: c.signal, cache: "no-store" });
      if (!r.ok) return { risultati: [], profonditaLetta: 0, costoUsd: 0, errore: `HTTP ${r.status}` };
      return leggiDataForSeo(await r.json(), k.profondita);
    }
    // SerpApi: 10 risultati per pagina → profondità/10 richieste
    const pagine: unknown[] = [];
    for (let p = 0; p < Math.ceil(k.profondita / 10); p++) {
      const q = new URLSearchParams({ ...richiestaSerpApi(k, p), api_key: env.SEO_SERPAPI_KEY ?? "" });
      const r = await fetch(`https://serpapi.com/search.json?${q}`, { signal: c.signal, cache: "no-store" });
      if (!r.ok) {
        pagine.push({ error: `HTTP ${r.status}` });
        break;
      }
      pagine.push(await r.json());
    }
    return leggiSerpApi(pagine, k.profondita);
  } catch (e) {
    return { risultati: [], profonditaLetta: 0, costoUsd: 0, errore: (e as Error).name === "AbortError" ? "tempo scaduto" : "errore di rete" };
  } finally {
    clearTimeout(t);
  }
}
