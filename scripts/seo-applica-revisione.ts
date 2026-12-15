// Applicazione CONTROLLATA al codice di una proposta di revisione A1 (AUT-2 BIS). La lancia una PERSONA, solo dopo l'approvazione del
// titolare che indica l'impronta della proposta. Il motore AI non scrive mai nel repository.
//
//   npx tsx scripts/seo-applica-revisione.ts --file proposta.json --impronta <prime 12+ cifre>            (prova a vuoto)
//   npx tsx scripts/seo-applica-revisione.ts --pipeline <uuid> --impronta <prime 12+ cifre> --scrivi      (scrive i file)
//
// --pipeline legge la proposta dal database in SOLA LETTURA (service role da .env.local, una GET). Poi:
//  1. ricalcola l'impronta: deve coincidere con quella registrata e con quella approvata (nessuna differenza tollerata);
//  2. ricontrolla la proposta sulla pagina del registro DI OGGI (componenti speciali, CTA, collegamenti, regole del workflow): un
//     bloccante o una proposta simulata fermano tutto;
//  3. scrive SOLO: il file del contenuto della pagina, title/description/H1/collegamenti della sua scheda nel registro e i collegamenti in
//     entrata approvati nelle schede sorgente. Mai URL, canonical, stato, date o altre pagine. Il resto lo decide il diff e il rilascio.
import fs from "node:fs";
import path from "node:path";
import { REGISTRO } from "../src/lib/seo/registro";
import { confrontiDalRegistro } from "../src/lib/seo-console/cms/workflow";
import { controlliRevisione, improntaProposta, paginaAttuale, type PropostaRevisione } from "../src/lib/seo-console/revisione-registro";

const RADICE = process.cwd();
const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const ferma = (m: string): never => {
  console.error(`FERMO: ${m}`);
  process.exit(1);
};

/** File del contenuto di una pagina del registro (dall'indice dei contenuti: import { contenuto as X } from "./file" e "id": X). */
export function fileContenuto(id: string, indice: string): string | null {
  const alias = new Map([...indice.matchAll(/import \{ contenuto as (\w+) \} from "\.\/([\w-]+)";/g)].map((m) => [m[1], m[2]]));
  const voce = new RegExp(`^\\s*(?:"${id}"|${id.replace(/-/g, "_")}):\\s*(\\w+),\\s*$|^\\s*${id},\\s*$`, "m").exec(indice);
  if (!voce) return null;
  const nome = voce[1] ?? id;
  return alias.get(nome) ?? null;
}

/** Sostituisce l'oggetto «contenuto» del file con quello proposto (commenti d'intestazione conservati). */
export function nuovoFileContenuto(sorgente: string, contenuto: unknown): string {
  const inizio = sorgente.indexOf("export const contenuto: ContenutoPagina = ");
  if (inizio < 0) ferma("il file del contenuto non ha la forma attesa (export const contenuto: ContenutoPagina = …)");
  const coda = sorgente.slice(inizio).trimEnd();
  if (!coda.endsWith("};")) ferma("il file del contenuto ha altro codice dopo l'oggetto: applicazione manuale");
  return `${sorgente.slice(0, inizio)}export const contenuto: ContenutoPagina = ${JSON.stringify(contenuto, null, 2)};\n`;
}

/** Blocco della scheda «id» nel sorgente del registro (dall'apertura «{» alla chiusura «},» allo stesso rientro). */
function bloccoScheda(src: string, id: string): { da: number; a: number } {
  const marca = `\n    id: ${JSON.stringify(id)},\n`;
  const i = src.indexOf(marca);
  if (i < 0 || src.indexOf(marca, i + 1) >= 0) ferma(`scheda «${id}» non trovata una sola volta nel registro`);
  const da = src.lastIndexOf("\n  {\n", i);
  const a = src.indexOf("\n  },", i);
  if (da < 0 || a < 0) ferma(`confini della scheda «${id}» non riconosciuti`);
  return { da, a };
}
const lista = (xs: string[]) => `[${xs.map((x) => JSON.stringify(x)).join(", ")}]`;

export function nuovoRegistro(src: string, p: PropostaRevisione): { testo: string; cambi: string[] } {
  const s = REGISTRO.find((x) => x.id === p.id)!;
  const cambi: string[] = [];
  let out = src;
  const sostituisci = (id: string, prima: string, dopo: string, nome: string) => {
    const { da, a } = bloccoScheda(out, id);
    const blocco = out.slice(da, a);
    if (blocco.split(prima).length !== 2) ferma(`${nome} di «${id}» non trovato una sola volta nella forma attesa: ${prima.slice(0, 80)}`);
    out = out.slice(0, da) + blocco.replace(prima, dopo) + out.slice(a);
    cambi.push(`${id}: ${nome}`);
  };
  for (const [k, nome] of [["title", "title"], ["description", "description"], ["h1", "H1"]] as const)
    if (s[k] !== p.scheda[k]) sostituisci(p.id, `${k}: ${JSON.stringify(s[k])},`, `${k}: ${JSON.stringify(p.scheda[k])},`, nome);
  if (s.collegamenti.join() !== p.scheda.collegamenti.join()) sostituisci(p.id, `collegamenti: ${lista(s.collegamenti)},`, `collegamenti: ${lista(p.scheda.collegamenti)},`, "collegamenti in uscita");
  for (const e of p.entrata.filter((x) => !x.giaPresente)) {
    const sorg = REGISTRO.find((x) => x.id === e.sorgente);
    if (!sorg || sorg.collegamenti.includes(p.id)) continue;
    sostituisci(e.sorgente, `collegamenti: ${lista(sorg.collegamenti)},`, `collegamenti: ${lista([...sorg.collegamenti, p.id])},`, `collegamento in entrata verso ${p.url}`);
  }
  return { testo: out, cambi };
}

