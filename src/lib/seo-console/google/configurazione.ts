// Configurazione delle integrazioni Google della sezione SEO & GEO (FASE 08 BIS). Solo server.
//
// DECISIONE DEL TITOLARE (FASE 08 BIS): l'integrazione SEO & GEO è SEPARATA dall'OAuth delle demo. Non si usano né si toccano
// GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, il refresh token delle demo, le callback o il calendario.
// L'identità è un SERVICE ACCOUNT dedicato, con due modi ufficiali di ottenerne i token (libreria google-auth-library, nessuna
// crittografia scritta a mano):
//   «wif»    Workload Identity Federation con il token OIDC di Vercel: NESSUNA chiave persistente (consigliato).
//   «chiave» Chiave JSON del service account in una variabile segreta del server (alternativa; rischi e rotazione nel report 43).
//
// Ambiti richiesti (minimo privilegio), nient'altro:
//   https://www.googleapis.com/auth/webmasters.readonly   Search Console: Search Analytics, URL Inspection, sitemap (lettura)
//   https://www.googleapis.com/auth/analytics.readonly    GA4 Data API: report in sola lettura

type Ambiente = Record<string, string | undefined>;

export const AMBITI_LETTURA = ["https://www.googleapis.com/auth/webmasters.readonly", "https://www.googleapis.com/auth/analytics.readonly"] as const;

/** Nomi delle variabili (mai i valori). */
export const VARIABILI = {
  metodo: "SEO_GOOGLE_METODO",
  serviceAccount: "SEO_GOOGLE_SERVICE_ACCOUNT",
  numeroProgetto: "SEO_GCP_NUMERO_PROGETTO",
  pool: "SEO_GCP_WIF_POOL",
  provider: "SEO_GCP_WIF_PROVIDER",
  chiavePrivata: "SEO_GOOGLE_CHIAVE_PRIVATA",
  proprietaSearchConsole: "SEO_GSC_PROPRIETA",
  proprietaGa4: "SEO_GA4_PROPRIETA",
} as const;

export type CredenzialiGoogle =
  | { metodo: "wif"; serviceAccount: string; audience: string }
  | { metodo: "chiave"; serviceAccount: string; chiavePrivata: string };

export type StatoIntegrazione =
  | { stato: "non_configurata"; mancanti: string[]; metodo?: string }
  | { stato: "configurata"; credenziali: CredenzialiGoogle; proprieta: string };

const EMAIL_SA = /^[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z][a-z0-9-]{4,28}[a-z0-9]\.iam\.gserviceaccount\.com$/;
const ID_RISORSA = /^[a-z][a-z0-9-]{2,30}[a-z0-9]$/;

/** Credenziali dal server; null + elenco di ciò che manca (o è malformato: si dice il NOME, mai il valore). */
export function credenzialiGoogle(env: Ambiente): { credenziali: CredenzialiGoogle | null; mancanti: string[]; metodo?: string } {
  const metodo = env[VARIABILI.metodo]?.trim().toLowerCase();
  const mancanti: string[] = [];
  const sa = env[VARIABILI.serviceAccount]?.trim() ?? "";
  if (metodo !== "wif" && metodo !== "chiave") return { credenziali: null, mancanti: [`${VARIABILI.metodo} («wif» oppure «chiave»)`] };
  if (!EMAIL_SA.test(sa)) mancanti.push(VARIABILI.serviceAccount);
  if (metodo === "wif") {
    const numero = env[VARIABILI.numeroProgetto]?.trim() ?? "";
    const pool = env[VARIABILI.pool]?.trim() ?? "";
    const provider = env[VARIABILI.provider]?.trim() ?? "";
    if (!/^\d{6,20}$/.test(numero)) mancanti.push(VARIABILI.numeroProgetto);
    if (!ID_RISORSA.test(pool)) mancanti.push(VARIABILI.pool);
    if (!ID_RISORSA.test(provider)) mancanti.push(VARIABILI.provider);
    if (mancanti.length) return { credenziali: null, mancanti, metodo };
    return { credenziali: { metodo, serviceAccount: sa, audience: `//iam.googleapis.com/projects/${numero}/locations/global/workloadIdentityPools/${pool}/providers/${provider}` }, mancanti, metodo };
  }
  // la chiave privata arriva spesso con «\n» letterali dalle interfacce delle variabili: si normalizza, si controlla solo la forma
  const chiave = (env[VARIABILI.chiavePrivata] ?? "").replace(/\\n/g, "\n").trim();
  if (!/^-----BEGIN PRIVATE KEY-----\n[\s\S]+\n-----END PRIVATE KEY-----$/.test(chiave)) mancanti.push(VARIABILI.chiavePrivata);
  if (mancanti.length) return { credenziali: null, mancanti, metodo };
  return { credenziali: { metodo, serviceAccount: sa, chiavePrivata: chiave }, mancanti, metodo };
}

/** Search Console: proprietà «sc-domain:omnia-ai.it» oppure prefisso URL «https://omnia-ai.it/». */
export function statoSearchConsole(env: Ambiente): StatoIntegrazione {
  return stato(env, VARIABILI.proprietaSearchConsole, (v) => /^(sc-domain:[a-z0-9.-]+|https:\/\/[a-z0-9.-]+\/)$/i.test(v));
}

/** GA4: identificativo numerico della proprietà (non l'ID di misurazione G-…). */
export function statoGa4(env: Ambiente): StatoIntegrazione {
  return stato(env, VARIABILI.proprietaGa4, (v) => /^\d{6,12}$/.test(v));
}

function stato(env: Ambiente, nomeProprieta: string, valida: (v: string) => boolean): StatoIntegrazione {
  const c = credenzialiGoogle(env);
  const proprieta = env[nomeProprieta]?.trim() ?? "";
  const mancanti = [...c.mancanti];
  if (!proprieta || !valida(proprieta)) mancanti.push(nomeProprieta);
  if (mancanti.length || !c.credenziali) return { stato: "non_configurata", mancanti, metodo: c.metodo };
  return { stato: "configurata", credenziali: c.credenziali, proprieta };
}
