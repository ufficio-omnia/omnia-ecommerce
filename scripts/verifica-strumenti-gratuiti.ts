// Verifica degli strumenti gratuiti di omnia-ai.it (FASE 07): formule, casi limite, formato numerico italiano, standard delle pagine e
// confini (nessun caricamento, nessuna AI, nessun invio o salvataggio dei valori). Nessuna rete, nessun database.
// Uso: npx tsx scripts/verifica-strumenti-gratuiti.ts → 0 se non ci sono errori.
import fs from "node:fs";
import path from "node:path";
import * as C from "../src/lib/seo/strumenti/calcoli";
import { REGISTRO } from "../src/lib/seo/registro";
import { CONTENUTI } from "../src/lib/seo/contenuti";

const RADICE = path.resolve(__dirname, "..");
let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => (c ? ok++ : errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d)}`}`));
const vicino = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;
function esito<T>(e: C.Esito<T>): T {
  if (!e.ok) throw new Error(`esito non riuscito: ${JSON.stringify(e.errori)}`);
  return e.risultato;
}

console.log("--- Formato numerico italiano ---");
const letture: [string, number | null][] = [
  ["1.234,56", 1234.56],
  ["1234,56", 1234.56],
  ["1 234,5", 1234.5],
  ["1.234.567", 1234567],
  ["1.234", 1234],
  ["12.5", 12.5],
  ["0,5", 0.5],
  [",5", 0.5],
  ["€ 1.000", 1000],
  ["12,5 %", 12.5],
  ["+3", 3],
  ["1,2,3", null],
  ["1.23,4", null],
  ["abc", null],
  ["", null],
  ["-5", null],
  ["12.34.5", null],
];
for (const [t, v] of letture) {
  const l = C.leggiNumero(t);
  atteso(`leggi «${t}»`, v === null ? !l.ok : l.ok && vicino(l.valore, v), l);
}
atteso("negativi solo se ammessi", C.leggiNumero("-5", { negativi: true }).ok);
atteso("arrotonda 1,005 → 1,01 (niente errore della virgola mobile)", C.arrotonda(1.005, 2) === 1.01);
atteso("arrotonda 2,675 → 2,68", C.arrotonda(2.675, 2) === 2.68);
atteso("arrotonda −2,5 → −3 (metà lontano dallo zero)", C.arrotonda(-2.5, 0) === -3);
atteso("arrotonda 15,625 → 15,63", C.arrotonda(15.625, 2) === 15.63);
const f = C.formatta(1234567.891, 2).replace(/ | /g, " ");
atteso("formato it-IT: 1.234.567,89", f === "1.234.567,89", f);
atteso("euro: 0,10 €", C.euro(0.1) === "0,10 €", C.euro(0.1));

console.log("--- E2 Ribasso ---");
{
  const r = esito(C.ribassoDaPercentuale({ importo: "200.000", percentuale: "8,5" }));
  atteso("200.000 × 8,5% = 17.000; risultante 183.000", vicino(r.importoRibasso, 17000) && vicino(r.importoRisultante, 183000), r);
  const inv = esito(C.percentualeDaImporti({ iniziale: "200.000", finale: "183.000" }));
  atteso("inverso: 8,5%", vicino(inv.percentuale, 8.5), inv);
  atteso("percentuale oltre 100 rifiutata", !C.ribassoDaPercentuale({ importo: "100", percentuale: "101" }).ok);
  atteso("importo zero rifiutato (divisione per zero nell'inverso)", !C.percentualeDaImporti({ iniziale: "0", finale: "10" }).ok);
  const aum = C.percentualeDaImporti({ iniziale: "100", finale: "110" });
  atteso("finale > iniziale: percentuale negativa con avviso", aum.ok && vicino(aum.risultato.percentuale, -10) && aum.avvisi.length === 1);
  const cento = C.ribassoDaPercentuale({ importo: "100", percentuale: "100" });
  atteso("ribasso del 100%: risultante zero, con avviso", cento.ok && cento.risultato.importoRisultante === 0 && cento.avvisi.length === 1);
}

