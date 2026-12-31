// Verifica di AUT-3 (Visual Design: leggibilità su smartphone, identità grafica del sito, nuove forme deterministiche, modelli di immagini,
// protezioni economiche delle figure). Nessuna chiamata a pagamento, nessun database, nessuna rete.
// Uso: npx tsx scripts/verifica-seo-aut3.ts → 0 se non ci sono errori.
import fs from "node:fs";
import { execSync } from "node:child_process";
import { PERIMETRO_AUT3, RIGHE_CSS_AUT3, righeFiguraSeo } from "./perimetro-aut3";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome
import { delTemaNatalizio } from "./perimetro-tema-natalizio"; // 22/12: tema natalizio della dashboard ammesso per nome
import { degliAllegatiChat } from "./perimetro-allegati-chat"; // 31/12: allegati della chat di gara (caso SMAC)
import { CORPO_MINIMO, COLORI_SITO, dimensioniSvg, LARGHEZZA_SVG, LARGHEZZA_SVG_MOBILE, svgDi, svgDueFormati, svgSicuro, type FormatoSvg } from "../src/lib/seo-console/visual/svg";
import { descrizioneAmmessa, descrizioneHero, numeriAmmessiDa, validaPianoVisivo, type TipoVisuale } from "../src/lib/seo-console/visual/piano";
import { CONFIG_VISUAL_PREDEFINITA, modelloAttivabile, PREZZI_IMMAGINI, promptImmagine, stimaImmagine, varianteSvg } from "../src/lib/seo-console/visual/immagini";
import { visualiValidi } from "../src/lib/seo/ambito";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8");

// Specifiche di prova: testi lunghi apposta (il caso peggiore per il ritorno a capo)
const LUNGO = "Verificare che la documentazione amministrativa sia completa, firmata digitalmente e coerente con quanto richiesto dal disciplinare";
const CAMPIONI: { tipo: TipoVisuale; specifica: unknown; nome: string }[] = [
  { nome: "processo 3", tipo: "diagramma", specifica: { passi: [{ titolo: "Lettura del disciplinare", testo: LUNGO }, { titolo: "Mappa dei criteri", testo: "Criteri e sub-criteri" }, { titolo: "Stesura" }] } },
  { nome: "processo 8", tipo: "schema", specifica: { passi: Array.from({ length: 8 }, (_, i) => ({ titolo: `Fase di lavoro molto descrittiva ${"abcdefgh"[i]}` })) } },
  { nome: "timeline", tipo: "schema", specifica: { forma: "timeline", tappe: [{ quando: "Pubblicazione del bando", titolo: "Lettura dei documenti", testo: LUNGO }, { quando: "Prima della scadenza", titolo: "Chiarimenti" }, { quando: "Scadenza", titolo: "Caricamento dell'offerta sulla piattaforma" }] } },
  { nome: "decisione", tipo: "schema", specifica: { forma: "decisione", domanda: "L'impresa possiede tutti i requisiti di capacità richiesti dal disciplinare di gara?", rami: [{ condizione: "Sì, tutti", esito: "Partecipazione in forma singola" }, { condizione: "No, in parte", esito: LUNGO }, { condizione: "No", esito: "Valutare raggruppamento o avvalimento" }] } },
  { nome: "matrice", tipo: "schema", specifica: { forma: "matrice", righe: ["Requisito posseduto", "Requisito mancante"], colonne: ["Gara strategica", "Gara non strategica"], celle: [["Partecipare con un'offerta curata", "Valutare costo e margine"], [LUNGO, "Non partecipare"]] } },
  { nome: "checklist", tipo: "checklist", specifica: { voci: [LUNGO, "Garanzia provvisoria", "Pagamento del contributo ANAC"] } },
  { nome: "tabella", tipo: "tabella", specifica: { intestazioni: ["Documento", "Chi lo firma", "Dove si carica"], righe: [["DGUE", "Legale rappresentante", "Busta amministrativa"], ["Offerta tecnica", LUNGO, "Busta tecnica"]] } },
  { nome: "confronto", tipo: "confronto", specifica: { colonne: ["Accordo quadro", "Sistema dinamico"], righe: [{ voce: "Durata", a: "Fissata nel bando", b: LUNGO }, { voce: "Nuovi operatori", a: "Non ammessi dopo l'aggiudicazione", b: "Ammessi in ogni momento" }] } },
  { nome: "infografica", tipo: "infografica", specifica: { cifre: [{ valore: "35", etichetta: "giorni per le offerte nella procedura aperta ordinaria", fatto: "f1" }, { valore: "30", etichetta: "giorni", fatto: "f2" }] } },
];

