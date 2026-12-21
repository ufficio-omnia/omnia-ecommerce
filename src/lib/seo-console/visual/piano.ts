// Visual Design Agent (FASE 09 TER): PIANO VISIVO di una pagina. Decide quali elementi servono, di che tipo, quanti, dove, con quale
// rapporto, testo alternativo e didascalia. Regole DETERMINISTICHE applicate dal codice a qualunque proposta (anche del modello):
// - non tutte le pagine hanno bisogno di immagini: una voce di glossario o una pagina breve può restare senza;
// - diagrammi, grafici numerici, tabelle visuali, checklist e confronti si disegnano con COMPONENTI deterministici (SVG dal codice):
//   i numeri arrivano solo dai dati della bozza o dai fatti verificati, mai dal generatore di immagini;
// - il generatore di immagini fa solo immagini SENZA testo né numeri (hero, illustrazioni): una descrizione con cifre viene rifiutata;
// - il logo OMNIA AI è quello UFFICIALE, applicato dal codice (ottimizza.ts), mai disegnato dal modello;
// - testo alternativo obbligatorio (5–300 caratteri), didascalia facoltativa, al massimo MAX_ELEMENTI per pagina.
import type { Blocco } from "@/lib/seo/registro-tipi";
import { numeriDi } from "../motore/postprocesso";
import type { TipoContenuto } from "../cms/tipi";

export const TIPI_VISUALI = ["immagine", "hero", "illustrazione", "infografica", "diagramma", "schema", "tabella", "confronto", "checklist"] as const;
export type TipoVisuale = (typeof TIPI_VISUALI)[number];
export const RAPPORTI = ["16:9", "4:3", "1:1", "3:2", "21:9"] as const;
export type Rapporto = (typeof RAPPORTI)[number];
/** Tipi che il generatore di immagini può produrre; tutti gli altri sono componenti deterministici. */
export const TIPI_AI: TipoVisuale[] = ["immagine", "hero", "illustrazione"];
export const MAX_ELEMENTI = 6;

export type SpecificaDiagramma = { passi: { titolo: string; testo?: string }[] };
export type SpecificaChecklist = { voci: string[] };
export type SpecificaTabella = { intestazioni: string[]; righe: string[][] };
export type SpecificaConfronto = { colonne: [string, string]; righe: { voce: string; a: string; b: string }[] };
export type SpecificaInfografica = { cifre: { valore: string; etichetta: string; fatto: string }[] };
// AUT-3: forme ulteriori del tipo «schema» (nessuna migrazione: il tipo resta «schema», la forma sta nella specifica)
export type SpecificaTimeline = { forma: "timeline"; tappe: { quando: string; titolo: string; testo?: string }[] };
export type SpecificaDecisione = { forma: "decisione"; domanda: string; rami: { condizione: string; esito: string }[] };
export type SpecificaMatrice = { forma: "matrice"; righe: [string, string]; colonne: [string, string]; celle: [[string, string], [string, string]] };
export const FORME_SCHEMA = ["processo", "timeline", "decisione", "matrice"] as const;

export type ElementoPiano = {
  id: string;
  tipo: TipoVisuale;
  /** «hero» oppure «dopo:<indice del blocco>» (0 = dopo il primo blocco del corpo) */
  posizione: string;
  rapporto: Rapporto;
  testoAlternativo: string;
  didascalia: string | null;
  generatore: "deterministico" | "ai";
  /** solo AI: descrizione visiva SENZA testo, numeri, marchi */
  descrizione: string | null;
  /** solo deterministico: dati del componente */
  specifica: SpecificaDiagramma | SpecificaChecklist | SpecificaTabella | SpecificaConfronto | SpecificaInfografica | SpecificaTimeline | SpecificaDecisione | SpecificaMatrice | null;
  logo: boolean;
  motivo: string;
};
export type PianoVisivo = { elementi: ElementoPiano[]; scarti: { id: string; motivo: string }[]; nota: string };

