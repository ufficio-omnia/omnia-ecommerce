// Generatore del dataset dello strumento «Ricerca codici CPV» (FASE 07). Nessuna rete, nessun database, nessuna AI.
//
// Unica fonte: l'estrazione dell'Allegato I del Regolamento (CE) n. 213/2008 da EUR-Lex (SEO_GEO_GROWTH_ENGINE/fonti-cpv, sola lettura).
// La GERARCHIA non viene più presa dal dataset EU Vocabularies: è ricostruita dai codici ufficiali con la regola scritta nell'Allegato
// stesso («le prime due cifre identificano le divisioni, … le prime cinque le categorie; ciascuna delle ultime tre cifre corrisponde a
// un ulteriore grado di precisione»). La voce madre di un codice è il codice ESISTENTE più vicino che si ottiene azzerando, da destra,
// una cifra significativa alla volta. Così lo strumento usa solo dati il cui riutilizzo è documentato (nota legale di EUR-Lex).
//
// Uso: npx tsx scripts/genera-dataset-cpv.ts <estrazione-eurlex.json> [--controlla]
//   --controlla: non scrive nulla, verifica che il dataset nel repository coincida con quello che si rigenererebbe.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatiCpv, VoceGrezza } from "../src/lib/seo/strumenti/cpv";

const [origine, opzione] = process.argv.slice(2);
if (!origine) {
  console.error("Uso: npx tsx scripts/genera-dataset-cpv.ts <estrazione-eurlex.json> [--controlla]");
  process.exit(2);
}
const DESTINAZIONE = path.resolve(__dirname, "../src/lib/seo/strumenti/cpv-2008-it.json");
const grezzo = fs.readFileSync(origine);
const estrazione = JSON.parse(grezzo.toString("utf8")) as { fonte: string; estrattoIl: string; voci: [string, string][] };

/** Madre ricostruita: azzera da destra una cifra significativa alla volta fino a trovare un codice esistente (le divisioni non hanno madre). */
export function madreDaCodice(codice: string, esistenti: Set<string>): string | null {
  let significative = codice.replace(/0+$/, "");
  while (significative.length > 2) {
    significative = significative.slice(0, -1);
    const candidato = significative.padEnd(8, "0");
    if (candidato !== codice && esistenti.has(candidato)) return candidato;
  }
  return null;
}

const righe = estrazione.voci.map(([grezzoCodice, descrizione]) => {
  const m = /^(\d{8})-(\d)(?:\s*\((\d)\))?$/.exec(grezzoCodice.trim());
  if (!m) throw new Error(`codice non riconosciuto nell'Allegato I: ${grezzoCodice}`);
  return { codice: m[1], cifra: m[2], nota: m[3] ? Number(m[3]) : undefined, descrizione };
});
const esistenti = new Set(righe.map((r) => r.codice));
if (esistenti.size !== righe.length) throw new Error("codici duplicati nell'estrazione");

const voci: VoceGrezza[] = righe.map((r) => {
  const v: VoceGrezza = [r.codice, r.descrizione, madreDaCodice(r.codice, esistenti), r.cifra];
  if (r.nota) v.push(r.nota);
  return v;
});

const precedente = JSON.parse(fs.readFileSync(DESTINAZIONE, "utf8")) as DatiCpv;
const dati: DatiCpv = {
  ...precedente,
  fonte: `EUR-Lex, Regolamento (CE) n. 213/2008 della Commissione, Allegato I – ${estrazione.fonte}`,
  fonteGerarchia:
    "Ricostruita dai codici dell'Allegato I secondo la struttura descritta nel Regolamento (divisione, gruppo, classe, categoria e ulteriori gradi di precisione): nessun dato di fonti diverse da EUR-Lex.",
  estrattoIl: estrazione.estrattoIl.slice(0, 10),
  sha256Origine: crypto.createHash("sha256").update(grezzo).digest("hex"),
  voci,
};
const testo = JSON.stringify(dati);

if (opzione === "--controlla") {
  const uguale = fs.readFileSync(DESTINAZIONE, "utf8") === testo;
  console.log(uguale ? "dataset allineato all'Allegato I" : "dataset DIVERSO da quello rigenerato");
  process.exit(uguale ? 0 : 1);
}
fs.writeFileSync(DESTINAZIONE, testo);
const radici = voci.filter((v) => v[2] === null).length;
console.log(`scritto ${path.relative(process.cwd(), DESTINAZIONE)}: ${voci.length} voci, ${radici} divisioni, ${voci.filter((v) => v[4]).length} con nota`);
