// Autotest del tema natalizio della dashboard di OMNIA AI (richiesta del titolare, 22/12/2026: neve, luci e la scritta «BUONE FESTE»,
// che si tolgono da sole il 3 gennaio 2027). Controlla, senza browser né rete:
//   - le date (src/lib/omnia-ai-festivita.ts): acceso fino al 2 gennaio 2027 alle 23:59:59 ora italiana, spento dalla mezzanotte del 3 e
//     per sempre dopo (anche il Natale successivo), qualunque sia il fuso del server; il timer del browser non supera il limite di setTimeout;
//   - neve e luci: sempre uguali (stesso disegno sul server e nel browser, niente differenze all'idratazione);
//   - la struttura: decide il server a ogni pagina, il browser toglie tutto a pagina aperta, nessun interruttore né parametro per riaccenderlo;
//   - lo stile: solo variabili del tema (chiaro e scuro), nessun clic intercettato, fermo con «riduci movimento», niente in stampa, la scritta
//     leggibile nei due temi.
// Tutte le prove usano date FISSE: il controllo resta valido anche dopo la fine delle feste (gira nel livello 1, quindi in prebuild).
import fs from "fs";
import path from "path";
import {
  ATTESA_MASSIMA_TIMER_MS,
  COLORI_LUCI,
  FINE_TEMA_NATALIZIO,
  INIZIO_TEMA_NATALIZIO,
  NUMERO_FIOCCHI,
  NUMERO_LUCI,
  SCRITTA_AUGURI,
  attesaFinoAllaFine,
  fiocchiDiNeve,
  luciGhirlanda,
  temaNatalizioAttivo,
} from "../src/lib/omnia-ai-festivita";
import { FINE_SEZIONE_CSS, INIZIO_SEZIONE_CSS, cssSenzaTemaNatalizio } from "./perimetro-tema-natalizio";

const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
const leggi = (relativo: string) => fs.readFileSync(path.join(__dirname, "..", relativo), "utf-8").replace(/\r\n/g, "\n");
const senzaCommentiJs = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const senzaCommentiCss = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const d = (iso: string) => new Date(iso);

// ═════ 1. le date ═════
console.log("--- Le date ---");
atteso("la fine è la mezzanotte italiana del 3 gennaio 2027 (in UTC: 2 gennaio, ore 23)", FINE_TEMA_NATALIZIO.toISOString() === "2027-01-02T23:00:00.000Z", FINE_TEMA_NATALIZIO.toISOString());
atteso("l'inizio è il 1° dicembre 2026, mezzanotte italiana", INIZIO_TEMA_NATALIZIO.toISOString() === "2026-11-30T23:00:00.000Z", INIZIO_TEMA_NATALIZIO.toISOString());
const casi: [string, string, boolean][] = [
  ["oggi, 22 dicembre 2026", "2026-12-22T10:00:00Z", true],
  ["la vigilia e Natale", "2026-12-24T20:00:00+01:00", true],
  ["Capodanno, a mezzanotte", "2027-01-01T00:00:00+01:00", true],
  ["2 gennaio 2027 alle 23:59:59 ora italiana: c'è ancora", "2027-01-02T23:59:59.999+01:00", true],
  ["3 gennaio 2027 alla mezzanotte italiana: tolto", "2027-01-03T00:00:00+01:00", false],
  ["3 gennaio 2027 a mezzogiorno", "2027-01-03T12:00:00+01:00", false],
  ["febbraio 2027", "2027-02-15T09:00:00+01:00", false],
  ["il Natale successivo (non torna da solo)", "2027-12-24T12:00:00+01:00", false],
  ["30 novembre 2026, 23:59:59 ora italiana: non ancora", "2026-11-30T23:59:59+01:00", false],
  ["1° dicembre 2026, mezzanotte italiana: acceso", "2026-12-01T00:00:00+01:00", true],
];
for (const [nome, iso, aspettato] of casi) {
  atteso(`${nome} → ${aspettato ? "acceso" : "spento"}`, temaNatalizioAttivo(d(iso)) === aspettato, iso);
}
atteso("la stessa ora scritta con fusi diversi dà lo stesso risultato (il server di Vercel è in UTC)", temaNatalizioAttivo(d("2027-01-02T22:59:59Z")) && !temaNatalizioAttivo(d("2027-01-02T23:00:00Z")) && !temaNatalizioAttivo(d("2027-01-02T18:00:00-05:00")));
atteso("una data non valida non accende il tema", temaNatalizioAttivo(new Date("non è una data")) === false);
atteso("senza argomenti usa l'orologio di adesso (il valore che dà oggi non si controlla: cambia col tempo)", /adesso: Date = new Date\(\)/.test(leggi("src/lib/omnia-ai-festivita.ts")));