const str = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Descrizione per il generatore: niente cifre, niente virgolette (testo da scrivere), niente marchi o loghi. */
export function descrizioneAmmessa(d: string): string | null {
  if (/\d/.test(d)) return "contiene numeri: i numeri si mostrano solo con componenti deterministici";
  if (/["«»“”]/.test(d)) return "chiede di scrivere un testo nell'immagine";
  if (/\b(logo|marchio|omnia|scritta|testo|text|lettering|watermark)\b/i.test(d)) return "chiede loghi, marchi o scritte: il logo lo applica il codice";
  return null;
}

/**
 * Validazione di un piano (proposto dal modello o dalle regole). `numeriAmmessi` = numeri presenti nella bozza e nei fatti verificati:
 * un'infografica con un valore fuori da questo insieme viene scartata.
 */
export function validaPianoVisivo(x: unknown, nBlocchi: number, numeriAmmessi: Set<string>): PianoVisivo {
  const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const out: PianoVisivo = { elementi: [], scarti: [], nota: str(r.nota, 400) };
  const lista = Array.isArray(r.elementi) ? r.elementi : [];
  let hero = false;
  for (const [i, g] of lista.entries()) {
    const o = (g ?? {}) as Record<string, unknown>;
    const id = str(o.id, 40) || `v${i + 1}`;
    const scarta = (motivo: string) => out.scarti.push({ id, motivo });
    if (out.elementi.length >= MAX_ELEMENTI) {
      scarta(`oltre il massimo di ${MAX_ELEMENTI} elementi per pagina`);
      continue;
    }
    const tipo = TIPI_VISUALI.includes(o.tipo as TipoVisuale) ? (o.tipo as TipoVisuale) : null;
    if (!tipo) {
      scarta("tipo non ammesso");
      continue;
    }
    const posizione = str(o.posizione, 20);
    const dopo = /^dopo:(\d{1,3})$/.exec(posizione);
    if (!(posizione === "hero" || (dopo && Number(dopo[1]) < nBlocchi))) {
      scarta(`posizione non valida: ${posizione || "(vuota)"}`);
      continue;
    }
    if (posizione === "hero") {
      if (hero || tipo !== "hero") {
        scarta(hero ? "un solo elemento in apertura" : "in apertura va solo un elemento di tipo hero");
        continue;
      }
      hero = true;
    }
    const alt = str(o.testoAlternativo, 300);
    if (alt.length < 5) {
      scarta("testo alternativo mancante");
      continue;
    }
    const rapporto = RAPPORTI.includes(o.rapporto as Rapporto) ? (o.rapporto as Rapporto) : tipo === "hero" ? "21:9" : "16:9";
    const ai = TIPI_AI.includes(tipo);
    let descrizione: string | null = null;
    let specifica: ElementoPiano["specifica"] = null;
    if (ai) {
      descrizione = str(o.descrizione, 1200);
      const no = descrizione.length < 20 ? "descrizione visiva assente" : descrizioneAmmessa(descrizione);
      if (no) {
        scarta(no);
        continue;
      }
    } else {
      specifica = specificaValida(tipo, o.specifica);
      if (!specifica) {
        scarta("dati del componente mancanti o non validi");
        continue;
      }
      const fuori = numeriDi(JSON.stringify(specifica)).filter((n) => !numeriAmmessi.has(n));
      if (fuori.length) {
        scarta(`numeri non verificati nel componente: ${fuori.slice(0, 3).join(", ")}`);
        continue;
      }
    }
    if (numeriDi(`${alt} ${str(o.didascalia, 300)}`).some((n) => !numeriAmmessi.has(n))) {
      scarta("numeri non verificati nel testo alternativo o nella didascalia");
      continue;
    }
    out.elementi.push({ id, tipo, posizione, rapporto, testoAlternativo: alt, didascalia: str(o.didascalia, 300) || null, generatore: ai ? "ai" : "deterministico", descrizione, specifica, logo: ai && o.logo === true, motivo: str(o.motivo, 300) });
  }
  return out;
}

function specificaValida(tipo: TipoVisuale, x: unknown): ElementoPiano["specifica"] {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const lista = (v: unknown, max: number) => (Array.isArray(v) ? v : []).slice(0, max);
  if (tipo === "schema" && o.forma === "timeline") {
    const tappe = lista(o.tappe, 8).map((t) => {
      const x = (t ?? {}) as Record<string, unknown>;
      return { quando: str(x.quando, 50), titolo: str(x.titolo, 60), testo: str(x.testo, 140) || undefined };
    }).filter((t) => t.quando && t.titolo);
    return tappe.length >= 2 ? { forma: "timeline", tappe } : null;
  }
  if (tipo === "schema" && o.forma === "decisione") {
    const domanda = str(o.domanda, 140);
    const rami = lista(o.rami, 4).map((r) => {
      const x = (r ?? {}) as Record<string, unknown>;
      return { condizione: str(x.condizione, 60), esito: str(x.esito, 160) };
    }).filter((r) => r.condizione && r.esito);
    return domanda && rami.length >= 2 ? { forma: "decisione", domanda, rami } : null;
  }
  if (tipo === "schema" && o.forma === "matrice") {
    const coppia = (v: unknown, max: number) => lista(v, 2).map((x) => str(x, max));
    const righe = coppia(o.righe, 40);
    const colonne = coppia(o.colonne, 40);
    const celle = lista(o.celle, 2).map((r) => coppia(r, 160));
    const ok = righe.length === 2 && colonne.length === 2 && celle.length === 2 && [...righe, ...colonne, ...celle.flat()].every(Boolean) && celle.every((r) => r.length === 2);
    return ok ? { forma: "matrice", righe: [righe[0], righe[1]], colonne: [colonne[0], colonne[1]], celle: [[celle[0][0], celle[0][1]], [celle[1][0], celle[1][1]]] } : null;
  }
  if (tipo === "schema" && o.forma !== undefined && o.forma !== "processo") return null;
  if (tipo === "diagramma" || tipo === "schema") {
    const passi = lista(o.passi, 8).map((p) => ({ titolo: str((p as Record<string, unknown>)?.titolo, 60), testo: str((p as Record<string, unknown>)?.testo, 140) || undefined })).filter((p) => p.titolo);
    return passi.length >= 2 ? { passi } : null;
  }
  if (tipo === "checklist") {
    const voci = lista(o.voci, 12).map((v) => str(v, 140)).filter(Boolean);
    return voci.length >= 2 ? { voci } : null;
  }
  if (tipo === "tabella") {
    const intestazioni = lista(o.intestazioni, 5).map((v) => str(v, 40)).filter(Boolean);
    const righe = lista(o.righe, 12).map((r) => lista(r, intestazioni.length).map((c) => str(c, 80)));
    return intestazioni.length >= 2 && righe.length >= 1 && righe.every((r) => r.length === intestazioni.length) ? { intestazioni, righe } : null;
  }
  if (tipo === "confronto") {
    const col = lista(o.colonne, 2).map((v) => str(v, 40));
    const righe = lista(o.righe, 10).map((r) => {
      const x = (r ?? {}) as Record<string, unknown>;
      return { voce: str(x.voce, 60), a: str(x.a, 120), b: str(x.b, 120) };
    }).filter((r) => r.voce);
    return col.length === 2 && col.every(Boolean) && righe.length >= 2 ? { colonne: [col[0], col[1]], righe } : null;
  }
  if (tipo === "infografica") {
    const cifre = lista(o.cifre, 4).map((c) => {
      const x = (c ?? {}) as Record<string, unknown>;
      return { valore: str(x.valore, 20), etichetta: str(x.etichetta, 80), fatto: str(x.fatto, 20) };
    }).filter((c) => c.valore && c.etichetta && c.fatto);
    return cifre.length >= 1 ? { cifre } : null;
  }
  return null;
}

/** Numeri ammessi: quelli presenti nei testi della bozza e nei fatti verificati (stessa forma di numeriDi). */
export function numeriAmmessiDa(testi: string[]): Set<string> {
  return new Set(testi.flatMap((t) => numeriDi(t)));
}

const TIPI_CON_HERO: TipoContenuto[] = ["guida", "magazine", "landing", "settore", "approfondimento", "comparativa", "caso_studio"];

/**
 * Descrizione predefinita dell'immagine di apertura (AUT-3): soggetto del tema, MAI cliché (persone al computer, robot, cervelli
 * digitali, circuiti), palette del sito, nessun testo né marchio (il logo vero lo applica il codice).
 */
/**
 * Soggetti CONCRETI per l'immagine di apertura, scelti in modo deterministico dal tema della pagina (EDITORIAL FACTORY, report 84 §6:
 * con un modello fisso le immagini dei lotti risultavano tutte simili; la migliore era quella del capitolato pulizie, con oggetti del
 * settore). Ogni regola: parole che la attivano (titolo, keyword, URL, primi blocchi) → oggetti fisici del tema, senza scritte né persone.
 * L'ordine conta: prima i SETTORI, poi i DOCUMENTI e le FASI di gara, infine i temi generali.
 */
export const SOGGETTI_HERO: { id: string; parole: RegExp; oggetti: string }[] = [
  { id: "pulizie", parole: /pulizi|sanificaz|igieniz/i, oggetti: "un carrello delle pulizie professionale con secchio, spruzzino, panni in microfibra piegati e un mocio" },
  { id: "ristorazione", parole: /ristorazion|mensa|refezion|pasti/i, oggetti: "vassoi impilati, contenitori termici per i pasti, posate ordinate e un mestolo d'acciaio" },
  { id: "vigilanza", parole: /vigilanz|portierat|guardian|sorveglianz/i, oggetti: "un mazzo di chiavi su un bancone di portineria, una torcia, un registro chiuso e un badge senza nome" },
  { id: "facchinaggio", parole: /facchinagg|traslo|logistic|magazzin/i, oggetti: "scatoloni impilati, un carrello portapacchi e un rotolo di nastro da imballo" },
  { id: "manutenzione", parole: /manutenz|impiant|termoidraul|elettric/i, oggetti: "una cassetta degli attrezzi aperta, una chiave inglese, una valvola e un manometro senza scala leggibile" },
  { id: "verde", parole: /\bverde\b|giardin|potatur|aree verdi/i, oggetti: "cesoie da giardiniere, guanti da lavoro, piantine in vaso e un annaffiatoio" },
  { id: "ausiliariato", parole: /ausiliar|accoglienz|reception/i, oggetti: "un bancone di accoglienza ordinato con un campanello, cartelline e una pianta" },
  { id: "facility", parole: /facility/i, oggetti: "una planimetria arrotolata, un casco da cantiere, chiavi e cartelline colorate" },
  { id: "cam", parole: /\bcam\b|criteri ambientali|ambiental|sostenibil/i, oggetti: "flaconi ricaricabili, foglie verdi, un sacchetto di tela e prodotti ecologici senza etichette leggibili" },
  { id: "dgue", parole: /dgue|documentazione amministrativa|busta amministrativa|buste di gara|fvoe|passoe/i, oggetti: "buste di gara chiuse con sigillo di ceralacca, un fascicolo con linguette colorate e un timbro" },
  { id: "firma", parole: /firma digitale|p7m/i, oggetti: "un dispositivo di firma su chiavetta, un sigillo di ceralacca e una penna stilografica appoggiata" },
  { id: "piattaforma", parole: /piattaforma telematica|caricament|invio dell'offerta/i, oggetti: "una cartella che scivola in un cassetto stilizzato, frecce di carta ripiegate e un lucchetto chiuso" },
  { id: "separazione", parole: /separazione/i, oggetti: "due buste sigillate separate da un divisorio in legno chiaro" },
  { id: "normativa", parole: /correttivo|codice (dei contratti|appalti)|normativ|novit|decreto|riforma/i, oggetti: "un volume rilegato aperto con segnalibri nuovi, occhiali da lettura e una penna" },
  { id: "anomalia", parole: /anomal|giustificativ|giustificazion/i, oggetti: "una lente d'ingrandimento su un fascicolo di giustificativi, una calcolatrice e un timbro di verifica" },
  { id: "manodopera", parole: /manodopera|ccnl|contratti collettivi|personale|lavorator|clausola sociale/i, oggetti: "abiti da lavoro piegati, guanti, un cartellino presenze vuoto e un orologio marcatempo" },
  { id: "offerta", parole: /offerta tecnica|relazione tecnica|migliori|variante/i, oggetti: "una relazione rilegata ad anelli con segnapagine colorati, una matita e un evidenziatore" },
  { id: "capitolato", parole: /capitolat|disciplinar|bando tipo/i, oggetti: "un documento aperto con passaggi evidenziati, un righello, un evidenziatore e graffette" },
  { id: "economica", parole: /offerta economica|costo|prezz|ribasso|revisione prezzi/i, oggetti: "una calcolatrice da tavolo, una bilancia d'ottone e pile ordinate di monete" },
  { id: "valutazione", parole: /commission|valutazion|punteggi|criteri|oepv|riparametraz/i, oggetti: "una bilancia a due piatti, schede di valutazione vuote e una lente d'ingrandimento" },
  { id: "soccorso", parole: /soccorso istruttorio|esclusion|sanabil/i, oggetti: "un salvagente appoggiato su un fascicolo con segnalibri e una graffetta" },
  { id: "avvalimento", parole: /avvaliment|raggruppament|rti|consorzi/i, oggetti: "due cartelle legate da un nastro, una chiave e un puzzle di due pezzi incastrati" },
  { id: "accordo", parole: /accordo quadro|sistema dinamico|contratto|esecuzion/i, oggetti: "due fascicoli uniti da un nastro, un calendario da tavolo senza date leggibili e una penna stilografica" },
  { id: "requisiti", parole: /requisit|attestazion|soa|garanzi|cauzion/i, oggetti: "un attestato arrotolato con nastro, un sigillo e una cartella con linguette" },
  { id: "scadenze", parole: /scadenz|tempi|calendari|timeline/i, oggetti: "una clessidra, un calendario da tavolo senza date leggibili e un fermacarte" },
  { id: "decisione", parole: /partecipar|decision|valutare una gara|tasso di successo|strategi/i, oggetti: "una bussola, una mappa piegata e due cartelle a un bivio di segnalibri" },
  { id: "software", parole: /software|piattaforma|intelligenza artificiale|\bai\b|digitale|riservatezz/i, oggetti: "un taccuino chiuso, una lente d'ingrandimento su fascicoli ordinati e un lucchetto stilizzato" },
  { id: "glossario", parole: /glossari|definizion|significat/i, oggetti: "un piccolo dizionario chiuso, schede indice e un segnalibro" },
];
/** Le prime voci di SOGGETTI_HERO sono i SETTORI (pulizie … facility): in una stessa fonte vincono sui documenti e sulle fasi. */
const N_SETTORI = 8;
const OGGETTI_UFFICIO = "fascicoli, cartelle ordinate, timbri, segnalibri, schede di valutazione senza scritte leggibili";
const COMPOSIZIONI = ["vista dall'alto su un piano di lavoro", "natura morta frontale su una mensola chiara", "vista di tre quarti con profondità di campo", "composizione isometrica pulita"];

const pulisci = (t: string, n: number) => t.replace(/\d/g, "").replace(/["«»“”]/g, "").replace(/\b(logo|marchio|omnia|scritta|testo|text|lettering|watermark)\b/gi, "").replace(/\s+/g, " ").trim().slice(0, n);

/** Tema concreto della pagina: fino a due soggetti, da titolo, keyword, URL e testo (in quest'ordine di peso). Deterministico. */
export function soggettiHero(tema: { titolo: string; keyword?: string; url?: string; testo?: string }): { id: string; oggetti: string }[] {
  const fonti = [tema.titolo, tema.keyword ?? "", (tema.url ?? "").replace(/[/-]/g, " "), (tema.testo ?? "").slice(0, 1500)];
  const scelti: { id: string; oggetti: string }[] = [];
  for (const f of fonti) {
    // nella stessa fonte: prima i settori, poi l'ordine in cui i temi compaiono nel testo («Soccorso istruttorio e offerta tecnica» → soccorso)
    const trovati = SOGGETTI_HERO.map((s, i) => ({ s, settore: i < N_SETTORI, pos: f.search(s.parole) }))
      .filter((x) => x.pos >= 0)
      .sort((x, y) => Number(y.settore) - Number(x.settore) || x.pos - y.pos);
    for (const { s } of trovati) {
      if (scelti.length >= 2) break;
      if (!scelti.some((x) => x.id === s.id)) scelti.push({ id: s.id, oggetti: s.oggetti });
    }
    if (scelti.length >= 2) break;
  }
  return scelti;
}

/**
 * Descrizione dell'immagine di apertura, pagina per pagina: il SOGGETTO deriva dal tema concreto (settore, documento, fase di gara), la
 * composizione varia in modo deterministico con l'URL. Restano i divieti: niente numeri, scritte, loghi, persone, robot, cervelli,
 * circuiti, schermi in primo piano. Nessuna chiamata in più: tutto dal titolo, dalla keyword, dall'URL e dai primi blocchi.
 */
export function descrizioneHero(titolo: string, extra: { keyword?: string; url?: string; testo?: string } = {}): string {
  const argomento = pulisci(titolo, 140);
  const soggetti = soggettiHero({ titolo, ...extra });
  const chiave = extra.url ?? titolo;
  let h = 0;
  for (const c of chiave) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const composizione = COMPOSIZIONI[h % COMPOSIZIONI.length];
  const soggetto = soggetti.length
    ? `Soggetto principale: ${soggetti[0].oggetti}${soggetti[1] ? `; in secondo piano ${soggetti[1].oggetti}` : ""}`
    : `Soggetto: oggetti concreti del lavoro di un ufficio gare (${OGGETTI_UFFICIO})`;
  return pulisci(
    `Illustrazione editoriale originale e sobria sul tema: ${argomento}. ${soggetto}. Inquadratura: ${composizione}, forme geometriche pulite, toni viola tenue, lilla e bianco caldo con piccoli accenti verde scuro, luce morbida, molto spazio libero. Nessuna persona, nessun robot, nessun cervello digitale, nessun circuito, nessuno schermo in primo piano, nessuna scritta leggibile.`,
    1500,
  );
}

const PAROLE_VUOTE = new Set("di a da in con su per tra fra il lo la i gli le un una uno e o del della dei delle degli al alla ai alle nel nella sul sulla senza nessuna nessun nessuno".split(" "));
const paroleDi = (d: string) => new Set(d.toLowerCase().replace(/[^a-zà-ù\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !PAROLE_VUOTE.has(w)));
/** Somiglianza (Jaccard sulle parole significative) tra due descrizioni, escluse le parti comuni del modello (stile e divieti). */
const soggettoDi = (d: string) => {
  const i = d.indexOf("Soggetto");
  const j = d.indexOf("Inquadratura");
  return i >= 0 && j > i ? d.slice(i, j) : d;
};
export function somiglianzaDescrizioni(a: string, b: string): number {
  // si confronta solo il SOGGETTO (stile, palette e divieti sono comuni per scelta)
  const A = [...paroleDi(soggettoDi(a))];
  const B = new Set(paroleDi(soggettoDi(b)));
  const unione = new Set([...A, ...B]).size;
  return unione ? A.filter((w) => B.has(w)).length / unione : 1;
}
/** Coppie di pagine dello stesso lotto con descrizioni troppo simili (soglia predefinita 0,6): da differenziare prima di generare. */
export function descrizioniTroppoSimili(voci: { url: string; descrizione: string }[], soglia = 0.6): { a: string; b: string; somiglianza: number }[] {
  const out: { a: string; b: string; somiglianza: number }[] = [];
  for (let i = 0; i < voci.length; i++)
    for (let j = i + 1; j < voci.length; j++) {
      const s = somiglianzaDescrizioni(voci[i].descrizione, voci[j].descrizione);
      if (s >= soglia) out.push({ a: voci[i].url, b: voci[j].url, somiglianza: Math.round(s * 100) / 100 });
    }
  return out;
}

/**
 * Piano DETERMINISTICO (senza modello): parte dai blocchi della bozza. AUT-3: niente doppioni del testo già in pagina.
 * - «passi» LUNGHI (almeno 6 fasi, oppure 4+ fasi con testi di almeno 80 caratteri in media) → MAPPA del percorso (solo i titoli)
 *   PRIMA dei passi: orienta il lettore in un percorso lungo. Con fasi brevi l'elenco HTML basta: una mappa ripeterebbe i titoli (riempitivo);
 *   la mappa va dopo l'ultimo blocco precedente che resta al suo posto (mai dopo FAQ o CTA, che l'impaginazione sposta);
 * - «checklist», «tabella», «flusso» restano componenti HTML del sito (già responsivi e accessibili): nessun SVG che li ripeta;
 * - hero solo per le tipologie editoriali lunghe. Glossario e FAQ: nessun elemento.
 * Timeline, albero decisionale, matrice e confronto arrivano dal piano del modello (validato da validaPianoVisivo).
 */
export function pianoDeterministico(tipo: TipoContenuto, titolo: string, corpo: Blocco[], conHero: boolean, tema: { keyword?: string; url?: string } = {}): unknown {
  const elementi: Record<string, unknown>[] = [];
  if (conHero && TIPI_CON_HERO.includes(tipo)) {
    elementi.push({ id: "hero", tipo: "hero", posizione: "hero", rapporto: "21:9", testoAlternativo: `Illustrazione di apertura: ${titolo}`.slice(0, 300), didascalia: null, descrizione: descrizioneHero(titolo, { ...tema, testo: JSON.stringify(corpo.slice(0, 3)) }), logo: true, motivo: "apertura della pagina editoriale" });
  }
  corpo.forEach((b, i) => {
    if (elementi.length >= MAX_ELEMENTI) return;
    const x = b as unknown as Record<string, unknown>;
    if (b.tipo === "passi" && Array.isArray(x.passi) && x.passi.length >= 4) {
      const passi = (x.passi as Record<string, unknown>[]).slice(0, 8).map((p) => ({ titolo: str(p.titolo ?? p.testo, 60) })).filter((p) => p.titolo);
      if (passi.length < 4) return;
      const testi = (x.passi as Record<string, unknown>[]).map((p) => (typeof p.testo === "string" ? p.testo.trim().length : 0));
      const lungo = passi.length >= 6 || testi.reduce((a, t) => a + t, 0) / Math.max(1, testi.length) >= 80;
      if (!lungo) return;
      let prima = -1;
      for (let k = i - 1; k >= 0; k--) if (!["faq", "cta"].includes(corpo[k].tipo)) { prima = k; break; }
      elementi.push({ id: `mappa-${i}`, tipo: "schema", posizione: `dopo:${prima >= 0 ? prima : i}`, rapporto: "16:9", testoAlternativo: `Mappa del percorso per fasi: ${passi.map((p) => p.titolo).join(", ")}`.slice(0, 300), didascalia: str(x.titolo, 200) ? `Il percorso in sintesi: ${str(x.titolo, 170)}` : null, specifica: { forma: "processo", passi }, motivo: "procedura lunga: la mappa orienta prima del dettaglio, senza ripetere il testo dei passi" });
    }
  });
  return { elementi, nota: elementi.length ? "Piano deterministico dai blocchi della bozza." : "Nessun elemento visivo necessario per questa pagina." };
}
