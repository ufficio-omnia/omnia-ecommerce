// Editorial Layout Architect (FASE 09 TER): PIANO DI COMPOSIZIONE di una pagina. Usa SOLO i componenti del design system del sito
// (blocchi del registro, figure, coppie in colonne): nessun HTML, CSS, JavaScript o MDX dal modello. Testata, piè di pagina, font e
// identità restano quelli del sito; la composizione decide solo struttura, gerarchia e sequenza.
// Il modello (facoltativo) propone; il codice valida (permutazione esatta dei blocchi, coppie ammesse, figure approvate) e, se qualcosa
// non torna, ricade sul MODELLO deterministico della tipologia. L'amministratore può modificare tutto dall'editor della composizione.
import type { Blocco } from "@/lib/seo/registro-tipi";
import { visualiValidi, type ComposizionePagina, type FiguraPubblica } from "@/lib/seo/ambito";
import type { TipoContenuto } from "../cms/tipi";

export const VERSIONE_LAYOUT = "09ter-1";

export type ModelloLayout = "guida" | "magazine" | "glossario" | "settore" | "landing" | "comparativa" | "approfondimento";
/** Regole di ogni modello: hero ammessa, FAQ e fonti in fondo, CTA dopo l'introduzione, blocchi affiancabili. */
export const MODELLI_LAYOUT: Record<ModelloLayout, { etichetta: string; hero: boolean; ctaDopoIntro: boolean; faqInFondo: boolean; affiancabili: Blocco["tipo"][]; maxFigure: number; descrizione: string }> = {
  guida: { etichetta: "Guida professionale", hero: true, ctaDopoIntro: false, faqInFondo: true, affiancabili: ["riquadro", "checklist", "elenco"], maxFigure: 4, descrizione: "risposta in apertura, indice, sezioni con schemi dopo le procedure, FAQ e fonti in fondo" },
  magazine: { etichetta: "Articolo del Magazine", hero: true, ctaDopoIntro: false, faqInFondo: true, affiancabili: ["riquadro"], maxFigure: 3, descrizione: "notizia in apertura, contesto, cosa cambia, fonti ufficiali in evidenza" },
  glossario: { etichetta: "Voce di glossario", hero: false, ctaDopoIntro: false, faqInFondo: true, affiancabili: [], maxFigure: 1, descrizione: "definizione breve, riferimento normativo, voci collegate; di norma senza immagini" },
  settore: { etichetta: "Pagina settoriale", hero: true, ctaDopoIntro: true, faqInFondo: true, affiancabili: ["celle", "riquadro", "elenco"], maxFigure: 3, descrizione: "esigenze del settore, criteri tipici, come aiuta OMNIA AI, CTA" },
  landing: { etichetta: "Landing commerciale", hero: true, ctaDopoIntro: true, faqInFondo: true, affiancabili: ["celle", "riquadro", "elenco"], maxFigure: 3, descrizione: "promessa verificabile, funzionalità dichiarate, prova, CTA ripetuta" },
  comparativa: { etichetta: "Pagina comparativa", hero: false, ctaDopoIntro: false, faqInFondo: true, affiancabili: ["riquadro"], maxFigure: 3, descrizione: "criteri di confronto, tabella o confronto grafico, limiti dichiarati" },
  approfondimento: { etichetta: "Approfondimento normativo", hero: false, ctaDopoIntro: false, faqInFondo: true, affiancabili: ["riquadro"], maxFigure: 3, descrizione: "norma, interpretazione, giurisprudenza, casi pratici, fonti primarie" },
};
export function modelloPerTipo(t: TipoContenuto): ModelloLayout {
  if (t === "magazine" || t === "articolo") return "magazine";
  if (t === "glossario") return "glossario";
  if (t === "settore") return "settore";
  if (t === "landing" || t === "caso_studio") return "landing";
  if (t === "comparativa") return "comparativa";
  if (t === "approfondimento") return "approfondimento";
  return "guida";
}

/** Composizione DETERMINISTICA dal modello: FAQ in fondo (prima della chiusura), CTA dopo l'introduzione se il modello lo prevede, coppie
 * di blocchi brevi affiancabili consecutivi, figure dopo i blocchi indicati dal piano visivo (o dopo il secondo blocco). */
