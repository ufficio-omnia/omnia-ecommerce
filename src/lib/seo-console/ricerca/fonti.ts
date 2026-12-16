// Fonti AMMESSE per lo Specialist Research Agent (FASE 09 TER), amministrabili dalla console (seo_configurazione «ricerca»).
// La ricerca web e la lettura delle pagine sono limitate a questi domini sia lato modello (allowed_domains degli strumenti) sia lato
// codice (verifica deterministica con la rete sicura): un fatto da un dominio non ammesso non viene mai verificato né usato.

export type FonteUfficiale = { dominio: string; nome: string; priorita: 1 | 2 | 3; ambito: string };

/** Priorità 1: norme e atti ufficiali; 2: autorità e giurisprudenza; 3: ministeri e altre fonti istituzionali. */
export const FONTI_PREDEFINITE: FonteUfficiale[] = [
  { dominio: "normattiva.it", nome: "Normattiva", priorita: 1, ambito: "testi normativi vigenti" },
  { dominio: "gazzettaufficiale.it", nome: "Gazzetta Ufficiale", priorita: 1, ambito: "pubblicazioni ufficiali" },
  { dominio: "eur-lex.europa.eu", nome: "EUR-Lex", priorita: 1, ambito: "diritto dell'Unione europea" },
  { dominio: "anticorruzione.it", nome: "ANAC", priorita: 2, ambito: "delibere, bandi tipo, comunicati, pareri" },
  { dominio: "giustizia-amministrativa.it", nome: "Giustizia amministrativa", priorita: 2, ambito: "sentenze di TAR e Consiglio di Stato" },
  { dominio: "mit.gov.it", nome: "Ministero delle Infrastrutture e dei Trasporti", priorita: 3, ambito: "codice dei contratti, circolari" },
  { dominio: "mase.gov.it", nome: "Ministero dell'Ambiente e della Sicurezza Energetica", priorita: 3, ambito: "Criteri Ambientali Minimi" },
  { dominio: "lavoro.gov.it", nome: "Ministero del Lavoro", priorita: 3, ambito: "costo del lavoro, CCNL, clausola sociale" },
  { dominio: "mef.gov.it", nome: "Ministero dell'Economia e delle Finanze", priorita: 3, ambito: "contabilità pubblica" },
  { dominio: "funzionepubblica.gov.it", nome: "Dipartimento della Funzione Pubblica", priorita: 3, ambito: "pubblica amministrazione" },
  { dominio: "governo.it", nome: "Governo", priorita: 3, ambito: "atti del Governo" },
  { dominio: "agid.gov.it", nome: "AgID", priorita: 3, ambito: "e-procurement e piattaforme digitali" },
];

export type ConfigRicerca = {
  /** ricerche a pagamento e letture reali delle fonti autorizzate da una persona («ATTIVA») */
  attivo: boolean;
  fonti: FonteUfficiale[];
  /** ricerche web massime per singola ricerca (nessun limite fisso nel codice: lo decide l'amministratore, entro MAX_ASSOLUTO) */
  maxRicerche: number;
  /** pagine lette massime per singola ricerca */
  maxLetture: number;
  /** token massimi di ogni pagina letta (contenuto troncato oltre) */
  maxTokenPagina: number;
  modello: string;
  tettoPerRicercaUsd: number;
};
export const MAX_ASSOLUTO = { ricerche: 50, letture: 50, tokenPagina: 60_000 };
export const CONFIG_RICERCA_PREDEFINITA: ConfigRicerca = { attivo: false, fonti: FONTI_PREDEFINITE, maxRicerche: 4, maxLetture: 6, maxTokenPagina: 8_000, modello: "claude-sonnet-5-5", tettoPerRicercaUsd: 1 };

const DOMINIO = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
/** Normalizza la configurazione salvata (valori fuori misura riportati entro i limiti; domini non validi scartati). */
export function configRicercaDa(x: Partial<ConfigRicerca> | null | undefined): ConfigRicerca {
  const c = { ...CONFIG_RICERCA_PREDEFINITA, ...(x ?? {}) };
  const n = (v: unknown, min: number, max: number, def: number) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.floor(Number(v)))) : def);
  const fonti = (Array.isArray(c.fonti) ? c.fonti : FONTI_PREDEFINITE)
    .filter((f) => f && typeof f.dominio === "string" && DOMINIO.test(f.dominio.toLowerCase()))
    .map((f) => ({ dominio: f.dominio.toLowerCase(), nome: String(f.nome ?? f.dominio).slice(0, 80), priorita: ([1, 2, 3].includes(Number(f.priorita)) ? Number(f.priorita) : 3) as 1 | 2 | 3, ambito: String(f.ambito ?? "").slice(0, 120) }))
    .slice(0, 40);
  return {
    attivo: c.attivo === true,
    fonti,
    maxRicerche: n(c.maxRicerche, 1, MAX_ASSOLUTO.ricerche, CONFIG_RICERCA_PREDEFINITA.maxRicerche),
    maxLetture: n(c.maxLetture, 0, MAX_ASSOLUTO.letture, CONFIG_RICERCA_PREDEFINITA.maxLetture),
    maxTokenPagina: n(c.maxTokenPagina, 2000, MAX_ASSOLUTO.tokenPagina, CONFIG_RICERCA_PREDEFINITA.maxTokenPagina),
    modello: typeof c.modello === "string" ? c.modello : CONFIG_RICERCA_PREDEFINITA.modello,
    tettoPerRicercaUsd: Math.max(0, Math.min(20, Number(c.tettoPerRicercaUsd) || 0)),
  };
}

