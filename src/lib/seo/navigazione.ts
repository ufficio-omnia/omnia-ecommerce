// Navigazione globale di omnia-ai.it: menu principale (header) e piè di pagina (FASE 07). Modulo puro: lo usano i componenti, la
// verifica del registro e la simulazione con 1.000 pagine (scripts/verifica-navigazione-seo.ts).
//
// REGOLA PERMANENTE: header e piè di pagina NON crescono con il numero delle pagine. Hanno una struttura fissa (voci di piattaforma qui
// sotto) più le sole schede del registro con `navigazione.menu` / `navigazione.piede` esplicito. Guide, voci del glossario, articoli e
// settori si raggiungono dagli HUB, dalle briciole e dai collegamenti contestuali, mai da una voce automatica del piè di pagina.
// Una voce compare solo se la sua destinazione è visibile: mai un collegamento a una bozza o a una 404.
import type { ColonnaPiede, SchedaPagina } from "./registro-tipi";
import { REGISTRO, visibile } from "./registro";

type Ambiente = Record<string, string | undefined>;

export type VoceNavigazione = { url: string; etichetta: string; esterna?: boolean };

/** Tetti fissi, controllati dalla verifica e dalla simulazione: il menu e ogni colonna non possono superarli. */
export const MASSIMO_VOCI_MENU = 6;
export const MASSIMO_VOCI_COLONNA = 6;

type VoceFissa = { url: string; etichetta: string; ordine: number };

/** Voci di piattaforma del menu principale, sempre presenti (pagine esistenti fuori dal registro). «Accedi» è a parte. */
export const MENU_FISSO: VoceFissa[] = [
  { url: "/come-funziona", etichetta: "Come funziona", ordine: 1 },
  { url: "/ricerca-gare", etichetta: "Ricerca gare", ordine: 2 },
  { url: "/piani", etichetta: "Piani", ordine: 4 },
  { url: "/demo", etichetta: "Demo", ordine: 5 },
  { url: "/contatti", etichetta: "Contatti", ordine: 6 },
];

export const TITOLI_COLONNE: Record<ColonnaPiede, string> = {
  piattaforma: "Piattaforma",
  soluzioni: "Soluzioni",
  risorse: "Risorse",
  azienda: "Azienda",
};
const ORDINE_COLONNE: ColonnaPiede[] = ["piattaforma", "soluzioni", "risorse", "azienda"];

/** Voci fisse del piè di pagina (pagine esistenti fuori dal registro). Le altre arrivano dal registro, solo se selezionate. */
export const PIEDE_FISSO: Record<ColonnaPiede, VoceFissa[]> = {
  piattaforma: [
    { url: "/come-funziona", etichetta: "Come funziona", ordine: 1 },
    { url: "/piani", etichetta: "Piani", ordine: 2 },
    { url: "/demo", etichetta: "Demo", ordine: 3 },
    { url: "/login", etichetta: "Accedi", ordine: 4 },
  ],
  soluzioni: [{ url: "/ricerca-gare", etichetta: "Ricerca gare", ordine: 3 }],
  risorse: [{ url: "/newsletter", etichetta: "Newsletter", ordine: 5 }],
  azienda: [
    { url: "/contatti", etichetta: "Contatti", ordine: 2 },
    { url: "/riservatezza", etichetta: "Riservatezza", ordine: 3 },
  ],
};

const ordina = (a: { ordine: number }, b: { ordine: number }) => a.ordine - b.ordine;

/** Menu principale: voci fisse + schede con `navigazione.menu`, visibili, entro il tetto. */
export function vociMenu(env: Ambiente, registro: SchedaPagina[] = REGISTRO): VoceNavigazione[] {
  const dalRegistro = registro
    .filter((s) => s.navigazione?.menu && visibile(s, env))
    .map((s) => ({ url: s.url, etichetta: s.navigazione!.menu!.etichetta ?? s.etichetta, ordine: s.navigazione!.menu!.ordine }));
  return [...MENU_FISSO, ...dalRegistro]
    .sort(ordina)
    .slice(0, MASSIMO_VOCI_MENU)
    .map(({ url, etichetta }) => ({ url, etichetta }));
}

/** Piè di pagina a quattro colonne: voci fisse + schede con `navigazione.piede`, visibili, entro il tetto per colonna. */
export function colonnePiede(env: Ambiente, registro: SchedaPagina[] = REGISTRO): { id: ColonnaPiede; titolo: string; voci: VoceNavigazione[] }[] {
  return ORDINE_COLONNE.map((id) => {
    const dalRegistro = registro
      .filter((s) => s.navigazione?.piede?.colonna === id && visibile(s, env))
      .map((s) => ({ url: s.url, etichetta: s.navigazione!.piede!.etichetta ?? s.etichetta, ordine: s.navigazione!.piede!.ordine }));
    const voci = [...PIEDE_FISSO[id], ...dalRegistro]
      .sort(ordina)
      .slice(0, MASSIMO_VOCI_COLONNA)
      .map(({ url, etichetta }) => ({ url, etichetta }));
    return { id, titolo: TITOLI_COLONNE[id], voci };
  }).filter((c) => c.voci.length > 0);
}
