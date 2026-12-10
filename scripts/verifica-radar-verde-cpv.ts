// Autotest del NUOVO SETTORE «verde» (manutenzione del verde) e della correzione dei CPV «near-miss» di Tender Intelligence (09/12/2026).
// Gratuito, nessun database né rete: gira nel livello 1. Gli oggetti sono quelli dei bandi pubblici (ANAC, novembre 2026) o testi
// sintetici dichiarati: nessun dato di clienti.
//
// Che cosa si prova:
//   A. il catalogo: sette settori (il verde per ultimo), le sue tre sottocategorie con la predefinita per prima, nessun alias né ritiro;
//   B. i CPV: gli 11 del verde e il 79700000 della vigilanza sono nel file approvato, con la cifra di controllo giusta, senza doppioni;
//      l'elenco di ricerca della PVL non li ripete (R5 a della nota 49C);
//   C. il verde si riconosce: dal CPV (con le tre sottocategorie), dalle parole (senza CPV) e dentro un'altra gara (cimiteri);
//   D. il verde NON si riconosce dove non c'entra: igiene urbana, parchi giochi, officine, lavori (CPV 45), forniture, CPV generici
//      senza un oggetto del verde, consulenze;
//   E. i near-miss: ausiliariato su CPV 60000000, pulizia su CPV 906…, sorveglianza su CPV 79700000 — e i loro contrari (trasporto,
//      spazzamento, investigazione) che restano fuori;
//   F. la pagina pubblica «Ricerca gare» NON nomina ancora il verde (decisione di marketing da prendere);
//   G. la versione delle regole è cambiata e la migrazione 0153 allarga i vincoli.
// Controlli CAMBIATI con la fase B5 (10/12/2026, i quattro settori della manutenzione in coda, prova in verifica-radar-manutenzione.ts): il
//   verde è il settimo e ultimo dei settori di prima (non più l'ultimo in assoluto); il file ha 168 codici; l'elenco di ricerca della PVL si
//   confronta con il file della PVL (i sette settori, D-B5-18); versione delle regole «2026-12-10a». Le prove di classificazione del verde
//   girano con l'interruttore della manutenzione spento (come in produzione fino al via).
import fs from "fs";
import path from "path";
import { CPV_SETTORI_OMNIA } from "../src/lib/radar/settori-dati";
import { CPV_RICERCA_PVL } from "../src/lib/radar/cpv-ricerca-pvl-dati";
import { codiciFilePvl } from "../src/lib/radar/fonti/pvl-calcoli";
import { ID_STABILI, ALIAS_SOTTOCATEGORIE, SOTTOCATEGORIE_RITIRATE, vociCatalogo } from "../src/lib/radar/settori-catalogo";
import { SITO_RICERCA_GARE } from "../src/lib/ricerca-gare-testi";
import {
  CPV_VERDE_GENERICI,
  CPV_VIGILANZA_GENERICI,
  SETTORI_RADAR,
  SOTTOCATEGORIE,
  VERSIONE_REGOLE_SETTORI,
  classificaGara,
  vociCpv,
  type SettoreRadar,
} from "../src/lib/radar/settori";

const RADICE = path.join(__dirname, "..");
const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}
const leggi = (relativo: string) => fs.readFileSync(path.join(RADICE, relativo), "utf-8").replace(/\r\n/g, "\n");

// ───── A. il catalogo ─────
uguale("A. il verde è il settimo settore, l'ultimo dei settori di prima (nome provvisorio «Manutenzione del verde»)", SETTORI_RADAR[6], { id: "verde", nome: "Manutenzione del verde" });
uguale("A. i sette identificativi di prima, in ordine (poi i quattro della manutenzione, fase B5)", SETTORI_RADAR.slice(0, 7).map((s) => s.id), ["pulizia", "ristorazione", "vigilanza_portierato", "facchinaggio", "multiservizi", "ausiliariato", "verde"]);
uguale("A. il verde ha tre sottocategorie, la predefinita (manutenzione) per prima", SOTTOCATEGORIE.verde.map((v) => v.id), ["manutenzione_aree_verdi", "potatura_alberature", "diserbo_e_trattamenti"]);
uguale("A. la prima voce del verde è la predefinita (quella dei CPV generici e delle parole), e solo quella", vociCatalogo("verde").filter((v) => v.predefinita).map((v) => v.id), ["manutenzione_aree_verdi"]);
uguale("A. catalogo stabile: stessi identificativi del codice", ID_STABILI.verde, SOTTOCATEGORIE.verde.map((v) => v.id));
uguale("A. nessun alias e nessuna sottocategoria ritirata per il verde (è nuovo)", [ALIAS_SOTTOCATEGORIE.verde, SOTTOCATEGORIE_RITIRATE.verde], [{}, []]);
uguale("A. le voci del catalogo per i profili dei clienti sono le tre del verde", vociCatalogo("verde").map((v) => v.id), ["manutenzione_aree_verdi", "potatura_alberature", "diserbo_e_trattamenti"]);

