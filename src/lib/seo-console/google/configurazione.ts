// Configurazione delle integrazioni Google della sezione SEO & GEO della console (FASE 08). Solo server.
//
// Scelta dell'autenticazione: si RIUSA il flusso OAuth 2.0 «refresh token» già in produzione (src/lib/google-oauth.ts, usato dalla
// sincronizzazione delle demo): stesso client OAuth (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET), un refresh token dedicato con
// i SOLI ambiti di lettura. Nessuna seconda infrastruttura di accesso, nessuna libreria nuova, segreti solo nelle variabili del server.
// Alternativa documentata (SEO_GEO_GROWTH_ENGINE/41): un service account aggiunto come utente con permesso limitato alla proprietà
// Search Console e come «Visualizzatore» della proprietà GA4.
//
// Ambiti richiesti (minimo privilegio):
//   https://www.googleapis.com/auth/webmasters.readonly   Search Console: Search Analytics, URL Inspection, sitemap (lettura)
//   https://www.googleapis.com/auth/analytics.readonly    GA4 Data API: report in sola lettura
import { credenzialiDaAmbiente, type CredenzialiOAuth } from "@/lib/google-oauth";

type Ambiente = Record<string, string | undefined>;

export const AMBITI_LETTURA = ["https://www.googleapis.com/auth/webmasters.readonly", "https://www.googleapis.com/auth/analytics.readonly"] as const;

/** Nomi delle variabili (mai i valori). */
export const VARIABILI = {
  clientId: "GOOGLE_OAUTH_CLIENT_ID",
  clientSecret: "GOOGLE_OAUTH_CLIENT_SECRET",
  refreshToken: "SEO_GOOGLE_REFRESH_TOKEN",
  proprietaSearchConsole: "SEO_GSC_PROPRIETA",
  proprietaGa4: "SEO_GA4_PROPRIETA",
} as const;

export type StatoIntegrazione =
  | { stato: "non_configurata"; mancanti: string[] }
  | { stato: "configurata"; credenziali: CredenzialiOAuth; proprieta: string };

/** Search Console: proprietà «sc-domain:omnia-ai.it» oppure prefisso URL «https://omnia-ai.it/». */
export function statoSearchConsole(env: Ambiente): StatoIntegrazione {
  return stato(env, VARIABILI.proprietaSearchConsole, (v) => /^(sc-domain:[a-z0-9.-]+|https:\/\/[a-z0-9.-]+\/)$/i.test(v));
}

/** GA4: identificativo numerico della proprietà (non l'ID di misurazione G-…). */
export function statoGa4(env: Ambiente): StatoIntegrazione {
  return stato(env, VARIABILI.proprietaGa4, (v) => /^\d{6,12}$/.test(v));
}

function stato(env: Ambiente, nomeProprieta: string, valida: (v: string) => boolean): StatoIntegrazione {
  const credenziali = credenzialiDaAmbiente(env, VARIABILI.refreshToken);
  const proprieta = env[nomeProprieta]?.trim() ?? "";
  const mancanti: string[] = [];
  if (!env[VARIABILI.clientId]?.trim()) mancanti.push(VARIABILI.clientId);
  if (!env[VARIABILI.clientSecret]?.trim()) mancanti.push(VARIABILI.clientSecret);
  if (!env[VARIABILI.refreshToken]?.trim()) mancanti.push(VARIABILI.refreshToken);
  if (!proprieta || !valida(proprieta)) mancanti.push(nomeProprieta);
  if (mancanti.length || !credenziali) return { stato: "non_configurata", mancanti };
  return { stato: "configurata", credenziali, proprieta };
}
