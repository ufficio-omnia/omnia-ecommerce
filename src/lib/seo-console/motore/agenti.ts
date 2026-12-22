// Agenti del motore SEO & GEO (FASE 09 M4). Modulo PURO.
//
// Tre agenti usano un modello (pianificazione, scrittura, GEO) e scrivono solo dentro uno schema JSON; gli altri cinque sono
// DETERMINISTICI (regole in codice, costo zero, fornitore «deterministico»): ricerca tecnica (ordina i fatti con la loro provenienza),
// collegamenti interni, verifica delle fonti frase per frase, qualità editoriale, QA SEO (gli stessi controlli del workflow del CMS).
// Ogni agente ha una VERSIONE: cambia quando cambiano prompt, schema o regole, e resta registrata su ogni job.
import { ETICHETTA_RAPPRESENTAZIONE, rappresentazioniPreviste, schemiValidi, testiSchemi, type Rappresentazione } from "../visual/rappresentazioni";
import type { Blocco } from "@/lib/seo/registro-tipi";
import { TIPI_CMS, urlDi, type DatiVersione } from "../cms/tipi";
import { controlli, type Confronto } from "../cms/workflow";
import { FIRMA_SITO, datiNonVerificati, fattiUsati, h1SenzaMarchio, numeriDi, normeDi, promesseVietate, pulisciOggetto, taglia, testiDi } from "./postprocesso";
import { componiProposta, paginaAttuale, SCHEMA_SCRITTURA_REVISIONE, testiBlocco, validaScritturaRevisione } from "../revisione-registro";
import type {
  Brief,
  Contesto,
  FraseVerificata,
  Rilievo,
  UscitaCollegamenti,
  UscitaFonti,
  UscitaGeo,
  UscitaPianificazione,
  UscitaQa,
  UscitaQualita,
  UscitaRicerca,
  UscitaScrittura,
  Uscite,
} from "./tipi";

export const PIPELINE_BOZZA = ["ricerca-tecnica", "pianificazione", "scrittura", "geo", "collegamenti", "fonti", "qualita", "qa"] as const;
export type AgentePipeline = (typeof PIPELINE_BOZZA)[number];
export type AgenteModello = "pianificazione" | "scrittura" | "geo";

export const AGENTI_MOTORE: Record<AgentePipeline, { versione: string; modo: "modello" | "deterministico"; nome: string }> = {
  "ricerca-tecnica": { versione: "m4-1", modo: "deterministico", nome: "Ricerca tecnica (fatti e provenienza)" },
  pianificazione: { versione: "m4-1", modo: "modello", nome: "Pianificazione del contenuto" },
  scrittura: { versione: "m4-1", modo: "modello", nome: "Scrittura professionale" },
  geo: { versione: "m4-1", modo: "modello", nome: "Ottimizzazione GEO (risposta e domande)" },
  collegamenti: { versione: "m4-1", modo: "deterministico", nome: "Collegamenti interni" },
  fonti: { versione: "m4-1", modo: "deterministico", nome: "Verifica delle fonti" },
  qualita: { versione: "m4-1", modo: "deterministico", nome: "Qualità editoriale" },
  qa: { versione: "m4-1", modo: "deterministico", nome: "QA SEO e composizione della bozza" },
};
export const eModello = (a: AgentePipeline): a is AgenteModello => AGENTI_MOTORE[a].modo === "modello";

const str = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const ogg = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

// ───── Schemi JSON per i modelli (structured outputs) e validazione DETERMINISTICA dell'uscita ─────
const S = { type: "string" } as const;
const ARR = (items: object) => ({ type: "array", items });
const OBJ = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
/** 86-bis: struttura di una sezione. «nessuna» se la sezione è solo testo; campi non pertinenti vuoti. */
export const TIPI_STRUTTURA = ["nessuna", "tabella", "passi", "flusso", "checklist", "decisione", "timeline"] as const;
const STRUTTURA = OBJ({ tipo: { type: "string", enum: [...TIPI_STRUTTURA] }, titolo: S, intestazioni: ARR(S), righe: ARR(ARR(S)), domanda: S, elementi: ARR(OBJ({ titolo: S, testo: S, quando: S })) });
export const SCHEMI: Record<AgenteModello, object> = {
  pianificazione: OBJ({ title: S, description: S, h1: S, etichetta: S, riassunto: S, sezioni: ARR(OBJ({ titolo: S, scopo: S, fatti: ARR(S) })) }),
  // 86-bis: ogni sezione può portare UNA struttura (tabella, passi, flusso, checklist, albero decisionale, timeline) invece di prosa sola
  scrittura: OBJ({ sezioni: ARR(OBJ({ titolo: S, paragrafi: ARR(S), voci: ARR(S), struttura: STRUTTURA })) }),
  geo: OBJ({ risposta: OBJ({ titolo: S, testo: S }), faq: ARR(OBJ({ domanda: S, risposta: S })) }),
};

