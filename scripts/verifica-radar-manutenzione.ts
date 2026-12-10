// Autotest della FASE B5 di Tender Intelligence: i quattro settori della manutenzione (10/12/2026). Gratuito, nessun database né rete: gira
// nel livello 1. I casi sono quelli reali validati il 19/11/2026 (34_FIXTURE_CASI_B5.json, documento 33), copiati in
// scripts/dati/radar-manutenzione-casi.json con il testo intero dell'oggetto dove l'archivio dello staging lo aveva: avvisi pubblici, nessun
// dato di clienti.
//
// Che cosa si prova:
//   A. il catalogo: undici settori (i quattro della manutenzione dopo il verde), le 18 sottocategorie con la predefinita per prima;
//   B. i CPV: 100 codici nuovi (25 servizi, 75 lavori; 23 «ricerca»), ognuno in una sola sottocategoria del suo settore; 50760000 assente;
//      TED li cerca solo con l'interruttore acceso e solo quelli «ricerca» (D-B5-02); la PVL solo con ANCHE il suo interruttore
//      RADAR_PVL_MANUTENZIONE («attivo»: senza 45453000/45453100; «completo»: come TED), decisione dell'utente del 10/12 che supera la D-B5-18;
//   C. l'interruttore RADAR_SETTORI_MANUTENZIONE (D-B5-13): lettura, settori visibili, parole di TED;
//   D. i 97 casi reali con l'interruttore acceso: classi e sottocategorie attese (due casi noti hanno il testo troncato nella fixture);
//   E. i sette settori di prima: identici con l'interruttore spento e acceso, tranne le due regressioni approvate (D-B5-03 e R-7);
//   F. i lotti dei casi con le attese per lotto;
//   G. la natura del contratto: i lavori non escludono la manutenzione (D-B5-05), le forniture solo senza CPV; i sette settori come prima;
//   H. ogni parola nuova di TED fa scattare la manutenzione;
//   I. testi pubblici e sinonimi;
//   J. versione delle regole e migrazione 0154;
//   K. le prove dello stato spento tolgono le due variabili (settori e PVL) con il loro primo import.
import fs from "fs";
import path from "path";
import { CPV_SETTORI_OMNIA } from "../src/lib/radar/settori-dati";
import { ID_STABILI } from "../src/lib/radar/settori-catalogo";
import { SITO_RICERCA_GARE } from "../src/lib/ricerca-gare-testi";
import { SETTORI_MANUTENZIONE, SOTTOCATEGORIE_MANUTENZIONE, eSettoreManutenzione, valutaManutenzione, voceManutenzione } from "../src/lib/radar/manutenzione";
import { INTERRUTTORI_MANUTENZIONE, NOME_INTERRUTTORE_MANUTENZIONE, NOME_INTERRUTTORE_PVL_MANUTENZIONE, modoPvlManutenzione, settoriManutenzioneDa } from "../src/lib/radar/settori-attivi";
import { SETTORI_RADAR, SOTTOCATEGORIE, VERSIONE_REGOLE_SETTORI, cpvDiRicerca, settoriRadarVisibili, vociCpv, type SettoreRadar } from "../src/lib/radar/settori";
import { classificaPerArchivio } from "../src/lib/radar/classificazione-unita";
import { CPV_PVL_SOLO_COMPLETO, attribuzioneRicercaPvl, cpvDaDescrizione, cpvRicercaPvl } from "../src/lib/radar/fonti/pvl-calcoli";
import { CPV_RICERCA_PVL } from "../src/lib/radar/cpv-ricerca-pvl-dati";
import { PAROLE_TED, PAROLE_TED_MANUTENZIONE, paroleTed, queryAvvisi } from "../src/lib/radar/fonti/ted-calcoli";
import { espandiDomanda } from "../src/lib/radar/sinonimi";
import { testoPerConfronto } from "../src/lib/radar/settori";

