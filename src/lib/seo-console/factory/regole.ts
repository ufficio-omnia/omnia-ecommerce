// EDITORIAL FACTORY (report 85): regole PURE dei lotti editoriali. Nessun accesso a rete o database: le usano la console, l'esecutore
// e la batteria. Le regole che contano per i soldi e per i permessi stanno ANCHE nel database (migrazione 0156): qui si spiegano e si
// anticipano, là si fanno rispettare.

export const GENERI = ["guida", "glossario", "magazine", "nuova_pagina", "aggiornamento_cms", "revisione_registro"] as const;
export type Genere = (typeof GENERI)[number];
export const ETICHETTA_GENERE: Record<Genere, string> = {
  guida: "Guida",
  glossario: "Voce di glossario",
  magazine: "Articolo del Magazine",
  nuova_pagina: "Nuova pagina (commerciale o comparativa)",
  aggiornamento_cms: "Aggiornamento di una pagina del CMS",
  revisione_registro: "Revisione di una pagina del registro (A1)",
};

/**
 * Preventivo REALISTICO per pagina (USD), dai consumi reali dei piloti (report 83, allegato A §5.2): DGUE ordinaria 0,53 (ricerca 0,40 +
 * testo 0,13), /offerta-tecnica 0,18 senza ricerca. Immagine di apertura: 0,05 USD dove prevista (report 84: 1372 token in uscita misurati,
 * stima 0,0533 con il margine), al posto dei 0,26 prudenziali dell'allegato A. La prima elaborazione DGUE (3,53 USD) è ECCEZIONALE
 * (difetti del collaudo) e non entra nel costo ordinario.
 */
export const COSTO_IMMAGINE_APERTURA_USD = 0.05;
/**
 * Tipi di pagina che nel preventivo hanno l'immagine di apertura AI: l'esecutore la chiede SOLO per questi (85-bis, difetto D1).
 * L'immagine resta in bozza fino all'approvazione di una persona; la spesa passa dai tetti del lotto, della pagina e della categoria Immagini.
 */
export const GENERI_CON_IMMAGINE: ReadonlySet<Genere> = new Set<Genere>(["guida", "magazine", "nuova_pagina"]);
export const PREVENTIVO_GENERE: Record<Genere, number> = {
  guida: 0.59,
  glossario: 0.26,
  // 85-bis: il contesto del motore chiede la ricerca anche per Magazine e confronti (stime del 21/12 sulle pagine del pilota):
  // stesso costo realistico di una guida (ricerca 0,40 + testo 0,13 + immagine 0,05), non più 0,42 e 0,45 senza ricerca
  magazine: 0.59,
  nuova_pagina: 0.59,
  aggiornamento_cms: 0.53,
  revisione_registro: 0.18,
};

/**
 * Stima PRUDENTE del motore per pagina (USD): quella che il motore calcola prima di spendere e che l'elaborazione deve avere autorizzata
 * (regola 0149: autorizzato ≥ stima del motore). Misurata il 21/12/2026 sulle 5 pagine del pilota con i modelli e il listino in produzione:
 * con ricerca e immagine 1,26–1,27 USD, glossario senza ricerca 0,51. A consuntivo i piloti costano circa il 45% di questa stima.
 */
export const STIMA_MOTORE_GENERE: Record<Genere, number> = {
  guida: 1.3,
  glossario: 0.55,
  magazine: 1.3,
  nuova_pagina: 1.3,
  aggiornamento_cms: 1.3,
  revisione_registro: 0.55,
};
/**
 * RISERVA della pagina salvata nel lotto (seo_lotti_voci.stima_usd): la stima prudente del motore al netto del margine per pagina, così
 * «riserva × (1 + margine)» copre la stima del motore (regola 0156 sul collegamento della pagina). La somma delle riserve è il minimo del
 * tetto del lotto; il preventivo da mostrare resta quello realistico (PREVENTIVO_GENERE).
 */