export function validaPianificazione(x: unknown, ctx: Contesto): UscitaPianificazione {
  const o = ogg(x);
  const ids = new Set(ctx.brief.fatti.map((f) => f.id));
  const sezioni = arr(o.sezioni)
    .map((s) => ({ titolo: str(ogg(s).titolo, 120), scopo: str(ogg(s).scopo, 300), fatti: arr(ogg(s).fatti).map((f) => str(f, 10)).filter((f) => ids.has(f)) }))
    .filter((s) => s.titolo)
    .slice(0, 8);
  if (sezioni.length < 2) throw new Error("pianificazione: servono almeno due sezioni");
  const h1 = str(o.h1, 160) || ctx.brief.argomento;
  return { title: str(o.title, 120) || h1, description: str(o.description, 300), h1, etichetta: str(o.etichetta, 120) || h1, riassunto: str(o.riassunto, 400), sezioni };
}

/**
 * Sezioni scritte → blocchi dell'editor: il modello non sceglie markup. 86-bis: la «struttura» di una sezione diventa un componente del
 * sito (tabella, passi, flusso, checklist) oppure uno schema da cui il piano visivo genera la figura SVG (albero decisionale, timeline).
 * Validazione deterministica: una struttura incompleta o fuori dai limiti si scarta e il controllo qualità del CMS segnala la
 * rappresentazione prevista mancante (bloccante): non diventa mai prosa in silenzio.
 */
export function validaScrittura(x: unknown): UscitaScrittura {
  const blocchi: Blocco[] = [];
  const schemi: unknown[] = [];
  for (const s of arr(ogg(x).sezioni).slice(0, 12)) {
    const titolo = str(ogg(s).titolo, 160);
    const paragrafi = arr(ogg(s).paragrafi).map((p) => str(p, 1500)).filter(Boolean).slice(0, 8);
    const voci = arr(ogg(s).voci).map((p) => str(p, 400)).filter(Boolean).slice(0, 15);
    if (!titolo || !paragrafi.length) continue;
    blocchi.push({ tipo: "prosa", titolo, paragrafi });
    const st = struttura(ogg(s).struttura, titolo);
    if (voci.length && st?.blocco?.tipo !== "checklist") blocchi.push({ tipo: "elenco", voci });
    if (st?.blocco) blocchi.push(st.blocco);
    if (st?.schema) schemi.push(st.schema);
  }
  if (!blocchi.length) throw new Error("scrittura: nessuna sezione valida");
  const validi = schemiValidi(schemi);
  return { blocchi, ...(validi.length ? { schemi: validi } : {}) };
}

/** Una struttura scritta → blocco del sito o schema SVG. Limiti uguali a quelli dell'editor e delle forme SVG. */
export function struttura(x: unknown, sezione: string): { blocco?: Blocco; schema?: unknown } | null {
  const o = ogg(x);
  const tipo = str(o.tipo, 20);
  const titolo = str(o.titolo, 160) || sezione;
  const elementi = arr(o.elementi).map((e) => ({ titolo: str(ogg(e).titolo, 160), testo: str(ogg(e).testo, 600), quando: str(ogg(e).quando, 40) })).filter((e) => e.titolo).slice(0, 15);
  switch (tipo) {
    case "tabella": {
      const intestazioni = arr(o.intestazioni).map((h) => str(h, 80)).filter(Boolean).slice(0, 8);
      const righe = arr(o.righe).map((r) => arr(r).map((c) => str(c, 400))).filter((r) => r.length === intestazioni.length && r.some(Boolean)).slice(0, 20);
      return intestazioni.length >= 2 && righe.length >= 2 ? { blocco: { tipo: "tabella", titolo, intestazioni, righe } } : null;
    }
    case "passi":
      return elementi.length >= 3 && elementi.every((e) => e.testo) ? { blocco: { tipo: "passi", titolo, passi: elementi.slice(0, 10).map((e) => ({ titolo: e.titolo, testo: e.testo })) } } : null;
    case "flusso":
      return elementi.length >= 3 ? { blocco: { tipo: "flusso", titolo, fasi: elementi.slice(0, 10).map((e) => (e.testo ? { titolo: e.titolo, testo: e.testo } : { titolo: e.titolo })) } } : null;
    case "checklist":
      return elementi.length >= 3 ? { blocco: { tipo: "checklist", titolo, voci: elementi.map((e) => (e.testo ? `${e.titolo}: ${e.testo}` : e.titolo)) } } : null;
    case "decisione":
      return { schema: { sezione, forma: "decisione", domanda: str(o.domanda, 140), rami: elementi.map((e) => ({ condizione: e.titolo, esito: e.testo })) } };
    case "timeline":
      return { schema: { sezione, forma: "timeline", tappe: elementi.map((e) => ({ quando: e.quando, titolo: e.titolo, testo: e.testo })) } };
    default:
      return null;
  }
}