const RADICE = path.join(__dirname, "..");
const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}
function leggi(rel: string): string {
  return fs.readFileSync(path.join(RADICE, rel), "utf8");
}
function conVariabile<T>(nome: string, valore: string | undefined, f: () => T): T {
  const prima = process.env[nome];
  if (valore === undefined) delete process.env[nome];
  else process.env[nome] = valore;
  try {
    return f();
  } finally {
    if (prima === undefined) delete process.env[nome];
    else process.env[nome] = prima;
  }
}
function conInterruttore<T>(valore: string | undefined, f: () => T): T {
  return conVariabile(NOME_INTERRUTTORE_MANUTENZIONE, valore, f);
}
/** Tutte e due le variabili: quella dei settori e quella della PVL (settori-attivi.ts). */
function conInterruttori<T>(settori: string | undefined, pvl: string | undefined, f: () => T): T {
  return conVariabile(NOME_INTERRUTTORE_MANUTENZIONE, settori, () => conVariabile(NOME_INTERRUTTORE_PVL_MANUTENZIONE, pvl, f));
}
const ID_MAN = SETTORI_MANUTENZIONE.map((s) => s.id) as string[];
const BREVE: Record<string, SettoreRadar> = {
  elettrica: "manutenzione_elettrica" as SettoreRadar,
  idraulica: "manutenzione_idraulica" as SettoreRadar,
  edile: "manutenzione_edile" as SettoreRadar,
  integrata: "manutenzione_integrata" as SettoreRadar,
};

// ───── A. catalogo ─────
uguale("A. undici settori, i quattro della manutenzione dopo il verde e nell'ordine del piano", SETTORI_RADAR.map((s) => s.id), [
  "pulizia", "ristorazione", "vigilanza_portierato", "facchinaggio", "multiservizi", "ausiliariato", "verde",
  "manutenzione_elettrica", "manutenzione_idraulica", "manutenzione_edile", "manutenzione_integrata",
]);
uguale("A. i nomi dei quattro settori (30 §3.1)", SETTORI_MANUTENZIONE.map((s) => s.nome), [
  "Manutenzione elettrica e impiantistica", "Manutenzione idraulica e termoidraulica", "Manutenzione edile e immobiliare", "Manutenzione integrata e global service",
]);
for (const s of ID_MAN as SettoreRadar[]) {
  uguale(`A. ${s}: id stabili del catalogo = sottocategorie del motore, la predefinita per prima`, [...ID_STABILI[s]], SOTTOCATEGORIE[s].map((x) => x.id));
}
uguale("A. 18 sottocategorie in tutto (30 §3.2)", ID_MAN.reduce((n, s) => n + ID_STABILI[s as SettoreRadar].length, 0), 18);
uguale("A. le predefinite", ID_MAN.map((s) => ID_STABILI[s as SettoreRadar][0]), ["impianti_elettrici", "impianti_termici", "opere_edili", "global_service_manutenzione"]);

