// Competitor Intelligence (FASE 09 M2). Modulo PURO: tipi, aree d'analisi per concorrente, validazioni, lettura delle analisi in
// Markdown con livelli. Regole: solo dati pubblici; ogni affermazione ha un LIVELLO (osservato / dichiarato / non disponibile) e una
// fonte; mai traffico, fatturato, clienti o posizionamenti stimati; URL in sitemap ≠ articoli ≠ pagine indicizzate (non misurabili).

export type LivelloAnalisi = "osservato" | "dichiarato" | "non_disponibile";
export type Priorita = "P1" | "P2" | "P3";

export type Concorrente = {
  id: string;
  nome: string;
  domini: string[];
  urlPrincipale: string;
  priorita: Priorita;
  stato: "attivo" | "sospeso";
  origine: "iniziale" | "console" | "scoperta";
  ecosistemaVerificato: boolean;
  note: string | null;
  revisione: number;
  creatoDa: string;
  creatoIl: string;
  aggiornatoIl: string | null;
};

export type RigaAnalisi = { area: string; livello: LivelloAnalisi; testo: string; fonte: string | null; metodo: "pagina pubblica" | "sitemap pubblica" | "robots.txt" | "manuale"; rilevatoIl: string };

/** Aree generali (per ogni concorrente) + aree specifiche richieste dal titolare il 03/12/2026. */
export const AREE_GENERALI = ["Posizionamento e identità", "Architettura SEO", "Landing page", "Patrimonio editoriale", "Strategia commerciale", "Copertura delle keyword", "Spunti per OMNIA AI"] as const;
export const AREE_SPECIFICHE: Record<string, string[]> = {
  cato: ["Scouting", "Intelligence", "Strumenti e funzionalità"],
  fareappalti: ["Notiziario Appalti", "Archivio editoriale", "Frequenza di pubblicazione", "Sentenze e approfondimenti normativi", "Categorie", "Strategia dei titoli", "Portale informativo e piattaforma", "Piattaforma agentica Viola", "Scouting", "Business Intelligence", "Offerte tecniche", "Simulazione della commissione", "Gestione ufficio gare", "DGUE", "Distribuzione dei contenuti", "Ecosistema dei domini"],
  edicta: ["Analisi documentale", "Rilevamento delle incongruenze", "Quesiti di chiarimento", "Verifica requisiti", "Aggiudicazioni", "Generazione delle buste"],
  easygara: ["Keyword «software per gare d'appalto»", "Title e H1", "Guide professionali", "Pagine comparative", "Offerte tecniche", "Prova gratuita", "Strategie di conversione"],
  appaltia: ["Specializzazione verticale", "Moduli settoriali", "Progettazione delle offerte tecniche", "Organizzazione dei criteri", "Posizionamento nei servizi"],
  bluenext: ["Scouting", "Analisi documentale", "Offerta economica", "Integrazione con cataloghi aziendali", "Ecosistema gestionale"],
};
export const areeDi = (id: string): string[] => [...AREE_GENERALI.slice(0, -1), ...(AREE_SPECIFICHE[id] ?? []), AREE_GENERALI[AREE_GENERALI.length - 1]];

export const ETICHETTA_LIVELLO: Record<LivelloAnalisi, string> = { osservato: "Osservato", dichiarato: "Dichiarato", non_disponibile: "Non disponibile" };