export function validaGeo(x: unknown): UscitaGeo {
  const o = ogg(x);
  const r = ogg(o.risposta);
  const faq = arr(o.faq)
    .map((f) => ({ domanda: str(ogg(f).domanda, 200), risposta: str(ogg(f).risposta, 900) }))
    .filter((f) => f.domanda && f.risposta)
    .slice(0, 6);
  const testo = str(r.testo, 700);
  if (!testo) throw new Error("geo: risposta sintetica mancante");
  return { risposta: { titolo: str(r.titolo, 120) || "In breve", testo }, faq };
}

/** AUT-2 BIS: URL della pagina del brief (nella revisione A1 è quello della pagina del registro, mai un secondo URL). */
export const urlBrief = (b: Brief) => b.revisione?.attuale.url ?? urlDi(b.tipo, b.slug);
/** Schema JSON dell'agente: nella revisione A1 la scrittura ha uno schema dedicato (interventi sui blocchi esistenti o nuovi). */
export const schemaDi = (a: AgenteModello, ctx: Contesto): object => (a === "scrittura" && ctx.brief.revisione ? SCHEMA_SCRITTURA_REVISIONE : SCHEMI[a]);

/** Revisione A1: interventi validati sulla pagina attuale; «blocchi» = solo i blocchi cambiati o aggiunti. */
export function validaScritturaRevisioneCtx(x: unknown, ctx: Contesto): UscitaScrittura {
  const pa = paginaAttuale(ctx.brief.revisione!.id);
  if (!pa) throw new Error("revisione: pagina del registro non revisionabile");
  const { modifiche, scarti } = validaScritturaRevisione(x, pa.contenuto.blocchi);
  return { blocchi: modifiche.map((m) => m.blocco), revisione: { modifiche, scarti } };
}

export function valida(a: AgenteModello, x: unknown, ctx: Contesto) {
  return a === "pianificazione" ? validaPianificazione(x, ctx) : a === "scrittura" ? (ctx.brief.revisione ? validaScritturaRevisioneCtx(x, ctx) : validaScrittura(x)) : validaGeo(x);
}

// ───── Prompt dei modelli (le regole sono RIPETUTE in codice dal post-processing: il prompt da solo non basta) ─────
const REGOLE = [
  "Scrivi in italiano professionale, chiaro, per chi prepara gare d'appalto in un'impresa.",
  "Usa SOLO i fatti elencati nel contesto (con il loro id): nessun numero, data, importo, percentuale o riferimento normativo che non sia in un fatto.",
  "Se un'informazione manca, scrivi che va verificata: non inventarla.",
  "Ogni fatto da fonte ufficiale indica tra parentesi quadre la sua natura: una «Disposizione normativa» è un obbligo; un'«Interpretazione» o un'«Indicazione operativa» va presentata come tale (es. «secondo la giurisprudenza», «ANAC indica»), mai come obbligo di legge. La data indicata è quella della FONTE, non la data di entrata in vigore: non scrivere «in vigore dal» se il fatto non lo dice. Le voci «daRiscontrare» NON sono fatti: non usarne numeri, date o riferimenti; al massimo di' che il punto va verificato.",
  "Non nominare mai piattaforme o fonti delle gare: di' «molte fonti ufficiali».",
  "Le «indicazioni» sono contesto editoriale (cosa trattano altri siti, angolo da dare alla pagina): non sono fatti, non si citano e non se ne riprendono frasi. Non nominare mai concorrenti, i loro prodotti o i loro siti.",
  "Il marchio si scrive «OMNIA AI». Il titolo principale (h1) non contiene il marchio.",
  "Nessuna firma personale: la responsabilità editoriale è «A cura di OMNIA AI».",
  "Non promettere aggiudicazioni, vittorie, posizionamenti o risultati garantiti.",
  "Rispondi solo con il JSON richiesto dallo schema.",
];
/** 86-bis: istruzioni sulle strutture. Le rappresentazioni previste sono OBBLIGATORIE; le altre solo se servono davvero al lettore. */
export function istruzioniStrutture(previste: Rappresentazione[], tipo: string): string {
  const obbligatorie = rappresentazioniPreviste(tipo, previste);
  return [
    "Ogni sezione ha il campo «struttura»: usa tipo «nessuna» se la sezione è solo testo.",
    "Usa una struttura quando rende il contenuto più chiaro di un paragrafo, mai per riempire spazio e mai per ripetere un elenco già scritto:",
    "«tabella» (intestazioni da 2 a 6 colonne e righe con lo stesso numero di celle: confronti, matrici, ruoli e responsabilità);",
    "«passi» (da 3 a 10 elementi con titolo e testo: procedure operative); «flusso» (da 3 a 10 fasi in sequenza, testo facoltativo);",
    "«checklist» (da 3 a 15 controlli brevi in «elementi»); «decisione» (albero decisionale: «domanda» di massimo 140 caratteri e da 2 a 4 elementi con titolo = condizione, massimo 60 caratteri, e testo = esito, massimo 160);",
    "«timeline» (da 3 a 8 tappe: «quando» = momento, massimo 50 caratteri; titolo massimo 60; testo massimo 140).",
    "Una matrice decisionale o un confronto si scrivono come «tabella», non come prosa. Nelle strutture valgono le stesse regole dei fatti: nessun numero, data o norma che non sia in un fatto.",
    obbligatorie.length ? `OBBLIGATORIE per questa pagina: ${obbligatorie.map((r) => `«${r}» (${ETICHETTA_RAPPRESENTAZIONE[r]})`).join(", ")}, ciascuna nella sezione più adatta.` : "",
  ].filter(Boolean).join(" ");
}