// ───── B. CPV ─────
const righeMan = CPV_SETTORI_OMNIA.filter((r) => SETTORI_MANUTENZIONE.some((s) => s.nome === r.settore));
const righeAltre = CPV_SETTORI_OMNIA.filter((r) => !SETTORI_MANUTENZIONE.some((s) => s.nome === r.settore));
uguale("B. 168 codici nel file: 68 di prima e 100 della manutenzione", [CPV_SETTORI_OMNIA.length, righeAltre.length, righeMan.length], [168, 68, 100]);
uguale("B. i 68 codici di prima restano tutti «ricerca»", righeAltre.every((r) => r.ricerca), true);
const servizi = righeMan.filter((r) => !r.cpv.startsWith("45"));
const lavori = righeMan.filter((r) => r.cpv.startsWith("45"));
uguale("B. 25 servizi (16 «ricerca») e 75 lavori (7 «ricerca»), come il piano (30 §4.3)", [servizi.length, servizi.filter((r) => r.ricerca).length, lavori.length, lavori.filter((r) => r.ricerca).length], [25, 16, 75, 7]);
atteso("B. 50760000 (gabinetti pubblici) tolto dal file (D-B5-02)", !CPV_SETTORI_OMNIA.some((r) => r.cpv === "50760000"));
{
  const senza = righeMan.filter((r) => !voceManutenzione(r.cpv));
  atteso("B. ogni codice della manutenzione sta in una sottocategoria del suo settore", senza.length === 0, senza.map((r) => r.cpv).join(", "));
  const doppi = righeMan.filter((r) => {
    const s = SETTORI_MANUTENZIONE.find((x) => x.nome === r.settore)!.id;
    return SOTTOCATEGORIE_MANUTENZIONE[s].filter((sc) => sc.cpv?.includes(r.cpv)).length !== 1;
  });
  atteso("B. … e in una sola", doppi.length === 0, doppi.map((r) => r.cpv).join(", "));
  const fuori = Object.values(SOTTOCATEGORIE_MANUTENZIONE).flatMap((l) => l.flatMap((sc) => sc.cpv ?? [])).filter((c) => !righeMan.some((r) => r.cpv === c));
  atteso("B. nessuna sottocategoria nomina un codice che non è nel file", fuori.length === 0, fuori.join(", "));
}
// PVL (decisione dell'utente del 10/12, «apri anche la PVL ai codici della manutenzione», supera la D-B5-18), con un interruttore PROPRIO
// chiesto dal coordinamento, RADAR_PVL_MANUTENZIONE: con uno dei due interruttori spento la PVL è identica a prima; con tutti e due accesi
// cerca in più i codici «ricerca» della manutenzione di TED («attivo»: senza 45453000 e 45453100; «completo»: tutti). Quattro li cercava già
// dall'elenco di ricerca del 23/11 (C2).
{
  const primaPvl = [...new Set([...righeAltre.map((r) => r.cpv), ...CPV_RICERCA_PVL.map((r) => r.cpv)])];
  const ricercaMan = righeMan.filter((r) => r.ricerca).map((r) => r.cpv);
  const senzaDue = ricercaMan.filter((c) => !CPV_PVL_SOLO_COMPLETO.includes(c));
  const pvl = (settori: string | undefined, modo: string | undefined) => conInterruttori(settori, modo, () => cpvRicercaPvl());
  uguale("B. PVL, tutto spento: l'elenco di prima (68 codici di prima e l'elenco di ricerca del 23/11)", pvl(undefined, undefined), primaPvl);
  uguale("B. … e sono 127", primaPvl.length, 127);
  uguale("B. PVL, settori accesi e PVL spenta (la produzione prima di questa modifica): l'elenco di prima", pvl("tutti", undefined), primaPvl);
  for (const modo of ["attivo", "completo"]) uguale(`B. PVL «${modo}» con i settori spenti: non accende nulla, l'elenco di prima`, pvl(undefined, modo), primaPvl);
  for (const valore of ["1", "true", "ATTIVO", " attivo", "attivo ", "tutti", "si"]) uguale(`B. PVL «${valore}»: non è un valore ammesso, spenta`, pvl("tutti", valore), primaPvl);
  uguale("B. CPV_PVL_SOLO_COMPLETO: 45453000 e 45453100, tutti e due codici «ricerca» dell'edile", CPV_PVL_SOLO_COMPLETO.map((c) => righeMan.find((r) => r.cpv === c)).map((r) => [r?.cpv, r?.ricerca, r?.settore]), [["45453000", true, "Manutenzione edile e immobiliare"], ["45453100", true, "Manutenzione edile e immobiliare"]]);
  uguale("B. PVL «attivo»: l'elenco di prima, poi i codici «ricerca» della manutenzione SENZA 45453000 e 45453100 (17 nuovi), 144 codici", pvl("tutti", "attivo"), [...new Set([...primaPvl, ...senzaDue])]);
  uguale("B. … e sono 144", pvl("tutti", "attivo").length, 144);
  uguale("B. PVL «completo»: l'elenco di prima, poi i 23 codici «ricerca» della manutenzione (19 nuovi), 146 codici", pvl("tutti", "completo"), [...new Set([...primaPvl, ...ricercaMan])]);
  uguale("B. … e sono 146", pvl("tutti", "completo").length, 146);
  uguale(
    "B. PVL «completo» e TED cercano gli STESSI codici della manutenzione",
    pvl("tutti", "completo").filter((c) => righeMan.some((r) => r.cpv === c)).sort(),
    conInterruttore("tutti", () => cpvDiRicerca()).filter((c) => righeMan.some((r) => r.cpv === c)).sort(),
  );
  uguale(
    "B. PVL «attivo», solo l'elettrica accesa: in più solo i suoi codici «ricerca» non ancora cercati",
    pvl("elettrica", "attivo").filter((c) => !primaPvl.includes(c)).sort(),
    righeMan.filter((r) => r.ricerca && r.settore === "Manutenzione elettrica e impiantistica" && !primaPvl.includes(r.cpv)).map((r) => r.cpv).sort(),
  );
  atteso("B. PVL «completo»: i codici «solo mappa» della manutenzione non si cercano mai", pvl("tutti", "completo").filter((c) => righeMan.some((r) => r.cpv === c)).every((c) => righeMan.find((r) => r.cpv === c)?.ricerca));
  uguale("B. modo della PVL: spento, attivo, completo, e spento senza settori accesi", [conInterruttori("tutti", undefined, () => modoPvlManutenzione()), conInterruttori("tutti", "attivo", () => modoPvlManutenzione()), conInterruttori("tutti", "completo", () => modoPvlManutenzione()), conInterruttori(undefined, "completo", () => modoPvlManutenzione())], ["spento", "attivo", "completo", "spento"]);
  // descrizioni del CPV (la PVL scrive spesso il CPV come descrizione ufficiale) e misura per codice: con «attivo» e «completo» allo stesso
  // modo (si riconoscono anche i due codici non cercati: una gara trovata per un altro codice si classifica bene)
  const ascensori = "Servizi di manutenzione di ascensori";
  const soloMappa = righeMan.find((r) => !r.ricerca)!;
  uguale("B. PVL spenta (settori accesi): la descrizione di un codice della manutenzione non si riconosce (come prima)", conInterruttori("tutti", undefined, () => cpvDaDescrizione(ascensori)), null);
  uguale("B. PVL «attivo»: «Servizi di manutenzione di ascensori» → 50750000", conInterruttori("tutti", "attivo", () => cpvDaDescrizione(ascensori)), "50750000");
  uguale("B. PVL «attivo»: si riconosce anche 45453000, che con «attivo» non si cerca", conInterruttori("tutti", "attivo", () => cpvDaDescrizione("Lavori di riparazione e ripristino")), "45453000");
  uguale(`B. PVL «attivo»: si riconosce anche un codice «solo mappa» (${soloMappa.cpv}), che classifica ma non si cerca`, conInterruttori("tutti", "attivo", () => cpvDaDescrizione(soloMappa.descrizione)), soloMappa.cpv);
  uguale("B. PVL «attivo», solo l'elettrica accesa: le descrizioni degli altri settori della manutenzione restano sconosciute", conInterruttori("elettrica", "attivo", () => cpvDaDescrizione("Riparazione e manutenzione di centrali termiche")), null);
  const diverse = righeAltre.filter((r) => conInterruttori("tutti", "completo", () => cpvDaDescrizione(r.descrizione)) !== conInterruttori(undefined, undefined, () => cpvDaDescrizione(r.descrizione)));
  atteso("B. PVL: per i sette settori le descrizioni danno gli stessi codici, spenta e accesa", diverse.length === 0, diverse.map((r) => r.cpv).join(", "));
  const avviso = (cpv: string) => ({ templates: [{ template: { metadata: {}, sections: [{ name: "SEZ. C", items: [{ cpv }] }] } }] });
  const misura = (settori: string | undefined, modo: string | undefined, cpv: string) => conInterruttori(settori, modo, () => attribuzioneRicercaPvl(avviso(cpv)));
  uguale("B. PVL, misura, spenta: un avviso con 50750000 non è «del file» (come prima)", misura("tutti", undefined, "50750000-1 Servizi di manutenzione di ascensori"), { codici: [], delFile: false });
  uguale("B. PVL, misura, «attivo»: lo stesso avviso è «del file»", misura("tutti", "attivo", "50750000-1 Servizi di manutenzione di ascensori"), { codici: [], delFile: true });
  uguale("B. PVL, misura, «attivo»: un codice condiviso con l'elenco di ricerca (50710000) resta attribuito e diventa «del file»", misura("tutti", "attivo", "50710000"), { codici: ["50710000"], delFile: true });
  uguale("B. PVL, misura, spenta: 50710000 resta solo un codice di ricerca", misura("tutti", undefined, "50710000"), { codici: ["50710000"], delFile: false });
}
uguale("B. TED, interruttore spento: solo i 68 codici di prima", conInterruttore(undefined, () => cpvDiRicerca()), righeAltre.map((r) => r.cpv));
uguale("B. TED, interruttore acceso: in più i 23 codici «ricerca» della manutenzione", conInterruttore("tutti", () => cpvDiRicerca()).length, 68 + 23);
uguale(
  "B. TED, solo l'elettrica accesa: in più i suoi 8 codici «ricerca»",
  conInterruttore("elettrica", () => cpvDiRicerca()).filter((c) => !righeAltre.some((r) => r.cpv === c)).sort(),
  righeMan.filter((r) => r.ricerca && r.settore === "Manutenzione elettrica e impiantistica").map((r) => r.cpv).sort(),
);
atteso("B. i codici «solo mappa» non si cercano mai", conInterruttore("tutti", () => cpvDiRicerca()).every((c) => vociCpv().find((v) => v.cpv === c)?.ricerca));