/** L'URL appartiene a una fonte ammessa (dominio o sottodominio, solo https). */
export function fonteAmmessa(url: string, fonti: FonteUfficiale[]): FonteUfficiale | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    return fonti.find((f) => h === f.dominio || h.endsWith(`.${f.dominio}`)) ?? null;
  } catch {
    return null;
  }
}

/**
 * Fonti ufficiali che rispondono ai programmi con un controllo anti-robot (prova del 16/12: EUR-Lex). Restano fonti ammesse, ma la ricerca
 * web non le interroga: le loro pagine non sarebbero leggibili né verificabili. Nessun blocco viene aggirato.
 */
export const FONTI_NON_LEGGIBILI = ["eur-lex.europa.eu"];

// ───── AUT-2: natura del fatto, DETERMINISTICA dal dominio e dal percorso della fonte (nessuna migrazione: si calcola all'uso) ─────
export type NaturaFatto = "disposizione_normativa" | "interpretazione" | "indicazione_operativa";
export const ETICHETTA_NATURA: Record<NaturaFatto, string> = {
  disposizione_normativa: "Disposizione normativa",
  interpretazione: "Interpretazione (giurisprudenza o parere)",
  indicazione_operativa: "Indicazione operativa (prassi di autorità o ministero)",
};
const dominioDi = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};
const sotto = (host: string, d: string) => host === d || host.endsWith(`.${d}`);
/**
 * Natura di un fatto dalla sua fonte: testi normativi (Normattiva, Gazzetta Ufficiale, EUR-Lex) → disposizione normativa; sentenze e
 * pareri (Giustizia amministrativa, pareri e precontenzioso ANAC) → interpretazione; tutto il resto delle fonti ufficiali (delibere,
 * comunicati e bandi tipo ANAC, circolari dei ministeri, AgID) → indicazione operativa. In dubbio mai «disposizione normativa».
 */
export function naturaFonte(url: string): NaturaFatto {
  const h = dominioDi(url);
  const percorso = url.toLowerCase();
  if (["normattiva.it", "gazzettaufficiale.it", "eur-lex.europa.eu"].some((d) => sotto(h, d))) return "disposizione_normativa";
  if (sotto(h, "giustizia-amministrativa.it")) return "interpretazione";
  if (sotto(h, "anticorruzione.it") && /parer|precontenzios|massim|sentenz/.test(percorso)) return "interpretazione";
  return "indicazione_operativa";
}
/**
 * AUT-2 BIS: natura del fatto dal dominio E dal testo (affermazione e citazione). Il testo può solo ABBASSARE la natura data dal dominio
 * (una pagina di Normattiva o della Gazzetta che riporta un comunicato o un orientamento non è una disposizione), mai alzarla: in dubbio
 * mai «disposizione normativa».
 */
const SEGNI_INTERPRETAZIONE = /\b(secondo (il|la|l'|lo|i|le|gli)|sentenz|consiglio di stato|\btar\b|giurisprudenz|orientament|parere|massima|ha (chiarito|ritenuto|affermato|precisato|stabilito che)|ritien)/;
const SEGNI_OPERATIVI = /\b(linee guida|comunicato|faq|vademecum|bando tipo|bandi tipo|circolare|istruzion|manuale|indica di|raccomand|si consiglia|e' opportuno|buona prassi|modello di|schema di)/;
export function naturaFatto(url: string, testo: string, citazione = ""): NaturaFatto {
  const base = naturaFonte(url);
  const t = `${testo} ${citazione}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[‘’`]/g, "'");
  if (base === "interpretazione") return base;
  if (SEGNI_INTERPRETAZIONE.test(t)) return "interpretazione";
  if (base === "disposizione_normativa" && SEGNI_OPERATIVI.test(t)) return "indicazione_operativa";
  return base;
}
/** Etichetta della data: è la data della FONTE (atto o pubblicazione), mai la data di vigenza; per le norme la vigenza si riscontra a parte. */
export function etichettaData(natura: NaturaFatto, dataFonte: string | null): string | null {
  const d = dataFonte ? `data della fonte ${dataFonte} (non è la data di vigenza)` : null;
  if (natura !== "disposizione_normativa") return d;
  return [d, "vigenza: riscontrata da chi ha approvato il fatto sul testo vigente"].filter(Boolean).join(" · ");
}
/** Mesi oltre i quali un'interpretazione o un'indicazione operativa va ricontrollata prima dell'uso (le norme si controllano sulla vigenza). */
export const MESI_ATTUALITA = 24;
/** Nota di attualità per il brief: null se la fonte è recente o normativa; data assente → da riscontrare. */
export function notaAttualita(natura: NaturaFatto, dataFonte: string | null, oggi: string): string | null {
  if (natura === "disposizione_normativa") return null; // la vigenza delle norme si controlla sul testo (Normattiva), non sull'età
  if (!dataFonte) return "data della fonte non indicata: riscontrarne l'attualità";
  const [a, m] = dataFonte.split("-").map(Number);
  const [ao, mo] = oggi.split("-").map(Number);
  const mesi = (ao - a) * 12 + (mo - m);
  return mesi > MESI_ATTUALITA ? `fonte del ${dataFonte.slice(0, 7)}: riscontrarne l'attualità` : null;
}
