// GEO Intelligence (FASE 09 M3). Modulo PURO.
// Un'osservazione è una risposta REALE di un motore o assistente AI, registrata con canale, data, motore e testo. Le citazioni si
// ricavano in modo deterministico dal testo e dagli URL (mai dal giudizio di un modello). Nessun «punteggio GEO»: solo conteggi
// spiegabili per domanda, motore e periodo. Le chiamate API ai modelli restano spente finché un budget GEO non è autorizzato.
import { dominioDa } from "./concorrenti/modello";

export type CanaleGeo = "api_modello" | "app_manuale";
export const MOTORI_GEO = ["Google AI Overviews", "Google AI Mode", "ChatGPT", "Gemini", "Perplexity", "Copilot", "Claude", "Altro"] as const;

/** Domande iniziali da osservare: domande reali di chi prepara le gare (nessun dato di clienti). Priorità dal valore commerciale. */
export const DOMANDE_INIZIALI: { domanda: string; cluster: string; priorita: "P1" | "P2" | "P3" }[] = [
  { domanda: "Qual è il miglior software per le gare d'appalto in Italia?", cluster: "prodotto", priorita: "P1" },
  { domanda: "Esiste un software con intelligenza artificiale per scrivere l'offerta tecnica di una gara d'appalto?", cluster: "offerta tecnica", priorita: "P1" },
  { domanda: "Come posso usare l'intelligenza artificiale per preparare una relazione tecnica di gara?", cluster: "offerta tecnica", priorita: "P1" },
  { domanda: "Quali software aiutano l'ufficio gare di un'impresa di pulizie?", cluster: "settori", priorita: "P1" },
  { domanda: "Come si analizza un disciplinare di gara velocemente?", cluster: "analisi documenti", priorita: "P2" },
  { domanda: "Come si scrive un'offerta migliorativa in una gara d'appalto?", cluster: "guide", priorita: "P2" },
  { domanda: "Quali strumenti esistono per trovare bandi di gara pubblici?", cluster: "ricerca gare", priorita: "P2" },
  { domanda: "Come si rispetta il limite di pagine della relazione tecnica?", cluster: "guide", priorita: "P2" },
  { domanda: "Che differenza c'è tra un consulente gare e un software per le gare?", cluster: "prodotto", priorita: "P2" },
  { domanda: "Come si prepara un piano di lavoro per una gara di pulizie?", cluster: "settori", priorita: "P3" },
  { domanda: "Cos'è il criterio dell'offerta economicamente più vantaggiosa?", cluster: "glossario", priorita: "P3" },
  { domanda: "Cosa fa il RUP in una gara d'appalto?", cluster: "glossario", priorita: "P3" },
];

const NOMI_OMNIA = [/\bomnia[\s-]?ai\b/i, /\bomnia-ai\.it\b/i];

/** Citazioni ricavate in modo deterministico: OMNIA AI per nome o dominio; concorrenti per dominio o nome registrato. */
export function rilevaCitazioni(testo: string, urlCitati: string[], concorrenti: { nome: string; domini: string[] }[]) {
  const domini = urlCitati.map((u) => dominioDa(u)).filter((d): d is string => !!d);
  const citaOmnia = NOMI_OMNIA.some((r) => r.test(testo)) || domini.some((d) => d === "omnia-ai.it" || d.endsWith(".omnia-ai.it"));
  const parole = (s: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu");
  const citati = concorrenti.filter((c) => c.domini.some((d) => domini.some((x) => x === d || x.endsWith(`.${d}`)) || parole(d).test(testo)) || (c.nome.length >= 4 && parole(c.nome).test(testo))).map((c) => c.nome);
  return { citaOmnia, concorrentiCitati: [...new Set(citati)], dominiCitati: [...new Set(domini)] };
}

/** Riepilogo per domanda: ultima osservazione per motore, quante citano OMNIA AI. Solo conteggi. */
export function riepilogoDomanda(oss: { motore: string; osservata_il: string; cita_omnia: boolean; canale: CanaleGeo }[]) {
  const ultima = new Map<string, (typeof oss)[number]>();
  for (const o of [...oss].sort((a, b) => b.osservata_il.localeCompare(a.osservata_il))) if (!ultima.has(o.motore)) ultima.set(o.motore, o);
  const u = [...ultima.values()];
  return { motoriOsservati: u.length, motoriCheCitano: u.filter((o) => o.cita_omnia).length, osservazioni: oss.length, ultima: u };
}

/** Adattatore delle API dei modelli: spento. Partirà solo con budget autorizzato, fornitore scelto e tetto (configurazione «geo_api»). */
export type ConfigGeoApi = { attivo: boolean; tettoMensileUsd: number; motori: string[] };
export const CONFIG_GEO_API_PREDEFINITA: ConfigGeoApi = { attivo: false, tettoMensileUsd: 0, motori: [] };
export function motiviBloccoGeoApi(c: ConfigGeoApi): string[] {
  const m: string[] = [];
  if (!c.attivo) m.push("osservazioni via API non autorizzate");
  if (!(c.tettoMensileUsd > 0)) m.push("budget GEO a zero");
  if (!c.motori.length) m.push("nessun motore scelto");
  return m;
}
