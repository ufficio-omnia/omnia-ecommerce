// Verifica di AUT-5 BIS RELEASE: baseline competitiva del Rank Tracker nel dossier del livello 2 e distribuzione delle 220 evidenze.
// Dati SINTETICI costruiti qui (nessun dato statico del report 79, nessun database, nessuna rete, nessuna chiamata a pagamento).
// Uso: npx tsx scripts/verifica-seo-aut5bis-dossier.ts → 0 se non ci sono errori.
import fs from "node:fs";
import { baselineRank, costruisciDossier, famigliaDi, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA, promptStrategia, QUOTE_DOSSIER, validaStrategia, type IngressoDossier, type InfoKeyword, type KeywordBaseline } from "../src/lib/seo-console/strategia";
import { stimaRichiesta, uscitaNelTetto } from "../src/lib/seo-console/motore/fornitori";
import type { Rilevazione, RisultatoSerp } from "../src/lib/seo-console/rank/modello";
import type { KeywordScoperta, Opportunita } from "../src/lib/seo-console/crescita";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8");

// ───── dati sintetici ─────
const OMNIA = ["omnia-ai.it"];
const CONC = [
  { nome: "Alfa", domini: ["alfa.example"] },
  { nome: "Beta", domini: ["beta.example"] },
];
const kw = (id: number, keyword: string, extra: Partial<KeywordBaseline> = {}): KeywordBaseline => ({ id, keyword, attiva: true, priorita: "P1", paese: "IT", dispositivo: "desktop", localita: null, ...extra });
const KW: KeywordBaseline[] = [
  kw(1, "software prova uno"),
  kw(2, "software prova due", { priorita: "P2" }),
  kw(3, "software prova tre"),
  kw(4, "offerta prova quattro"),
  kw(5, "offerta prova cinque"),
  kw(6, "marchio prova"),
  kw(7, "keyword disattivata", { attiva: false }),
  kw(8, "offerta prova otto", { localita: "Roma", dispositivo: "mobile" }),
];
const INFO: Record<string, InfoKeyword> = {
  "software prova uno": { gruppo: "strategica", pagina: "/software-gare-appalto" },
  "software prova due": { gruppo: "strategica", pagina: "/software-gare-appalto" },
  "software prova tre": { gruppo: "strategica", pagina: "/software-gare-appalto" },
  "offerta prova quattro": { gruppo: "strategica", pagina: "/offerta-tecnica" },
  "offerta prova cinque": { gruppo: "strategica", pagina: "/offerta-tecnica" },
  "marchio prova": { gruppo: "controllo_marchio", pagina: "/" },
  "keyword disattivata": { gruppo: "strategica", pagina: "/" },
  "offerta prova otto": { gruppo: "strategica", pagina: "/offerta-tecnica" },
};
const info = (k: string) => INFO[k] ?? { gruppo: null, pagina: null };
const org = (posizione: number, dominio: string, percorso = "/"): RisultatoSerp => ({ tipo: "organico", posizione, dominio, url: `https://www.${dominio}${percorso}?utm=x`, titolo: null });
/** riempitivo di organici generici fino alla profondità letta (qualità «valida» dai risultati salvati) */
const serp = (letti: number, propri: RisultatoSerp[]): RisultatoSerp[] => {
  const occupate = new Set(propri.map((r) => r.posizione));
  const altri = Array.from({ length: letti }, (_, i) => i + 1).filter((p) => !occupate.has(p)).map((p) => org(p, `generico${p}.example`));
  return [...propri, ...altri].sort((a, b) => a.posizione - b.posizione);
};
let n = 0;
const ril = (keywordId: number, il: string, letti: number, propri: RisultatoSerp[], extra: Partial<Rilevazione> = {}): Rilevazione =>
  ({ id: `r${++n}`, keywordId, fornitore: "dataforseo", stato: "completata", profonditaRichiesta: 100, profonditaLetta: letti, costoUsd: 0.02, errore: null, rilevataIl: il, risultati: serp(letti, propri), qualita: "valida", motivi: [], meta: null, invalidataIl: null, invalidataDa: null, motivoInvalidazione: null, ...extra }) as Rilevazione;
