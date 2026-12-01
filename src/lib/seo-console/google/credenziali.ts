// Token di accesso Google per il service account SEO & GEO (FASE 08 BIS). Solo server.
// Solo la libreria ufficiale google-auth-library: JWT del service account (metodo «chiave») oppure scambio del token OIDC di Vercel
// tramite Workload Identity Federation + impersonazione del service account (metodo «wif»). Nessun token, nessuna chiave e nessuna
// risposta di Google finiscono nei log, nel frontend o negli errori mostrati: in caso di problemi si restituisce un messaggio generico.
import { IdentityPoolClient, JWT } from "google-auth-library";
import { AMBITI_LETTURA, type CredenzialiGoogle } from "./configurazione";

/** Fonte del token OIDC di Vercel: l'intestazione della richiesta in esecuzione (funzioni) o la variabile (ambiente locale). */
export type FonteOidc = () => Promise<string | null>;

export type FornitoreToken = () => Promise<string | null>;

const IMPERSONAZIONE = (sa: string) => `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(sa)}:generateAccessToken`;

/** Costruisce il client ufficiale (esportato per i collaudi: si controlla la configurazione senza rete). */
export function clientUfficiale(c: CredenzialiGoogle, fonteOidc: FonteOidc): JWT | IdentityPoolClient {
  if (c.metodo === "chiave") return new JWT({ email: c.serviceAccount, key: c.chiavePrivata, scopes: [...AMBITI_LETTURA] });
  return new IdentityPoolClient({
    type: "external_account",
    audience: c.audience,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    token_url: "https://sts.googleapis.com/v1/token",
    service_account_impersonation_url: IMPERSONAZIONE(c.serviceAccount),
    scopes: [...AMBITI_LETTURA],
    subject_token_supplier: {
      getSubjectToken: async () => {
        const t = await fonteOidc();
        if (!t) throw new Error("token OIDC di Vercel non disponibile");
        return t;
      },
    },
  });
}

/** Il client conserva in memoria il token finché vale (la libreria lo rinnova da sola): uno per configurazione e istanza. */
const clientPerChiave = new Map<string, JWT | IdentityPoolClient>();

export function fornitoreToken(c: CredenzialiGoogle, fonteOidc: FonteOidc): FornitoreToken {
  const chiave = `${c.metodo}:${c.serviceAccount}:${c.metodo === "wif" ? c.audience : "k"}`;
  let client = clientPerChiave.get(chiave);
  if (!client) {
    client = clientUfficiale(c, fonteOidc);
    clientPerChiave.set(chiave, client);
  }
  const usato = client;
  return async () => {
    try {
      const r = await usato.getAccessToken();
      return r.token ?? null;
    } catch {
      // nessun dettaglio: la risposta di Google può contenere il nome della risorsa o del progetto
      return null;
    }
  };
}

/** Token OIDC di Vercel per la richiesta corrente (header x-vercel-oidc-token), con ripiego sulla variabile per l'ambiente locale. */
export function fonteOidcVercel(intestazioni: { get(nome: string): string | null }): FonteOidc {
  return async () => intestazioni.get("x-vercel-oidc-token") ?? process.env.VERCEL_OIDC_TOKEN ?? null;
}