console.log("--- E3 Punteggio lineare ---");
{
  const r = esito(C.punteggioLineare({ massimoTecnico: "70", massimoEconomico: "30", coefficienteTecnico: "0,8", coefficienteEconomico: "0,9" }));
  atteso("0,8 × 70 + 0,9 × 30 = 56 + 27 = 83", vicino(r.tecnico, 56) && vicino(r.economico, 27) && vicino(r.totale, 83), r);
  const rr = esito(C.punteggioLineare({ massimoTecnico: "70", massimoEconomico: "30", coefficienteTecnico: "0,8", ribassoOfferta: "12", ribassoMassimo: "15" }));
  atteso("coefficiente da ribassi 12/15 = 0,8 → 24 punti economici, totale 80", vicino(rr.coefficienteEconomico, 0.8) && vicino(rr.economico, 24) && vicino(rr.totale, 80), rr);
  atteso("coefficiente oltre 1 rifiutato", !C.punteggioLineare({ massimoTecnico: "70", massimoEconomico: "30", coefficienteTecnico: "1,2", coefficienteEconomico: "0,5" }).ok);
  atteso("ribasso dell'offerta oltre il più alto rifiutato", !C.punteggioLineare({ massimoTecnico: "70", massimoEconomico: "30", coefficienteTecnico: "0,5", ribassoOfferta: "16", ribassoMassimo: "15" }).ok);
  atteso("ribasso più alto zero rifiutato (divisione per zero)", !C.punteggioLineare({ massimoTecnico: "70", massimoEconomico: "30", coefficienteTecnico: "0,5", ribassoOfferta: "0", ribassoMassimo: "0" }).ok);
  const nonCento = C.punteggioLineare({ massimoTecnico: "60", massimoEconomico: "30", coefficienteTecnico: "1", coefficienteEconomico: "1" });
  atteso("massimi che non sommano 100: calcolo con avviso", nonCento.ok && nonCento.avvisi.length === 1 && vicino(nonCento.risultato.totale, 90));
  atteso("massimi entrambi zero rifiutati", !C.punteggioLineare({ massimoTecnico: "0", massimoEconomico: "0", coefficienteTecnico: "1", coefficienteEconomico: "1" }).ok);
}

