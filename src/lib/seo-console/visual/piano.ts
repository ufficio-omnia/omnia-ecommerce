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
  specifica: SpecificaDiagramma | SpecificaChecklist | SpecificaTabella | SpecificaConfronto | SpecificaInfografica | null;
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
 * Piano DETERMINISTICO (senza modello): parte dai blocchi della bozza. «passi» → diagramma di processo; «checklist» → checklist grafica;
 * tabella breve → tabella visuale; hero solo per le tipologie editoriali lunghe. Glossario e FAQ: nessun elemento.
 */
export function pianoDeterministico(tipo: TipoContenuto, titolo: string, corpo: Blocco[], conHero: boolean): unknown {
  const elementi: Record<string, unknown>[] = [];
  if (conHero && TIPI_CON_HERO.includes(tipo)) {
    elementi.push({ id: "hero", tipo: "hero", posizione: "hero", rapporto: "21:9", testoAlternativo: `Immagine di apertura: ${titolo}`.slice(0, 300), didascalia: null, descrizione: "Fotografia editoriale realistica di un ufficio tecnico italiano luminoso, scrivania ordinata con documenti di gara e un computer portatile, toni blu e bianchi, luce naturale, profondità di campo ridotta", logo: true, motivo: "apertura della pagina editoriale" });
  }
  corpo.forEach((b, i) => {
    if (elementi.length >= MAX_ELEMENTI) return;
    const x = b as unknown as Record<string, unknown>;
    if (b.tipo === "passi" && Array.isArray(x.passi) && x.passi.length >= 3) {
      const passi = (x.passi as Record<string, unknown>[]).slice(0, 8).map((p) => ({ titolo: str(p.titolo ?? p.testo, 60), testo: str(p.testo, 140) || undefined }));
      elementi.push({ id: `diagramma-${i}`, tipo: "diagramma", posizione: `dopo:${i}`, rapporto: "16:9", testoAlternativo: `Schema delle fasi: ${passi.map((p) => p.titolo).join(", ")}`.slice(0, 300), didascalia: str(x.titolo, 200) || null, specifica: { passi }, motivo: "procedura in più fasi: lo schema la rende leggibile" });
    } else if (b.tipo === "checklist" && Array.isArray(x.voci) && x.voci.length >= 3) {
      const voci = (x.voci as unknown[]).slice(0, 12).map((v) => str(typeof v === "string" ? v : (v as Record<string, unknown>)?.testo, 140)).filter(Boolean);
      elementi.push({ id: `checklist-${i}`, tipo: "checklist", posizione: `dopo:${i}`, rapporto: "4:3", testoAlternativo: `Checklist: ${voci.slice(0, 4).join("; ")}`.slice(0, 300), didascalia: str(x.titolo, 200) || null, specifica: { voci }, motivo: "controlli da spuntare: versione grafica stampabile" });
    }
  });
  return { elementi, nota: elementi.length ? "Piano deterministico dai blocchi della bozza." : "Nessun elemento visivo necessario per questa pagina." };
}