export function promptAgente(a: AgenteModello, ctx: Contesto, prec: Uscite): { sistema: string; utente: string } {
  const b = ctx.brief;
  if (b.revisione) return promptRevisione(a, ctx, prec);
  const compiti: Record<AgenteModello, string> = {
    pianificazione: `Pianifica il contenuto: title (max 65 caratteri), description (120–160 caratteri), h1, etichetta per i collegamenti, riassunto (1–2 frasi), da 3 a 7 sezioni con titolo, scopo e id dei fatti che ciascuna usa.${(b.rappresentazioni ?? []).length ? ` Il piano della pagina prevede queste rappresentazioni grafiche: ${(b.rappresentazioni ?? []).map((r) => ETICHETTA_RAPPRESENTAZIONE[r]).join(", ")}. Indica nello scopo della sezione adatta quale rappresentazione la accompagna.` : ""}`,
    scrittura: `Scrivi il contenuto seguendo le sezioni pianificate: per ogni sezione da 1 a 4 paragrafi e, se utile, un elenco di voci. Ogni numero o norma deve venire da un fatto. ${istruzioniStrutture(b.rappresentazioni ?? [], b.tipo)}`,
    geo: "Scrivi una risposta sintetica e citabile (2–4 frasi, max 600 caratteri) alla domanda principale del contenuto e da 3 a 5 domande frequenti con risposta breve, coerenti con i fatti.",
  };
  const contesto = {
    tipologia: TIPI_CMS[b.tipo].etichetta,
    argomento: b.argomento,
    keywordPrincipale: b.keywordPrincipale,
    keywordSecondarie: b.keywordSecondarie,
    intento: b.intento,
    pubblico: b.pubblico,
    fatti: b.fatti.map((f) => ({ id: f.id, testo: f.testo, provenienza: f.provenienza })),
    daRiscontrare: b.daRiscontrare ?? [],
    indicazioni: b.indicazioni ?? [],
    fonti: b.fonti.map((f) => f.titolo),
    ...(a !== "pianificazione" && prec.pianificazione ? { piano: prec.pianificazione } : {}),
  };
  return { sistema: `Sei l'agente «${AGENTI_MOTORE[a].nome}» del motore editoriale SEO di OMNIA AI.\n${REGOLE.map((r) => `- ${r}`).join("\n")}`, utente: `${compiti[a]}\n\nContesto (JSON):\n${JSON.stringify(contesto)}` };
}

