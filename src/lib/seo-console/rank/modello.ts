// SEO Rank Tracker (FASE 09 M2). Modulo PURO.
// Regole:
//  - posizione PUNTUALE osservata da una fonte SERP autorizzata, distinta dalla posizione MEDIA di Search Console (che resta a parte);
//  - posizione organica contata SOLO tra i risultati organici; gli annunci sono un elenco separato;
//  - un dominio assente dai risultati letti è «Non rilevato nei primi N risultati» (N = profondità EFFETTIVAMENTE letta): mai 101;
//  - variazione solo tra due rilevazioni confrontabili (stessa keyword, dispositivo, località); avviso se la variazione supera la soglia.

import { ETICHETTE_QUALITA, qualitaDaRisultatiSalvati, QUALITA_USABILI, type MetaRilevazione, type QualitaSerp } from "./qualita";

export type Dispositivo = "desktop" | "mobile";
export type KeywordMonitorata = {
  id: number;
  keyword: string;
  paese: string;
  lingua: string;
  dispositivo: Dispositivo;
  localita: string | null;
  profondita: 10 | 20 | 50 | 100;
  priorita: "P1" | "P2" | "P3";
  origine: "manuale" | "keyword_master" | "commerciali";
  frequenza: "manuale" | "settimanale" | "giornaliera";
  attiva: boolean;
  revisione: number;
};
export type RisultatoSerp = { tipo: "organico" | "annuncio"; posizione: number; dominio: string; url: string; titolo: string | null };
export type Rilevazione = {
  id: string;
  keywordId: number;
  fornitore: string;
  /** «non_attendibile» (AUT-SERP BIS, migrazione 0152): risposta degradata o parziale, salvata per tracciabilità e mai usata */
  stato: "completata" | "fallita" | "non_attendibile";
  profonditaRichiesta: number;
  profonditaLetta: number;
  costoUsd: number;
  errore: string | null;
  rilevataIl: string;
  risultati: RisultatoSerp[];
  /** qualità registrata (AUT-SERP BIS); assente per le rilevazioni precedenti: si ricava dai risultati salvati */
  qualita?: QualitaSerp | null;
  motivi?: string[];
  meta?: Partial<MetaRilevazione> | null;
  invalidataIl?: string | null;
  invalidataDa?: string | null;
  motivoInvalidazione?: string | null;
};

type PerQualita = Pick<Rilevazione, "stato" | "risultati"> & Partial<Pick<Rilevazione, "qualita" | "motivi" | "invalidataIl" | "motivoInvalidazione" | "errore">>;
/** Qualità effettiva: quella registrata oppure, per le righe precedenti ad AUT-SERP BIS, quella ricavata dai risultati salvati. */
export function qualitaDi(r: PerQualita): { qualita: QualitaSerp; motivi: string[] } {
  if (r.stato === "fallita") return { qualita: "errore", motivi: r.motivi ?? [] };
  if (r.qualita) return { qualita: r.qualita, motivi: r.motivi ?? [] };
  if (r.stato === "non_attendibile") return { qualita: "degradata", motivi: r.motivi ?? [] };
  return qualitaDaRisultatiSalvati(r.risultati);
}
/**
 * UNICO criterio per usare una rilevazione in posizioni correnti, variazioni, avvisi, fasce Top N, visibilità non di marchio, baseline
 * competitiva, Growth Engine (livello 1) e dossier del livello 2: completata, non invalidata, qualità valida (anche con ripristini).
 */
export function attendibile(r: PerQualita): boolean {
  return r.stato === "completata" && !r.invalidataIl && QUALITA_USABILI.includes(qualitaDi(r).qualita);
}
/** Perché una rilevazione non è usabile (null se è attendibile). */
export function motivoNonAttendibile(r: PerQualita): string | null {
  if (r.invalidataIl) return `invalidata: ${r.motivoInvalidazione ?? "motivo non indicato"}`;
  if (r.stato === "fallita") return `errore tecnico: ${r.errore ?? "rilevazione non riuscita"}`;
  const q = qualitaDi(r);
  if (QUALITA_USABILI.includes(q.qualita)) return null;
  return `${ETICHETTE_QUALITA[q.qualita]}${q.motivi.length ? `: ${q.motivi[0]}` : ""}`;
}

