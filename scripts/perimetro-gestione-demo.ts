// Perimetro del modulo «Gestione Demo» (17/12/2026, migrazione 0155): i file che il modulo aggiunge o modifica. Lo usano i controlli di
// perimetro di altre batterie (SEO, Radar) che confrontano il ramo con origin/master, per ammettere questo modulo per nome, come già fatto
// per 0150, 0152, 0153 e 0154. Nessun altro file è ammesso; vercel.json solo se aggiunge il cron della Gestione Demo e nient'altro.
import { execSync } from "child_process";

export const MIGRAZIONE_GESTIONE_DEMO = "0155_demo_promemoria.sql";

export const PERIMETRO_GESTIONE_DEMO =
  /^(GESTIONE-DEMO-RAPPORTO-PRELIMINARE\.md|GUIDA-GESTIONE-DEMO\.md|supabase\/migrations\/0155_demo_promemoria\.sql|src\/lib\/demo-promemoria\/[a-z-]+\.ts|src\/lib\/console\/gestione-demo(-frasi|-pdf)?\.ts|src\/app\/api\/cron\/gestione-demo\/route\.ts|src\/app\/api\/webhooks\/resend-demo\/route\.ts|src\/app\/site-console\/\(app\)\/gestione-demo\/[a-z[\]/-]+\.(ts|tsx)|src\/app\/site-console\/_componenti\/gestione-demo\/[a-z-]+\.tsx|src\/app\/site-console\/_componenti\/navigazione\.ts|src\/app\/site-console\/azioni\/gestione-demo\.ts|src\/app\/site-console\/console\.css|scripts\/(verifica-gestione-demo(-schema)?|gestione-demo-(db-)?finto|perimetro-gestione-demo|verifica-demo-tracciamento-omnia-ai|verifica-radar-fondamenta|verifica-radar-b2|verifica-radar-0121|verifica-seo-(console|aut2|aut2bis|aut5bis|aut5quater|autserp-bis|autserp-quater-bis|09ter|aut1bis))\.ts|next\.config\.ts|package\.json)$/;

// vercel.json è nel perimetro SOLO se, rispetto a origin/master, aggiunge il cron /api/cron/gestione-demo (ogni minuto) e nient'altro.
export function vercelSoloCronGestioneDemo(cwd = process.cwd()): boolean {
  let diff = "";
  try {
    diff = execSync("git diff origin/master -U0 -- vercel.json", { cwd, encoding: "utf8" });
  } catch {
    return false;
  }
  const righe = diff.split("\n").filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
  return (
    righe.length > 0 &&
    righe.some((l) => /"path": "\/api\/cron\/gestione-demo",/.test(l)) &&
    righe.every((l) => /^\+\s*(\{|\},?|"path": "\/api\/cron\/gestione-demo",|"schedule": "\* \* \* \* \*")\s*$/.test(l))
  );
}

// Un file cambiato rispetto a origin/master appartiene alla Gestione Demo?
export function dellaGestioneDemo(file: string, cwd = process.cwd()): boolean {
  return file === "vercel.json" ? vercelSoloCronGestioneDemo(cwd) : PERIMETRO_GESTIONE_DEMO.test(file);
}