console.log("--- E4 Date ---");
{
  const iso = (e: C.Esito<{ data: C.Data }>) => (e.ok ? C.isoData(e.risultato.data) : "errore");
  const sp = (data: string, giorni: string, o: Partial<{ verso: "avanti" | "indietro"; tipo: C.TipoGiorni; includiPartenza: boolean }> = {}) =>
    iso(C.spostaData({ data, giorni }, { verso: "avanti", tipo: "calendario", includiPartenza: false, ...o }));
  atteso("15/01/2027 + 35 = 2027-02-19 (venerdì)", sp("2027-01-15", "35") === "2027-02-19" && C.GIORNI_SETTIMANA[C.giornoSettimana({ anno: 2027, mese: 2, giorno: 19 })] === "venerdì");
  atteso("anno bisestile: 28/02/2028 + 1 = 29/02/2028", sp("2028-02-28", "1") === "2028-02-29");
  atteso("anno non bisestile: 28/02/2027 + 1 = 01/03/2027", sp("2027-02-28", "1") === "2027-03-01");
  atteso("1900 non bisestile, 2000 sì", !C.bisestile(1900) && C.bisestile(2000) && C.bisestile(2028) && !C.bisestile(2027));
  atteso("cambio d'anno: 31/12/2026 + 1 = 01/01/2027", sp("2026-12-31", "1") === "2027-01-01");
  atteso("cambio di mese all'indietro: 01/03/2027 − 1 = 28/02/2027", sp("2027-03-01", "1", { verso: "indietro" }) === "2027-02-28");
  atteso("giorno di partenza incluso: 01/03 + 10 = 10/03", sp("2027-03-01", "10", { includiPartenza: true }) === "2027-03-10");
  atteso("giorno di partenza escluso: 01/03 + 10 = 11/03", sp("2027-03-01", "10") === "2027-03-11");
  atteso("ora legale (29/03/2026): 28/03 + 2 = 30/03, nessuno scarto", sp("2026-03-28", "2") === "2026-03-30");
  atteso("ora solare (25/10/2026): 24/10 + 2 = 26/10", sp("2026-10-24", "2") === "2026-10-26");
  atteso("lavorativi: venerdì 31/12/2027 + 1 = lunedì 03/01/2028", sp("2027-12-31", "1", { tipo: "lavorativi" }) === "2028-01-03");
  atteso("lavorativi: lunedì 01/03/2027 + 5 = lunedì 08/03/2027", sp("2027-03-01", "5", { tipo: "lavorativi" }) === "2027-03-08");
  atteso("lavorativi con partenza inclusa: lunedì 01/03 + 5 = venerdì 05/03", sp("2027-03-01", "5", { tipo: "lavorativi", includiPartenza: true }) === "2027-03-05");
  atteso("lavorativi all'indietro: lunedì 08/03/2027 − 1 = venerdì 05/03", sp("2027-03-08", "1", { tipo: "lavorativi", verso: "indietro" }) === "2027-03-05");
  const fs1 = C.spostaData({ data: "2027-03-01", giorni: "5" }, { verso: "avanti", tipo: "calendario", includiPartenza: false });
  atteso("data risultante di sabato: avviso, data non spostata", fs1.ok && fs1.risultato.cadeNelFineSettimana && C.isoData(fs1.risultato.data) === "2027-03-06" && fs1.avvisi.length === 1);
  atteso("formato GG/MM/AAAA accettato", sp("15/01/2027", "35") === "2027-02-19");
  atteso("31/02 rifiutato", !C.leggiData("2027-02-31").ok && !C.leggiData("31/02/2027").ok);
  atteso("29/02/2027 rifiutato (non bisestile)", !C.leggiData("2027-02-29").ok);
  atteso("giorni non interi rifiutati", sp("2027-01-01", "2,5") === "errore");
  const tra = (a: string, b: string, tipo: C.TipoGiorni, entrambe = false) => {
    const e = C.giorniTraDate({ inizio: a, fine: b }, { tipo, contaEntrambe: entrambe });
    return e.ok ? e.risultato.giorni : -1;
  };
  atteso("giorni tra 01/03 e 31/03/2027: 30 (31 contando entrambe)", tra("2027-03-01", "2027-03-31", "calendario") === 30 && tra("2027-03-01", "2027-03-31", "calendario", true) === 31);
  atteso("giorni tra 01/01/2028 e 01/01/2029: 366 (bisestile)", tra("2028-01-01", "2029-01-01", "calendario") === 366);
  atteso("lavorativi tra lunedì 01/03 e lunedì 08/03/2027: 5", tra("2027-03-01", "2027-03-08", "lavorativi") === 5);
  atteso("lavorativi contando entrambe: 6", tra("2027-03-01", "2027-03-08", "lavorativi", true) === 6);
  const inv = C.giorniTraDate({ inizio: "2027-03-31", fine: "2027-03-01" }, { tipo: "calendario", contaEntrambe: false });
  atteso("date invertite: 30 giorni con avviso", inv.ok && inv.risultato.giorni === 30 && inv.risultato.invertite);
  atteso("stessa data: 0 giorni", tra("2027-03-01", "2027-03-01", "calendario") === 0);
}

console.log("--- E5 Riparametrazione ---");
{
  const r = esito(C.riparametra({ punteggi: ["56", "49", "42"], massimo: "70" }));
  atteso("56/49/42 su 70 → 70 / 61,25 / 52,5", vicino(r.righe[0].riparametrato, 70) && vicino(r.righe[1].riparametrato, 61.25) && vicino(r.righe[2].riparametrato, 52.5), r.righe);
  const z = C.riparametra({ punteggi: ["0", "0"], massimo: "70" });
  atteso("tutti zero: nessuna divisione per zero, punteggi a zero, avviso", z.ok && z.risultato.fattore === null && z.risultato.righe.every((x) => x.riparametrato === 0) && z.avvisi.length === 1);
  atteso("un solo punteggio rifiutato", !C.riparametra({ punteggi: ["10"], massimo: "70" }).ok);
  atteso("massimo zero rifiutato", !C.riparametra({ punteggi: ["10", "5"], massimo: "0" }).ok);
  atteso("punteggio non valido segnalato sulla sua riga", (() => { const e = C.riparametra({ punteggi: ["10", "x"], massimo: "70" }); return !e.ok && Boolean(e.errori.p1); })());
  const sopra = C.riparametra({ punteggi: ["80", "40"], massimo: "70" });
  atteso("punteggio sopra il massimo: calcolo con avviso", sopra.ok && sopra.avvisi.length === 1 && vicino(sopra.risultato.righe[1].riparametrato, 35));
}

