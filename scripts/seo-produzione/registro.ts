// Registro delle autorizzazioni SEO & GEO per le scritture in PRODUZIONE (FASE 08 RELEASE, decisione del titolare del 02/12/2026:
// «Registro SEO dedicato»). Sostituisce, per la SEO, il registro del Tender Intelligence (il coordinamento TI non gestisce più la SEO).
//
// File: SEO_GEO_GROWTH_ENGINE/autorizzazioni/registro-produzione.jsonl — APPEND-ONLY, una riga JSON per evento, a CATENA (ogni riga
// contiene l'impronta della precedente: una riga modificata o tolta rompe la catena e il registro si ferma). Nessun segreto.
//
//   npx tsx scripts/seo-produzione/registro.ts proponi --script=<nome> --comando="<comando esatto>" --usi=<n> --motivo="<testo>"
//        → scrive una PROPOSTA con un codice monouso (SEO-AAAAMMGG-xxxxxx) e lo stampa: si mostra al titolare.
//   npx tsx scripts/seo-produzione/registro.ts conferma <codice> --testo="<parole esatte del titolare in chat>"
//        → registra la CONFERMA (solo dopo il sì del titolare nella conversazione; il testo è citato tale e quale).
//   npx tsx scripts/seo-produzione/registro.ts revoca <codice> --motivo="<testo>"
//   npx tsx scripts/seo-produzione/registro.ts elenco
// Gli script di produzione chiamano portaSeo(script): partono solo con --autorizzazione=<codice> CONFERMATO, non revocato, non scaduto
// (24 ore dalla conferma), con usi residui e con il comando IDENTICO a quello proposto; registrano «uso» e, alla fine, «esito».
import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";

// SEO_REGISTRO_PROVA: SOLO per le prove del registro stesso (cartella temporanea), mai per le scritture vere
const CARTELLA = process.env.SEO_REGISTRO_PROVA ?? "C:/Users/Dell/Desktop/OMNIA-PROGETTO1/SEO_GEO_GROWTH_ENGINE/autorizzazioni";
const FILE = path.join(CARTELLA, "registro-produzione.jsonl");
const VALIDITA_MS = 24 * 3600 * 1000;

type Evento = { n: number; prec: string; il: string; evento: "proposta" | "conferma" | "revoca" | "uso" | "esito"; codice: string } & Record<string, unknown>;

export class FermoRegistro extends Error {}

const impronta = (riga: string) => createHash("sha256").update(riga).digest("hex");

function leggi(): Evento[] {
  if (!fs.existsSync(FILE)) return [];
  const righe = fs.readFileSync(FILE, "utf8").split("\n").filter(Boolean);
  let prec = "inizio";
  return righe.map((r, i) => {
    const e = JSON.parse(r) as Evento;
    if (e.n !== i + 1 || e.prec !== prec) throw new FermoRegistro(`registro SEO NON integro alla riga ${i + 1}: nessuna operazione`);
    prec = impronta(r);
    return e;
  });
}

function aggiungi(e: Omit<Evento, "n" | "prec" | "il">): Evento {
  const tutti = leggi();
  const prec = tutti.length ? impronta(fs.readFileSync(FILE, "utf8").split("\n").filter(Boolean).at(-1)!) : "inizio";
  const pieno = { n: tutti.length + 1, prec, il: new Date().toISOString(), ...e } as Evento;
  fs.mkdirSync(CARTELLA, { recursive: true });
  fs.appendFileSync(FILE, `${JSON.stringify(pieno)}\n`);
  return pieno;
}

function stato(codice: string, tutti = leggi()) {
  const ev = tutti.filter((e) => e.codice === codice);
  const proposta = ev.find((e) => e.evento === "proposta");
  const conferma = ev.find((e) => e.evento === "conferma");
  const revocata = ev.some((e) => e.evento === "revoca");
  const usi = ev.filter((e) => e.evento === "uso").length;
  const aperti = ev.filter((e) => e.evento === "uso").filter((u) => !ev.some((x) => x.evento === "esito" && x.uso === u.uso)).length;
  const scaduta = conferma ? Date.now() - Date.parse(conferma.il) > VALIDITA_MS : false;
  return { proposta, conferma, revocata, usi, aperti, scaduta, usiMax: Number(proposta?.usi ?? 0) };
}