console.log("--- Il timer del browser ---");
atteso("un'ora prima della fine: aspetta esattamente un'ora", attesaFinoAllaFine(d("2027-01-02T22:00:00Z")) === 3_600_000, String(attesaFinoAllaFine(d("2027-01-02T22:00:00Z"))));
atteso("alla fine e dopo: niente da aspettare (null)", attesaFinoAllaFine(FINE_TEMA_NATALIZIO) === null && attesaFinoAllaFine(d("2027-03-01T00:00:00Z")) === null);
atteso("a più di 24,8 giorni dalla fine non supera il limite di setTimeout (altrimenti scatterebbe subito)", attesaFinoAllaFine(d("2026-12-01T00:00:00+01:00")) === ATTESA_MASSIMA_TIMER_MS && ATTESA_MASSIMA_TIMER_MS === 2 ** 31 - 1);
atteso("una data non valida: niente timer", attesaFinoAllaFine(new Date(Number.NaN)) === null);
atteso("attesa e accensione dicono la stessa cosa in tutti i casi provati (finito ⇔ niente attesa)", casi.filter(([, iso]) => d(iso) >= INIZIO_TEMA_NATALIZIO).every(([, iso]) => (attesaFinoAllaFine(d(iso)) === null) === !temaNatalizioAttivo(d(iso))));

// ═════ 2. neve e luci ═════
console.log("--- Neve e luci ---");
{
  const a = fiocchiDiNeve();
  const b = fiocchiDiNeve();
  atteso("i fiocchi sono sempre gli stessi (server e browser disegnano la stessa cosa)", JSON.stringify(a) === JSON.stringify(b));
  atteso(`${NUMERO_FIOCCHI} fiocchi, pochi e leggeri`, a.length === NUMERO_FIOCCHI && NUMERO_FIOCCHI <= 50);
  atteso("ogni fiocco ha valori sensati (posizione 0–100%, misura, durata 11–24 s, ritardo negativo entro la durata, opacità ≤ 0,8)", a.every((f) => f.sinistra >= 0 && f.sinistra <= 100 && f.misura > 0 && f.misura <= 16 && f.durata >= 11 && f.durata <= 24 && f.ritardo <= 0 && f.ritardo > -f.durata && f.opacita > 0 && f.opacita <= 0.8 && f.oscillazione > 0));
  atteso("coprono tutta la larghezza (c'è neve sia a sinistra sia a destra)", a.some((f) => f.sinistra < 10) && a.some((f) => f.sinistra > 90));
  atteso("ci sono sia puntini sia fiocchi disegnati", a.some((f) => f.stella) && a.some((f) => !f.stella));
  const luci = luciGhirlanda();
  atteso(`${NUMERO_LUCI} lampadine, a giro di colori (rosso, oro, verde, viola) e accensione sfalsata`, luci.length === NUMERO_LUCI && COLORI_LUCI.every((c) => luci.filter((l) => l.colore === c).length === NUMERO_LUCI / COLORI_LUCI.length) && new Set(luci.map((l) => l.ritardo)).size > 5 && luci.every((l) => l.ritardo >= 0 && l.ritardo < 3));
}