const RIL: Rilevazione[] = [
  // 1: OMNIA 70 sulla pagina obiettivo, Alfa 5, Beta assente; precedente più vecchia ignorata
  ril(1, "2026-12-11T10:00:00Z", 100, [org(70, "omnia-ai.it", "/software-gare-appalto"), org(5, "alfa.example", "/software/")]),
  ril(1, "2026-12-01T10:00:00Z", 100, [org(40, "omnia-ai.it", "/")]),
  // 2: OMNIA assente con profondità 93 (assenza NON conclusiva), Alfa 12 e Beta 30
  ril(2, "2026-12-11T10:00:00Z", 93, [org(12, "alfa.example", "/a"), org(30, "beta.example", "/b")]),
  // 3: solo tentativi falliti → dato non disponibile
  ril(3, "2026-12-11T10:00:00Z", 0, [], { stato: "fallita", errore: "Task completed with partial results", qualita: "errore", risultati: [] }),
  // 4: ultima INVALIDATA (con OMNIA 1, da ignorare), la precedente attendibile resta il dato storico
  ril(4, "2026-12-11T10:00:00Z", 100, [org(1, "omnia-ai.it", "/offerta-tecnica")], { invalidataIl: "2026-12-11T12:00:00Z", motivoInvalidazione: "risultati incoerenti" }),
  ril(4, "2026-12-05T10:00:00Z", 100, [org(55, "omnia-ai.it", "/guide/x"), org(8, "beta.example", "/c")]),
  // 5: solo simulata → dato non disponibile
  ril(5, "2026-12-11T10:00:00Z", 100, [org(2, "omnia-ai.it", "/offerta-tecnica")], { fornitore: "simulato" }),
  // 6: marchio con OMNIA 1 → fuori dagli indicatori non di marchio
  ril(6, "2026-12-11T10:00:00Z", 100, [org(1, "omnia-ai.it", "/")]),
  // 7: disattivata → ignorata
  ril(7, "2026-12-11T10:00:00Z", 100, [org(3, "omnia-ai.it", "/")]),
  // 8: qualità degradata → non attendibile
  ril(8, "2026-12-11T10:00:00Z", 100, [org(4, "omnia-ai.it", "/offerta-tecnica")], { qualita: "degradata", motivi: ["pochi organici"] }),
];