/** Porta per gli script di produzione: restituisce la funzione da chiamare alla fine con il codice d'uscita. */
export function portaSeo(script: string): (codiceUscita: number, nota?: string) => void {
  const codice = process.argv.find((a) => a.startsWith("--autorizzazione="))?.slice(17);
  if (!codice) throw new FermoRegistro("STOP: manca --autorizzazione=<codice confermato dal titolare>");
  const s = stato(codice);
  if (!s.proposta) throw new FermoRegistro(`STOP: autorizzazione ${codice} inesistente`);
  if (!s.conferma) throw new FermoRegistro(`STOP: autorizzazione ${codice} NON confermata dal titolare`);
  if (s.revocata) throw new FermoRegistro(`STOP: autorizzazione ${codice} revocata`);
  if (s.scaduta) throw new FermoRegistro(`STOP: autorizzazione ${codice} scaduta (24 ore dalla conferma)`);
  if (s.usi >= s.usiMax) throw new FermoRegistro(`STOP: autorizzazione ${codice} esaurita (${s.usi}/${s.usiMax})`);
  if (s.aperti > 0) throw new FermoRegistro(`STOP: autorizzazione ${codice} ha già un uso in corso`);
  if (s.proposta.script !== script) throw new FermoRegistro(`STOP: autorizzazione ${codice} non è per ${script}`);
  const comando = process.argv.slice(2).filter((a) => !a.startsWith("--autorizzazione=")).join(" ");
  if (s.proposta.argomenti !== comando) throw new FermoRegistro(`STOP: argomenti diversi da quelli autorizzati`);
  const uso = `USO-${randomBytes(6).toString("hex")}`;
  aggiungi({ evento: "uso", codice, uso, script });
  console.log(`autorizzazione SEO ${codice} verificata (uso ${s.usi + 1}/${s.usiMax}, ${uso})`);
  return (codiceUscita, nota) => {
    aggiungi({ evento: "esito", codice, uso, codiceUscita, nota: nota ?? null });
  };
}

function arg(n: string) {
  return process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("seo-produzione/registro.ts")) {
  const [azione, codice] = process.argv.slice(2);
  try {
    if (azione === "proponi") {
      const script = arg("script");
      const argomenti = arg("argomenti");
      const usi = Number(arg("usi"));
      const motivo = arg("motivo");
      if (!script || !argomenti || !Number.isInteger(usi) || usi < 1 || usi > 5 || !motivo) throw new FermoRegistro("uso: proponi --script= --argomenti= --usi=1..5 --motivo=");
      if (/sb_secret_|service_role|eyJ/.test(argomenti)) throw new FermoRegistro("STOP: gli argomenti non possono contenere segreti");
      const c = `SEO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(3).toString("hex")}`;
      aggiungi({ evento: "proposta", codice: c, script, argomenti, usi, motivo });
      console.log(`PROPOSTA registrata: ${c} (script ${script}, ${usi} usi). Da confermare dal titolare.`);
    } else if (azione === "conferma") {
      const testo = arg("testo");
      if (!codice || !testo) throw new FermoRegistro("uso: conferma <codice> --testo=\"parole del titolare\"");
      const s = stato(codice);
      if (!s.proposta || s.conferma || s.revocata) throw new FermoRegistro(`STOP: ${codice} inesistente, già confermata o revocata`);
      aggiungi({ evento: "conferma", codice, testo_titolare: testo });
      console.log(`CONFERMA registrata per ${codice}: valida 24 ore.`);
    } else if (azione === "revoca") {
      if (!codice) throw new FermoRegistro("uso: revoca <codice> --motivo=");
      aggiungi({ evento: "revoca", codice, motivo: arg("motivo") ?? "" });
      console.log(`REVOCA registrata per ${codice}.`);
    } else if (azione === "elenco") {
      const tutti = leggi();
      for (const c of [...new Set(tutti.map((e) => e.codice))]) {
        const s = stato(c, tutti);
        console.log(`${c} | ${s.revocata ? "revocata" : !s.conferma ? "in attesa di conferma" : s.scaduta ? "scaduta" : s.usi >= s.usiMax ? "esaurita" : "valida"} | usi ${s.usi}/${s.usiMax} | ${s.proposta?.script} | ${s.proposta?.argomenti}`);
        for (const e of tutti.filter((x) => x.codice === c && x.evento === "esito")) console.log(`    esito ${e.uso}: codice ${e.codiceUscita} ${e.il}`);
      }
      console.log(`Registro: ${FILE} (${tutti.length} righe, catena integra)`);
    } else throw new FermoRegistro("azioni: proponi | conferma | revoca | elenco");
  } catch (e) {
    console.error(String((e as Error).message));
    process.exit(1);
  }
}
