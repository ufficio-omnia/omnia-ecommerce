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
export const CONFIG_RICERCA_PREDEFINITA: ConfigRicerca = { attivo: false, fonti: FONTI_PREDEFINITE, maxRicerche: 8, maxLetture: 8, maxTokenPagina: 20_000, modello: "claude-sonnet-5-5", tettoPerRicercaUsd: 1 };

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