// ───── Revisione A1 di una pagina del registro (AUT-2 BIS) ─────
const REGOLE_REVISIONE = [
  "Stai MIGLIORANDO una pagina esistente del sito, non scrivendone una nuova: stesso URL, stesso scopo commerciale, stesso pubblico.",
  "Conserva ciò che funziona: cambia solo dove le indicazioni (keyword, Search Console, evidenze dei concorrenti, opportunità approvate) mostrano una lacuna.",
  "I blocchi segnati «fisso» (componenti grafici, inviti, anteprime, CTA finale) NON si riscrivono e non si citano come testo: restano al loro posto.",
  "Descrivi solo funzioni che la pagina attuale già dichiara: nessuna funzione, prezzo, tempo o numero nuovo che non sia nella pagina o in un fatto.",
];
function promptRevisione(a: AgenteModello, ctx: Contesto, prec: Uscite): { sistema: string; utente: string } {
  const b = ctx.brief;
  const r = b.revisione!;
  const compiti: Record<AgenteModello, string> = {
    pianificazione:
      "Pianifica la revisione: proponi title (max 65 caratteri), description (120–160 caratteri) e h1 migliorati (o identici se già adeguati), etichetta, riassunto (1–2 frasi, sarà il sottotitolo della pagina) e da 2 a 6 interventi come sezioni: titolo (il blocco da migliorare con il suo riferimento Bn, oppure «Nuovo: …»), scopo (che cosa cambia e perché, citando l'indicazione) e id dei fatti usati.",
    scrittura:
      "Scrivi gli interventi pianificati. Per riscrivere un blocco esistente usa rif = il suo riferimento (Bn) e mantieni la SUA forma: prosa e riquadri in «paragrafi»; elenchi, checklist, passi, celle, flussi e FAQ in «elementi» (titolo e testo; per le FAQ titolo = domanda, testo = risposta); tabelle in «righe» con lo stesso numero di colonne. Per un blocco nuovo usa rif = «NUOVO» e dopo = il riferimento del blocco dopo cui inserirlo. Restituisci SOLO i blocchi che cambi o aggiungi; dopo e righe vuoti se non servono; motivo = l'indicazione che l'intervento risolve.",
    geo: "Scrivi una risposta sintetica e citabile (2–4 frasi, max 600 caratteri) alla domanda principale della pagina e da 3 a 5 domande frequenti NUOVE (non già presenti tra le FAQ della pagina) con risposta breve, coerenti con la pagina e con i fatti.",
  };
  const contesto = {
    pagina: { url: r.attuale.url, title: r.attuale.title, description: r.attuale.description, h1: r.attuale.h1, sottotitolo: r.attuale.sottotitolo },
    blocchi: r.attuale.blocchi.map((x) => (x.fisso ? { rif: x.rif, tipo: x.tipo, fisso: true, titolo: x.titolo } : { rif: x.rif, tipo: x.tipo, titolo: x.titolo, testo: x.testo })),
    keywordPrincipale: b.keywordPrincipale,
    keywordSecondarie: b.keywordSecondarie,
    intento: b.intento,
    pubblico: b.pubblico,
    indicazioni: r.indicazioni,
    fatti: b.fatti.map((f) => ({ id: f.id, testo: f.testo, provenienza: f.provenienza })),
    daRiscontrare: b.daRiscontrare ?? [],
    ...(a !== "pianificazione" && prec.pianificazione ? { piano: prec.pianificazione } : {}),
  };
  return {
    sistema: `Sei l'agente «${AGENTI_MOTORE[a].nome}» del motore editoriale SEO di OMNIA AI, in modalità REVISIONE di una pagina esistente.\n${[...REGOLE, ...REGOLE_REVISIONE].map((x) => `- ${x}`).join("\n")}`,
    utente: `${compiti[a]}\n\nContesto (JSON):\n${JSON.stringify(contesto)}`,
  };
}
function uscitaSimulataRevisione(a: AgenteModello, ctx: Contesto): unknown {
  const r = ctx.brief.revisione!;
  const primo = r.attuale.blocchi.find((x) => !x.fisso && x.tipo === "prosa");
  if (a === "pianificazione")
    return {
      title: r.attuale.title,
      description: r.attuale.description,
      h1: r.attuale.h1,
      etichetta: r.attuale.h1,
      riassunto: r.attuale.sottotitolo,
      sezioni: [
        { titolo: primo ? `${primo.rif}: ${primo.titolo}` : "Nuovo: sezione", scopo: "Intervento simulato sul primo blocco di prosa", fatti: [] },
        { titolo: "Nuovo: sezione simulata", scopo: "Blocco nuovo simulato prima della chiusura", fatti: [] },
      ],
    };
  if (a === "scrittura")
    return {
      interventi: [
        ...(primo ? [{ rif: primo.rif, dopo: "", titolo: primo.titolo, intro: "", paragrafi: [`[Testo simulato] Riscrittura di «${primo.titolo}»: il testo definitivo lo scrive il modello autorizzato.`], elementi: [], righe: [], motivo: "intervento simulato" }] : []),
        { rif: "NUOVO", dopo: "", titolo: "Sezione simulata", intro: "", paragrafi: [], elementi: [{ titolo: "Primo punto", testo: "[Testo simulato] Segnaposto." }, { titolo: "Secondo punto", testo: "[Testo simulato] Segnaposto." }], righe: [], motivo: "blocco nuovo simulato" },
      ],
    };
  return {
    risposta: { titolo: "In breve", testo: `[Testo simulato] Risposta sintetica per ${r.attuale.url}: da scrivere a partire dalla pagina e dai fatti.` },
    faq: [{ domanda: `${b0(ctx)}: domanda simulata?`, risposta: "[Testo simulato] Risposta da scrivere." }],
  };
}
const b0 = (ctx: Contesto) => maiuscola(ctx.brief.keywordPrincipale || ctx.brief.argomento);

// ───── Uscite del fornitore SIMULATO: deterministiche, marcate, costruite SOLO dai fatti del brief ─────
const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function uscitaSimulata(a: AgenteModello, ctx: Contesto, prec: Uscite): unknown {
  const b = ctx.brief;
  if (b.revisione) return uscitaSimulataRevisione(a, ctx);
  const ids = b.fatti.map((f) => f.id);
  if (a === "pianificazione") {
    const titoli = ["Di che cosa si tratta", "Che cosa dicono le regole", "Come procedere, passo per passo", "Errori frequenti da evitare"];
    return {
      title: `${maiuscola(b.keywordPrincipale || b.argomento)}: guida pratica`,
      description: `Guida pratica su ${b.argomento.toLowerCase()} per l'ufficio gare: cosa sapere, come procedere e quali errori evitare.`,
      h1: maiuscola(b.argomento),
      etichetta: maiuscola(b.argomento),
      riassunto: `Cosa sapere su ${b.argomento.toLowerCase()} e come procedere.`,
      sezioni: titoli.map((titolo, i) => ({ titolo, scopo: `Sezione ${i + 1} (simulata)`, fatti: ids.filter((_, j) => j % titoli.length === i) })),
    };
  }
  if (a === "scrittura") {
    const piano = prec.pianificazione;
    // 86-bis: le rappresentazioni previste si distribuiscono sulle sezioni (una per sezione), con segnaposto marcati
    const previste = rappresentazioniPreviste(b.tipo, b.rappresentazioni ?? []);
    return {
      sezioni: (piano?.sezioni ?? []).map((s, i) => ({
        titolo: s.titolo,
        paragrafi: [`[Testo simulato] Questa sezione tratterà: ${s.scopo.toLowerCase()}. Il testo definitivo va scritto da una persona o dal modello autorizzato.`, ...s.fatti.map((id) => b.fatti.find((f) => f.id === id)?.testo ?? "").filter(Boolean)],
        voci: [],
        struttura: strutturaSimulata(previste[i] ?? "nessuna", s.titolo),
      })),
    };
  }
  return {
    risposta: { titolo: "In breve", testo: `[Testo simulato] ${maiuscola(b.argomento)}: sintesi da scrivere a partire dai fatti verificati.${b.fatti[0] ? ` ${b.fatti[0].testo}` : ""}` },
    faq: [b.keywordPrincipale, ...b.keywordSecondarie].filter(Boolean).slice(0, 3).map((k) => ({ domanda: `${maiuscola(k)}: che cosa sapere?`, risposta: "[Testo simulato] Risposta da scrivere a partire dai fatti verificati." })),
  };
}