console.log("--- E6 IVA ---");
{
  const a = esito(C.ivaDaImponibile({ imponibile: "1.000", aliquota: "10" }));
  atteso("1.000 al 10%: IVA 100, totale 1.100", a.imposta === 100 && a.totale === 1100, a);
  const b = esito(C.scorporoIva({ lordo: "1.100", aliquota: "10" }));
  atteso("scorporo 1.100 al 10%: imponibile 1.000, IVA 100", b.imponibile === 1000 && b.imposta === 100, b);
  const c = esito(C.ivaDaImponibile({ imponibile: "0,05", aliquota: "10" }));
  atteso("arrotondamento al centesimo: 0,05 al 10% → 0,01", c.imposta === 0.01, c);
  const d = esito(C.scorporoIva({ lordo: "100", aliquota: "22" }));
  atteso("scorporo 100 al 22: imponibile 81,97, IVA 18,03 (somma = lordo)", d.imponibile === 81.97 && d.imposta === 18.03 && vicino(d.imponibile + d.imposta, 100), d);
  const zero = esito(C.ivaDaImponibile({ imponibile: "500", aliquota: "0" }));
  atteso("aliquota zero ammessa", zero.imposta === 0 && zero.totale === 500);
  atteso("aliquota oltre 100 rifiutata", !C.ivaDaImponibile({ imponibile: "1", aliquota: "150" }).ok);
}

console.log("--- E7 Ore e minuti ---");
{
  const a = esito(C.decimaliInOreMinuti({ ore: "7,75" }));
  atteso("7,75 h = 7 h 45 min", a.ore === 7 && a.minuti === 45);
  const b = esito(C.decimaliInOreMinuti({ ore: "7,999" }));
  atteso("7,999 h = 8 h 0 min (mai 7 h 60 min)", b.ore === 8 && b.minuti === 0);
  const c = esito(C.oreMinutiInDecimali({ ore: "1", minuti: "20" }));
  atteso("1 h 20 min = 1,3333… h", vicino(c.decimali, 4 / 3));
  const d = C.oreMinutiInDecimali({ ore: "1", minuti: "90" });
  atteso("90 minuti: sommati alle ore con avviso (2,5 h)", d.ok && vicino(d.risultato.decimali, 2.5) && d.avvisi.length === 1);
  atteso("ore non intere nella conversione ore e minuti rifiutate", !C.oreMinutiInDecimali({ ore: "1,5", minuti: "0" }).ok);
  const e = esito(C.minutiInOre({ minuti: "135" }));
  atteso("135 min = 2,25 h = 2 h 15 min", vicino(e.decimali, 2.25) && e.ore === 2 && e.minuti === 15);
  atteso("formattazione: 1,3333 h → «1,33»", C.formatta(4 / 3, 2) === "1,33");
}

console.log("--- E8 Incidenza ---");
{
  const a = esito(C.incidenza({ parte: "1.250", totale: "8.000" }));
  atteso("1.250 su 8.000 = 15,625% → 15,63", vicino(a.percentuale, 15.625) && C.formatta(a.percentuale, 2) === "15,63");
  atteso("totale zero: divisione per zero rifiutata", !C.incidenza({ parte: "1", totale: "0" }).ok);
  const b = C.incidenza({ parte: "120", totale: "100" });
  atteso("parte > totale: 120% con avviso", b.ok && vicino(b.risultato.percentuale, 120) && b.avvisi.length === 1);
  const c = esito(C.parteDaPercentuale({ percentuale: "35", totale: "100.000" }));
  atteso("inverso: 35% di 100.000 = 35.000", vicino(c.parte, 35000));
}