// ───── C. interruttore ─────
uguale("C. assente o vuoto: spento", [settoriManutenzioneDa(undefined), settoriManutenzioneDa(""), settoriManutenzioneDa("  ")], [[], [], []]);
uguale("C. «tutti»: i quattro", settoriManutenzioneDa(" TUTTI "), ID_MAN);
uguale("C. elenco con nomi brevi o interi, nell'ordine dei settori", settoriManutenzioneDa("edile, manutenzione_elettrica"), ["manutenzione_elettrica", "manutenzione_edile"]);
uguale("C. valori non riconosciuti: spento («attivo», «1», «true», un settore inventato)", [settoriManutenzioneDa("attivo"), settoriManutenzioneDa("1"), settoriManutenzioneDa("true"), settoriManutenzioneDa("idraulico")], [[], [], [], []]);
uguale("C. settori visibili, spento: i sette di prima", conInterruttore(undefined, () => settoriRadarVisibili().map((s) => s.id)), SETTORI_RADAR.slice(0, 7).map((s) => s.id));
uguale("C. settori visibili, acceso a metà: solo quelli accesi", conInterruttore("integrata", () => settoriRadarVisibili().map((s) => s.id)), [...SETTORI_RADAR.slice(0, 7).map((s) => s.id), "manutenzione_integrata"]);
uguale("C. parole di TED, spento: quelle di sempre", paroleTed(false), PAROLE_TED);
uguale("C. parole di TED, acceso: in più le 13 della manutenzione", paroleTed(true).length, PAROLE_TED.length + 13);
atteso("C. la richiesta a TED contiene le parole nuove solo se gliele si passa", queryAvvisi("bando", ["50711000"], "2026-12-01", "2026-12-02", paroleTed(true)).includes('FT~("terzo responsabile")') && !queryAvvisi("bando", ["50711000"], "2026-12-01", "2026-12-02").includes("terzo responsabile"));
atteso("C. mai «manutenzione» o «impianti» da soli tra le parole di TED", !(PAROLE_TED_MANUTENZIONE as readonly string[]).some((p) => p === "manutenzione" || p === "impianti"));

