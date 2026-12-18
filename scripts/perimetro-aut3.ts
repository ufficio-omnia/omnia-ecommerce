// Perimetro di AUT-3 (Visual Design, 18/12/2026): i file che AUT-3 aggiunge o modifica. Lo usano i controlli di perimetro delle batterie
// SEO precedenti (AUT-2, AUT-2 BIS, AUT-5 BIS) che confrontano il ramo con origin/master, per ammettere AUT-3 PER NOME, come già fatto per
// la Gestione Demo. Due file pubblici sono nel perimetro (pagina-registro.tsx e omnia-ai.css): la batteria verifica-seo-aut3 controlla
// riga per riga che cambino SOLO la figura (FiguraSeo) e le tre regole CSS delle figure. Nessuna migrazione, nessun vercel.json.
import fs from "node:fs";
import path from "node:path";

export const PERIMETRO_AUT3 =
  /^(scripts\/(collaudo-aut3-locale|verifica-seo-aut3|perimetro-aut3|verifica-seo-09ter|verifica-seo-aut2|verifica-seo-aut2bis|verifica-seo-aut5bis|verifica-gestione-demo)\.ts|package\.json|src\/lib\/seo-console\/visual\/(svg|piano|immagini|server)\.ts|src\/lib\/seo\/ambito\.ts|src\/components\/omnia-ai\/seo\/pagina-registro\.tsx|src\/app\/site-omnia-ai\/omnia-ai\.css|src\/app\/site-console\/azioni\/seo-visual\.ts|src\/app\/site-console\/\(app\)\/seo-geo\/(impostazioni\/page|contenuti\/\[id\]\/visual\/page)\.tsx)$/;

/** Un file cambiato rispetto a origin/master appartiene ad AUT-3? */
export const dellAut3 = (file: string) => PERIMETRO_AUT3.test(file);

/** Corpo della funzione FiguraSeo (righe esatte) nel file attuale: le sole righe di pagina-registro.tsx che AUT-3 può aggiungere. */
export function righeFiguraSeo(cwd = process.cwd()): Set<string> {
  const f = fs.readFileSync(path.join(cwd, "src/components/omnia-ai/seo/pagina-registro.tsx"), "utf8").replace(/\r\n/g, "\n");
  const i = f.indexOf("\nfunction FiguraSeo(");
  const j = i < 0 ? -1 : f.indexOf("\n}\n", i);
  return new Set(i < 0 || j < 0 ? [] : f.slice(i + 1, j + 2).split("\n"));
}

/** Le sole righe CSS che AUT-3 aggiunge a omnia-ai.css. */
export const RIGHE_CSS_AUT3 = [
  "/* AUT-3: variante mobile delle figure (<picture>); il fondo chiaro dei componenti è disegnato dentro l'SVG, anche nel tema scuro */",
  ".omnia-seo-figura picture { display: block; }",
];