sezione("baseline del Rank Tracker");
const b = baselineRank(KW, RIL, CONC, OMNIA, info);
const c = b.conteggi;
prova("keyword monitorate attive (la disattivata esclusa)", c.monitorate === 7, c);
prova("non di marchio / marchio", c.strategiche === 6 && c.marchio === 1, c);
prova("attendibili: 1, 2, 4 (storico) e 6 (marchio)", c.attendibili === 4 && c.strategicheAttendibili === 3 && c.marchioAttendibili === 1, c);
prova("senza dato attendibile: fallita, simulata, degradata (3)", c.senzaDato === 3, c);
prova("OMNIA entro 100 sulle non di marchio: 1 e 4 (storico), mai la invalidata", c.omnia.top[100] === 2 && c.omnia.top[50] === 0 && c.omnia.top[3] === 0, c.omnia);
prova("valutazioni Top 100 conclusive: 1 e 4 (presenze), non la 2 (profondità 93)", c.omnia.conclusiveTop100 === 2, c.omnia);
prova("assenze solo entro profondità < 100: 1", c.omnia.assentiSottoProfondita100 === 1, c.omnia);
prova("pagina obiettivo rilevata: solo la 1", c.omnia.paginaObiettivoRilevata === 1, c.omnia);
const alfa = c.concorrenti.find((x) => x.nome === "Alfa")!;
const beta = c.concorrenti.find((x) => x.nome === "Beta")!;
prova("Alfa: Top 10 1/3, Top 20 2/3, assente 1/3", alfa.top[10] === 1 && alfa.top[20] === 2 && alfa.assenti === 1, alfa);
prova("Beta: Top 10 1/3 (dal dato storico), Top 50 2/3", beta.top[10] === 1 && beta.top[50] === 2 && beta.assenti === 1, beta);
const R = b.evidenze.filter((e) => e.id.startsWith("R"));
const Q = b.evidenze.filter((e) => e.id.startsWith("Q"));
const r = (k: string) => R.find((e) => e.testo.startsWith(`«${k}»`))?.testo ?? "";
prova("una riga R per keyword attiva", R.length === 7 && !r("keyword disattivata"), R.map((e) => e.testo.slice(0, 40)));
prova("riga R: gruppo, priorità, famiglia, pagina obiettivo", r("software prova due").includes("non di marchio · P2 · famiglia software per gare · pagina obiettivo /software-gare-appalto"), r("software prova due"));
prova("riga R: posizione OMNIA con URL compatto (senza schema, www e parametri)", r("software prova uno").includes("OMNIA AI posizione 70 con omnia-ai.it/software-gare-appalto;"), r("software prova uno"));
prova("riga R: pagina obiettivo in posizione", r("software prova uno").includes("pagina obiettivo in posizione 70"));
prova("riga R: concorrenti con posizione e URL, assenti entro la profondità", r("software prova uno").includes("Alfa 5 (alfa.example/software/)") && r("software prova uno").includes("assenti entro 100: Beta"), r("software prova uno"));
prova("riga R: data, paese, dispositivo, profondità letta", r("software prova uno").includes("rilevazione attendibile 2026-12-11 (IT, desktop, profondità letta 100)"));
prova("profondità < 100: assenza dalla Top 100 NON dimostrata", r("software prova due").includes("assente entro i primi 93 risultati letti") && r("software prova due").includes("NON è dimostrata"), r("software prova due"));
prova("fallita: dato non disponibile, mai «assente»", r("software prova tre").includes("DATO NON DISPONIBILE") && !r("software prova tre").includes("OMNIA AI assente") && r("software prova tre").includes("NON usabile (errore tecnico"), r("software prova tre"));
prova("invalidata esclusa: vale il dato storico, il tentativo è dichiarato", r("offerta prova quattro").includes("OMNIA AI posizione 55") && r("offerta prova quattro").includes("dato storico attendibile") && r("offerta prova quattro").includes("NON usabile (invalidata"), r("offerta prova quattro"));
prova("simulata ignorata: dato non disponibile", r("offerta prova cinque").includes("DATO NON DISPONIBILE") && r("offerta prova cinque").includes("mai rilevata"), r("offerta prova cinque"));
prova("degradata: dato non disponibile con il motivo", r("offerta prova otto").includes("DATO NON DISPONIBILE") && r("offerta prova otto").includes("NON usabile"), r("offerta prova otto"));
prova("marchio dichiarato", r("marchio prova").includes("· marchio · ") && r("marchio prova").includes("famiglia marchio"));
prova("Q1: conteggi e keyword senza dato elencate come NON assenze", Q[0]?.testo.includes("Senza dato attendibile: 3") && Q[0]?.testo.includes("NON assenze"), Q[0]);
prova("Q2: denominatori espliciti e profondità lette", Q[1]?.testo.includes("Top 50: 0/3, Top 100: 2/3") && Q[1]?.testo.includes("conclusive: 2/3") && Q[1]?.testo.includes("profondità lette: 93"), Q[1]);
prova("Q per ogni concorrente", Q.some((e) => e.testo.startsWith("Alfa sulle 3 keyword")) && Q.some((e) => e.testo.startsWith("Beta sulle 3 keyword")));
prova("Q per famiglia (marchio esclusa)", Q.some((e) => e.testo.startsWith("Famiglia «software per gare»: 3 keyword, 2 con dato attendibile")) && !Q.some((e) => e.testo.startsWith("Famiglia «marchio»")), Q.map((e) => e.testo.slice(0, 60)));
prova("famiglie deterministiche", famigliaDi({ gruppo: "strategica", pagina: "/settori/pulizie-sanificazione" }) === "settore pulizie-sanificazione" && famigliaDi({ gruppo: null, pagina: null }) === "fuori dalla lista strategica");
prova("stessi dati → stessa baseline (deterministica)", JSON.stringify(baselineRank(KW, [...RIL].reverse(), CONC, OMNIA, info)) === JSON.stringify(b));
const lunga = baselineRank([kw(1, "software prova uno")], [ril(1, "2026-12-11T10:00:00Z", 100, Array.from({ length: 30 }, (_, i) => org(i + 1, `c${i}.example`, `/${"x".repeat(80)}`)))], Array.from({ length: 30 }, (_, i) => ({ nome: `Concorrente numero ${i}`, domini: [`c${i}.example`] })), OMNIA, info);
prova("riga troppo lunga: accorciata e dichiarata nelle compressioni", lunga.evidenze.every((e) => e.testo.length <= 900) && lunga.compressioni.length === 1, lunga.compressioni);