// ───── D. casi reali, interruttore acceso ─────
type Attesa = { classe: string; sottocategorie?: string[] };
type Caso = {
  id: string;
  casi: string[];
  oggetto: string;
  testo_intero: boolean;
  cpv_principale: string | null;
  cpv_altri: string[];
  natura: string | null;
  atteso: { settori_nuovi: Record<string, Attesa>; sei_settori: Record<string, string>; per_lotto?: { lotti: string[]; cpv: string; descrizione: string; atteso: Record<string, string> }[] };
};
const CASI = (JSON.parse(leggi("scripts/dati/radar-manutenzione-casi.json")) as { casi: Caso[] }).casi;
// Due casi della fixture hanno l'oggetto troncato a 221 caratteri e l'archivio dello staging non ha il testo intero: la parte che decide
// sta dopo il taglio («oltre il serviz[io di …]» per F6, «a servizio dell'eserc[izio …]» per D10). Si prova che la differenza sia SOLO quella.
const NOTI_TRONCATI: Record<string, string> = { F6: "edile: - invece di B", D10: "integrata: - invece di B" };
uguale("D. 97 casi", CASI.length, 97);
const dati = (c: Caso) => ({ oggetto: c.oggetto, cpv_principale: c.cpv_principale, cpv_tutti: c.cpv_altri, natura_contratto: c.natura });
const livello = (x: { perSettore: Partial<Record<string, { livello: string; sottocategorie: string[] }>> }, s: string) => x.perSettore[s]?.livello ?? "-";
for (const c of CASI) {
  const r = conInterruttore("tutti", () => classificaPerArchivio(dati(c), []));
  const errori: string[] = [];
  for (const [breve, s] of Object.entries(BREVE)) {
    const a = c.atteso.settori_nuovi[breve];
    const l = livello(r, s);
    if (!a) {
      if (l === "A" || l === "B") errori.push(`${breve}: ${l} (non atteso)`);
      continue;
    }
    if (a.classe === "A" || a.classe === "B") {
      if (l !== a.classe) errori.push(`${breve}: ${l} invece di ${a.classe}`);
      else if (a.sottocategorie && !a.sottocategorie.every((z) => r.perSettore[s]!.sottocategorie.includes(z))) errori.push(`${breve}: sottocategorie ${r.perSettore[s]!.sottocategorie.join(",")} invece di ${a.sottocategorie.join(",")}`);
    } else if (l === "A" || l === "B") errori.push(`${breve}: ${l} invece di ${a.classe}`);
  }
  const noto = c.casi.map((x) => NOTI_TRONCATI[x]).find(Boolean);
  if (noto) uguale(`D. ${c.casi.join(",")}: solo la differenza nota del testo troncato`, errori, [noto]);
  else atteso(`D. ${c.casi.join(",")}${c.testo_intero ? "" : " (testo troncato)"}`, errori.length === 0, errori.join("; "));
}