console.log("--- Pagine degli strumenti: standard comune ---");
const STRUMENTI = REGISTRO.filter((s) => s.tipo === "strumento");
atteso("otto strumenti nel registro", STRUMENTI.length === 8, STRUMENTI.map((s) => s.id));
for (const s of STRUMENTI) {
  const c = CONTENUTI[s.id];
  const tipi = c.blocchi.map((b) => b.tipo);
  atteso(`${s.id}: interfaccia dello strumento in apertura`, tipi[0] === "strumento");
  atteso(`${s.id}: descrizione sintetica, formula o metodo, esempio, limiti, FAQ, collegamenti, CTA finale`, tipi.includes("risposta") && (tipi.includes("prosa") || tipi.includes("passi") || tipi.includes("tabella")) && tipi.includes("tabella") && c.blocchi.some((b) => b.tipo === "riquadro" && b.variante === "limiti") && tipi.includes("faq") && tipi.includes("collegamenti") && tipi.at(-1) === "cta", tipi);
  atteso(`${s.id}: figlia dell'HUB /strumenti, canonical senza parametri`, s.genitore === "strumenti" && s.canonical === s.url && !s.url.includes("?"));
  atteso(`${s.id}: la CTA non promette funzioni non attive (scopri, demo, piani, accedi)`, (c.blocchi.at(-1) as { azioni?: string[] }).azioni?.every((a) => ["scopri", "demo", "piani", "accedi"].includes(a)) ?? false);
  const rotta = path.join(RADICE, "src/app/site-omnia-ai", s.url.replace(/^\//, ""), "page.tsx");
  atteso(`${s.id}: rotta del registro`, fs.existsSync(rotta) && fs.readFileSync(rotta, "utf8").includes(`<PaginaRegistro id="${s.id}" />`));
}

console.log("--- Confini: nessun caricamento, nessuna AI, nessun invio o salvataggio ---");
const cartellaComponenti = path.join(RADICE, "src/components/omnia-ai/seo/strumenti");
const fileStrumenti = [
  ...fs.readdirSync(cartellaComponenti).map((f) => path.join(cartellaComponenti, f)),
  path.join(RADICE, "src/lib/seo/strumenti/calcoli.ts"),
  path.join(RADICE, "src/lib/seo/strumenti/copia.ts"),
];
const VIETATI: [RegExp, string][] = [
  [/type=["']file["']|FileReader|FormData|multipart/i, "caricamento di file"],
  [/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/, "chiamate di rete"],
  [/localStorage|sessionStorage|indexedDB|document\.cookie/, "salvataggio nel browser"],
  [/gtag|dataLayer|analytics|posthog|plausible/i, "invio a strumenti di analisi"],
  [/anthropic|openai|@ai-sdk|claude|gemini|\/api\//i, "chiamate a motori AI o API"],
  [/"use server"|<form\b/, "moduli inviabili o azioni del server"],
  [/history\.(push|replace)State|searchParams|location\.(search|hash)\s*=/, "valori nell'indirizzo"],
];
for (const file of fileStrumenti) {
  const testo = fs.readFileSync(file, "utf8");
  for (const [re, motivo] of VIETATI) atteso(`${path.basename(file)}: nessun ${motivo}`, !re.test(testo), (testo.match(re) ?? [""])[0]);
  const nomi = [...testo.matchAll(/\bname=\{?["']?([^"'\s}]+)/g)].map((m) => m[1]);
  atteso(`${path.basename(file)}: nessun campo con nome (solo i gruppi di pulsanti radio)`, nomi.every((n) => n === "nome"), nomi);
}
// Rotte sotto /strumenti: solo pagine, più la rotta statica dei dati CPV (solo GET, nessun POST/PUT, nessun upload).
const rotte: string[] = [];
const visita = (d: string) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) visita(p);
    else rotte.push(path.relative(RADICE, p).replace(/\\/g, "/"));
  }
};
visita(path.join(RADICE, "src/app/site-omnia-ai/strumenti"));
const handler = rotte.filter((r) => /route\.tsx?$/.test(r));
atteso("sotto /strumenti un solo gestore di rotta: i dati statici del CPV", handler.length === 1 && handler[0].endsWith("codici-cpv/dati/route.ts"), handler);
const datiCpv = fs.readFileSync(path.join(RADICE, handler[0]), "utf8");
atteso("rotta dei dati CPV: solo GET, statica, nessun POST/PUT/PATCH/DELETE", /export function GET\(/.test(datiCpv) && /force-static/.test(datiCpv) && !/export (async )?function (POST|PUT|PATCH|DELETE)/.test(datiCpv));
{
  const cpv = fs.readFileSync(path.join(RADICE, "src/components/omnia-ai/seo/cerca-cpv.tsx"), "utf8");
  atteso("ricerca CPV: i termini cercati non vanno nell'indirizzo (nessun ?q=, nessun cambio di cronologia)", !/history\.(push|replace)State|URLSearchParams|searchParams/.test(cpv));
}
atteso("nessuna azione del server tra le pagine degli strumenti", rotte.every((r) => !/"use server"/.test(fs.readFileSync(path.join(RADICE, r), "utf8"))));

console.log(`\n${ok} controlli superati · ${errori.length} errori bloccanti`);
for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
process.exit(errori.length ? 1 : 0);
