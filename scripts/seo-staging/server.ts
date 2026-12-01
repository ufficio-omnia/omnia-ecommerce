// Build e server LOCALI collegati allo STAGING per il collaudo SEO & GEO (FASE 08 TER). Nessun deploy, nessuna anteprima pubblica:
// il server ascolta solo su localhost.
//   npx tsx scripts/seo-staging/server.ts build
//   npx tsx scripts/seo-staging/server.ts start [porta, predefinita 3150]
// - credenziali SOLO dalla guardia dello staging (scripts/seo-staging/guardia.ts), mai digitate né stampate;
// - Next legge comunque i file d'ambiente della cartella, ma le variabili del processo prevalgono: il lanciatore si ferma se una chiave dei
//   file non è sovrascritta qui o contiene la produzione (così l'ambiente effettivo è solo quello costruito qui);
// - prima di partire, la guardia anti-produzione del progetto (scripts/lib/guardia-ambiente-staging.mjs) sull'ambiente effettivo, senza
//   eccezioni: nessun segno della produzione, chiavi accettate dallo staging, niente Stripe reale né Resend (nessun pagamento né email);
// - SEO_CMS_PUBBLICO=1 SOLO qui (ambiente di collaudo); le variabili di produzione su Vercel non sono toccate.
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { caricaStagingSeo } from "./guardia";

const RADICE = path.resolve(__dirname, "..", "..");
const NASCOSTE = /^(NEXT_PUBLIC_|SUPABASE|STRIPE|RESEND|SEO_|GOOGLE|GA4|GTM|OPENAI|ANTHROPIC|VERCEL|RADAR_|NEWSLETTER)/i;

async function main() {
  const modo = process.argv[2];
  const porta = process.argv[3] ?? "3150";
  if (!["build", "start"].includes(modo) || !/^\d{4,5}$/.test(porta)) throw new Error("uso: server.ts build | start [porta]");
  const cred = await caricaStagingSeo();
  const base: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !NASCOSTE.test(k)) base[k] = v;
  const env: Record<string, string> = {
    ...base,
    __NEXT_PROCESSED_ENV: "true",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_SUPABASE_URL: cred.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: cred.chiavePubblica,
    SUPABASE_SERVICE_ROLE_KEY: cred.chiaveServizio,
    NEXT_PUBLIC_SITE_URL: `http://localhost:${porta}`,
    SEO_CMS_PUBBLICO: "1",
    SEO_VERIFICA_BASE: `http://localhost:${porta}`,
    SEO_VERIFICA_HOST: "omnia-ai.it",
  };
  const { controllaAmbiente, verificaChiaviSulloStaging } = (await import(`file:///${RADICE.replace(/\\/g, "/")}/scripts/lib/guardia-ambiente-staging.mjs`)) as {
    controllaAmbiente: (d: { env: Record<string, string>; fileCaricati: string[] }) => { ok: boolean; problemi: string[] };
    verificaChiaviSulloStaging: (env: Record<string, string>) => Promise<string[]>;
  };
  // Next legge comunque i file d'ambiente della cartella (verificato nel collaudo del 01/12: «Environments: .env.local»), ma le variabili
  // del processo PREVALGONO. Quindi: ogni chiave presente nei file deve essere sovrascritta qui, e nessun valore dei file può contenere
  // il riferimento di produzione. Se una chiave dei file non è coperta, l'avvio si ferma.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { loadEnvConfig } = require(path.join(RADICE, "node_modules", "@next", "env")) as typeof import("@next/env");
  const { loadedEnvFiles } = loadEnvConfig(RADICE, false, { info() {}, error() {} }, true);
  const scoperte: string[] = [];
  for (const f of loadedEnvFiles) {
    for (const [k, v] of Object.entries(f.env)) {
      if (!(k in env)) scoperte.push(`${path.basename(f.path)}: ${k} non sovrascritta`);
      if (String(v).includes("bihfrzspqxsrzlbqqvqa")) scoperte.push(`${path.basename(f.path)}: ${k} contiene il riferimento di PRODUZIONE`);
    }
  }
  const esito = controllaAmbiente({ env, fileCaricati: [] });
  const problemi = [...scoperte, ...esito.problemi, ...(esito.ok ? await verificaChiaviSulloStaging(env) : [])];
  if (problemi.length) {
    console.error("GUARDIA ANTI-PRODUZIONE: avvio BLOCCATO.");
    for (const p of problemi) console.error(` - ${p}`);
    process.exit(1);
  }
  console.log(`Guardia anti-produzione superata: staging ${cred.ref}, chiavi dei file d'ambiente tutte sovrascritte, SEO_CMS_PUBBLICO=1 solo in questo processo.`);
  const next = path.join(RADICE, "node_modules", "next", "dist", "bin", "next");
  const argomenti = modo === "build" ? [next, "build"] : [next, "start", "-H", "localhost", "-p", porta];
  const figlio: ChildProcess = spawn(process.execPath, argomenti, { cwd: RADICE, stdio: "inherit", env: env as NodeJS.ProcessEnv });
  for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => figlio.kill(s));
  figlio.on("exit", (c: number | null) => process.exit(c ?? 0));
}

main().catch((e) => {
  console.error(`ERRORE: ${(e as Error).message}`);
  process.exit(1);
});