export const riservaVoce = (g: Genere, margine: number): number => Math.ceil((STIMA_MOTORE_GENERE[g] / (1 + margine)) * 100 - 1e-9) / 100;
/** Preventivo realistico di un insieme di pagine (per genere). */
export const realisticoDi = (generi: Genere[]): number => Math.round(generi.reduce((s, g) => s + PREVENTIVO_GENERE[g], 0) * 100) / 100;
/** Scenari dichiarati (allegato A §5.3): prudenziale +60% sul testo e 1,3 immagini; massimo: 10% delle pagine al costo eccezionale. */
export const COSTO_ECCEZIONALE_USD = 3.53;
export function scenari(stime: number[]): { realistico: number; prudenziale: number; massimo: number } {
  const r = stime.reduce((s, x) => s + x, 0);
  const prudenziale = stime.reduce((s, x) => s + x * 1.6, 0);
  const n = stime.length;
  const eccezionali = Math.ceil(n * 0.1);
  const ordinati = [...stime].sort((a, b) => a - b);
  const massimo = ordinati.slice(0, n - eccezionali).reduce((s, x) => s + x * 1.6, 0) + eccezionali * COSTO_ECCEZIONALE_USD;
  const tondo = (x: number) => Math.round(x * 100) / 100;
  return { realistico: tondo(r), prudenziale: tondo(prudenziale), massimo: tondo(massimo) };
}

export const DIMENSIONI_LOTTO = [5, 10, 20, 50] as const;
export const MAX_VOCI = 50;
export const TETTO_MASSIMO_LOTTO_USD = 200;
export const MARGINE_PAGINA_PREDEFINITO = 0.25;

