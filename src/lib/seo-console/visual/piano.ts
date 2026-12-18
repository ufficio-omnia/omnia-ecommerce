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
export function descrizioneHero(titolo: string): string {
  const tema = titolo.replace(/\d/g, "").replace(/["«»“”]/g, "").replace(/\b(logo|marchio|omnia|scritta|testo|text)\b/gi, "").replace(/\s+/g, " ").trim().slice(0, 140);
  return `Illustrazione editoriale originale e sobria sul tema: ${tema}. Composizione con oggetti concreti del lavoro di un ufficio gare (fascicoli, cartelle ordinate, timbri, segnalibri, schede di valutazione senza scritte leggibili), forme geometriche pulite, toni viola tenue, lilla e bianco caldo con piccoli accenti verde scuro, luce morbida, molto spazio libero. Nessuna persona, nessun robot, nessun cervello digitale, nessun circuito, nessuno schermo in primo piano.`;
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
export function pianoDeterministico(tipo: TipoContenuto, titolo: string, corpo: Blocco[], conHero: boolean): unknown {
  const elementi: Record<string, unknown>[] = [];
  if (conHero && TIPI_CON_HERO.includes(tipo)) {
    elementi.push({ id: "hero", tipo: "hero", posizione: "hero", rapporto: "21:9", testoAlternativo: `Illustrazione di apertura: ${titolo}`.slice(0, 300), didascalia: null, descrizione: descrizioneHero(titolo), logo: true, motivo: "apertura della pagina editoriale" });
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
