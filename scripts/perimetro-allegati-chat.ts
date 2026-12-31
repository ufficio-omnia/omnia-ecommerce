// Perimetro della correzione degli allegati della chat di gara (31/12/2026, caso SMAC MULTISERVIZI; nessuna migrazione, nessun cron):
// i file di codice che modifica. Lo usano i controlli di perimetro delle batterie SEO e della Gestione Demo che confrontano il ramo con
// origin/master, per ammetterla PER NOME come già fatto per il tema natalizio, la Gestione Demo, AUT-3 e la Factory. package.json è
// ammesso solo se l'unica differenza è la batteria verifica-allegati-chat.ts nel livello 1.
// Dopo il rilascio questi file sono su origin/master e il confronto non li trova più: l'ammissione non copre più nulla.
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

export const PERIMETRO_ALLEGATI_CHAT =
  /^(src\/app\/actions\/gara-chat\.ts|src\/app\/site-omnia-ai\/dashboard\/omnia-ai\/gare\/\[id\]\/chat-section\.tsx|src\/lib\/(allegati-chat|document-text)\.ts)$/;
export const BATTERIA_ALLEGATI_CHAT = "tsx scripts/verifica-allegati-chat.ts && ";

/** package.json senza la batteria degli allegati della chat. */
export function packageSenzaAllegatiChat(testo: string): unknown {
  const pkg = JSON.parse(testo) as { scripts?: Record<string, string> };
  if (pkg.scripts?.["verifica:livello1"]) pkg.scripts["verifica:livello1"] = pkg.scripts["verifica:livello1"].replace(BATTERIA_ALLEGATI_CHAT, "");
  return pkg;
}

function packageSoloAllegatiChat(cwd: string): boolean {
  try {
    const master = JSON.parse(execSync("git show origin/master:package.json", { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    return JSON.stringify(packageSenzaAllegatiChat(fs.readFileSync(path.join(cwd, "package.json"), "utf8"))) === JSON.stringify(master);
  } catch {
    return false;
  }
}

/** Un file cambiato rispetto a origin/master appartiene alla correzione degli allegati della chat? */
export function degliAllegatiChat(file: string, cwd = process.cwd()): boolean {
  if (file === "package.json") return packageSoloAllegatiChat(cwd);
  return PERIMETRO_ALLEGATI_CHAT.test(file);
}
