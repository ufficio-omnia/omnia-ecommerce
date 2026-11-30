// Verifica del Keyword Intelligence Engine 1.0 (FASE 04). Solo dati sintetici: nessun file reale, nessuna rete, nessun database.
import fs from "node:fs";
import path from "node:path";
import { decodifica, dividiRiga, leggiEsportazione, numero, percentuale, periodo, volume } from "../src/lib/seo/keyword-intelligence/importatore";
import { chiaveIntento, chiaveOrtografica, relazione, chiaveBase } from "../src/lib/seo/keyword-intelligence/normalizza";
import { classifica } from "../src/lib/seo/keyword-intelligence/classifica";
import { costruisciMaster } from "../src/lib/seo/keyword-intelligence/motore";
import { punteggio, priorita, PESI_PREDEFINITI } from "../src/lib/seo/keyword-intelligence/opportunita";
import { CLUSTER, PAGINE } from "../src/lib/seo/keyword-intelligence/piano-contenuti";
import type { FonteKeyword } from "../src/lib/seo/keyword-intelligence/tipi";

let ok = 0;
const errori: string[] = [];
function atteso(nome: string, cond: boolean, dettaglio?: unknown) {
  if (cond) ok++;
  else errori.push(`${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio)}`}`);
}

// ── Valori ──
atteso("numero all'italiana 0,78", numero("0,78") === 0.78);
atteso("migliaia all'italiana 1.300", numero("1.300") === 1300);
atteso("migliaia all'inglese 1,300.5", numero("1,300.5") === 1300.5);
atteso("«--» non è zero", numero(" --") === null);
atteso("cella vuota non è zero", numero("") === null);
atteso("percentuale 133%", percentuale("133%") === 133 && percentuale("-36%") === -36);
atteso("«∞» non calcolabile", percentuale("∞") === null);
atteso("volume esatto", JSON.stringify(volume("590")) === JSON.stringify({ tipo: "esatto", valore: 590 }));
atteso("volume a intervallo 1K – 10K", JSON.stringify(volume("1K – 10K")) === JSON.stringify({ tipo: "intervallo", min: 1000, max: 10000 }));
atteso("volume a intervallo 10-100", JSON.stringify(volume("10-100")) === JSON.stringify({ tipo: "intervallo", min: 10, max: 100 }));
atteso("volume mancante = null, non 0", volume("") === null && volume("--") === null);
atteso("periodo italiano", JSON.stringify(periodo("1 novembre 2025 - 31 ottobre 2026")) === JSON.stringify({ da: "2025-11", a: "2026-10" }));
atteso("periodo inglese", JSON.stringify(periodo("November 1, 2025 - October 31, 2026")) === JSON.stringify({ da: "2025-11", a: "2026-10" }));
atteso("virgolette e separatore nella cella", JSON.stringify(dividiRiga('a;"0,78";"x ""y"""', ";")) === JSON.stringify(["a", "0,78", 'x "y"']));

// ── Codifiche e formati ──
const TSV = "Keyword Stats 2026-11-30\n1 novembre 2025 - 31 ottobre 2026\nKeyword\tCurrency\tAvg. monthly searches\tModifica trimestrale\tModifica su base annua\tCompetition\tCompetition (indexed value)\tTop of page bid (low range)\tTop of page bid (high range)\tOrganic average position\tIn account?\tSearches: Nov 2025\tSearches: Dec 2025\ngare appalto\tEUR\t590\t84%\t-33%\tMedia\t40\t\"0,78\"\t\"2,53\"\t\tY\t590\t480\nesempio offerta tecnica\tEUR\t70\t133%\t-36%\tBassa\t5\t\t\t\t\t110\t70\nofferta tecnica esempio\tEUR\t70\t133%\t-36%\tBassa\t5\t\t\t\t\t110\t70\nsoftware ufficio gare\tEUR\t\t --\t --\tSconosciuta\t\t\t\t\t\t\t\n";
const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(TSV, "utf16le")]);
const utf16be = Buffer.from(Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(TSV, "utf16le").swap16()]));
const utf8bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(TSV, "utf8")]);
for (const [nome, buf] of [["UTF-16LE", utf16], ["UTF-16BE", utf16be], ["UTF-8 con BOM", utf8bom]] as const) {
  const l = leggiEsportazione(buf, "prova");
  atteso(`${nome}: 4 righe lette`, l.righe.length === 4, l.righe.length);
  atteso(`${nome}: periodo letto`, l.periodo?.da === "2025-11");
  atteso(`${nome}: offerta minima 0,78 (non CPC)`, l.righe[0].offertaMinPaginaSuperiore === 0.78);
  atteso(`${nome}: mesi letti`, l.righe[0].ricercheMensili.length === 2 && l.righe[0].ricercheMensili[0].mese === "2025-11");
  atteso(`${nome}: posizione organica NON entra nel modello`, !l.colonneNonRiconosciute.includes("Organic average position") && !("posizioneOrganica" in l.righe[0]));
  atteso(`${nome}: volume mancante = null`, l.righe[3].volume === null && l.righe[3].variazioneTrimestrale === null);
}
atteso("codifica rilevata UTF-16LE", decodifica(utf16).codifica.startsWith("UTF-16LE"));
// Intestazioni italiane e punto e virgola
const CSVIT = "Parola chiave;Valuta;Media delle ricerche mensili;Concorrenza;Concorrenza (valore indicizzato);Offerta per la parte superiore della pagina (intervallo basso);Offerta per la parte superiore della pagina (intervallo alto);Ricerche: nov 2025\nclausola sociale;EUR;1.300;Bassa;2;0,97;1,23;1.600\n";
const lit = leggiEsportazione(Buffer.from(CSVIT, "utf8"), "it");
atteso("intestazioni italiane e punto e virgola", lit.righe.length === 1 && lit.righe[0].volume?.tipo === "esatto" && (lit.righe[0].volume as { valore: number }).valore === 1300 && lit.righe[0].offertaMaxPaginaSuperiore === 1.23);
atteso("mese italiano", lit.righe[0].ricercheMensili[0]?.mese === "2025-11" && lit.righe[0].ricercheMensili[0]?.valore === 1600);
atteso("periodo assente segnalato come anomalia", lit.anomalie.some((a) => a.includes("periodo")));
// Virgola come separatore
const CSVEN = "Keyword,Currency,Avg. monthly searches\n\"gara, pulizie\",EUR,\"1,300\"\n";
const len = leggiEsportazione(Buffer.from(CSVEN, "utf8"), "en");
atteso("virgola come separatore e virgolette", len.righe[0].keywordOriginale === "gara, pulizie" && (len.righe[0].volume as { valore: number }).valore === 1300);

// ── Normalizzazione e deduplicazione (D4) ──
atteso("ortografica: apostrofi e accenti", chiaveOrtografica("Gare d'Appalto più") === "gare d appalto piu");
atteso("duplicato identico", relazione("ufficio gare", "ufficio gare") === "duplicato_identico");
atteso("variante ortografica (d' / di)", relazione("gare d appalto", "gare di appalto") === "variante_ortografica");
atteso("singolare/plurale", relazione("gara appalto pulizie", "gare appalti pulizia") === "singolare_plurale");
atteso("sinonimo AI / intelligenza artificiale", relazione("intelligenza artificiale gare appalto", "ai gare appalto") === "sinonimo");
atteso("sinonimo codice dei contratti", chiaveIntento("codice dei contratti pubblici") === chiaveIntento("codice appalti"));
atteso("intento equivalente (ordine)", relazione("esempio offerta tecnica", "offerta tecnica esempio") === "intento_equivalente");
atteso("simili ma intenzione diversa: gruppi distinti", chiaveIntento("offerta tecnica") !== chiaveIntento("esempio offerta tecnica") && chiaveBase("offerta tecnica") === chiaveBase("esempio offerta tecnica"));
atteso("tecnica/tecniche", chiaveIntento("offerte tecniche") === chiaveIntento("offerta tecnica"));
atteso("servizio/servizi", chiaveIntento("servizio pulizia") === chiaveIntento("servizi pulizie"));

// ── Motore: volumi mai sommati, idempotenza, lista strategica ──
const fonte: FonteKeyword = { id: "prova", nomeFile: "x", fileArchivio: "x", provenienza: "x", gruppoRicerca: "x", associazioneGruppo: "x", acquisitaIl: "2026-11-30", periodo: { da: "2025-11", a: "2026-10" }, periodoTesto: null, localita: "Italia", lingua: "it", rete: "Google", righeDati: 4, checksumSha256: "0", codifica: "x", separatore: "x", anomalie: [] };
const ingresso = { fonti: [fonte], righe: leggiEsportazione(utf16, "prova").righe, listaStrategica: [{ keyword: "checklist offerta tecnica" }, { keyword: "esempio offerta tecnica" }], statoFunzionalita: () => "verificata" as const };
const a = costruisciMaster(ingresso);
const b = costruisciMaster(ingresso);
atteso("motore deterministico (idempotente)", JSON.stringify(a) === JSON.stringify(b));
const es = a.master.find((m) => m.keyword === "esempio offerta tecnica");
atteso("varianti nello stesso gruppo, volume NON sommato", es?.varianti.length === 1 && JSON.stringify(es?.volumeMedioMensile) === JSON.stringify({ tipo: "esatto", valore: 70 }));
const tracciate = a.master.flatMap((m) => [...m.righeRappresentativa, ...m.varianti.flatMap((v) => v.righe)]);
atteso("ogni riga originale tracciata una sola volta (fonte:riga)", tracciate.length === 4 && new Set(tracciate).size === 4);
atteso("la variante conserva il proprio volume", es?.varianti[0]?.volume?.tipo === "esatto" && es?.varianti[0]?.righe.length === 1);
atteso("«nuovo codice» resta distinto da «codice» (nessun accorpamento eccessivo)", chiaveIntento("nuovo codice degli appalti") !== chiaveIntento("codice degli appalti"));
atteso("CPC effettivo mai ricavato dalle offerte", a.master.every((m) => m.cpcEffettivo === null));
const sw = a.master.find((m) => m.keyword === "software ufficio gare");
atteso("volume mancante: stato «volume_non_disponibile», non zero", sw?.statoValidazione === "volume_non_disponibile" && sw?.volumeMedioMensile === null);
atteso("volume mancante: al massimo P3", sw?.priorita === "P3" || sw?.priorita === "P4");
const ck = a.master.find((m) => m.keyword === "checklist offerta tecnica");
atteso("lista strategica: keyword non misurata, senza volumi inventati", ck?.statoValidazione === "non_misurata" && ck?.volumeMedioMensile === null && ck?.dallaListaStrategica === true);
atteso("lista strategica: keyword già misurata marcata", es?.dallaListaStrategica === true);
atteso("statistiche: duplicati e gruppi", a.statistiche.righeTotali === 4 && a.statistiche.gruppi === 3);

// ── Classificazione: casi di riferimento ──
const casi: [string, string][] = [
  ["offerta tecnica gara pulizie", "pulizie"],
  ["esempio offerta tecnica", "offerta-tecnica"],
  ["riparametrazione offerta tecnica", "criteri-punteggi"],
  ["calcolo monte ore pulizie", "strumenti"],
  ["cam pulizie", "cam-sostenibilita"],
  ["cam edilizia", "lavori-edilizia"],
  ["clausola sociale cambio appalto", "clausola-sociale-manodopera"],
  ["software gare d appalto", "software-ai-gare"],
  ["intelligenza artificiale google", "ai-generica"],
  ["chat bot", "fuori-tema"],
  ["addetto ufficio gare stipendio", "lavoro-carriera"],
  ["capitolato speciale d appalto fotovoltaico", "lavori-edilizia"],
  ["stazione appaltante", "glossario"],
  ["codice dei contratti pubblici", "normativa-codice"],
  ["gara servizi di portierato", "portierato-vigilanza"],
];
for (const [k, c] of casi) atteso(`classifica «${k}» → ${c}`, classifica(k).cluster === c, classifica(k).cluster);
atteso("settore riconosciuto anche fuori dal cluster di settore", classifica("calcolo monte ore pulizie").settore === "pulizie-sanificazione");
atteso("ogni classificazione ha una motivazione", casi.every(([k]) => classifica(k).motivazione.length > 0));

// ── Punteggio: trasparente, senza domanda inventata ──
const base = { classificazione: classifica("offerta tecnica gara pulizie"), cluster: CLUSTER.find((c) => c.id === "pulizie"), statoPagina: "in_revisione" as const, statoFunzionalita: () => "verificata" as const, rischioCannibalizzazione: false };
const conVol = punteggio({ ...base, volume: { tipo: "esatto", valore: 1000 } });
const senza = punteggio({ ...base, volume: null });
atteso("pesi predefiniti sommano 100", Object.values(PESI_PREDEFINITI).reduce((s, x) => s + x, 0) === 100);
atteso("componenti esposte", Object.keys(conVol.componenti).length === 11 && "domanda" in conVol.componenti);
atteso("domanda mancante esclusa dalla media (non azzerata)", !("domanda" in senza.componenti) && senza.domandaMisurata === false);
atteso("priorità: senza domanda mai P1/P2", priorita(95, "alta", false) === "P3");
const escluso = punteggio({ ...base, classificazione: classifica("intelligenza artificiale"), cluster: CLUSTER.find((c) => c.id === "ai-generica"), volume: { tipo: "esatto", valore: 301000 } });
atteso("cluster escluso: tetto 30 anche con volume enorme", escluso.punteggio <= 30, escluso.punteggio);
atteso("nessun fattore di difficoltà SEO inventato", !Object.keys(PESI_PREDEFINITI).some((k) => /difficolt|backlink|autorev/i.test(k)));

// ── Content map ──
atteso("ogni cluster con pilastro punta a una pagina del piano", CLUSTER.filter((c) => c.pilastro).every((c) => PAGINE.some((p) => p.url === c.pilastro) || c.pilastro === "/strumenti"), CLUSTER.filter((c) => c.pilastro && !PAGINE.some((p) => p.url === c.pilastro)).map((c) => c.pilastro));
atteso("URL del piano unici", new Set(PAGINE.map((p) => p.url)).size === PAGINE.length);
atteso("pagine bloccate con dipendenze dichiarate", PAGINE.filter((p) => p.stato === "bloccata").every((p) => p.dipendenze.length > 0));
atteso("nessuna fonte di gara nominata nel piano (regola del sito pubblico)", !/\b(sintel|ted|pvl|sardegnacat|tuttogare|sater|empulia|siaps|start)\b/i.test(JSON.stringify(PAGINE.map((p) => [p.contenutoOriginale, p.condizioni, p.keywordSecondarie]))));

// ── Confini: il motore non entra mai nel bundle client né nelle pagine ──
const radice = path.join(__dirname, "..");
const elenca = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? elenca(path.join(d, e.name)) : [path.join(d, e.name)]));
const importatori = [...elenca(path.join(radice, "src/app")), ...elenca(path.join(radice, "src/components"))].filter((f) => /\.(tsx?|jsx?)$/.test(f) && fs.readFileSync(f, "utf8").includes("keyword-intelligence"));
atteso("nessuna pagina o componente importa il motore (niente bundle client)", importatori.length === 0, importatori);
atteso("nessun file di esportazione nel repository pubblico", !elenca(path.join(radice, "public")).some((f) => /keyword stats|\.csv$/i.test(f)));

console.log(`${ok} controlli superati · ${errori.length} errori bloccanti`);
for (const e of errori) console.log(`  ✗ ERRORE: ${e}`);
if (errori.length) process.exit(1);