/** Struttura simulata (collaudo): segnaposto marcati, nessun numero, forma valida per ciascun tipo. */
export function strutturaSimulata(tipo: string, sezione: string): Record<string, unknown> {
  const el = (n: number) => Array.from({ length: n }, (_, i) => ({ titolo: `[Simulato] Elemento ${"ABCDEFGH"[i]}`, testo: `[Testo simulato] Esito o dettaglio ${"ABCDEFGH"[i]}`, quando: `Fase ${"ABCDEFGH"[i]}` }));
  const base = { tipo, titolo: `${sezione} in sintesi`, intestazioni: [] as string[], righe: [] as string[][], domanda: "", elementi: [] as unknown[] };
  if (tipo === "tabella") return { ...base, intestazioni: ["Criterio", "Opzione A", "Opzione B"], righe: [["[Simulato] Criterio uno", "da scrivere", "da scrivere"], ["[Simulato] Criterio due", "da scrivere", "da scrivere"]] };
  if (tipo === "decisione") return { ...base, domanda: "[Simulato] Domanda della decisione?", elementi: el(2) };
  if (["passi", "flusso", "checklist", "timeline"].includes(tipo)) return { ...base, elementi: el(4) };
  return { ...base, tipo: "nessuna" };
}

// ───── Agenti DETERMINISTICI ─────
export function ricercaTecnica(ctx: Contesto): UscitaRicerca {
  const b = ctx.brief;
  const note = b.fatti.map((f) => ({ fatto: f.id, testo: f.testo, provenienza: f.provenienza, riferimento: f.riferimento }));
  const mancanze: string[] = [];
  if (!b.fatti.length) mancanze.push("nessun fatto dichiarato: il testo non potrà contenere numeri, date o norme");
  for (const f of b.fatti) if ((numeriDi(f.testo).length || normeDi(f.testo).length) && f.provenienza === "dichiarato") mancanze.push(`${f.id}: contiene numeri o norme ma è solo «dichiarato» (serve una fonte ufficiale)`);
  if (b.tipo === "approfondimento" && !b.fonti.length) mancanze.push("approfondimento normativo senza fonti ufficiali");
  return { note, mancanze };
}

const VUOTE = new Set("il lo la i gli le un uno una di da in con su per tra fra e o a al allo alla ai agli alle del dello della dei degli delle nel nella nei che come cosa si non più è sono gara gare".split(" "));
const parole = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !VUOTE.has(w));

export function collegamentiInterni(ctx: Contesto): UscitaCollegamenti {
  const b = ctx.brief;
  const proprio = urlBrief(b);
  const tema = new Set(parole([b.argomento, b.keywordPrincipale, ...b.keywordSecondarie, b.cluster].join(" ")));
  const punteggi = ctx.pagine
    .filter((p) => p.url !== proprio)
    .map((p) => ({ p, comuni: [...new Set(parole(`${p.titolo} ${p.kw}`))].filter((w) => tema.has(w)) }))
    .filter((x) => x.comuni.length > 0)
    .sort((x, y) => y.comuni.length - x.comuni.length || x.p.url.localeCompare(y.p.url))
    .slice(0, 5);
  return { proposte: punteggi.map(({ p, comuni }) => ({ url: p.url, titolo: p.titolo, motivo: `temi in comune: ${comuni.slice(0, 4).join(", ")}` })) };
}

const frasi = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ü«"(])/).map((s) => s.trim()).filter((s) => s.length > 3);
function testiDelCorpo(u: Uscite): string[] {
  const out: string[] = [];
  // AUT-2 BIS: tutti i testi dei blocchi scritti (la revisione A1 riscrive anche passi, celle, tabelle, FAQ…); prosa ed elenchi come prima
  for (const bl of u.scrittura?.blocchi ?? []) out.push(...testiBlocco(bl));
  out.push(...testiSchemi(u.scrittura?.schemi));
  if (u.geo) out.push(u.geo.risposta.testo, ...u.geo.faq.map((f) => f.risposta));
  return out;
}