// ───── E. i sette settori di prima ─────
for (const c of CASI) {
  const spento = conInterruttore(undefined, () => classificaPerArchivio(dati(c), []));
  const acceso = conInterruttore("tutti", () => classificaPerArchivio(dati(c), []));
  const errori: string[] = [];
  if (Object.keys(spento.perSettore).some((s) => eSettoreManutenzione(s))) errori.push("spento: compare un settore della manutenzione");
  const settori = new Set([...Object.keys(spento.perSettore), ...Object.keys(acceso.perSettore)].filter((s) => !eSettoreManutenzione(s)));
  for (const s of settori) {
    const prima = livello(spento, s);
    const dopo = livello(acceso, s);
    const approvato = c.atteso.sei_settori[s];
    if (approvato) {
      if (dopo !== approvato) errori.push(`${s}: ${dopo} invece di ${approvato} (regressione approvata)`);
    } else if (prima !== dopo) errori.push(`${s}: ${prima} → ${dopo}`);
  }
  atteso(`E. ${c.casi.join(",")}: sette settori come prima, salvo D-B5-03/R-7`, errori.length === 0, errori.join("; "));
}
{
  // le due regressioni approvate, esplicite
  const r = (casi: string, s: string) => {
    const c = CASI.find((x) => x.casi.includes(casi))!;
    return [livello(conInterruttore(undefined, () => classificaPerArchivio(dati(c), [])), s), livello(conInterruttore("tutti", () => classificaPerArchivio(dati(c), [])), s)];
  };
  uguale("E. D-B5-03 (F3): multiservizi da A a B con la manutenzione integrata pertinente", r("F3", "multiservizi"), ["A", "B"]);
  uguale("E. R-7 (S11): ristorazione da A a C quando è solo il luogo («centro di produzione pasti»)", r("S11", "ristorazione"), ["A", "C"]);
  uguale("E. D-B5-03 solo con l'integrata accesa: con la sola elettrica il multiservizi resta A", (() => {
    const c = CASI.find((x) => x.casi.includes("F3"))!;
    return livello(conInterruttore("elettrica", () => classificaPerArchivio(dati(c), [])), "multiservizi");
  })(), "A");
}