export const normalizzaKeyword = (k: string) => k.normalize("NFC").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
export const keywordValida = (k: string) => k.length >= 2 && k.length <= 120 && !/[<>"]/.test(k);

/** Dominio registrabile semplificato (senza «www.» e sottodomini comuni). */
export function dominioDiUrl(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^(www|m|amp)\./, "");
  } catch {
    return "";
  }
}
/** Vero se il dominio del risultato appartiene a uno dei domini (anche come sottodominio: blog.esempio.it ∈ esempio.it). */
export const appartiene = (dominio: string, domini: string[]) => domini.some((d) => dominio === d || dominio.endsWith(`.${d}`));

export type Posizione =
  | { stato: "rilevato"; posizione: number; url: string; titolo: string | null; annuncio: boolean }
  | { stato: "non_rilevato"; profondita: number; annuncio: boolean }
  | { stato: "rilevazione_fallita"; errore: string | null }
  | { stato: "non_attendibile"; motivo: string };

/** Posizione di un insieme di domini in una rilevazione: il PRIMO risultato organico; gli annunci contano solo come segnalazione. */
type RilevazioneLetta = Pick<Rilevazione, "stato" | "profonditaLetta" | "risultati" | "errore"> & Partial<Pick<Rilevazione, "qualita" | "motivi" | "invalidataIl" | "motivoInvalidazione">>;
/** Una rilevazione fallita resta «non riuscita»; una degradata, parziale o invalidata è «non attendibile»: mai «non rilevato». */
function nonUsabile(r: RilevazioneLetta): Posizione | null {
  if (r.stato === "fallita") return { stato: "rilevazione_fallita", errore: r.errore };
  const m = motivoNonAttendibile(r);
  return m ? { stato: "non_attendibile", motivo: m } : null;
}

export function posizioneDi(r: RilevazioneLetta, domini: string[]): Posizione {
  const no = nonUsabile(r);
  if (no) return no;
  const annuncio = r.risultati.some((x) => x.tipo === "annuncio" && appartiene(x.dominio, domini));
  const org = r.risultati.filter((x) => x.tipo === "organico" && x.posizione <= r.profonditaLetta && appartiene(x.dominio, domini)).sort((a, b) => a.posizione - b.posizione)[0];
  return org ? { stato: "rilevato", posizione: org.posizione, url: org.url, titolo: org.titolo, annuncio } : { stato: "non_rilevato", profondita: r.profonditaLetta, annuncio };
}

/** Percorso normalizzato di un URL (senza barra finale), per confrontare la pagina obiettivo. */
const percorsoUrl = (url: string) => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "") || "/";
  } catch {
    return null;
  }
};
/**
 * AUT-1 QUATER: posizione della SPECIFICA pagina obiettivo, distinta dalla migliore posizione del dominio (posizioneDi). Se il dominio
 * compare con un'altra pagina, la pagina obiettivo resta «non rilevata nei primi N» (N = profondità letta): mai zero, mai inventata.
 */
export function posizionePagina(r: RilevazioneLetta, domini: string[], pagina: string): Posizione {
  const no = nonUsabile(r);
  if (no) return no;
  const obiettivo = pagina.replace(/\/+$/, "") || "/";
  const annuncio = r.risultati.some((x) => x.tipo === "annuncio" && appartiene(x.dominio, domini) && percorsoUrl(x.url) === obiettivo);
  const org = r.risultati
    .filter((x) => x.tipo === "organico" && x.posizione <= r.profonditaLetta && appartiene(x.dominio, domini) && percorsoUrl(x.url) === obiettivo)
    .sort((a, b) => a.posizione - b.posizione)[0];
  return org ? { stato: "rilevato", posizione: org.posizione, url: org.url, titolo: org.titolo, annuncio } : { stato: "non_rilevato", profondita: r.profonditaLetta, annuncio };
}