// ───── B. i CPV ─────
const VERDE = ["77300000", "77310000", "77311000", "77312000", "77312100", "77313000", "77314000", "77340000", "77341000", "77342000", "77211500"];
const cifraDiControllo = (c: string) => {
  const pesi = [3, 7, 1, 3, 7, 1, 3, 7];
  return (pesi.reduce((s, p, i) => s + p * Number(c[i]), 0)) % 10;
};
const righeVerde = CPV_SETTORI_OMNIA.filter((r) => VERDE.includes(r.cpv));
uguale("B. i codici del verde nel file approvato sono esattamente gli 11 decisi (nessuno in più)", righeVerde.map((r) => r.cpv).sort(), [...VERDE].sort());
atteso("B. il file approvato ha 168 codici (68 e, dal 10/12, i 100 della manutenzione), tutti a 8 cifre e senza ripetizioni", CPV_SETTORI_OMNIA.length === 168 && new Set(CPV_SETTORI_OMNIA.map((r) => r.cpv)).size === 168 && CPV_SETTORI_OMNIA.every((r) => /^\d{8}$/.test(r.cpv)));
atteso("B. tutti gli 11 del verde sono del settore «verde» e solo di quello (un codice, un settore)", VERDE.every((c) => vociCpv().find((x) => x.cpv === c)?.settore === "verde") && vociCpv().filter((v) => v.settore === "verde").length === 11, JSON.stringify(vociCpv().filter((v) => v.settore === "verde").map((v) => v.cpv)));
const csv = leggi("src/lib/radar/dati/cpv-settori-omnia.csv");
atteso("B. la cifra di controllo del CSV è giusta per tutti i 168 codici (il codice a 9 cifre «xxxxxxxx-d» è quello vero)", csv.split("\n").slice(1).filter((r) => r.trim()).every((r) => { const [con] = r.replace(/^﻿/, "").split(";"); const m = /^(\d{8})-(\d)$/.exec(con); return !!m && cifraDiControllo(m[1]) === Number(m[2]); }), csv.split("\n").slice(1).filter((r) => r.trim()).filter((r) => { const [con] = r.replace(/^﻿/, "").split(";"); const m = /^(\d{8})-(\d)$/.exec(con); return !m || cifraDiControllo(m[1]) !== Number(m[2]); }).join(" | "));
atteso("B. il 79700000 «Servizi di investigazione e sicurezza» è nel file, settore vigilanza, ed è un CPV generico (serve il contesto)", vociCpv().some((v) => v.cpv === "79700000" && v.settore === "vigilanza_portierato") && CPV_VIGILANZA_GENERICI.includes("79700000"));
uguale("B. i CPV generici del verde (da soli non bastano)", [...CPV_VERDE_GENERICI].sort(), ["77211500", "77300000", "77314000"]);
atteso("B. l'elenco di ricerca della PVL (nota 49C) non ripete nessun codice del file della PVL (i sette settori, D-B5-18) e non ha più il 79700000", CPV_RICERCA_PVL.length === 59 && CPV_RICERCA_PVL.every((r) => !codiciFilePvl().includes(r.cpv)) && !CPV_RICERCA_PVL.some((r) => r.cpv === "79700000"));

// ───── prove di classificazione ─────
type Atteso = { settore: SettoreRadar; livello: "A" | "B" | "C"; sottocategoria?: string; regola?: string };
type Caso = { nome: string; cpv: string[]; testo: string; attesi?: Atteso[]; senzaSettori?: SettoreRadar[] };
function prova(c: Caso) {
  const r = classificaGara({ cpvPrincipale: c.cpv[0] ?? null, cpvTutti: c.cpv, testo: c.testo });
  for (const a of c.attesi ?? []) {
    const v = r.valutazioni.find((x) => x.settore === a.settore);
    const ok = !!v && v.livello === a.livello && (a.sottocategoria === undefined || v.sottocategoria === a.sottocategoria) && (a.regola === undefined || v.regola === a.regola);
    atteso(`${c.nome}: ${a.settore} ${a.livello}${a.sottocategoria ? ` (${a.sottocategoria})` : ""}${a.regola ? ` [${a.regola}]` : ""}`, ok, JSON.stringify(v ?? r.valutazioni));
    atteso(`${c.nome}: ${a.settore} ${a.livello === "C" ? "fuori dai" : "nei"} settori della gara`, (a.livello === "C") !== r.settori.includes(a.settore));
  }
  for (const s of c.senzaSettori ?? []) atteso(`${c.nome}: nessuna gara «${s}» (né A né B)`, !r.settori.includes(s), JSON.stringify(r.valutazioni));
  return r;
}

