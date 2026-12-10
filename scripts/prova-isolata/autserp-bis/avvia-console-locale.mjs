// Collaudo UI AUT-SERP BIS (report 73): avvia la console in locale collegata SOLO allo stack Supabase isolato «autserp-bis-collaudo»
// (porta 55421). Le chiavi sono quelle dimostrative dello stack locale, lette al volo da `supabase status` e mai stampate.
// Guardia: se l'indirizzo non è http://127.0.0.1:55421 l'avvio FALLISCE. Nessun file d'ambiente nel worktree: nessuna variabile reale.
// Uso: node scripts/prova-isolata/autserp-bis/avvia-console-locale.mjs <cartella-progetto-supabase-locale> [porta]
import path from "node:path";
import fs from "node:fs";
import { spawn, execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cartella = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const progetto = process.argv[2] ?? process.env.AUTSERP_STACK;
const porta = process.argv[3] ?? "3100";
if (!progetto || !fs.existsSync(path.join(progetto, "supabase"))) {
  console.error("GUARDIA: cartella del progetto Supabase locale mancante");
  process.exit(1);
}
for (const f of [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local"]) {
  if (fs.existsSync(path.join(cartella, f))) {
    console.error(`GUARDIA: ${f} presente nel worktree: avvio BLOCCATO (nessuna variabile reale deve entrare nel collaudo)`);
    process.exit(1);
  }
}
const uscita = execSync(`npx --yes supabase status -o env --workdir "${progetto}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], cwd: cartella });
const st = Object.fromEntries(uscita.split(/\r?\n/).filter((r) => r.includes("=")).map((r) => [r.slice(0, r.indexOf("=")), r.slice(r.indexOf("=") + 1).replace(/^"|"$/g, "")]));
if (st.API_URL !== "http://127.0.0.1:55421" || !st.ANON_KEY || !st.SERVICE_ROLE_KEY) {
  console.error("GUARDIA: lo stack non è quello isolato su 127.0.0.1:55421: avvio BLOCCATO");
  process.exit(1);
}
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: st.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: st.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: st.SERVICE_ROLE_KEY,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${porta}`,
  SEO_RANK_SIMULATO: "1",
  NEXT_TELEMETRY_DISABLED: "1",
};
for (const k of Object.keys(env)) if (/DATAFORSEO|SERPAPI|ANTHROPIC|OPENAI|STRIPE|RESEND|GOOGLE|GSC|GA4|VERCEL/i.test(k)) delete env[k];
console.log(`Guardia superata: console locale su http://localhost:${porta}, database ${st.API_URL} (stack isolato), fornitore simulato ammesso.`);
const figlio = spawn(process.execPath, [path.join(cartella, "node_modules", "next", "dist", "bin", "next"), "dev", "--webpack", "-H", "localhost", "-p", porta], { cwd: cartella, stdio: "inherit", env });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => figlio.kill(s));
figlio.on("exit", (c) => process.exit(c ?? 0));
