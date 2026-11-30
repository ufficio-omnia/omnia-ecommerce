// Verifica dello strumento «Ricerca codici CPV» (FASE 05): integrità del dataset ufficiale, motore di ricerca, confini del bundle.
// Solo dati locali: nessuna rete, nessun database.
import fs from "node:fs";
import path from "node:path";
import dati from "../src/lib/seo/strumenti/cpv-2008-it.json";
import { cerca, correlate, creaIndice, ESEMPI_SETTORI, livello, normalizzaTesto, percorso, type DatiCpv } from "../src/lib/seo/strumenti/cpv";

let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => {
  if (c) ok++;
  else errori.push(`${n}${d === undefined ? "" : ` → ${JSON.stringify(d)}`}`);
};

const d = dati as unknown as DatiCpv;
const indice = creaIndice(d);
const t0 = performance.now();
creaIndice(d);
const msIndice = performance.now() - t0;

// ── Dataset ──
atteso("9.454 voci (totale dichiarato dalla fonte)", d.voci.length === 9454, d.voci.length);
atteso("codici unici di 8 cifre", new Set(d.voci.map((v) => v[0])).size === 9454 && d.voci.every((v) => /^\d{8}$/.test(v[0])));
atteso("descrizioni non vuote", d.voci.every((v) => v[1].trim().length > 0));
atteso("ogni voce madre esiste", d.voci.every((v) => !v[2] || indice.perCodice.has(v[2])));
atteso("45 divisioni", indice.divisioni.length === 45, indice.divisioni.length);
atteso("versione e fonte normativa dichiarate (Allegato I del Reg. 213/2008, EUR-Lex)", /213\/2008/.test(d.versione) && /eur-lex\.europa\.eu/.test(d.fonte) && d.sha256Origine.length === 64);
// FASE 07: gerarchia ricostruita dai codici dell'Allegato I (nessun dato del dataset EU Vocabularies). La madre è il codice esistente
// più vicino ottenuto azzerando da destra una cifra significativa alla volta (struttura descritta nel Regolamento).
{
  const esistenti = new Set(d.voci.map((v) => v[0]));
  const madreAttesa = (c: string) => {
    let s = c.replace(/0+$/, "");
    while (s.length > 2) {
      s = s.slice(0, -1);
      const k = s.padEnd(8, "0");
      if (k !== c && esistenti.has(k)) return k;
    }
    return null;
  };
  atteso("gerarchia ricostruita dai codici ufficiali (regola dell'Allegato I) per tutte le voci", d.voci.every((v) => v[2] === madreAttesa(v[0])));
  atteso("fonte della gerarchia: solo EUR-Lex, nessun dato EU Vocabularies", /Allegato I/.test(d.fonteGerarchia) && !/Vocabularies|skos/i.test(d.fonteGerarchia));
  atteso("esempio di precisione a 8 cifre: 03212211 ha madre 03212210", indice.perCodice.get("03212211")?.madre === "03212210");
}
atteso("condizioni di riutilizzo documentate", /2011\/833\/UE/.test(d.riutilizzo));
atteso("ogni voce ha la cifra di controllo ufficiale (una cifra)", d.voci.every((v) => /^\d$/.test(v[3])));
atteso("codici completi ufficiali noti", ["90910000-9", "90911200-8", "98341120-2", "79710000-4", "03000000-1"].every((c) => indice.perCodice.get(c.slice(0, 8))?.codiceCompleto === c));
atteso("48 voci con nota dell'Allegato I, note da 1 a 6", d.voci.filter((v) => v[4]).length === 48 && Object.keys(d.note).length === 6);
atteso("nota collegata alla voce (60112000)", /2004\/18/.test(indice.perCodice.get("60112000")?.nota ?? ""));
const rc = cerca(indice, "90910000-9");
atteso("codice completo con cifra corretta: riconosciuto", rc.cifraControllo?.corretta === true && rc.risultati[0]?.voce.codice === "90910000");
const rw = cerca(indice, "90910000-3");
atteso("codice completo con cifra errata: segnalato, mai corretto in silenzio", rw.cifraControllo?.corretta === false && rw.cifraControllo.ufficiale === "9");
atteso("codice a 8 cifre: nessun controllo della cifra", cerca(indice, "90910000").cifraControllo === undefined);
atteso("descrizione ufficiale nota (90910000)", indice.perCodice.get("90910000")?.descrizione === "Servizi di pulizia");
atteso("descrizione ufficiale nota (98341120)", indice.perCodice.get("98341120")?.descrizione === "Servizi di portineria");
atteso("ogni voce madre è un antenato coerente del codice", d.voci.every((v) => !v[2] || livello(v[2]) !== "sottocategoria" || v[0].slice(0, 5) === v[2].slice(0, 5)));