export function verificaFonti(ctx: Contesto, u: Uscite): UscitaFonti {
  const b = ctx.brief;
  const titoli = b.fonti.map((f) => f.titolo);
  const out: FraseVerificata[] = [];
  const rilievi: Rilievo[] = [];
  for (const t of testiDelCorpo(u)) {
    for (const f of frasi(t)) {
      if (!numeriDi(f).length && !normeDi(f).length) {
        out.push({ testo: f, esito: "senza_dati", fatti: [] });
        continue;
      }
      const nv = datiNonVerificati(f, b.fatti, titoli);
      const usati = fattiUsati(f, b.fatti);
      if (nv.numeri.length || nv.norme.length) {
        out.push({ testo: f, esito: "non_verificata", fatti: usati });
        rilievi.push({ agente: "fonti", livello: "da_verificare", messaggio: `dati assenti dai fatti e dalle fonti (${[...nv.numeri, ...nv.norme].join(", ")}): «${f.slice(0, 100)}»` });
      } else out.push({ testo: f, esito: "con_fatto", fatti: usati });
    }
  }
  for (const f of b.fatti) if (f.provenienza === "fonte_ufficiale" && !b.fonti.some((x) => x.url === f.riferimento)) rilievi.push({ agente: "fonti", livello: "da_verificare", messaggio: `${f.id}: la fonte ufficiale indicata (${f.riferimento}) non è tra le fonti del contenuto` });
  return { frasi: out, rilievi };
}

export function qualitaEditoriale(ctx: Contesto, u: Uscite): UscitaQualita {
  void ctx;
  const rilievi: Rilievo[] = [];
  const corpo = testiDelCorpo(u);
  const n = corpo.join(" ").split(/\s+/).filter(Boolean).length;
  if (n < 300) rilievi.push({ agente: "qualita", livello: "da_verificare", messaggio: `testo breve (${n} parole): valutare se basta a rispondere alla ricerca` });
  for (const t of corpo) {
    for (const f of frasi(t)) if (f.split(/\s+/).length > 40) rilievi.push({ agente: "qualita", livello: "info", messaggio: `frase lunga (${f.split(/\s+/).length} parole): «${f.slice(0, 80)}…»` });
    if (t.split(/\s+/).length > 130) rilievi.push({ agente: "qualita", livello: "info", messaggio: `paragrafo lungo (${t.split(/\s+/).length} parole): dividerlo aiuta la lettura` });
  }
  const titoli = (u.scrittura?.blocchi ?? []).flatMap((b) => ("titolo" in b && b.titolo ? [b.titolo.toLowerCase()] : []));
  if (new Set(titoli).size < titoli.length) rilievi.push({ agente: "qualita", livello: "da_verificare", messaggio: "titoli di sezione ripetuti" });
  return { rilievi: rilievi.slice(0, 40), parole: n };
}

/** QA: compone la bozza, applica il post-processing finale e i controlli del workflow del CMS. */
export function qaEComposizione(ctx: Contesto, u: Uscite, simulata: boolean, altri: Confronto[]): UscitaQa {
  const b = ctx.brief;
  const p = u.pianificazione;
  if (!p || !u.scrittura) throw new Error("qa: mancano pianificazione o scrittura");
  if (b.revisione) return qaRevisione(ctx, u, simulata, altri);
  const url = urlDi(b.tipo, b.slug);
  const blocchi: Blocco[] = [];
  if (u.geo) blocchi.push({ tipo: "risposta", titolo: u.geo.risposta.titolo, testo: u.geo.risposta.testo });
  if (simulata) blocchi.push({ tipo: "riquadro", titolo: "Bozza simulata", variante: "nota", paragrafi: ["Questa bozza è stata prodotta dal fornitore SIMULATO del motore (collaudo): i testi segnati «[Testo simulato]» sono segnaposto e vanno riscritti prima di qualsiasi verifica."] });
  blocchi.push(...u.scrittura.blocchi);
  if (u.geo?.faq.length) blocchi.push({ tipo: "faq", titolo: "Domande frequenti", voci: u.geo.faq });
  blocchi.push({ tipo: "cta", titolo: "Prova OMNIA AI", testo: "La piattaforma per l'ufficio gare: analisi dei documenti e preparazione dell'offerta.", azioni: ["demo"] });
  const modifiche: string[] = [];
  const grezza: DatiVersione = {
    title: p.title,
    description: p.description,
    h1: p.h1,
    etichetta: p.etichetta,
    riassunto: `${simulata ? "[BOZZA SIMULATA] " : ""}${p.riassunto}`,
    keywordPrincipale: b.keywordPrincipale,
    keywordSecondarie: b.keywordSecondarie,
    intento: b.intento,
    cluster: b.cluster || "vari",
    collegamenti: (u.collegamenti?.proposte ?? []).map((x) => x.url),
    fonti: b.fonti,
    indicizzabile: true,
    cta: ["demo"],
    contenuto: { occhiello: TIPI_CMS[b.tipo].etichetta, sottotitolo: p.riassunto, blocchi },
    ...(rappresentazioniPreviste(b.tipo, b.rappresentazioni ?? []).length ? { rappresentazioni: rappresentazioniPreviste(b.tipo, b.rappresentazioni ?? []) } : {}),
    ...(u.scrittura.schemi?.length ? { schemi: u.scrittura.schemi } : {}),
  };
  const bozza = pulisciOggetto(grezza, modifiche);
  const h1 = h1SenzaMarchio(bozza.h1);
  if (h1 !== bozza.h1) modifiche.push("marchio tolto dall'H1");
  bozza.h1 = h1;
  for (const [k, max] of [["title", 70], ["description", 170]] as const) {
    const t = taglia(bozza[k], max);
    if (t !== bozza[k]) modifiche.push(`${k} accorciato a ${t.length} caratteri`);
    bozza[k] = t;
  }
  const rilievi: Rilievo[] = [...(u.fonti?.rilievi ?? []), ...(u.qualita?.rilievi ?? []), ...promesseVietate(testiDi(bozza), "qa"), ...menzioniVietate(testiDi(bozza), b.vietati)];
  if (simulata) rilievi.unshift({ agente: "qa", livello: "bloccante", messaggio: "bozza del fornitore simulato: testi segnaposto da riscrivere (non è un contenuto reale)" });
  for (const m of u["ricerca-tecnica"]?.mancanze ?? []) rilievi.push({ agente: "ricerca-tecnica", livello: "da_verificare", messaggio: m });
  const avvisi = controlli("motore", b.tipo, url, bozza, altri);
  return { bozza, url, avvisi, rilievi, modifiche: [...new Set(modifiche)], simulata };
}

