// Build e server LOCALI collegati allo STAGING per il collaudo SEO & GEO (FASE 08 TER). Nessun deploy, nessuna anteprima pubblica:
// il server ascolta solo su localhost.
//   npx tsx scripts/seo-staging/server.ts build
//   npx tsx scripts/seo-staging/server.ts start [porta, predefinita 3150]
// - credenziali SOLO dalla guardia dello staging (scripts/seo-staging/guardia.ts), mai digitate né stampate;
// - NESSUN file d'ambiente viene caricato da Next (__NEXT_PROCESSED_ENV): l'ambiente effettivo è solo quello costruito qui;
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
  const esito = controllaAmbiente({ env, fileCaricati: [] });
  const problemi = [...esito.problemi, ...(esito.ok ? await verificaChiaviSulloStaging(env) : [])];
  if (problemi.length) {
    console.error("GUARDIA ANTI-PRODUZIONE: avvio BLOCCATO.");
    for (const p of problemi) console.error(` - ${p}`);
    process.exit(1);
  }
  console.log(`Guardia anti-produzione superata: staging ${cred.ref}, nessun file d'ambiente caricato, SEO_CMS_PUBBLICO=1 solo in questo processo.`);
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
