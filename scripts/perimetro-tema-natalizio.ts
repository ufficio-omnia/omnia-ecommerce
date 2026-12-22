// Perimetro del tema natalizio della dashboard di OMNIA AI (22/12/2026, nessuna migrazione, nessun cron): i file che aggiunge o modifica.
// Lo usano i controlli di perimetro di altre batterie (SEO, AUT-3, Gestione Demo) che confrontano il ramo con origin/master, per ammetterlo
// PER NOME, come già fatto per la Gestione Demo, AUT-3 e la Factory. Due file condivisi sono ammessi solo se cambiano per il tema e basta:
//   - omnia-ai.css: tolte le righe del tema natalizio (variabili --natale-* e la sezione tra i due segnaposto) deve tornare identico a master;
//   - package.json: l'unica differenza ammessa è la batteria verifica-tema-natalizio-omnia-ai.ts nel livello 1.
// L'ammissione vale SOLO finché il tema non è su origin/master: dopo il rilascio non copre più nulla e i controlli tornano quelli di prima.
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

export const CSS_SITO = "src/app/site-omnia-ai/omnia-ai.css";
export const BATTERIA_TEMA_NATALIZIO = "tsx scripts/verifica-tema-natalizio-omnia-ai.ts && ";
export const INIZIO_SEZIONE_CSS = "\n/* ==================== Tema natalizio della dashboard";
export const FINE_SEZIONE_CSS = "/* ==================== fine del tema natalizio ==================== */\n";

export const PERIMETRO_TEMA_NATALIZIO =
  /^(src\/lib\/omnia-ai-festivita\.ts|src\/components\/omnia-ai\/(tema-natalizio|dashboard-shell|topbar)\.tsx|scripts\/(verifica-tema-natalizio-omnia-ai|perimetro-tema-natalizio|verifica-seo-(aut2|aut2bis|aut5bis|aut3|console)|verifica-gestione-demo)\.ts)$/;

const git = (comando: string, cwd: string) => execSync(comando, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).replace(/\r\n/g, "\n");

/** Il tema natalizio è già su origin/master? (allora l'ammissione non vale più) */
export function temaNatalizioInMaster(cwd = process.cwd()): boolean {
  try {
    execSync("git cat-file -e origin/master:src/lib/omnia-ai-festivita.ts", { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Il CSS senza le righe del tema natalizio: le variabili --natale-* (con il loro commento) e la sezione tra i due segnaposto. */
export function cssSenzaTemaNatalizio(css: string): string {
  let s = css.replace(/\r\n/g, "\n");
  const i = s.indexOf(INIZIO_SEZIONE_CSS);
  const f = s.indexOf(FINE_SEZIONE_CSS);
  if (i >= 0 && f > i) s = s.slice(0, i) + s.slice(f + FINE_SEZIONE_CSS.length);
  return s.replace(/^ {2}\/\* tema natalizio[\s\S]*?\*\/\n/gm, "").replace(/^ {2}--natale-[a-z-]+: [^;\n]+;\n/gm, "");
}

/** package.json senza la batteria del tema natalizio. */
export function packageSenzaTemaNatalizio(testo: string): unknown {
  const pkg = JSON.parse(testo) as { scripts?: Record<string, string> };
  if (pkg.scripts?.["verifica:livello1"]) pkg.scripts["verifica:livello1"] = pkg.scripts["verifica:livello1"].replace(BATTERIA_TEMA_NATALIZIO, "");
  return pkg;
}

function cssSoloTemaNatalizio(cwd: string): boolean {
  try {
    const master = git(`git show origin/master:${CSS_SITO}`, cwd);
    return cssSenzaTemaNatalizio(fs.readFileSync(path.join(cwd, CSS_SITO), "utf8")) === master;
  } catch {
    return false;
  }
}

function packageSoloTemaNatalizio(cwd: string): boolean {
  try {
    const master = JSON.parse(git("git show origin/master:package.json", cwd));
    return JSON.stringify(packageSenzaTemaNatalizio(fs.readFileSync(path.join(cwd, "package.json"), "utf8"))) === JSON.stringify(master);
  } catch {
    return false;
  }
}

/** Un file cambiato rispetto a origin/master appartiene al tema natalizio? */
export function delTemaNatalizio(file: string, cwd = process.cwd()): boolean {
  if (temaNatalizioInMaster(cwd)) return false;
  if (file === CSS_SITO) return cssSoloTemaNatalizio(cwd);
  if (file === "package.json") return packageSoloTemaNatalizio(cwd);
  return PERIMETRO_TEMA_NATALIZIO.test(file);
}
