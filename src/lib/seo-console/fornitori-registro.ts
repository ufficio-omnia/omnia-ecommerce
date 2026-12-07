// Registro dei FORNITORI del Growth Engine (FASE 09 TER) con quattro stati distinti, mai confusi tra loro:
//   implementato  il codice dell'adattatore esiste ed è collaudato su risposte di esempio (sempre vero per le voci elencate);
//   configurabile la console permette di sceglierne modello, tetti e attivazione;
//   configurato   configurazione salvata e attiva + chiave presente nell'ambiente (si controlla il NOME della variabile, mai il valore);
//   collaudato    almeno un job REALE completato con costo > 0 (o, per Google, una lettura reale registrata). Un collaudo con
//                 fornitore simulato o deterministico NON conta.
// Puro: riceve l'ambiente, le configurazioni e gli indizi di collaudo; nessuna chiamata esterna.
import { CONNETTORI, type ConfigGeoConnettori, type IdConnettore } from "./geo-connettori";
import { statoGa4, statoSearchConsole } from "./google/configurazione";

type Ambiente = Record<string, string | undefined>;
export type StatoFornitore = { implementato: boolean; configurabile: boolean; configurato: boolean; collaudato: boolean; motivi: string[] };
export type VoceFornitore = { id: string; nome: string; responsabilita: string; variabili: string[]; stato: StatoFornitore; nota: string };

export type IndiziFornitori = {
  motore: { fornitore: string; attivo: boolean; tettoMensileUsd: number };
  ricerca: { attivo?: boolean; tettoPerRicercaUsd: number };
  visual: { fornitore: string; tettoPerImmagineUsd: number };
  geo: ConfigGeoConnettori & { attivo?: boolean; tettoMensileUsd?: number };
  rank: { fornitore: string | null; attivo: boolean; tettoMensileUsd: number };
  /** fornitori:agente con almeno un job reale completato e costo effettivo > 0 (es. «anthropic:scrittura», «openai:visual»). */
  jobReali: Set<string>;
  /** letture Google reali registrate (es. «gsc», «ga4»). */
  lettureGoogle: Set<string>;
};

const reale = (s: Set<string>, prefisso: string) => [...s].some((x) => x.startsWith(prefisso));

export function registroFornitori(env: Ambiente, i: IndiziFornitori): VoceFornitore[] {
  const v: VoceFornitore[] = [];
  const chiave = (n: string) => Boolean(env[n]);
  const voce = (id: string, nome: string, responsabilita: string, variabili: string[], configurabile: boolean, condizioni: [boolean, string][], collaudato: boolean, nota: string) => {
    const motivi = condizioni.filter(([ok]) => !ok).map(([, m]) => m);
    v.push({ id, nome, responsabilita, variabili, nota, stato: { implementato: true, configurabile, configurato: motivi.length === 0, collaudato, motivi } });
  };

  voce("anthropic-testo", "Anthropic · Messages API", "strategia, pianificazione, redazione, GEO, piano visivo, impaginazione", ["SEO_MOTORE_ANTHROPIC_KEY"], true,
    [[i.motore.fornitore === "anthropic", "fornitore del motore non «anthropic»"], [i.motore.attivo, "motore non attivato"], [i.motore.tettoMensileUsd > 0, "tetto mensile a zero"], [chiave("SEO_MOTORE_ANTHROPIC_KEY"), "chiave assente"]],
    [...i.jobReali].some((x) => x.startsWith("anthropic:") && !x.startsWith("anthropic:ricerca")), "Prezzi dal listino interno (PREZZI), letti il 03/12/2026.");
  voce("anthropic-ricerca", "Anthropic · ricerca e lettura web (fonti ufficiali)", "ricerca specialistica", ["SEO_MOTORE_ANTHROPIC_KEY"], true,
    [[i.ricerca.attivo === true, "ricerca non attivata"], [i.ricerca.tettoPerRicercaUsd > 0, "tetto per ricerca a zero"], [chiave("SEO_MOTORE_ANTHROPIC_KEY"), "chiave assente"]],
    reale(i.jobReali, "anthropic:ricerca"), "10 USD ogni 1.000 ricerche web più i token; domini limitati all'elenco delle fonti ammesse.");
  voce("openai-immagini", "OpenAI · generazione immagini", "Visual Design (solo immagini senza numeri né testo)", ["SEO_VISUAL_OPENAI_KEY"], true,
    [[i.visual.fornitore === "openai", "fornitore immagini non «openai»"], [i.visual.tettoPerImmagineUsd > 0, "tetto per immagine a zero"], [chiave("SEO_VISUAL_OPENAI_KEY"), "chiave dedicata assente"]],
    reale(i.jobReali, "openai:visual"), "Prezzi del modello immagini NON verificati: da confermare sul listino all'autorizzazione. Chiave separata da quella della copertina Titanium.");
  for (const id of Object.keys(CONNETTORI) as IdConnettore[]) {
    const d = CONNETTORI[id];
    const c = i.geo.connettori[id];
    voce(`geo-${id}`, `GEO via API · ${d.motore}`, "osservazioni GEO via API (canale distinto dall'app pubblica)", [d.envChiave], true,
      [[i.geo.attivo === true, "osservazioni via API non autorizzate"], [(i.geo.tettoMensileUsd ?? 0) > 0, "budget GEO a zero"], [Boolean(c?.attivo), "connettore spento"], [Boolean(c?.modello), "modello non scelto"], [chiave(d.envChiave), "chiave assente"]],
      reale(i.jobReali, `${id}:geo-api`), d.nota);
  }
  voce("dataforseo", "DataForSEO · SERP API", "posizionamenti (Rank Tracker)", ["SEO_DATAFORSEO_LOGIN", "SEO_DATAFORSEO_PASSWORD"], true,
    [[i.rank.fornitore === "dataforseo", "fornitore SERP non scelto"], [i.rank.attivo, "Rank Tracker non attivato"], [i.rank.tettoMensileUsd > 0, "tetto mensile a zero"], [chiave("SEO_DATAFORSEO_LOGIN") && chiave("SEO_DATAFORSEO_PASSWORD"), "credenziali assenti"]],
    reale(i.jobReali, "dataforseo:"), "Valutato a parte, fuori dai 50 USD del budget di prova.");
  const gsc = statoSearchConsole(env);
  const ga4 = statoGa4(env);
  voce("google-gsc", "Google Search Console (sola lettura)", "query, pagine, indicizzazione", ["SEO_GOOGLE_METODO", "SEO_GSC_PROPRIETA"], false,
    [[gsc.stato === "configurata", gsc.stato === "non_configurata" ? `mancano: ${gsc.mancanti.join(", ")}` : ""]], i.lettureGoogle.has("gsc"), "WIF solo in produzione: in locale e sullo staging resta non configurato.");
  voce("google-ga4", "Google Analytics 4 (sola lettura)", "traffico organico e conversioni", ["SEO_GOOGLE_METODO", "SEO_GA4_PROPRIETA"], false,
    [[ga4.stato === "configurata", ga4.stato === "non_configurata" ? `mancano: ${ga4.mancanti.join(", ")}` : ""]], i.lettureGoogle.has("ga4"), "Stessa identità del service account di Search Console.");
  return v;
}

/** Etichetta unica dello stato più avanzato raggiunto, per la console. */
export const statoSintetico = (s: StatoFornitore) => (s.collaudato ? "realmente collaudato" : s.configurato ? "configurato" : s.configurabile ? "configurabile" : "implementato");