// ───── C. il verde si riconosce ─────
const POSITIVI: Caso[] = [
  { nome: "C. manutenzione del verde pubblico, CPV 77310000", cpv: ["77310000"], testo: "Servizio di manutenzione del verde pubblico del Comune di Prova, triennio 2027-2029", attesi: [{ settore: "verde", livello: "A", sottocategoria: "manutenzione_aree_verdi" }] },
  { nome: "C. giardini, CPV 77311000", cpv: ["77311000"], testo: "Servizio di manutenzione dei giardini e delle aree attrezzate comunali", attesi: [{ settore: "verde", livello: "A", sottocategoria: "manutenzione_aree_verdi" }] },
  { nome: "C. parchi, CPV 77313000", cpv: ["77313000"], testo: "Gestione e manutenzione dei parchi cittadini", attesi: [{ settore: "verde", livello: "A", sottocategoria: "manutenzione_aree_verdi" }] },
  { nome: "C. potatura, CPV 77341000", cpv: ["77341000"], testo: "Servizio di potatura delle alberature stradali e dei parchi cittadini", attesi: [{ settore: "verde", livello: "A", sottocategoria: "potatura_alberature" }] },
  { nome: "C. potatura e abbattimenti del Bioparco (ANAC, CPV 77341000)", cpv: ["77341000"], testo: "POTATURE E ABBATTIMENTI IN TREE CLIMBING (2026/2027)", attesi: [{ settore: "verde", livello: "A", sottocategoria: "potatura_alberature" }] },
  { nome: "C. alberature del Bioparco (ANAC, CPV 77211500)", cpv: ["77211500"], testo: "MANUTENZIONE STRAORDINARIA DELLE ALBERATURE", attesi: [{ settore: "verde", livello: "A", sottocategoria: "potatura_alberature" }] },
  { nome: "C. diserbo, CPV 77312000", cpv: ["77312000"], testo: "Servizio di diserbo e trattamenti fitosanitari delle aree comunali", attesi: [{ settore: "verde", livello: "A", sottocategoria: "diserbo_e_trattamenti" }] },
  { nome: "C. senza CPV: sfalcio e aree verdi (per parole)", cpv: [], testo: "Affidamento del servizio di sfalcio dell'erba e manutenzione delle aree verdi comunali", attesi: [{ settore: "verde", livello: "A", sottocategoria: "manutenzione_aree_verdi" }] },
  { nome: "C. senza CPV: manutenzione del verde (per parole)", cpv: [], testo: "Servizio di manutenzione del verde pubblico e dell'arredo urbano", attesi: [{ settore: "verde", livello: "A" }] },
  { nome: "C. CPV generico 77314000 CON un oggetto del verde", cpv: ["77314000"], testo: "Servizio di manutenzione ordinaria delle aree verdi e dei giardini scolastici", attesi: [{ settore: "verde", livello: "A", sottocategoria: "manutenzione_aree_verdi" }] },
  { nome: "C. pulizia e verde dei cimiteri: due settori, entrambi A", cpv: ["90910000"], testo: "Servizio di pulizia e manutenzione del verde dei cimiteri comunali", attesi: [{ settore: "pulizia", livello: "A" }, { settore: "verde", livello: "A" }] },
];
POSITIVI.forEach(prova);