const DOMINIO = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
export const dominioValido = (d: string) => DOMINIO.test(d) && d.length <= 120;
/** «https://www.Esempio.it/x» → «esempio.it»; null se non è un dominio valido. */
export function dominioDa(v: string): string | null {
  let s = v.trim().toLowerCase();
  if (!s) return null;
  try {
    if (/^https?:\/\//.test(s)) s = new URL(s).hostname;
  } catch {
    return null;
  }
  s = s.replace(/^www\./, "").replace(/\/.*$/, "").replace(/\.$/, "");
  return dominioValido(s) ? s : null;
}
export const idDaNome = (nome: string) =>
  nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "concorrente";

/** Domini troppo generici per essere concorrenti (portali, social, enciclopedie, enti): esclusi dalla scoperta assistita. */
export const DOMINI_NON_CONCORRENTI = [
  "wikipedia.org", "youtube.com", "linkedin.com", "facebook.com", "instagram.com", "x.com", "twitter.com", "reddit.com", "amazon.it", "amazon.com",
  "google.com", "google.it", "gov.it", "europa.eu", "anticorruzione.it", "gazzettaufficiale.it", "normattiva.it", "mit.gov.it", "consip.it",
  "acquistinretepa.it", "ilsole24ore.com", "corriere.it", "repubblica.it", "omnia-ai.it", "omniaitalia.com",
];
export const generico = (d: string) => DOMINI_NON_CONCORRENTI.some((g) => d === g || d.endsWith(`.${g}`)) || /\.(gov|edu)\.[a-z]+$/.test(d) || /(^|\.)comune\./.test(d) || /^regione\./.test(d);

/**
 * Legge un'analisi in Markdown con LIVELLI espliciti (il formato dei file di Competitor Intelligence):
 *   «## 3. Area» → area; «- [OSSERVATO] testo (fonte: https://…)» → riga. Le righe senza livello sono ignorate (nessuna affermazione
 * senza livello entra nel registro); «osservato» e «dichiarato» senza URL di fonte sono SCARTATI e conteggiati.
 */
const parolePiene = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
/** Allinea il titolo di una sezione a un'area prevista (tutte le parole significative dell'area nel titolo; vince l'area più lunga). */
export function areaPrevista(titolo: string, aree: readonly string[]): string {
  const t = new Set(parolePiene(titolo));
  const cand = aree.filter((a) => {
    const w = parolePiene(a);
    return w.length > 0 && w.every((x) => t.has(x));
  });
  return cand.sort((a, b) => parolePiene(b).length - parolePiene(a).length)[0] ?? titolo;
}

export function leggiAnalisiMarkdown(md: string, rilevatoIl: string, aree: readonly string[] = []): { righe: RigaAnalisi[]; scartate: { riga: string; motivo: string }[] } {
  const righe: RigaAnalisi[] = [];
  const scartate: { riga: string; motivo: string }[] = [];
  let area = "Generale";
  let ultimaFonte: string | null = null;
  for (const grezza of md.split(/\r?\n/)) {
    const l = grezza.trim();
    const h = /^#{2,3}\s+(?:\d+[.)]\s*)?(.+?)\s*$/.exec(l);
    if (h) {
      area = areaPrevista(h[1].replace(/[*_`]/g, ""), aree).slice(0, 80);
      ultimaFonte = null;
      continue;
    }
    const m = /^[-*]\s*\[(OSSERVATO|DICHIARATO|NON DISPONIBILE)\]\s*(.+)$/i.exec(l);
    if (!m) continue;
    const livello = (m[1].toUpperCase() === "OSSERVATO" ? "osservato" : m[1].toUpperCase() === "DICHIARATO" ? "dichiarato" : "non_disponibile") as LivelloAnalisi;
    let testo = m[2].trim();
    let fonte: string | null = null;
    const f = /\((?:fonte|fonti)\s*:\s*([^)]*)\)\s*\.?\s*$/i.exec(testo) ?? /\(((?:stessa fonte|idem|come sopra)[^)]*)\)\s*\.?\s*$/i.exec(testo);
    if (f) {
      // «(fonte: idem)» = stessa fonte della riga precedente nella stessa area
      fonte = /https:\/\/[^\s,;)]+/.exec(f[1])?.[0] ?? (/^\s*(idem|ibidem|stessa|come sopra)/i.test(f[1]) ? ultimaFonte : null);
      testo = testo.slice(0, f.index).trim();
    } else {
      fonte = /https:\/\/[^\s,;)]+/.exec(testo)?.[0] ?? null;
    }
    testo = testo.replace(/\s+/g, " ").replace(/[.;,]\s*$/, "").slice(0, 800);
    if (testo.length < 3) {
      scartate.push({ riga: l.slice(0, 120), motivo: "testo vuoto" });
      continue;
    }
    if (livello !== "non_disponibile" && !fonte) {
      scartate.push({ riga: l.slice(0, 120), motivo: "affermazione senza URL di fonte" });
      continue;
    }
    const metodo = /sitemap/i.test(testo) && livello === "osservato" ? "sitemap pubblica" : /robots\.txt/i.test(testo) ? "robots.txt" : "pagina pubblica";
    if (fonte) ultimaFonte = fonte;
    righe.push({ area, livello, testo, fonte, metodo, rilevatoIl });
  }
  return { righe, scartate };
}

/** Riepilogo per area: quante affermazioni per livello (per la tabella del concorrente). */
export function riepilogoAree(righe: Pick<RigaAnalisi, "area" | "livello">[]) {
  const m = new Map<string, Record<LivelloAnalisi, number>>();
  for (const r of righe) {
    const x = m.get(r.area) ?? { osservato: 0, dichiarato: 0, non_disponibile: 0 };
    x[r.livello]++;
    m.set(r.area, x);
  }
  return [...m.entries()].map(([area, n]) => ({ area, ...n }));
}