// ───── F. per lotto ─────
{
  const lotto = (oggetto: string, cpv: string, natura: string | null = null) => conInterruttore("tutti", () => classificaPerArchivio({ oggetto, cpv_principale: cpv, cpv_tutti: [], natura_contratto: natura }, []));
  const d7 = CASI.find((x) => x.casi.includes("D7"))!.atteso.per_lotto!;
  uguale("F. D7 lotto 1 (filtri per impianti idrici, full risk): idraulica B", livello(lotto(d7[0].descrizione, d7[0].cpv), BREVE.idraulica), "B");
  atteso("F. D7 lotto 2 (analisi dell'acqua potabile): nessuna manutenzione A o B", !["A", "B"].includes(livello(lotto(d7[1].descrizione, d7[1].cpv), BREVE.idraulica)));
  const f8 = CASI.find((x) => x.casi.includes("F8"))!.atteso.per_lotto!;
  const tecnici = lotto(f8[0].descrizione, "71356000");
  atteso("F. F8 lotti 1.01–1.10 (servizi tecnici): né integrata né edile A o B", ![livello(tecnici, BREVE.integrata), livello(tecnici, BREVE.edile)].some((l) => l === "A" || l === "B"));
  const d11 = CASI.find((x) => x.casi.includes("D11"))!.atteso.per_lotto!;
  uguale("F. D11 lotti (fabbricati e opere d'arte, lavori): edile B", livello(lotto(d11[0].descrizione.replace(/^.*?: /, ""), "45453000", "lavori"), BREVE.edile), "B");
}

// ───── G. natura del contratto ─────
{
  const g = (oggetto: string, cpv: string | null, natura: string) => conInterruttore("tutti", () => classificaPerArchivio({ oggetto, cpv_principale: cpv, cpv_tutti: [], natura_contratto: natura }, []));
  const lav = g("Accordo quadro per lavori di manutenzione straordinaria degli impianti elettrici e speciali degli edifici comunali", null, "lavori");
  atteso("G. lavori, solo parole: la manutenzione resta (D-B5-05)", lav.settori.includes(BREVE.elettrica) && livello(lav, BREVE.elettrica) === "A");
  const forn = g("Fornitura con manutenzione degli impianti elettrici degli edifici comunali", null, "forniture");
  atteso("G. forniture, solo parole: la manutenzione è esclusa", !forn.settori.includes(BREVE.elettrica));
  const fornCpv = g("Fornitura con manutenzione degli impianti elettrici degli edifici comunali", "50711000", "forniture");
  atteso("G. forniture con il CPV del settore: resta", fornCpv.settori.includes(BREVE.elettrica));
  const pul = g("Lavori di pulizia degli edifici comunali", null, "lavori");
  atteso("G. i sette settori come prima: la pulizia per parola in un contratto di lavori resta esclusa", !pul.settori.includes("pulizia" as SettoreRadar));
}

// ───── H. parole di TED ─────
const ESEMPI_TED: Record<string, string> = {
  "manutenzione impianti": "Servizio di manutenzione impianti elettrici e speciali degli edifici comunali",
  "manutenzione degli impianti": "Servizio di manutenzione degli impianti termici degli edifici comunali",
  "impianti elettrici": "Manutenzione ordinaria degli impianti elettrici degli edifici scolastici",
  "impianti termici": "Conduzione e manutenzione degli impianti termici comunali",
  "impianti tecnologici": "Servizio di manutenzione degli impianti tecnologici degli immobili",
  "conduzione impianti": "Conduzione impianti termici e di climatizzazione degli edifici",
  "terzo responsabile": "Servizio di terzo responsabile degli impianti termici",
  "gestione calore": "Servizio di gestione calore degli edifici comunali",
  "servizio energia": "Servizio energia degli edifici comunali",
  "manutenzione edile": "Servizio di manutenzione edile degli immobili comunali",
  "manutenzione immobili": "Accordo quadro per la manutenzione immobili comunali",
  "manutenzione ascensori": "Servizio di manutenzione ascensori degli edifici comunali",
  "presidi antincendio": "Servizio di manutenzione dei presidi antincendio",
};
uguale("H. un esempio per ogni parola nuova di TED", Object.keys(ESEMPI_TED).sort(), [...PAROLE_TED_MANUTENZIONE].sort());
for (const [parola, testo] of Object.entries(ESEMPI_TED)) {
  const v = valutaManutenzione({ testo, cpvPrincipale: null, cpvTutti: [], altriSettoriAB: [] }).valutazioni;
  atteso(`H. «${parola}» fa scattare la manutenzione («${testo}»)`, testoPerConfronto(testo).includes(testoPerConfronto(parola)) && v.some((x) => x.livello !== "C"), JSON.stringify(v.map((x) => [x.settore, x.livello])));
}