export function testoPosizione(p: Posizione): string {
  if (p.stato === "rilevato") return `${p.posizione}`;
  if (p.stato === "non_rilevato") return `Non rilevato nei primi ${p.profondita} risultati`;
  if (p.stato === "non_attendibile") return "Rilevazione non attendibile";
  return "Rilevazione non riuscita";
}

export type Variazione = { tipo: "nuovo" | "perso" | "salito" | "sceso" | "stabile" | "non_confrontabile"; delta: number | null; testo: string };
/** Variazione tra rilevazione precedente e attuale. Positivo = migliorato (posizione più alta). «perso» = uscito dai risultati letti. */
export function variazione(prec: Posizione | null, att: Posizione): Variazione {
  if (!prec || prec.stato === "rilevazione_fallita" || att.stato === "rilevazione_fallita" || prec.stato === "non_attendibile" || att.stato === "non_attendibile") return { tipo: "non_confrontabile", delta: null, testo: "—" };
  if (prec.stato === "non_rilevato" && att.stato === "rilevato") {
    // entrato tra i risultati letti: confrontabile solo se la precedente aveva letto almeno fino alla posizione attuale
    return att.posizione <= prec.profondita ? { tipo: "nuovo", delta: null, testo: `entrato (${att.posizione})` } : { tipo: "non_confrontabile", delta: null, testo: "profondità diverse" };
  }
  if (prec.stato === "rilevato" && att.stato === "non_rilevato") {
    return prec.posizione <= att.profondita ? { tipo: "perso", delta: null, testo: `uscito dai primi ${att.profondita}` } : { tipo: "non_confrontabile", delta: null, testo: "profondità diverse" };
  }
  if (prec.stato === "non_rilevato" && att.stato === "non_rilevato") return { tipo: "stabile", delta: null, testo: "ancora non rilevato" };
  if (prec.stato === "rilevato" && att.stato === "rilevato") {
    const d = prec.posizione - att.posizione;
    return d === 0 ? { tipo: "stabile", delta: 0, testo: "=" } : d > 0 ? { tipo: "salito", delta: d, testo: `+${d}` } : { tipo: "sceso", delta: d, testo: `${d}` };
  }
  return { tipo: "non_confrontabile", delta: null, testo: "—" };
}

export const SOGLIA_AVVISO_PREDEFINITA = 5;
/** Avviso sulle variazioni significative: |delta| ≥ soglia, ingresso o uscita dai risultati letti, perdita della prima pagina. */
export function avviso(prec: Posizione | null, att: Posizione, soglia = SOGLIA_AVVISO_PREDEFINITA): string | null {
  const v = variazione(prec, att);
  if (v.tipo === "perso") return "Uscito dai risultati letti";
  if (v.tipo === "nuovo") return "Entrato nei risultati letti";
  if ((v.tipo === "salito" || v.tipo === "sceso") && Math.abs(v.delta!) >= soglia) return v.tipo === "salito" ? `Salito di ${v.delta}` : `Sceso di ${-v.delta!}`;
  if (prec?.stato === "rilevato" && att.stato === "rilevato" && prec.posizione <= 10 && att.posizione > 10) return "Uscito dalla prima pagina";
  if (prec?.stato === "rilevato" && att.stato === "rilevato" && prec.posizione > 10 && att.posizione <= 10) return "Entrato in prima pagina";
  return null;
}

/**
 * Scoperta ASSISTITA dei concorrenti dalle SERP rilevate: domini (non generici, non già nel registro, non OMNIA) che compaiono tra i primi
 * `entro` risultati organici di almeno `minKeyword` keyword DIVERSE. Restituisce le evidenze (keyword, posizione, data): decide una persona.
 */
