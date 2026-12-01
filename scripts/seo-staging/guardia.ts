// Guardia dello STAGING per gli strumenti SEO & GEO (FASE 08 TER). Si chiama per prima, prima di qualsiasi richiesta di rete.
//
// - Legge le credenziali SOLO tramite la guardia condivisa del progetto (TENDER_INTELLIGENCE_FASE0/autorizzazioni/guardia-staging.mjs, che
//   legge `.env.staging` e confronta con la produzione): nessun valore digitato a mano, nessun segreto stampato.
// - Accetta UNICAMENTE il progetto verificato dello staging e rifiuta ESPLICITAMENTE quello di produzione (identificativi pubblici, non
//   credenziali): se l'ambiente del processo contiene il riferimento di produzione, si ferma.
// - Gli strumenti che SCRIVONO chiamano anche `porta(script)`: partono solo dal lanciatore esegui-autorizzato.mjs con un'autorizzazione
//   registrata dal coordinatore (regola obbligatoria dell'utente del 17/11), altrimenti si fermano.
export const STAGING_REF = "ryawdldqiumqsskrnyps";
export const PRODUZIONE_REF = "bihfrzspqxsrzlbqqvqa";
const AUTORIZZAZIONI = "C:/Users/Dell/Desktop/OMNIA-PROGETTO1/TENDER_INTELLIGENCE_FASE0/autorizzazioni";

export type CredenzialiStaging = { url: string; ref: string; chiavePubblica: string; chiaveServizio: string; dbUrl: string };

export class FermoSeoStaging extends Error {}

export async function caricaStagingSeo(): Promise<CredenzialiStaging> {
  for (const [k, v] of Object.entries(process.env)) if (v && v.includes(PRODUZIONE_REF)) throw new FermoSeoStaging(`STOP: la variabile ${k} contiene il riferimento di PRODUZIONE`);
  const { caricaStaging } = (await import(`file:///${AUTORIZZAZIONI}/guardia-staging.mjs`)) as { caricaStaging: () => Record<string, string> };
  let v: Record<string, string>;
  try {
    v = caricaStaging();
  } catch (e) {
    throw new FermoSeoStaging(String((e as Error).message));
  }
  const host = new URL(v.STAGING_SUPABASE_URL).hostname;
  if (v.STAGING_PROJECT_REF !== STAGING_REF || host !== `${STAGING_REF}.supabase.co`) throw new FermoSeoStaging("STOP: il progetto non è lo staging verificato");
  if ([v.STAGING_PROJECT_REF, host, v.STAGING_DB_URL].some((x) => x.includes(PRODUZIONE_REF))) throw new FermoSeoStaging("STOP: riferimento di PRODUZIONE");
  if (!v.STAGING_DB_URL.includes(STAGING_REF)) throw new FermoSeoStaging("STOP: la stringa di connessione non è dello staging");
  return { url: v.STAGING_SUPABASE_URL, ref: STAGING_REF, chiavePubblica: v.STAGING_PUBLISHABLE_KEY, chiaveServizio: v.STAGING_SECRET_KEY, dbUrl: v.STAGING_DB_URL };
}

/** Porta del registro delle autorizzazioni: solo dal lanciatore, con una ricevuta aperta per questo script. */
export async function porta(script: string): Promise<void> {
  const registro = process.env.TI_REGISTRO;
  if (!registro) throw new FermoSeoStaging("STOP: lanciare con esegui-autorizzato.mjs (autorizzazione registrata del coordinatore).");
  const { controllaPorta } = (await import(`file:///${registro.replace(/\\/g, "/").replace(/^\/+/, "")}/registro.mjs`)) as { controllaPorta: (o: { script: string }) => void };
  controllaPorta({ script });
}

/** Testo senza segreti (per i messaggi d'errore). */
export function senzaSegreti(testo: string, c: CredenzialiStaging): string {
  let t = String(testo).replace(/postgres(ql)?:\/\/[^\s"']+/g, "postgresql://[nascosto]");
  for (const s of [c.chiaveServizio, c.chiavePubblica]) if (s) t = t.split(s).join("[chiave]");
  return t;
}

export const ambienteStaging = () => process.argv.includes("--staging");
