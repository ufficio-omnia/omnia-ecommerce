// SEO Rank Tracker (FASE 09 M2). Modulo PURO.
// Regole:
//  - posizione PUNTUALE osservata da una fonte SERP autorizzata, distinta dalla posizione MEDIA di Search Console (che resta a parte);
//  - posizione organica contata SOLO tra i risultati organici; gli annunci sono un elenco separato;
//  - un dominio assente dai risultati letti è «Non rilevato nei primi N risultati» (N = profondità EFFETTIVAMENTE letta): mai 101;
//  - variazione solo tra due rilevazioni confrontabili (stessa keyword, dispositivo, località); avviso se la variazione supera la soglia.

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
export type Rilevazione = { id: string; keywordId: number; fornitore: string; stato: "completata" | "fallita"; profonditaRichiesta: number; profonditaLetta: number; costoUsd: number; errore: string | null; rilevataIl: string; risultati: RisultatoSerp[] };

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
  | { stato: "rilevazione_fallita"; errore: string | null };

/** Posizione di un insieme di domini in una rilevazione: il PRIMO risultato organico; gli annunci contano solo come segnalazione. */
export function posizioneDi(r: Pick<Rilevazione, "stato" | "profonditaLetta" | "risultati" | "errore">, domini: string[]): Posizione {
  if (r.stato !== "completata") return { stato: "rilevazione_fallita", errore: r.errore };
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
export function posizionePagina(r: Pick<Rilevazione, "stato" | "profonditaLetta" | "risultati" | "errore">, domini: string[], pagina: string): Posizione {
  if (r.stato !== "completata") return { stato: "rilevazione_fallita", errore: r.errore };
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
  return "Rilevazione non riuscita";
}

export type Variazione = { tipo: "nuovo" | "perso" | "salito" | "sceso" | "stabile" | "non_confrontabile"; delta: number | null; testo: string };
/** Variazione tra rilevazione precedente e attuale. Positivo = migliorato (posizione più alta). «perso» = uscito dai risultati letti. */
export function variazione(prec: Posizione | null, att: Posizione): Variazione {
  if (!prec || prec.stato === "rilevazione_fallita" || att.stato === "rilevazione_fallita") return { tipo: "non_confrontabile", delta: null, testo: "—" };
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