/** Corpo dei caratteri e sporgenza stimata del testo oltre la larghezza dell'SVG. */
function misura(s: string) {
  const w = dimensioniSvg(s)?.larghezza ?? 0;
  let minimo = Infinity;
  let sporgenza = 0;
  for (const m of s.matchAll(/<text x="([\d.]+)" y="[\d.]+" font-family="[^"]*" font-size="([\d.]+)" font-weight="\d+" fill="[^"]*"( text-anchor="middle")?>([^<]*)<\/text>/g)) {
    const x = Number(m[1]);
    const size = Number(m[2]);
    const len = m[4].replace(/&[a-z#0-9]+;/g, "x").length * size * (/font-weight="(7|8)00"/.test(m[0]) ? 0.58 : 0.52);
    minimo = Math.min(minimo, size);
    const destra = m[3] ? x + len / 2 : x + len;
    const sinistra = m[3] ? x - len / 2 : x;
    sporgenza = Math.max(sporgenza, destra - w, -sinistra);
  }
  return { w, minimo, sporgenza };
}

function componenti() {
  sezione("componenti: due disposizioni, leggibilità, sicurezza");
  for (const c of CAMPIONI) {
    const due = svgDueFormati(c.tipo, c.specifica, `Titolo «${c.nome}» & prova`);
    prova(`${c.nome}: due formati prodotti`, !!due);
    if (!due) continue;
    for (const f of ["desktop", "mobile"] as FormatoSvg[]) {
      const s = due[f];
      const m = misura(s);
      prova(`${c.nome}/${f}: SVG sicuro`, svgSicuro(s));
      prova(`${c.nome}/${f}: larghezza ${f === "desktop" ? LARGHEZZA_SVG : LARGHEZZA_SVG_MOBILE}`, m.w === (f === "desktop" ? LARGHEZZA_SVG : LARGHEZZA_SVG_MOBILE), m);
      prova(`${c.nome}/${f}: corpo minimo ≥ ${CORPO_MINIMO[f]}`, m.minimo >= CORPO_MINIMO[f], m);
      prova(`${c.nome}/${f}: nessun testo oltre i bordi`, m.sporgenza <= 4, m);
      prova(`${c.nome}/${f}: colori del sito, nessun blu della versione precedente`, s.includes(COLORI_SITO.primario) && !/#1f4fd1|#e8eefc|#0f1b33/i.test(s));
      if (f === "mobile" || c.tipo === "diagramma") prova(`${c.nome}/${f}: nessun testo troncato («…»)`, !s.includes("…"));
      prova(`${c.nome}/${f}: titolo escapato`, /&amp; prova/.test(s) && !/<title>[^<]*&[^a#]/.test(s));
    }
    // Leggibilità a schermo: colonna di lettura 880 px su desktop, 340 px su smartphone (corpo in pixel = unità × colonna / larghezza)
    const md = misura(due.desktop);
    const mm = misura(due.mobile);
    prova(`${c.nome}: a schermo ≥ 13 px su smartphone (340 px) e ≥ 13 px su desktop (880 px)`, (mm.minimo * 340) / LARGHEZZA_SVG_MOBILE >= 13 && (md.minimo * 880) / LARGHEZZA_SVG >= 13, { md, mm });
    prova(`${c.nome}: mobile più alto che largo o comunque verticale rispetto al desktop`, (dimensioniSvg(due.mobile)!.altezza / LARGHEZZA_SVG_MOBILE) > (dimensioniSvg(due.desktop)!.altezza / LARGHEZZA_SVG));
  }
  // Il caso del report 82 BIS: lo stesso schema desktop rimpicciolito a 335 px dava ≈ 5 px
  const vecchio = (17 * 335) / 1200;
  const nuovo = (misura(svgDi("diagramma", CAMPIONI[0].specifica, "x", "mobile")!).minimo * 335) / LARGHEZZA_SVG_MOBILE;
  prova("caso 82 BIS: corpo a schermo su smartphone almeno 2,5 volte quello di prima", nuovo >= vecchio * 2.5, { vecchio, nuovo });
  prova("varianteSvg: larghezza dichiarata dal file (640 / 1200)", varianteSvg(svgDi("checklist", { voci: ["a", "b"] }, "x", "mobile")!).larghezza === 640 && varianteSvg(svgDi("checklist", { voci: ["a", "b"] }, "x")!).larghezza === 1200);
  prova("forma sconosciuta: nessun disegno improvvisato (validazione la scarta)", validaPianoVisivo({ elementi: [{ id: "x", tipo: "schema", posizione: "dopo:0", testoAlternativo: "Schema di prova", specifica: { forma: "spirale", passi: [{ titolo: "a" }, { titolo: "b" }] } }] }, 3, new Set()).elementi.length === 0);
}

function piano() {
  sezione("piano: nuove forme validate, numeri solo verificati");
  const numeri = numeriAmmessiDa(["termine di 35 giorni"]);
  const v = validaPianoVisivo(
    {
      elementi: [
        { id: "t", tipo: "schema", posizione: "dopo:0", testoAlternativo: "Tappe della procedura", specifica: CAMPIONI[2].specifica },
        { id: "d", tipo: "schema", posizione: "dopo:1", testoAlternativo: "Albero della decisione", specifica: CAMPIONI[3].specifica },
        { id: "m", tipo: "schema", posizione: "dopo:2", testoAlternativo: "Matrice di scelta", specifica: CAMPIONI[4].specifica },
        { id: "n", tipo: "schema", posizione: "dopo:2", testoAlternativo: "Tappe con numeri", specifica: { forma: "timeline", tappe: [{ quando: "Entro 12 giorni", titolo: "a" }, { quando: "dopo", titolo: "b" }] } },
        { id: "r", tipo: "schema", posizione: "dopo:2", testoAlternativo: "Matrice incompleta", specifica: { forma: "matrice", righe: ["a"], colonne: ["b", "c"], celle: [["x", "y"]] } },
      ],
    },
    4,
    numeri,
  );
  prova("timeline, decisione e matrice valide accettate", ["t", "d", "m"].every((id) => v.elementi.some((e) => e.id === id)), v);
  prova("timeline con numero non verificato scartata", v.scarti.some((s) => s.id === "n" && /numeri non verificati/.test(s.motivo)), v.scarti);
  prova("matrice incompleta scartata", v.scarti.some((s) => s.id === "r"), v.scarti);
  const hero = descrizioneHero("Le 7 cose da sapere sul DGUE «2026» e il logo");
  prova("descrizione dell'immagine di apertura: ammessa anche con cifre o virgolette nel titolo", descrizioneAmmessa(hero) === null, hero);
  prova("descrizione di apertura: esclude i cliché (persone al computer, robot, cervelli, circuiti)", /Nessuna persona, nessun robot, nessun cervello digitale, nessun circuito/.test(hero) && !/fotografia editoriale realistica di un ufficio tecnico/.test(hero));
}

function modelli() {
  sezione("modelli di immagini e protezioni");
  prova("gpt-image-2 deprecato: non attivabile", !modelloAttivabile("gpt-image-2") && !!PREZZI_IMMAGINI["gpt-image-2"].deprecatoDal);
  prova("2.6 Sunburst e Flare attivabili", modelloAttivabile("gpt-image-2.6-sunburst") && modelloAttivabile("gpt-image-2.6-flare"));
  prova("modello sconosciuto non attivabile", !modelloAttivabile("dall-e-3") && !modelloAttivabile(""));
  prova("predefinito: simulato, 2.6 Sunburst, qualità high, tetto per pagina 1 USD", CONFIG_VISUAL_PREDEFINITA.fornitore === "simulato" && CONFIG_VISUAL_PREDEFINITA.modello === "gpt-image-2.6-sunburst" && CONFIG_VISUAL_PREDEFINITA.qualita === "high" && CONFIG_VISUAL_PREDEFINITA.tettoPerPaginaUsd === 1);
  const alta = stimaImmagine(CONFIG_VISUAL_PREDEFINITA, "16:9", 600);
  // 20/12/2026 (report 84): misurati 1372 token in uscita (high, 1536×1024) → 0,0412 USD di sola uscita; la stima deve coprirli con margine
  prova("stima high calibrata sul collaudo reale (≥ 1372 token × 30 USD/M ×1,2, ≤ 0,08 USD) ed entro il tetto per immagine", alta >= (1372 * 30 / 1e6) * 1.2 && alta <= 0.08 && alta <= CONFIG_VISUAL_PREDEFINITA.tettoPerImmagineUsd, alta);
  prova("tre immagini high stanno nel tetto per pagina", 3 * alta <= (CONFIG_VISUAL_PREDEFINITA.tettoPerPaginaUsd ?? 0), alta);
  const p = promptImmagine("scrivania");
  prova("prompt: palette del sito, niente blu/bianco, niente cliché", /#5b4bd0/.test(p) && !/blu e bianca/.test(p) && /nessun robot/.test(p) && /nessuna persona davanti a un computer/.test(p));
  const sv = leggi("src/lib/seo-console/visual/server.ts");
  prova("server: tetto PER PAGINA prima di ogni immagine a pagamento", /spesaImmaginiContenuto\(db, contenutoId\)/.test(sv) && /oltre il tetto per pagina/.test(sv));
  prova("server: spesa non leggibile → nessuna nuova generazione", /spesa === null\) return \{ ok: false/.test(sv));
  prova("server: modello deprecato rifiutato anche se salvato", /!modelloAttivabile\(cfg\.modello\)/.test(sv));
  prova("server: «Pianifica» idempotente (figure esistenti → nessun nuovo gruppo)", /\.in\("stato", \["bozza", "approvato"\]\)/.test(sv) && /nessun nuovo piano/.test(sv));
  prova("server: due varianti SVG registrate (mobile + desktop)", /varianti = \[varianteSvg\(due\.mobile\), varianteSvg\(due\.desktop\)\]/.test(sv));
  const az = leggi("src/app/site-console/azioni/seo-visual.ts");
  prova("azione: rigenerazione a pagamento solo con «RIGENERA» e stima mostrata", /!== "RIGENERA"/.test(az) && /stimaImmagine\(cfg/.test(az));
  prova("azione: attivazione rifiutata con modello deprecato", /attivo && !modelloAttivabile\(modello\)/.test(az));
  prova("nessuna chiave di altri moduli nel Visual SEO", !/OPENAI_API_KEY\b|OPENAI_IMAGE_MODEL|OPENAI_IMAGE_QUALITY/.test(sv + az + leggi("src/lib/seo-console/visual/immagini.ts")));
}

function sito() {
  sezione("sito: <picture> e dati delle figure");
  const reg = leggi("src/components/omnia-ai/seo/pagina-registro.tsx");
  prova("FiguraSeo: <picture> con <source> fino a 900 px (telefoni e tablet in verticale, stessa soglia del menu), width e height dichiarati", /<picture>/.test(reg) && /media="\(max-width: 900px\)"/.test(reg) && /width=\{mobile\.larghezza\} height=\{mobile\.altezza\}/.test(reg));
  prova("FiguraSeo: variante mobile usata solo se presente tra le varianti", /\(f\.varianti \?\? \[\]\)\.includes\(f\.mobile\.larghezza\)/.test(reg));
  const id = "11111111-1111-4111-8111-111111111111";
  const base = { id, tipo: "schema" as const, testoAlternativo: "Schema di prova", mime: "image/svg+xml" as const, larghezza: 1200, altezza: 400, varianti: [640, 1200] };
  const ok1 = visualiValidi({ immagini: [{ ...base, mobile: { larghezza: 640, altezza: 900 } }], composizione: undefined }, 3);
  prova("visualiValidi: dimensioni mobile conservate", ok1?.figure[0].mobile?.altezza === 900, ok1);
  const no = visualiValidi({ immagini: [{ ...base, mobile: { larghezza: 640.5, altezza: -3 } as unknown as { larghezza: number; altezza: number } }], composizione: undefined }, 3);
  prova("visualiValidi: dimensioni mobile non valide scartate (figura resta)", !!no && no.figure.length === 1 && no.figure[0].mobile === undefined, no);
  const vecchia = visualiValidi({ immagini: [{ ...base, varianti: [1200] }], composizione: undefined }, 3);
  prova("figure già pubblicate (solo 1200) restano valide", vecchia?.figure[0].mobile === undefined && vecchia?.figure[0].varianti?.[0] === 1200);
  const css = leggi("src/app/site-omnia-ai/omnia-ai.css");
  prova("CSS: <picture> a blocco; fondo chiaro disegnato nell'SVG (leggibile anche nel tema scuro, nessun colore fisso nel CSS)", /\.omnia-seo-figura picture \{ display: block; \}/.test(css) && CAMPIONI.every((c) => svgDi(c.tipo, c.specifica, "x", "mobile")!.includes(`<rect width="100%" height="100%" fill="${COLORI_SITO.fondo}"/>`)));
  const ins = leggi("src/lib/seo-console/visual/server.ts");
  prova("inserimento: tutte le varianti registrate (non più [1200] fisso) e dimensioni mobile lette dal file", !/varianti: svg \? \[1200\]/.test(ins) && /dimMobile\.set/.test(ins));
}

function perimetro() {
  sezione("perimetro rispetto a origin/master");
  let conMaster = true;
  try {
    execSync("git rev-parse --verify --quiet origin/master", { stdio: "ignore" });
  } catch {
    conMaster = false;
  }
  if (!conMaster) {
    // build nelle condizioni di Vercel (clone senza origin/master): i controlli sul diff si fanno in locale e sul clone pulito
    console.log("  (origin/master assente: controlli del diff saltati)");
    return;
  }
  const cambiati = execSync("git diff origin/master --name-only", { encoding: "utf8" }).split("\n").filter((x) => x && !dellaGestioneDemo(x) && !dellaFactory(x) && !delTemaNatalizio(x) && !degliAllegatiChat(x)); // 22/12: tema natalizio (scripts/perimetro-tema-natalizio.ts); 31/12: allegati della chat (scripts/perimetro-allegati-chat.ts)
  prova("solo file del perimetro AUT-3 (nessuna migrazione, nessun vercel.json, nessun altro modulo)", cambiati.every((x) => PERIMETRO_AUT3.test(x)), cambiati.filter((x) => !PERIMETRO_AUT3.test(x)));
  const figura = righeFiguraSeo();
  const diffReg = execSync("git diff origin/master -U0 -- src/components/omnia-ai/seo/pagina-registro.tsx", { encoding: "utf8" }).split("\n").filter((r) => /^[+-][^+-]/.test(r) || /^[+-]$/.test(r));
  prova("pagina pubblica: cambia SOLO la funzione FiguraSeo", diffReg.filter((r) => r.startsWith("+")).every((r) => figura.has(r.slice(1))), diffReg.filter((r) => r.startsWith("+") && !figura.has(r.slice(1))));
  const vecchio = execSync("git show origin/master:src/components/omnia-ai/seo/pagina-registro.tsx", { encoding: "utf8" }).replace(/\r\n/g, "\n");
  const i = vecchio.indexOf("\nfunction FiguraSeo(");
  const vecchiaFigura = new Set(vecchio.slice(i + 1, vecchio.indexOf("\n}\n", i) + 2).split("\n"));
  prova("pagina pubblica: le righe tolte erano solo della vecchia FiguraSeo", diffReg.filter((r) => r.startsWith("-")).every((r) => vecchiaFigura.has(r.slice(1))), diffReg.filter((r) => r.startsWith("-") && !vecchiaFigura.has(r.slice(1))));
  const diffCss = execSync("git diff origin/master -U0 -- src/app/site-omnia-ai/omnia-ai.css", { encoding: "utf8" }).split("\n").filter((r) => /^[+-]/.test(r) && !/^(\+\+\+|---) /.test(r));
  const vecchioPkg = JSON.parse(execSync("git show origin/master:package.json", { encoding: "utf8" })) as { scripts: Record<string, string> };
  const nuovoPkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as { scripts: Record<string, string>; dependencies?: unknown; devDependencies?: unknown };
  const vecchioPkgTutto = JSON.parse(execSync("git show origin/master:package.json", { encoding: "utf8" })) as Record<string, unknown>;
  const soloLivello1 = JSON.stringify({ ...nuovoPkg, scripts: { ...nuovoPkg.scripts, "verifica:livello1": "" } }) === JSON.stringify({ ...vecchioPkgTutto, scripts: { ...vecchioPkg.scripts, "verifica:livello1": "" } });
  // 20/12: AUT-3 è in produzione (d39f80e). Se origin/master contiene già AUT-3, il diff non deve più contenerla: si controlla che
  // package.json aggiunga solo la batteria di EDITORIAL FACTORY e che il CSS del sito non cambi.
  const aut3InMaster = vecchioPkg.scripts["verifica:livello1"].includes("tsx scripts/verifica-seo-aut3.ts");
  // 21/12: anche EDITORIAL FACTORY è in produzione (01226b8): da qui package.json non deve cambiare affatto rispetto a origin/master.
  if (aut3InMaster && vecchioPkg.scripts["verifica:livello1"].includes("tsx scripts/verifica-seo-factory.ts")) {
    // 22/12: tema natalizio della dashboard ammesso per nome: package.json può aggiungere SOLO la sua batteria e il CSS SOLO le sue righe
    // (tolte quelle, devono tornare identici a origin/master: scripts/perimetro-tema-natalizio.ts); finché il tema non è su master
    prova("package.json invariato rispetto a origin/master (AUT-3 e Factory già in produzione)", JSON.stringify(nuovoPkg) === JSON.stringify(vecchioPkgTutto) || delTemaNatalizio("package.json") || degliAllegatiChat("package.json"));
    prova("CSS del sito invariato rispetto a origin/master (AUT-3 già in produzione)", diffCss.length === 0 || delTemaNatalizio("src/app/site-omnia-ai/omnia-ai.css"), diffCss);
    return;
  }
  if (aut3InMaster) {
    prova("package.json: dopo AUT-3 cambia solo la catena del Livello 1, che aggiunge verifica-seo-factory", soloLivello1 && nuovoPkg.scripts["verifica:livello1"] === vecchioPkg.scripts["verifica:livello1"].replace("tsx scripts/verifica-seo-aut3.ts && ", "tsx scripts/verifica-seo-aut3.ts && tsx scripts/verifica-seo-factory.ts && "));
    prova("CSS del sito invariato rispetto a origin/master (AUT-3 già in produzione)", diffCss.length === 0, diffCss);
    return;
  }
  prova("package.json: cambia solo la catena del Livello 1, che aggiunge verifica-seo-aut3", soloLivello1 && nuovoPkg.scripts["verifica:livello1"] === vecchioPkg.scripts["verifica:livello1"].replace(" && tsx scripts/verifica-seo-09ter.ts", " && tsx scripts/verifica-seo-09ter.ts && tsx scripts/verifica-seo-aut3.ts"));
  prova("CSS: solo le tre righe delle figure aggiunte, nessuna riga tolta", diffCss.length === RIGHE_CSS_AUT3.length && diffCss.every((r) => r.startsWith("+") && RIGHE_CSS_AUT3.includes(r.slice(1))), diffCss);
}

componenti();
piano();
modelli();
sito();
perimetro();
console.log(`\nverifica-seo-aut3: ${ok} superate, ${errori.length} fallite`);
for (const e of errori) console.log(`  ✗ ${e}`);
process.exit(errori.length ? 1 : 0);