sezione("distribuzione delle 220 evidenze");
const opp = (i: number): Opportunita =>
  ({ titolo: `Opportunità ${i}`, livello: "regole", evidenze: [{ fonte: "Search Console", testo: `query ${i} con 10 impressioni` }, { fonte: "Rank Tracker", testo: `keyword ${i} in posizione 15` }, { fonte: "Registro", testo: `pagina ${i}` }] }) as unknown as Opportunita;
const ING: IngressoDossier = {
  oggi: "2026-12-11T10:00:00Z",
  fonti: [],
  opportunita: Array.from({ length: 120 }, (_, i) => opp(i + 1)),
  scoperte: Array.from({ length: 30 }, (_, i) => ({ keyword: `ipotesi ${i}`, evidenze: [{ fonte: "Search Console", testo: `query ipotesi ${i}` }] }) as unknown as KeywordScoperta),
  temiConcorrenti: Array.from({ length: 60 }, (_, i) => ({ concorrente: "Alfa", area: "funzioni", testo: `tema ${i}`, fonte: null, data: "2026-12-10" })),
  pagine: [],
  piano: [],
  funzionalita: [],
  keywordMaster: [],
  esplorazioni: Array.from({ length: 50 }, (_, i) => ({ concorrente: "Beta", testo: `sezione ${i}`, url: `https://beta.example/s${i}`, data: "2026-12-10" })),
  fattiRicerca: Array.from({ length: 40 }, (_, i) => ({ testo: `fatto ${i}`, url: `https://www.anticorruzione.it/f${i}`, data: "2026-12-10" })),
  baselineRank: b,
};
const d = costruisciDossier(ING);
const conta = (p: (f: string) => boolean) => d.evidenze.filter((e) => p(e.fonte)).length;
const nRank = conta((f) => f.startsWith("Rank Tracker ·"));
const nComp = conta((f) => f.startsWith("Esplorazione concorrenti") || f.startsWith("Ricerca specialistica") || f.startsWith("Concorrenti ·"));
const nSc = d.evidenze.filter((e) => e.testo.startsWith("keyword fuori dal Master")).length;
prova("tetto di 220 evidenze rispettato", d.evidenze.length === 220, d.evidenze.length);
prova("baseline del Rank Tracker inclusa per intero", nRank === b.evidenze.length, { nRank, attese: b.evidenze.length });
prova(`Competitor Intelligence: almeno ${QUOTE_DOSSIER.concorrentiMinimo}`, nComp >= QUOTE_DOSSIER.concorrentiMinimo, nComp);
prova(`keyword fuori dal Master: almeno ${QUOTE_DOSSIER.scoperteMinimo}`, nSc >= QUOTE_DOSSIER.scoperteMinimo, nSc);
prova("il livello 1 non occupa tutti i posti", 220 - nRank - nComp - nSc < 220 - QUOTE_DOSSIER.concorrentiMinimo, { nRank, nComp, nSc });
prova("evidenze «Rank Tracker» del livello 1 non ripetute (già nelle righe R)", !d.evidenze.some((e) => e.fonte === "Rank Tracker"));
prova("identificativi unici (R…, Q…, E…)", new Set(d.evidenze.map((e) => e.id)).size === d.evidenze.length && d.evidenze.some((e) => e.id === "R1") && d.evidenze.some((e) => e.id === "Q1") && d.evidenze.some((e) => e.id === "E1"));
prova("distribuzione dichiarata", d.distribuzione?.["Rank Tracker · baseline competitiva"] === R.length && d.distribuzione?.["Rank Tracker · indicatori calcolati"] === Q.length, d.distribuzione);
prova("compressioni ed esclusioni documentate", !!d.compressioni?.some((x) => x.startsWith("livello 1:") && x.includes("escluse")) && !!d.compressioni?.some((x) => x.includes("non ripetute")), d.compressioni);
const scarsa = costruisciDossier({ ...ING, opportunita: ING.opportunita.slice(0, 5), scoperte: [], esplorazioni: [], fattiRicerca: [], temiConcorrenti: ING.temiConcorrenti.slice(0, 10) });
prova("con poche fonti nessun posto perso: tutto incluso", scarsa.evidenze.length === b.evidenze.length + 5 * 2 + 10, scarsa.evidenze.length);
const senzaBaseline = costruisciDossier({ ...ING, baselineRank: null });
prova("senza baseline: le evidenze Rank Tracker del livello 1 restano", senzaBaseline.evidenze.some((e) => e.fonte === "Rank Tracker") && senzaBaseline.evidenze.length === 220);
prova("stesso ingresso → stesso dossier", JSON.stringify(costruisciDossier(ING)) === JSON.stringify(d));