// ───── I. testi pubblici e sinonimi ─────
atteso("I. la pagina pubblica «Ricerca gare» non nomina la manutenzione (30 §8: nessuna modifica ai testi pubblici in B5)", SITO_RICERCA_GARE.settori.length === 6 && !SITO_RICERCA_GARE.settori.some((s: string) => /manutenzione/i.test(s)), JSON.stringify(SITO_RICERCA_GARE.settori));
atteso("I. sinonimi, interruttore spento: «impianti elettrici» non si allarga", conInterruttore(undefined, () => espandiDomanda(["impianti", "elettrici"])).length === 0);
atteso("I. sinonimi, interruttore acceso: «impianti elettrici» si allarga all'elettrica (ascensori, antincendio…)", conInterruttore("tutti", () => espandiDomanda(["impianti", "elettrici"])).some((e) => e.settore === BREVE.elettrica && e.aggiunti.some((t) => t.termine === "ascensori")));

// ───── J. versione e migrazione ─────
uguale("J. versione delle regole", VERSIONE_REGOLE_SETTORI, "2026-12-10a");
{
  const sql = leggi("supabase/migrations/0154_radar_settori_manutenzione.sql");
  atteso("J. 0154: dichiarata progetto non applicato e con l'ordine di deploy (0153, 0154, poi il codice)", /PROGETTO, NON APPLICATO/.test(sql) && /ORDINE DI DEPLOY: 0153, poi questa, PRIMA del codice nuovo/.test(sql));
  const codice = sql.replace(/--[^\n]*/g, "");
  const elenco = "'manutenzione_elettrica', 'manutenzione_idraulica', 'manutenzione_edile', 'manutenzione_integrata'";
  atteso(
    "J. 0154: i due vincoli elencano gli undici settori, il profilo ne ammette 11, nessun dato viene toccato",
    codice.split(elenco).length === 3 && /cardinality\(settori\) <= 11/.test(codice) && /'ausiliariato', 'verde',/.test(codice) && !/\b(delete|truncate|insert|update|grant|revoke|policy)\b/i.test(codice),
  );
}

// ───── K. prove dello stato spento (10/12: il deploy di aced0d5 si è fermato nel prebuild con l'interruttore acceso in Production) ─────
{
  const spento = leggi("scripts/lib/interruttore-manutenzione-spento.ts").replace(/\/\/[^\n]*/g, "");
  uguale("K. le variabili della manutenzione sono due: i settori e la PVL", [...INTERRUTTORI_MANUTENZIONE], ["RADAR_SETTORI_MANUTENZIONE", "RADAR_PVL_MANUTENZIONE"]);
  atteso(
    "K. il modulo comune toglie dall'ambiente TUTTE le variabili della manutenzione e non fa altro",
    /for \(const nome of INTERRUTTORI_MANUTENZIONE\) delete process\.env\[nome\];/.test(spento) && (spento.match(/process\.env/g) ?? []).length === 1,
  );
  for (const prova of ["scripts/verifica-radar-qualita.ts", "scripts/verifica-radar-popolamento.ts", "scripts/verifica-radar-pvl.ts", "scripts/verifica-radar-c2-pvl.ts"]) {
    const primo = leggi(prova).split("\n").find((r) => /^import\b/.test(r));
    uguale(`K. ${prova}: il PRIMO import fissa l'interruttore spento`, primo, 'import "./lib/interruttore-manutenzione-spento";');
  }
}

console.log(fallimenti.length === 0 ? "\nVerifica della fase B5 (manutenzione): tutto a posto." : `\nVerifica della fase B5 (manutenzione): ${fallimenti.length} controlli falliti:\n - ${fallimenti.join("\n - ")}`);
process.exit(fallimenti.length === 0 ? 0 : 1);