// ═════ 3. la struttura ═════
console.log("--- La struttura ---");
{
  const lib = senzaCommentiJs(leggi("src/lib/omnia-ai-festivita.ts"));
  const shell = senzaCommentiJs(leggi("src/components/omnia-ai/dashboard-shell.tsx"));
  const topbar = senzaCommentiJs(leggi("src/components/omnia-ai/topbar.tsx"));
  const comp = senzaCommentiJs(leggi("src/components/omnia-ai/tema-natalizio.tsx"));
  atteso("nessun interruttore né eccezione: le regole non leggono variabili d'ambiente, cookie, parametri o il database", !/process\.env|cookies\(|searchParams|headers\(|supabase|localStorage/.test(lib));
  atteso("la scritta è «BUONE FESTE»", SCRITTA_AUGURI === "BUONE FESTE");
  atteso("decide il server a ogni pagina: la dashboard (componente server) chiede l'orologio e disegna le decorazioni solo se il tema è acceso", !/"use client"/.test(shell) && /const natale = temaNatalizioAttivo\(\);/.test(shell) && /\{natale && <DecorazioniNatalizie \/>\}/.test(shell));
  atteso("le decorazioni stanno in cima alla colonna del contenuto, prima degli avvisi", /<div className="omnia-content">\s*\{natale && <DecorazioniNatalizie \/>\}\s*\{avvisi\}/.test(shell));
  atteso("la barra in alto riceve la decisione e mostra «BUONE FESTE» sopra il saluto (anche per l'Ufficio Gare: stessa barra)", /natale=\{natale\}/.test(shell) && /natale = false/.test(topbar) && /\{natale && <AuguriNatalizi \/>\}\s*Ciao, \{nomeSaluto\}/.test(topbar) && !/ufficioGare &&[^\n]*AuguriNatalizi/.test(topbar));
  atteso("nel browser, a pagina aperta, si tolgono da sole alla fine (timer sull'attesa fino alla fine, ricontrollo al ritorno sulla scheda, pulizia all'uscita)", /"use client"/.test(comp) && /attesaFinoAllaFine\(\)/.test(comp) && /setTimeout\(controlla, attesa\)/.test(comp) && /visibilitychange/.test(comp) && /clearTimeout\(timer\)/.test(comp) && /removeEventListener\("visibilitychange"/.test(comp));
  atteso("entrambi i pezzi (decorazioni e scritta) usano lo spegnimento a pagina aperta", (comp.match(/const attivo = useAncoraLeFeste\(\);\s*if \(!attivo\) return null;/g) ?? []).length === 2);
  atteso("niente casualità né ora nel disegno (stesso risultato sul server e nel browser)", !/Math\.random|Date\.now|new Date\(/.test(comp));
  atteso("le parti che si muovono sono nascoste ai lettori di schermo (aria-hidden), la scritta no", /className="omnia-natale-ghirlanda" aria-hidden="true"/.test(comp) && /className="omnia-natale-neve" aria-hidden="true"/.test(comp) && /<span className="omnia-natale-auguri">/.test(comp) && /\{SCRITTA_AUGURI\}/.test(comp));
  atteso("nel componente nessun colore scritto a mano (solo currentColor e classi del CSS)", !/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d|\b(white|black|red|green|gold)\b\s*["']/.test(comp));
}

// ═════ 4. lo stile ═════
console.log("--- Lo stile ---");
{
  const cssGrezzo = leggi("src/app/site-omnia-ai/omnia-ai.css");
  const css = senzaCommentiCss(cssGrezzo);
  const blocco = (intestazione: string) => {
    const i = cssGrezzo.indexOf(intestazione);
    return i < 0 ? "" : cssGrezzo.slice(i, cssGrezzo.indexOf("\n}", i));
  };
  const variabili = (b: string) => Object.fromEntries([...senzaCommentiCss(b).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const scure = variabili(blocco(":root {"));
  const chiare = variabili(blocco(':root[data-tema="chiaro"] {'));
  const nomi = ["natale-rosso", "natale-verde", "natale-oro", "natale-rosso-rgb", "natale-verde-rgb", "natale-oro-rgb", "natale-neve-rgb", "natale-filo-rgb"];
  atteso("i colori di festa sono variabili definite nei due temi (scuro e chiaro)", nomi.every((n) => n in scure && n in chiare), nomi.filter((n) => !(n in scure && n in chiare)).join(", "));
  atteso("le terne dei colori di festa coincidono con i colori, nei due temi", [scure, chiare].every((v) => ["rosso", "verde", "oro"].every((c) => { const h = v[`natale-${c}`].replace("#", ""); return v[`natale-${c}-rgb`] === [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", "); })));
  atteso("nel tema chiaro la neve non è bianca (sul fondo chiaro non si vedrebbe)", chiare["natale-neve-rgb"] !== "255, 255, 255" && scure["natale-neve-rgb"] === "255, 255, 255");
  const regola = (sel: string) => { const m = css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`)); return m ? m[2] : ""; };
  atteso("neve e ghirlanda non intercettano i clic (pointer-events: none)", /pointer-events: none/.test(regola(".omnia-natale-neve")) && /pointer-events: none/.test(regola(".omnia-natale-ghirlanda")));
  const z = Number((regola(".omnia-natale-neve").match(/z-index: (\d+)/) ?? [])[1]);
  atteso("la neve resta sotto il menu del profilo (30), il banner dei cookie (50) e l'anteprima grande (1000)", z > 0 && z < 30, String(z));
  atteso("con «riduci movimento» la neve sparisce e le luci smettono di lampeggiare", /@media \(prefers-reduced-motion: reduce\) \{\s*\.omnia-natale-neve \{\s*display: none;\s*\}\s*\.omnia-natale-luce,\s*\.omnia-natale-scintilla \{\s*animation: none;/.test(css));
  atteso("in stampa niente decorazioni", /@media print \{\s*\.omnia-natale-neve,\s*\.omnia-natale-ghirlanda,\s*\.omnia-natale-auguri \{\s*display: none;/.test(css));
  atteso("il CSS del tema sta tutto tra i due segnaposto e nelle variabili --natale-*: tolto quello non resta nulla di natalizio (serve all'ammissione nei controlli di perimetro, scripts/perimetro-tema-natalizio.ts)", cssGrezzo.includes(INIZIO_SEZIONE_CSS) && cssGrezzo.includes(FINE_SEZIONE_CSS) && !/natale|natalizi/i.test(cssSenzaTemaNatalizio(cssGrezzo)));
  {
    // dentro la sezione natalizia solo regole del tema (.omnia-natale-*), animazioni e media query: niente che tocchi il resto del sito
    const sezione = senzaCommentiCss(cssGrezzo.slice(cssGrezzo.indexOf(INIZIO_SEZIONE_CSS), cssGrezzo.indexOf(FINE_SEZIONE_CSS)));
    const selettori = [...sezione.matchAll(/(^|\})\s*([^{}@]+?)\s*\{/g)].map((m) => m[2].trim()).filter((x) => !/^(from|to|\d+%(,\s*\d+%)*)$/.test(x));
    const estranei = selettori.flatMap((x) => x.split(",").map((y) => y.trim())).filter((y) => !/^\.omnia-natale-[a-z-]+(\.[a-z-]+)*(::?(before|after))?(\s+\.[a-z-]+(\.[a-z-]+)*)?$/.test(y));
    atteso("la sezione natalizia del CSS contiene solo regole .omnia-natale-* (oltre ad animazioni e media query)", selettori.length > 10 && estranei.length === 0, estranei.join(" | "));
  }
  atteso("le regole del tema natalizio non usano rosso e ambra (riservati a errori e avvisi)", !/var\(--(rosso|ambra)(-rgb)?\)/.test((css.match(/\.omnia-natale[\s\S]*?\}/g) ?? []).join("\n")));

  // contrasto della scritta: --natale-rosso sul fondo e sulla propria pillola (tinta 9%), nei due temi
  const rgb = (h: string) => { const x = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
  const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrasto = (a: number[], b: number[]) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
  const misto = (sopra: number[], alfa: number, sotto: number[]) => sopra.map((v, i) => v * alfa + sotto[i] * (1 - alfa));
  for (const [tema, v] of [["scuro", scure], ["chiaro", chiare]] as const) {
    const fondo = rgb(v["nero"]);
    const testo = rgb(v["natale-rosso"]);
    const pillola = misto(testo, 0.09, fondo);
    const c = Math.min(contrasto(testo, fondo), contrasto(testo, pillola));
    atteso(`tema ${tema}: «BUONE FESTE» si legge (≥ 4,5:1 sul fondo e sulla pillola)`, c >= 4.5, `${c.toFixed(2)}:1`);
  }
}

// ═════ 5. nella batteria ═════
atteso("questi controlli sono nella batteria prima della build", /verifica-tema-natalizio-omnia-ai\.ts/.test(leggi("package.json")));

console.log("");
if (fallimenti.length) {
  console.log(`${fallimenti.length} controlli FALLITI.`);
  process.exit(1);
}
console.log("Tutti i controlli sono andati a buon fine.");