sezione("validatore e istruzioni");
const { sistema, utente } = promptStrategia(d);
prova("istruzioni: R e Q citabili, assenze entro N, indicatori da non ricalcolare", sistema.includes("R1…, Q1…") && sistema.includes("l'assenza dalla Top 100 NON è dimostrata") && sistema.includes("non ricalcolarli"));
prova("dossier: righe R e Q nel testo inviato", utente.includes('"id":"R1"') && utente.includes('"id":"Q2"'));
const idR1 = R.find((e) => e.testo.startsWith("«software prova uno»"))!.id;
const proposta = (titolo: string, motivazione: string, evidenze: string[], url = "/guide/prova-baseline") => ({ titolo, tipo: "nuovo_contenuto", urlProposto: url, keyword: null, priorita: "P1", intento: "informativo", cluster: "prova", motivazione, evidenze });
const v = validaStrategia(
  {
    opportunita: [
      proposta("Recuperare terreno su software prova uno", "OMNIA AI è in posizione 70, Alfa in posizione 5.", [idR1]),
      proposta("Indicatore dalla baseline", "Top 100: 2/3 e valutazioni conclusive 2/3.", ["Q2"], "/guide/prova-indicatore"),
      proposta("Numero inventato sulla baseline", "OMNIA AI è in posizione 37.", [idR1], "/guide/prova-inventata"),
    ],
    keywordNuove: [],
    limiti: [],
  },
  d,
  [],
  new Set(),
);
prova("proposta che cita una riga R con i suoi numeri: accettata", v.opportunita.some((o) => o.titolo.includes("software prova uno")), v.scarti);
prova("proposta che cita un indicatore Q: accettata", v.opportunita.some((o) => o.titolo.includes("Indicatore")), v.scarti);
prova("numero assente dalla riga R citata: scartata", v.scarti.some((s) => /numeri assenti/.test(JSON.stringify(s))) && !v.opportunita.some((o) => o.titolo.includes("inventato")), v.scarti);
prova("evidenza R salvata nell'opportunità senza tagli a 400", v.opportunita.find((o) => o.titolo.includes("software prova uno"))?.evidenze.some((e) => e.testo.startsWith(`${idR1}: «software prova uno»`) && e.testo.includes("assenti entro 100: Beta")), v.opportunita[0]?.evidenze);