// ───── D. il verde NON si riconosce dove non c'entra ─────
const NEGATIVI: Caso[] = [
  { nome: "D. CPV generico 77314000 SENZA un oggetto del verde", cpv: ["77314000"], testo: "Servizio di manutenzione della rete idrica e delle fontane del Comune", attesi: [{ settore: "verde", livello: "C", regola: "cpv_generico_verde_senza_oggetto" }] },
  { nome: "D. fornitura di piante per vivaio (CPV generico 77300000)", cpv: ["77300000"], testo: "Fornitura di prodotti per vivaio e piante ornamentali", attesi: [{ settore: "verde", livello: "C" }] },
  { nome: "D. igiene urbana con il verde in elenco", cpv: ["90511000"], testo: "Servizio di raccolta rifiuti urbani, spazzamento stradale e manutenzione del verde pubblico", senzaSettori: ["verde"] },
  { nome: "D. parco giochi e divertimenti", cpv: ["92330000"], testo: "Gestione del parco giochi e divertimenti per bambini", senzaSettori: ["verde"] },
  { nome: "D. officina: manutenzione delle autovetture del verde pubblico", cpv: ["50110000"], testo: "Servizio di manutenzione e riparazione delle autovetture del verde pubblico del Comune", senzaSettori: ["verde"] },
  { nome: "D. lavori (CPV 45): nuove aree verdi, come per gli altri settori", cpv: ["45112710"], testo: "Lavori di realizzazione di nuove aree verdi e arredo urbano", senzaSettori: ["verde"] },
  { nome: "D. consulenza sul verde", cpv: [], testo: "Incarico professionale di consulenza per la progettazione del verde pubblico", senzaSettori: ["verde"] },
  { nome: "D. «numero verde» e «energia verde» non sono il settore", cpv: [], testo: "Attivazione del numero verde per i cittadini e fornitura di energia verde certificata", senzaSettori: ["verde"] },
];
NEGATIVI.forEach(prova);

// ───── E. i near-miss: CPV che escludevano gare chiaramente di un settore ─────
const NEARMISS: Caso[] = [
  // AO San Camillo – Forlanini, ausiliariato 2,05 M€ (ANAC, 30/11/2026): il CPV 60000000 (trasporti) era escluso per tutti i settori
  { nome: "E. AO San Camillo: ausiliariato su CPV 60000000 (ANAC)", cpv: ["60000000"], testo: "PROCEDURA APERTA TELEMATICA, AI SENSI DELL'ART. 71 DEL D.LGS. N. 36/2023, PER L'AFFIDAMENTO DEL SERVIZIO DI AUSILIARIATO, PER LE ESIGENZE DELL'AZIENDA OSPEDALIERA SAN CAMILLO – FORLANINI AUSILIARIATO", attesi: [{ settore: "ausiliariato", livello: "A" }] },
  { nome: "E. contrario: trasporto scolastico su CPV 60000000 resta fuori", cpv: ["60000000"], testo: "Servizio di trasporto scolastico per gli alunni delle scuole del Comune", senzaSettori: ["ausiliariato", "pulizia", "ristorazione", "vigilanza_portierato", "facchinaggio", "multiservizi", "verde"] },
  { nome: "E. contrario: trasporto di prodotti biologici (CPV 60161000) resta fuori", cpv: ["60161000"], testo: "PROCEDURA APERTA TELEMATICA PER L'AFFIDAMENTO DEL SERVIZIO DI TRASPORTO DI PRODOTTI BIOLOGICI PER LE ESIGENZE DELL'AZIENDA OSPEDALIERA S. CAMILLO – FORLANINI, IVI COMPRESA LA CATENA DI CUSTODIA TRASPORTO PRODOTTI BIOLOGICI", senzaSettori: ["ausiliariato", "facchinaggio"] },
  // Bioparco di Roma, pulizia 1,4 M€ (ANAC, 26/11/2026): il CPV 90610000 (pulizia delle strade) era escluso, e «rifiuti» nell'oggetto lo confermava
  { nome: "E. Bioparco: pulizia di immobili e aree su CPV 90610000 (ANAC)", cpv: ["90610000"], testo: "AFFIDAMENTO DEI SERVIZI DI PULIZIA E IGIENE AMBIENTALE DEGLI IMMOBILI E DELLE AREE ESTERNE DEL BIOPARCO DI ROMA SERVIZI DI PULIZIA DELLE AREE, DEI SERVIZI IGIENICI E DELLE SALE POLIVALENTI UTILIZZATE DAI VISITATORI, RAGGRUPPAMENTO DEI RIFIUTI E SPAZZAMENTO DELLE AREE ESTERNE DEL BIOPARCO", attesi: [{ settore: "pulizia", livello: "A" }] },
  { nome: "E. contrario: spazzamento stradale su CPV 90610000 resta fuori", cpv: ["90610000"], testo: "Servizio di spazzamento stradale e raccolta rifiuti urbani", senzaSettori: ["pulizia", "multiservizi", "verde"] },
  { nome: "E. contrario: pulizia delle strade su CPV 90610000 resta fuori", cpv: ["90610000"], testo: "Servizio di pulizia delle strade e delle aree pubbliche del territorio comunale", senzaSettori: ["pulizia", "multiservizi", "verde"] },
  // Toscana Aeroporti, «servizi di sicurezza» 14,4 M€ e 16,1 M€ (ANAC, CPV 79700000 e nessuna parola «vigilanza»); ANAS, antincendio
  { nome: "E. Toscana Aeroporti: servizi di sicurezza su CPV 79700000 (ANAC, Firenze)", cpv: ["79700000"], testo: "GARA EUROPEA PER L'AFFIDAMENTO DEI SERVIZI DI SICUREZZA PRESSO L'AEROPORTO A. VESPUCCI DI FIRENZE E L'AEROPORTO G. GALILEI DI PISA SERVIZI DI SICUREZZA PRESSO L'AEROPORTO A. VESPUCCI DI FIRENZE", attesi: [{ settore: "vigilanza_portierato", livello: "A" }] },
  { nome: "E. Toscana Aeroporti: servizi di sicurezza su CPV 79700000 (ANAC, Pisa)", cpv: ["79700000"], testo: "GARA EUROPEA PER L'AFFIDAMENTO DEI SERVIZI DI SICUREZZA PRESSO L'AEROPORTO A. VESPUCCI DI FIRENZE E L'AEROPORTO G. GALILEI DI PISA SERVIZI DI SICUREZZA PRESSO L'AEROPORTO G. GALILEI DI PISA", attesi: [{ settore: "vigilanza_portierato", livello: "A" }] },
  { nome: "E. ANAS: presidio antincendio su CPV 79700000 (ANAC): correlata (B)", cpv: ["79700000"], testo: "DGACQ 50-26 SERVIZIO DI SORVEGLIANZA E SEGNALAZIONE INCENDI TRAMITE PRESIDIO FISSO DI OPERATORI ANTINCENDIO ALTAMENTE SPECIALIZZATI", attesi: [{ settore: "vigilanza_portierato", livello: "B" }] },
  { nome: "E. contrario: investigazione assicurativa su CPV 79700000 resta fuori", cpv: ["79700000"], testo: "Servizio di redazione di rapporti investigativi su sinistri assicurativi", attesi: [{ settore: "vigilanza_portierato", livello: "C", regola: "cpv_generico_vigilanza_senza_oggetto" }] },
  { nome: "E. contrario: videosorveglianza (solo fornitura) su CPV 79700000 resta fuori", cpv: ["79700000"], testo: "Fornitura e installazione di impianto di videosorveglianza", senzaSettori: ["vigilanza_portierato"] },
];
NEARMISS.forEach(prova);