export function candidatiDaSerp(
  rilevazioni: { keyword: string; rilevataIl: string; risultati: RisultatoSerp[] }[],
  noti: string[],
  escludi: (d: string) => boolean,
  entro = 20,
  minKeyword = 2,
) {
  const m = new Map<string, { keyword: string; posizione: number; il: string }[]>();
  for (const r of rilevazioni)
    for (const x of r.risultati) {
      if (x.tipo !== "organico" || x.posizione > entro) continue;
      const d = x.dominio.replace(/^www\./, "");
      if (!d || appartiene(d, noti) || escludi(d)) continue;
      const ev = m.get(d) ?? [];
      if (!ev.some((e) => e.keyword === r.keyword)) ev.push({ keyword: r.keyword, posizione: x.posizione, il: r.rilevataIl.slice(0, 10) });
      m.set(d, ev);
    }
  return [...m.entries()].filter(([, ev]) => ev.length >= minKeyword).map(([dominio, evidenze]) => ({ dominio, evidenze })).sort((a, b) => b.evidenze.length - a.evidenze.length);
}

/** Ultima e penultima rilevazione ATTENDIBILE (per posizione e variazione) e ultimo tentativo in assoluto (per lo stato mostrato). */
export function ultimeDi(rilevazioni: Rilevazione[]): { ultimoTentativo: Rilevazione | null; ultima: Rilevazione | null; precedente: Rilevazione | null } {
  const ord = [...rilevazioni].sort((a, b) => b.rilevataIl.localeCompare(a.rilevataIl));
  const ok = ord.filter(attendibile);
  return { ultimoTentativo: ord[0] ?? null, ultima: ok[0] ?? null, precedente: ok[1] ?? null };
}

export const FASCE_TOP = [3, 10, 20, 50, 100] as const;
export type RigaQuadro = { soggetto: string; domini: string[]; fasce: Record<(typeof FASCE_TOP)[number], number>; nonRilevate: number; misurate: number };
/**
 * Quadro competitivo (AUT-SERP BIS): per ogni soggetto, quante keyword lo vedono entro le prime 3/10/20/50/100 posizioni organiche, SOLO
 * sull'ultima rilevazione attendibile di ogni keyword. Le keyword di marchio si escludono con `escludi`. Nessun traffico attribuito.
 */
export function quadroCompetitivo(
  keyword: Pick<KeywordMonitorata, "id" | "keyword" | "attiva">[],
  rilevazioni: Rilevazione[],
  soggetti: { nome: string; domini: string[] }[],
  escludi: (keyword: string) => boolean = () => false,
): { righe: RigaQuadro[]; keywordMisurate: number; keywordSenzaDatoAttendibile: number } {
  const ultime = keyword
    .filter((k) => k.attiva && !escludi(k.keyword))
    .map((k) => ultimeDi(rilevazioni.filter((r) => r.keywordId === k.id && r.fornitore !== "simulato")).ultima);
  const misurate = ultime.filter((r): r is Rilevazione => !!r);
  const righe = soggetti.map((s) => {
    const fasce = { 3: 0, 10: 0, 20: 0, 50: 0, 100: 0 } as RigaQuadro["fasce"];
    let nonRilevate = 0;
    for (const r of misurate) {
      const p = posizioneDi(r, s.domini);
      if (p.stato === "rilevato") for (const f of FASCE_TOP) if (p.posizione <= f) fasce[f]++;
      if (p.stato === "non_rilevato") nonRilevate++;
    }
    return { soggetto: s.nome, domini: s.domini, fasce, nonRilevate, misurate: misurate.length };
  });
  return { righe, keywordMisurate: misurate.length, keywordSenzaDatoAttendibile: ultime.length - misurate.length };
}