/** Vincolo V1 (assoluto): nessuna pagina pubblica dedicata alle singole gare d'appalto, nessun archivio di bandi. Uguale al controllo SQL. */
export const V1 = /^\/(gare|bandi|bando|gara|appalti|avvisi)(\/|$)/;
export const URL_SITO = /^\/[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;

/** Genere suggerito dall'URL e dal tipo dell'opportunità. */
export function genereDa(url: string, tipoOpportunita?: string | null, nelRegistro = false): Genere {
  if (nelRegistro) return "revisione_registro";
  if (tipoOpportunita === "aggiornamento" || tipoOpportunita === "ottimizzazione") return "aggiornamento_cms";
  if (url.startsWith("/guide/") || url.startsWith("/approfondimenti/")) return "guida";
  if (url.startsWith("/glossario/")) return "glossario";
  if (url.startsWith("/magazine/") || url.startsWith("/articoli/")) return "magazine";
  return "nuova_pagina";
}

/**
 * Titolo pulito per la console: toglie i prefissi tecnici delle opportunità («Magazine, categoria «Guide pratiche»: …», «Magazine: …»,
 * «Nuova voce di glossario: …», «Pagina di confronto: …») e le virgolette che restano. Deterministico, nessun modello.
 */
export function titoloPulito(t: string): string {
  let x = t.trim();
  x = x.replace(/^Magazine,\s*categoria\s*«[^»]*»\s*:\s*/i, "");
  x = x.replace(/^(Magazine|Nuova voce di glossario|Pagina di confronto|Guida|Articolo)\s*:\s*/i, "");
  x = x.replace(/^«([^»]+)»$/, "$1");
  x = x.replace(/\s{2,}/g, " ").trim();
  return x ? x[0].toUpperCase() + x.slice(1) : t.trim();
}

export const prioritaNumero = (p: string | number | null | undefined): number => (typeof p === "number" ? Math.min(5, Math.max(1, p)) : p === "P1" ? 1 : p === "P2" ? 2 : p === "P3" ? 3 : 3);

export type VoceProposta = { url: string; genere: Genere; titolo: string; keyword: string; priorita: number; stima: number; opportunita?: string | null; voce?: string | null };

/** Controlli della composizione prima della creazione (gli stessi del database, con messaggi leggibili). */
export function controllaComposizione(voci: VoceProposta[], aperte: Set<string>, online: Set<string>): string[] {
  const errori: string[] = [];
  if (voci.length < 1 || voci.length > MAX_VOCI) errori.push(`un lotto contiene da 1 a ${MAX_VOCI} pagine (qui ${voci.length})`);
  const visti = new Set<string>();
  for (const v of voci) {
    if (!URL_SITO.test(v.url)) errori.push(`URL non valido: ${v.url}`);
    if (V1.test(v.url)) errori.push(`vincolo V1: nessuna pagina dedicata alle singole gare (${v.url})`);
    if (visti.has(v.url)) errori.push(`pagina ripetuta nel lotto: ${v.url}`);
    visti.add(v.url);
    if (aperte.has(v.url)) errori.push(`${v.url} è già in un altro lotto aperto`);
    if (v.genere !== "revisione_registro" && v.genere !== "aggiornamento_cms" && online.has(v.url)) errori.push(`${v.url} esiste già: va scelto «aggiornamento» o «revisione», non una pagina nuova`);
    if (!(v.stima >= 0)) errori.push(`stima non valida per ${v.url}`);
  }
  return errori;
}

// ───── Esiti dei passi: cosa ferma il LOTTO e cosa ferma solo la PAGINA ─────
/** Anomalie ECONOMICHE: fermano tutto il lotto (riprende solo una persona). */
const ECONOMICHE = /tetto del lotto|tetto mensile|tetto per job|budget (complessivo|della categoria)|margine|motore spento|costo INCERTO|esito INCERTO|esito o costo NON chiuso|lotto .* non in corso/i;
/** Anomalie SISTEMICHE: fermano tutto il lotto. */
const SISTEMICHE = /interruttore|migrazione|non autorizzato|serve un amministratore|Orchestrazione non disponibile|Motore non disponibile/i;
/** Errori del FORNITORE (rete, limiti, sovraccarico): contano come consecutivi; dal terzo il lotto si ferma. */
const FORNITORE = /\b(429|5\d\d)\b|rate.?limit|overloaded|sovraccaric|timeout|scadut|ECONNRESET|ETIMEDOUT|fetch failed|rete|network|non raggiungibile/i;

export type Classe = "economica" | "sistemica" | "fornitore" | "pagina";
export function classificaErrore(messaggio: string): Classe {
  if (ECONOMICHE.test(messaggio)) return "economica";
  if (SISTEMICHE.test(messaggio)) return "sistemica";
  if (FORNITORE.test(messaggio)) return "fornitore";
  return "pagina";
}
export const MAX_ERRORI_FORNITORE = 3;

/** Perché una pagina NON è pronta: spiegazione per la persona (brief §10: «il motore deve poter spiegare»). */
export function perche(x: { statoVoce: string; motivoVoce?: string | null; statoElaborazione?: string | null; errore?: string | null; bloccantiCms?: string[]; fattiDaRivedere?: number; figureDaApprovare?: number }): string {
  if (x.statoVoce === "esclusa") return `Esclusa: ${x.motivoVoce ?? "da una persona"}.`;
  if (x.statoVoce === "in_attesa") return "Non ancora avviata: il lotto non è autorizzato o la pagina aspetta il suo turno.";
  if (x.statoElaborazione === "in_attesa_verifica_fonti") return `In attesa di una persona: ${x.fattiDaRivedere ?? 0} fatti verificati da approvare o respingere nel centro di revisione.`;
  if (x.statoElaborazione === "in_attesa_approvazione_visual") return `In attesa di una persona: ${x.figureDaApprovare ?? 0} figure da approvare o rifiutare.`;
  if (x.statoVoce === "bloccata") return `Sospesa: ${x.motivoVoce ?? x.errore ?? "motivo non registrato"}. Le altre pagine del lotto proseguono.`;
  if (x.bloccantiCms?.length) return `Controlli non superati: ${x.bloccantiCms.slice(0, 3).join("; ")}.`;
  if (x.statoVoce === "conclusa") return "Bozza pronta: serve l'approvazione editoriale di una persona; la pubblicazione è un passo ancora separato.";
  return "In lavorazione: l'esecutore avanza un passo alla volta.";
}

/** Riepilogo deterministico dello stato del lotto. */
export function avanzamento(voci: { stato: string }[]): { totale: number; concluse: number; avviate: number; bloccate: number; escluse: number; inAttesa: number; percentuale: number } {
  const c = (s: string) => voci.filter((v) => v.stato === s).length;
  const totale = voci.length;
  const concluse = c("conclusa");
  const escluse = c("esclusa");
  const utili = totale - escluse;
  return { totale, concluse, avviate: c("avviata"), bloccate: c("bloccata"), escluse, inAttesa: c("in_attesa"), percentuale: utili ? Math.round((concluse / utili) * 100) : 0 };
}

/** Importo autorizzato per una pagina del lotto: stima della voce × (1 + margine), mai sotto la stima del motore. */
export function autorizzatoPagina(stimaVoce: number, margine: number, stimaMotore: number): { ok: true; usd: number } | { ok: false; motivo: string } {
  const tetto = Math.round(stimaVoce * (1 + margine) * 10000) / 10000;
  if (stimaMotore > tetto + 1e-9) return { ok: false, motivo: `la stima del motore (${stimaMotore.toFixed(4)} USD) supera la stima del lotto più il margine (${tetto.toFixed(4)} USD): correggi la stima della voce o escludila` };
  return { ok: true, usd: tetto };
}

// ───── Approvazioni multiple: si approva SOLO ciò che è elencato e ammissibile ─────
export type FattoRevisione = { id: number; verifica: string; revisione: string; testo: string };
/**
 * Fatti approvabili in blocco: solo quelli scelti, VERIFICATI dal codice (citazione trovata nella fonte) e ancora «da rivedere». Un fatto
 * non verificato (non corrispondente, non raggiungibile, fonte non ammessa, da verificare) non si approva mai, né da solo né in blocco.
 */
export function fattiApprovabili(fatti: FattoRevisione[], scelti: number[]): { approvabili: FattoRevisione[]; esclusi: { id: number; motivo: string }[] } {
  const per = new Map(fatti.map((f) => [f.id, f]));
  const approvabili: FattoRevisione[] = [];
  const esclusi: { id: number; motivo: string }[] = [];
  for (const id of [...new Set(scelti)]) {
    const f = per.get(id);
    if (!f) esclusi.push({ id, motivo: "non appartiene a questo lotto" });
    else if (f.verifica !== "verificato") esclusi.push({ id, motivo: `non verificato dal codice («${f.verifica}»): non si approva` });
    else if (f.revisione !== "da_rivedere") esclusi.push({ id, motivo: `già ${f.revisione}` });
    else approvabili.push(f);
  }
  return { approvabili, esclusi };
}
/** Frase di conferma di un'approvazione multipla: contiene il NUMERO esatto degli elementi, così non si conferma «a scatola chiusa». */
export const fraseConferma = (azione: "APPROVO" | "RESPINGO" | "PUBBLICA" | "PROGRAMMA", n: number, cosa: string) => `${azione} ${n} ${cosa}`;

export type FiguraRevisione = { id: string; stato: string };
export function figureDecidibili(figure: FiguraRevisione[], scelte: string[]): { ok: string[]; esclusi: { id: string; motivo: string }[] } {
  const per = new Map(figure.map((f) => [f.id, f]));
  const ok: string[] = [];
  const esclusi: { id: string; motivo: string }[] = [];
  for (const id of [...new Set(scelte)]) {
    const f = per.get(id);
    if (!f) esclusi.push({ id, motivo: "non appartiene a questo lotto" });
    else if (f.stato !== "bozza") esclusi.push({ id, motivo: `già ${f.stato}` });
    else ok.push(id);
  }
  return { ok, esclusi };
}

/** «AAAA-MM-GGTHH:MM» letto come ora di Roma (ora legale compresa) → istante UTC. null se non valido o inesistente (cambio d'ora). */
export function istanteDaOraRoma(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const [a, me, g, h, mi] = m.slice(1).map(Number);
  const ipotesi = Date.UTC(a, me - 1, g, h, mi);
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const leggi = (t: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  };
  for (const scarto of [60, 120]) {
    const t = ipotesi - scarto * 60_000;
    if (leggi(t) === ipotesi) return new Date(t);
  }
  return null;
}