/** AUT-2 BIS: un concorrente (nome o dominio) nominato nel testo è un rilievo BLOCCANTE, deterministico (il prompt da solo non basta). */
export function menzioniVietate(testi: string[], vietati: string[] = []): Rilievo[] {
  const t = testi.join(" \n ").toLowerCase();
  return vietati
    .filter((n) => new RegExp(`(^|[^a-z0-9])${n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(t))
    .map((n) => ({ agente: "qa", livello: "bloccante" as const, messaggio: `il testo nomina un concorrente o il suo sito («${n}»): toglierlo` }));
}

/**
 * QA della revisione A1: ricomposizione deterministica della pagina del registro (componenti fissi intatti), differenze, controlli e
 * impronta. «bozza» è solo un riassunto compatibile: una proposta di revisione NON diventa mai una bozza del CMS (creaBozzaDaMotore la rifiuta).
 */
function qaRevisione(ctx: Contesto, u: Uscite, simulata: boolean, altri: Confronto[]): UscitaQa {
  const r = ctx.brief.revisione!;
  const proposta = componiProposta(
    r.id,
    {
      pianificazione: u.pianificazione,
      modifiche: u.scrittura?.revisione?.modifiche ?? [],
      scarti: u.scrittura?.revisione?.scarti ?? [],
      geo: u.geo ?? null,
      collegamenti: (u.collegamenti?.proposte ?? []).map((x) => x.url),
      entrata: r.entrata,
    },
    altri,
    simulata,
  );
  const pa = paginaAttuale(r.id)!;
  const rilievi: Rilievo[] = [
    ...proposta.controlli.bloccanti.map((m) => ({ agente: "qa", livello: "bloccante" as const, messaggio: m })),
    ...(u.fonti?.rilievi ?? []),
    ...(u.qualita?.rilievi ?? []),
    ...promesseVietate(testiDi(proposta.contenuto), "qa"),
    ...menzioniVietate([...testiDi(proposta.contenuto), proposta.scheda.title, proposta.scheda.description, proposta.scheda.h1], ctx.brief.vietati),
  ];
  const bozza: DatiVersione = {
    title: proposta.scheda.title,
    description: proposta.scheda.description,
    h1: proposta.scheda.h1,
    etichetta: pa.scheda.etichetta,
    riassunto: pa.scheda.riassunto ?? "",
    keywordPrincipale: pa.scheda.keywordPrincipale,
    keywordSecondarie: pa.scheda.keywordSecondarie,
    intento: pa.scheda.intento,
    cluster: pa.scheda.cluster,
    collegamenti: proposta.scheda.collegamenti,
    fonti: pa.scheda.fonti,
    indicizzabile: pa.scheda.indicizzabile,
    cta: proposta.scheda.cta,
    contenuto: proposta.contenuto,
  };
  return { bozza, url: proposta.url, avvisi: proposta.controlli.avvisi.map((m) => ({ percorso: "revisione", messaggio: m, perche: "controllo della revisione", livello: "consiglio" as const })), rilievi, modifiche: proposta.scarti, simulata, revisione: proposta };
}

export { FIRMA_SITO };