export function composizioneDaModello(m: ModelloLayout, blocchi: Blocco[], figure: (FiguraPubblica & { posizione?: string })[]): ComposizionePagina {
  const regole = MODELLI_LAYOUT[m];
  const n = blocchi.length;
  const chiusura = n > 0 && blocchi[n - 1].tipo === "cta" ? n - 1 : -1;
  const idx = blocchi.map((_, i) => i).filter((i) => i !== chiusura);
  const faq = idx.filter((i) => blocchi[i].tipo === "faq");
  const cta = regole.ctaDopoIntro ? idx.filter((i) => blocchi[i].tipo === "cta") : [];
  let resto = idx.filter((i) => !faq.includes(i) && !cta.includes(i));
  if (cta.length) resto = [resto[0], ...cta, ...resto.slice(1)].filter((x) => x !== undefined);
  const ordine = [...resto, ...(regole.faqInFondo ? faq : []), ...(!regole.faqInFondo ? faq : []), ...(chiusura >= 0 ? [chiusura] : [])];
  const colonne: [number, number][] = [];
  for (let k = 0; k + 1 < ordine.length; k++) {
    const a = ordine[k];
    const b = ordine[k + 1];
    if (regole.affiancabili.includes(blocchi[a].tipo) && regole.affiancabili.includes(blocchi[b].tipo) && !colonne.some(([x, y]) => [x, y].includes(a) || [x, y].includes(b))) {
      colonne.push([a, b]);
      k++;
    }
  }
  const hero = regole.hero ? (figure.find((f) => f.tipo === "hero")?.id ?? null) : null;
  const altre = figure.filter((f) => f.id !== hero).slice(0, regole.maxFigure);
  const posizionate = altre.map((f) => {
    const p = /^dopo:(\d+)$/.exec(f.posizione ?? "");
    const dopo = p && Number(p[1]) < n ? Number(p[1]) : Math.min(1, Math.max(0, n - 1));
    return { id: f.id, dopo };
  });
  return { modello: m, ordine, colonne, hero, figure: posizionate };
}

export type EsitoComposizione = { composizione: ComposizionePagina; problemi: string[] };
/**
 * Validazione per la console (più severa di quella del sito): permutazione esatta, chiusura in fondo, coppie solo di blocchi affiancabili
 * del modello e consecutive, figure solo tra quelle APPROVATE della versione, al massimo maxFigure.
 */
export function validaComposizione(x: unknown, blocchi: Blocco[], figure: FiguraPubblica[]): EsitoComposizione {
  const problemi: string[] = [];
  const o = (x && typeof x === "object" ? x : {}) as Partial<ComposizionePagina>;
  const m: ModelloLayout = (Object.keys(MODELLI_LAYOUT) as ModelloLayout[]).includes(o.modello as ModelloLayout) ? (o.modello as ModelloLayout) : "guida";
  const regole = MODELLI_LAYOUT[m];
  const v = visualiValidi({ immagini: figure, composizione: { modello: m, ordine: Array.isArray(o.ordine) ? o.ordine : [], colonne: Array.isArray(o.colonne) ? o.colonne : [], hero: typeof o.hero === "string" ? o.hero : null, figure: Array.isArray(o.figure) ? o.figure : [] } }, blocchi.length);
  if (!v?.composizione) {
    problemi.push("ordine dei blocchi non valido: deve contenere ogni blocco una sola volta");
    return { composizione: composizioneDaModello(m, blocchi, figure), problemi };
  }
  const c = v.composizione;
  const n = blocchi.length;
  if (n && blocchi[n - 1].tipo === "cta" && c.ordine[n - 1] !== n - 1) problemi.push("la chiamata all'azione finale deve restare in fondo");
  const colonne = c.colonne.filter(([a, b]) => {
    const ok = regole.affiancabili.includes(blocchi[a].tipo) && regole.affiancabili.includes(blocchi[b].tipo);
    if (!ok) problemi.push(`blocchi ${a + 1} e ${b + 1} non affiancabili nel modello «${regole.etichetta}»`);
    return ok;
  });
  if ((Array.isArray(o.colonne) ? o.colonne.length : 0) > c.colonne.length) problemi.push("coppie in colonna non consecutive o ripetute: ignorate");
  if (c.hero && !regole.hero) problemi.push(`il modello «${regole.etichetta}» non prevede un'immagine di apertura`);
  if (c.figure.length > regole.maxFigure) problemi.push(`troppe figure per il modello (massimo ${regole.maxFigure})`);
  const composizione: ComposizionePagina = { ...c, colonne, hero: regole.hero ? c.hero : null, figure: c.figure.slice(0, regole.maxFigure) };
  return { composizione, problemi };
}