async function leggiDaDb(pipeline: string): Promise<PropostaRevisione> {
  const env = Object.fromEntries(
    fs
      .readFileSync(path.join(RADICE, ".env.local"), "utf8")
      .split(/\r?\n/)
      .filter((r) => /^[A-Z_]+=/.test(r))
      .map((r) => [r.slice(0, r.indexOf("=")), r.slice(r.indexOf("=") + 1).replace(/^"|"$/g, "")]),
  );
  const url = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/seo_job_agenti?select=uscita,stato&pipeline=eq.${pipeline}&agente=eq.qa`;
  const r = await fetch(url, { headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } });
  if (!r.ok) ferma(`lettura non riuscita (HTTP ${r.status})`);
  const righe = (await r.json()) as { uscita: { revisione?: PropostaRevisione } | null; stato: string }[];
  const p = righe[0]?.stato === "in_attesa_di_revisione" ? righe[0].uscita?.revisione : undefined;
  if (!p) ferma("nessuna proposta di revisione pronta per questa pipeline");
  return p!;
}

async function main() {
  const approvata = (arg("impronta") ?? "").toLowerCase();
  if (!/^[0-9a-f]{12,64}$/.test(approvata)) ferma("serve --impronta con almeno 12 cifre esadecimali (quella approvata dal titolare)");
  const pipeline = arg("pipeline");
  const file = arg("file");
  const p: PropostaRevisione = pipeline ? await leggiDaDb(pipeline) : file ? JSON.parse(fs.readFileSync(file, "utf8")) : ferma("serve --pipeline <uuid> oppure --file <proposta.json>");
  const ricalcolata = improntaProposta(p);
  if (ricalcolata !== p.impronta) ferma("l'impronta registrata non corrisponde al contenuto della proposta (proposta alterata)");
  if (!ricalcolata.startsWith(approvata)) ferma(`impronta approvata ${approvata} diversa da quella della proposta ${ricalcolata.slice(0, 12)}…`);
  if (p.simulata) ferma("proposta del fornitore SIMULATO: non si applica");
  const pa = paginaAttuale(p.id);
  if (!pa || pa.scheda.url !== p.url) ferma("la pagina del registro non esiste più o ha cambiato URL");
  const ctl = controlliRevisione(pa!.scheda, pa!.contenuto, p.scheda, p.contenuto, confrontiDalRegistro());
  if (ctl.bloccanti.length) ferma(`controlli bloccanti sulla pagina di oggi: ${ctl.bloccanti.slice(0, 3).join("; ")}`);
  const dirContenuti = path.join(RADICE, "src", "lib", "seo", "contenuti");
  const nomeFile = fileContenuto(p.id, fs.readFileSync(path.join(dirContenuti, "index.ts"), "utf8"));
  if (!nomeFile) ferma(`file del contenuto di «${p.id}» non trovato nell'indice`);
  const fc = path.join(dirContenuti, `${nomeFile}.ts`);
  const nuovoContenuto = nuovoFileContenuto(fs.readFileSync(fc, "utf8"), p.contenuto);
  const fr = path.join(RADICE, "src", "lib", "seo", "registro.ts");
  const { testo: nuovoReg, cambi } = nuovoRegistro(fs.readFileSync(fr, "utf8"), p);
  console.log(`Proposta ${p.impronta.slice(0, 12)} per ${p.url}: contenuto in ${path.relative(RADICE, fc)}; registro: ${cambi.length ? cambi.join("; ") : "nessun cambio"}.`);
  if (ctl.avvisi.length) console.log(`Avvisi (non bloccanti): ${ctl.avvisi.join("; ")}`);
  if (!process.argv.includes("--scrivi")) {
    console.log("Prova a vuoto: nessun file scritto. Aggiungi --scrivi per applicare, poi controlla il diff, le batterie e la build.");
    return;
  }
  fs.writeFileSync(fc, nuovoContenuto);
  fs.writeFileSync(fr, nuovoReg);
  console.log("File scritti. Prossimi passi: git diff, batterie (npm run verifica:livello1), build; il sito cambia solo con il rilascio autorizzato.");
}

if (process.argv[1] && path.basename(process.argv[1]).startsWith("seo-applica-revisione")) void main();