sezione("preventivo");
// dossier pieno: 220 evidenze, baseline di 35 keyword con 7 concorrenti (righe lunghe), pagine e piano al massimo
const conc7 = Array.from({ length: 7 }, (_, i) => ({ nome: `Concorrente ${i}`, domini: [`k${i}.example`] }));
const kw35 = Array.from({ length: 35 }, (_, i) => kw(100 + i, `keyword di prova numero ${i} per il preventivo del dossier`));
const ril35 = kw35.map((k, i) => ril(k.id, "2026-12-11T10:00:00Z", 100, conc7.map((x, j) => org(j * 7 + 3, x.domini[0], `/percorso/lungo/della/pagina/${i}/${j}/${"y".repeat(30)}`))));
const bPiena = baselineRank(kw35, ril35, conc7, OMNIA, () => ({ gruppo: "strategica", pagina: "/software-gare-appalto" }));
const lungo = "x".repeat(300);
const pieno = costruisciDossier({
  ...ING,
  opportunita: Array.from({ length: 120 }, (_, i) => ({ titolo: `Opportunità ${i} ${lungo.slice(0, 90)}`, livello: "regole", evidenze: [0, 1, 2].map((j) => ({ fonte: "Search Console", testo: `${i}-${j} ${lungo}` })) }) as unknown as Opportunita),
  temiConcorrenti: ING.temiConcorrenti.map((t) => ({ ...t, testo: `${t.testo} ${lungo}` })),
  esplorazioni: ING.esplorazioni!.map((e) => ({ ...e, testo: `${e.testo} ${lungo}` })),
  fattiRicerca: ING.fattiRicerca!.map((f) => ({ ...f, testo: `${f.testo} ${lungo}` })),
  pagine: Array.from({ length: 300 }, (_, i) => ({ url: `/guide/pagina-di-prova-numero-${i}`, titolo: `Titolo della pagina di prova numero ${i} ${lungo.slice(0, 80)}` })),
  piano: Array.from({ length: 300 }, (_, i) => ({ url: `/guide/voce-${i}`, keyword: `keyword della voce ${i}` })),
  keywordMaster: Array.from({ length: 150 }, (_, i) => ({ keyword: `keyword master ${i} di prova`, priorita: "P1", cluster: "cluster di prova" })),
  baselineRank: bPiena,
});
const pp = promptStrategia(pieno);
const caratteri = pp.sistema.length + pp.utente.length;
// AUT-5 TER: l'uscita è quella che sta nel tetto per job; con la stima tarata sul collaudo reale il dossier pieno teorico non ci sta
const uscitaPiena = uscitaNelTetto("claude-fable-5-2", caratteri, 1.5, MAX_USCITA_STRATEGIA, MIN_USCITA_STRATEGIA);
const stima = uscitaPiena === null ? 0 : stimaRichiesta("claude-fable-5-2", caratteri, uscitaPiena);
console.log(`dossier pieno: ${pieno.evidenze.length} evidenze, ${caratteri} caratteri, uscita ${uscitaPiena ?? "nessuna (non parte)"}, prenotazione ${stima.toFixed(4)} USD`);
prova("dossier pieno entro 220 evidenze con la baseline completa", pieno.evidenze.length === 220 && pieno.evidenze.filter((e) => e.id.startsWith("R")).length === 35);
prova("dossier pieno teorico: o non parte (nessun costo, messaggio chiaro) o la prenotazione resta entro 1,50 USD", (uscitaPiena === null || stima <= 1.5) && /maxUscita === null\) return \{ ok: false, messaggio: `Analisi ferma: con il tetto per job/.test(fs.readFileSync("src/app/site-console/azioni/seo-strategia.ts", "utf8")), { uscitaPiena, stima });

sezione("sorgenti");
const srcStr = leggi("src/lib/seo-console/strategia.ts");
const srcCr = leggi("src/lib/seo-console/crescita-server.ts");
const srcAz = leggi("src/app/site-console/azioni/seo-strategia.ts");
prova("nessun dato statico del report 79 nel codice del dossier", !/fareappalti|edicta|easygara|get-cato|bluenext|appaltia/i.test(srcStr + srcCr) && !/report 79/i.test(srcStr + srcCr));
prova("baseline dalle stesse righe del Rank Tracker (leggiRank) e dal registro dei concorrenti attivi", /baselineRank\(rank\.keyword, rank\.rilevazioni, concorrentiAttivi/.test(srcCr) && /from\("seo_concorrenti"\)\.select\("nome, domini, stato"\)\.eq\("stato", "attivo"\)/.test(srcCr));
prova("sola lettura: nessuna scrittura nella raccolta", !/\.(insert|update|upsert|delete)\(/.test(srcCr) && !/rpc\("seo_rank_/.test(srcCr));
prova("le fonti del livello 1 restano invariate (stato della baseline solo nel dossier)", !/segna\("Rank Tracker · baseline/.test(srcCr));
prova("l'analisi strategica passa la baseline al dossier (entrambi i percorsi)", (srcAz.match(/baselineRank: baseline/g) ?? []).length === 2);
prova("distribuzione e compressioni registrate nell'ingresso del job", /distribuzione: dossier\.distribuzione/.test(srcAz) && /compressioni: \(dossier\.compressioni/.test(srcAz));
prova("criterio unico di attendibilità (attendibile tramite ultimeDi)", /ultimeDi\(rilevazioni\.filter\(\(r\) => r\.keywordId === k\.id && r\.fornitore !== "simulato"\)\)/.test(srcStr));

sezione("isolamento delle altre funzioni AI (lato server)");
const mig = leggi("supabase/migrations/0149_seo_geo_crescita.sql");
const crea = mig.slice(mig.lastIndexOf("create or replace function public.seo_job_crea"));
const srcMot = leggi("src/app/site-console/azioni/seo-motore.ts");
const srcOrc = leggi("src/lib/seo-console/motore/orchestratore.ts");
const srcEl = leggi("src/lib/seo-console/elaborazione/server.ts");
const srcRic = leggi("src/lib/seo-console/ricerca/server.ts");
const srcVis = leggi("src/lib/seo-console/visual/server.ts");
const srcGeo = leggi("src/app/site-console/azioni/seo-geo.ts") + leggi("src/app/site-console/azioni/seo-geo-intelligence.ts");
prova("categorie degli agenti: editoriale → contenuti, ricerca, strategia e concorrenti → strategia", /when p_agente in \('strategia', 'concorrenti', 'scoperta-concorrenti'\) then 'strategia'/.test(mig) && /else 'contenuti' end/.test(mig) && /when p_agente in \('ricerca', 'ricerca-notizie'\) then 'ricerca'/.test(mig));
prova("seo_job_crea (ultima definizione): tetto per categoria con margine quando il budget esiste", /if bud is not null then/.test(crea) && /budget della categoria % raggiunto \(margine esaurito\)/.test(crea) && /motore spento/.test(crea));
prova("accensione del motore a pagamento solo dopo il budget per categoria (lettura fallita = rifiuto)", /attivo && fornitore === "anthropic" && \(await leggiConfigurazione\("budget", \{\}\)\)\.revisione === null/.test(srcMot));
prova("motore editoriale: il job si crea nel database PRIMA della chiamata al modello (rifiuto = nessuna chiamata)", srcOrc.indexOf("await reg.crea(") > 0 && srcOrc.indexOf("await reg.crea(") < srcOrc.indexOf("fornitore.esegui(") && /stato: "rifiutata"/.test(srcOrc));
prova("motore editoriale ed elaborazioni passano da seo_job_crea", /rpc\("seo_job_crea"/.test(srcMot) && /rpc\("seo_job_crea"/.test(srcEl));
prova("ricerca specialistica: configurazione «ricerca» attiva + seo_job_crea prima della chiamata", /!cfg\.attivo \? \["ricerca a pagamento non autorizzata/.test(srcRic) && srcRic.indexOf('rpc("seo_job_crea"') < srcRic.indexOf("eseguiRicercaAnthropic(process.env"));
prova("Visual Design: seo_job_crea prima della generazione, chiave separata", srcVis.indexOf('rpc("seo_job_crea"') > 0 && srcVis.indexOf('rpc("seo_job_crea"') < srcVis.indexOf("generaOpenAI(process.env") && !/SEO_MOTORE_ANTHROPIC_KEY/.test(srcVis));
prova("GEO Intelligence: nessuna chiamata a modelli a pagamento nelle azioni", !/fetch\(|richiestaJson|SEO_GEO_OPENAI_KEY|SEO_GEO_PERPLEXITY_KEY|SEO_MOTORE_ANTHROPIC_KEY/.test(srcGeo));

console.log(`\n${ok} controlli superati, ${errori.length} falliti`);
for (const e of errori) console.log(`  ✗ ${e}`);
process.exit(errori.length ? 1 : 0);