// ── Livelli ──
atteso("livelli: divisione, gruppo, classe, categoria, sottocategoria", livello("90000000") === "divisione" && livello("90900000") === "gruppo" && livello("90910000") === "classe" && livello("90911000") === "categoria" && livello("90911200") === "sottocategoria");

// ── Ricerca ──
const r1 = cerca(indice, "90910000");
atteso("codice esatto per primo", r1.perCodice && r1.risultati[0]?.voce.codice === "90910000");
const r2 = cerca(indice, "9091");
atteso("codice parziale (prefisso)", r2.risultati.length > 0 && r2.risultati.every((r) => r.voce.codice.startsWith("9091")));
const r3 = cerca(indice, "90910000-9");
atteso("codice completo con trattino", r3.risultati[0]?.voce.codice === "90910000");
const r4 = cerca(indice, "pulizia edifici");
atteso("parole della descrizione, ordine libero", r4.risultati.some((r) => r.voce.codice === "90911200"));
const r5 = cerca(indice, "PORTINERIA");
atteso("maiuscole indifferenti", r5.risultati[0]?.voce.codice === "98341120");
atteso("accenti indifferenti", normalizzaTesto("Attività") === "attivita");
const r6 = cerca(indice, "xyzqw");
atteso("nessun risultato inventato", r6.totale === 0 && r6.risultati.length === 0);
atteso("query vuota: nessun risultato", cerca(indice, "  ").totale === 0);
const rMolti = cerca(indice, "servizi");
atteso("risultati limitati a 50, totale dichiarato", rMolti.risultati.length === 50 && rMolti.totale > 50);
const t1 = performance.now();
for (let i = 0; i < 20; i++) cerca(indice, "manutenzione impianti edifici");
const msRicerca = (performance.now() - t1) / 20;
atteso("ricerca rapida (< 50 ms in media)", msRicerca < 50, Math.round(msRicerca));

// ── Gerarchia ──
atteso("percorso dalla divisione", percorso(indice, "90911200").map((v) => v.codice).join(">") === "90000000>90900000>90910000>90911000>90911200");
atteso("voci correlate dello stesso ramo", correlate(indice, "90911200").every((v) => v.madre === "90911000"));
atteso("voci più specifiche", (indice.figli.get("90910000") ?? []).length > 0);

// ── Esempi per settore: solo codici esistenti ──
for (const e of ESEMPI_SETTORI) for (const c of e.codici) atteso(`esempio ${e.settore}: ${c} esiste`, indice.perCodice.has(c), c);

// ── Confini: il dataset non entra nel bundle del client, la rotta dei dati è statica e non indicizzata ──
const radice = path.join(__dirname, "..");
const componente = fs.readFileSync(path.join(radice, "src/components/omnia-ai/seo/cerca-cpv.tsx"), "utf8");
atteso("il componente client NON importa il dataset (lo scarica dalla rotta statica)", !/cpv-2008-it\.json/.test(componente));
const rotta = fs.readFileSync(path.join(radice, "src/app/site-omnia-ai/strumenti/codici-cpv/dati/route.ts"), "utf8");
atteso("rotta dei dati statica, 404 se la scheda non è visibile, noindex", /force-static/.test(rotta) && /visibile\(/.test(rotta) && /status: 404/.test(rotta) && /X-Robots-Tag/.test(rotta));
atteso("nessuna chiamata a database o AI nel motore", !/supabase|anthropic|openai|fetch\(/i.test(fs.readFileSync(path.join(radice, "src/lib/seo/strumenti/cpv.ts"), "utf8")));
const kb = fs.statSync(path.join(radice, "src/lib/seo/strumenti/cpv-2008-it.json")).size / 1024;

console.log(`dataset ${Math.round(kb)} KB · indice ${Math.round(msIndice)} ms · ricerca media ${msRicerca.toFixed(1)} ms`);
console.log(`${ok} controlli superati · ${errori.length} errori bloccanti`);
for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
if (errori.length) process.exit(1);