// ───── F. la pagina pubblica non cambia ─────
atteso("F. la pagina pubblica «Ricerca gare» mostra ancora i sei settori di prima, senza il verde (da decidere con il marketing)", SITO_RICERCA_GARE.settori.length === 6 && !SITO_RICERCA_GARE.settori.some((s: string) => /verde/i.test(s)), JSON.stringify(SITO_RICERCA_GARE.settori));

// ───── G. versione delle regole e migrazione ─────
uguale("G. versione delle regole (dal 10/12/2026 quella della fase B5)", VERSIONE_REGOLE_SETTORI, "2026-12-10a");
{
  const sql = leggi("supabase/migrations/0153_radar_settore_verde.sql");
  atteso("G. 0153: dichiarata progetto non applicato e con l'ordine di deploy (migrazione prima del codice)", /PROGETTO, NON APPLICATO/.test(sql) && /ORDINE DI DEPLOY: questa migrazione PRIMA del codice nuovo/.test(sql));
  const codice = sql.replace(/--[^\n]*/g, "");
  atteso("G. 0153: i vincoli elencano il verde e nessun dato viene toccato", /'ausiliariato', 'verde'\)\)/.test(codice) && /'ausiliariato', 'verde'\]::text\[\]/.test(codice) && !/\b(delete|truncate|insert|update)\b/i.test(codice));
}

console.log(fallimenti.length === 0 ? "\nVerifica del settore verde e dei CPV near-miss: tutto a posto." : `\nVerifica del settore verde e dei CPV near-miss: ${fallimenti.length} controlli falliti:\n - ${fallimenti.join("\n - ")}`);
process.exit(fallimenti.length === 0 ? 0 : 1);
