// Sanitizzazione dei contenuti del CMS (FASE 08). Modulo puro.
//
// I contenuti sono DATI strutturati (blocchi tipizzati), mai HTML, JavaScript o MDX: il sito li disegna con i componenti React esistenti,
// che trattano ogni testo come testo (nessun dangerouslySetInnerHTML). In più qui si rifiuta in ingresso tutto ciò che somiglia a markup o
// a codice, si limitano le lunghezze e si ammettono solo collegamenti interni ([testo](/percorso)) e fonti https di domini ufficiali.
import type { Blocco, ContenutoPagina, Fonte } from "@/lib/seo/registro-tipi";

/** Blocchi che l'editor può creare. Gli altri tipi (schermate, piani, strumenti) restano dei componenti del codice. */
export const BLOCCHI_EDITOR = ["risposta", "prosa", "elenco", "passi", "celle", "tabella", "riquadro", "faq", "checklist", "collegamenti", "cta"] as const;
export type TipoBloccoEditor = (typeof BLOCCHI_EDITOR)[number];

export const LIMITI = { testo: 4000, titolo: 200, voci: 40, blocchi: 60, righeTabella: 60, colonneTabella: 8 } as const;

export const DOMINI_FONTI = /^https:\/\/(www\.)?(normattiva\.it|gazzettaufficiale\.it|mase\.gov\.it|anticorruzione\.it|store\.uni\.com|eur-lex\.europa\.eu|op\.europa\.eu|mit\.gov\.it|lavoro\.gov\.it|interno\.gov\.it)\//;

const MARKUP = /<\s*\/?\s*[a-z!?][^>]*>|<\s*script|javascript\s*:|data\s*:\s*text\/html|on[a-z]+\s*=|\{\{|\}\}|<%|%>|import\s+.*from\s+['"]|export\s+default/i;
const CONTROLLO = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;
const LINK = /\[([^\]]{1,200})\]\(([^)\s]{1,300})\)/g;

export type Problema = { percorso: string; messaggio: string };

/** Pulisce un testo (caratteri di controllo e di direzione del testo) e controlla markup, codice, lunghezza e collegamenti. */
export function controllaTesto(t: unknown, percorso: string, max: number = LIMITI.testo): { testo: string; problemi: Problema[] } {
  const problemi: Problema[] = [];
  if (typeof t !== "string") return { testo: "", problemi: [{ percorso, messaggio: "testo mancante o non valido" }] };
  const testo = t.replace(CONTROLLO, "").trim();
  if (testo.length > max) problemi.push({ percorso, messaggio: `testo troppo lungo (${testo.length} caratteri, massimo ${max})` });
  if (MARKUP.test(testo)) problemi.push({ percorso, messaggio: "contiene markup, codice o attributi di script: non ammesso" });
  for (const m of testo.matchAll(LINK)) {
    if (!/^\/[a-z0-9\-/]*$/.test(m[2])) problemi.push({ percorso, messaggio: `collegamento non ammesso «${m[2]}»: solo percorsi interni del sito` });
  }
  return { testo, problemi };
}

function testiDelBlocco(b: Record<string, unknown>): [string, unknown, number?][] {
  const out: [string, unknown, number?][] = [];
  const t = (k: string, max?: number) => b[k] !== undefined && out.push([k, b[k], max]);
  t("titolo", LIMITI.titolo);
  t("intro");
  t("testo");
  t("nota");
  t("didascalia");
  const lista = (k: string, f: (x: unknown, i: number) => void) => {
    const v = b[k];
    if (v === undefined) return;
    if (!Array.isArray(v) || v.length > LIMITI.voci) out.push([k, Array.isArray(v) ? `troppe voci (${v.length})` : "lista non valida", -1]);
    else v.forEach(f);
  };
  lista("paragrafi", (x, i) => out.push([`paragrafi[${i}]`, x]));
  lista("voci", (x, i) => {
    if (typeof x === "string") out.push([`voci[${i}]`, x]);
    else if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      if ("domanda" in o) out.push([`voci[${i}].domanda`, o.domanda, LIMITI.titolo], [`voci[${i}].risposta`, o.risposta]);
      if ("rif" in o) out.push([`voci[${i}].testo`, o.testo, LIMITI.titolo]);
    }
  });
  lista("passi", (x, i) => out.push([`passi[${i}].titolo`, (x as Record<string, unknown>)?.titolo, LIMITI.titolo], [`passi[${i}].testo`, (x as Record<string, unknown>)?.testo]));
  lista("celle", (x, i) => out.push([`celle[${i}].titolo`, (x as Record<string, unknown>)?.titolo, LIMITI.titolo], [`celle[${i}].testo`, (x as Record<string, unknown>)?.testo]));
  lista("intestazioni", (x, i) => out.push([`intestazioni[${i}]`, x, LIMITI.titolo]));
  return out;
}

/** Controlla un contenuto completo. Restituisce l'elenco dei problemi (vuoto = ammesso). Non modifica mai il contenuto in silenzio. */
export function controllaContenuto(c: ContenutoPagina, idRegistro: Set<string>): Problema[] {
  const problemi: Problema[] = [];
  const add = (p: Problema[]) => problemi.push(...p);
  add(controllaTesto(c.occhiello, "occhiello", LIMITI.titolo).problemi);
  add(controllaTesto(c.sottotitolo, "sottotitolo", 600).problemi);
  if (!Array.isArray(c.blocchi) || c.blocchi.length === 0) problemi.push({ percorso: "blocchi", messaggio: "nessun blocco" });
  if (c.blocchi.length > LIMITI.blocchi) problemi.push({ percorso: "blocchi", messaggio: `troppi blocchi (${c.blocchi.length})` });
  c.blocchi.forEach((b, i) => {
    const p = `blocchi[${i}]`;
    if (!(BLOCCHI_EDITOR as readonly string[]).includes(b.tipo)) {
      problemi.push({ percorso: p, messaggio: `tipo di blocco «${String(b.tipo)}» non ammesso nell'editor` });
      return;
    }
    for (const [k, v, max] of testiDelBlocco(b as unknown as Record<string, unknown>)) {
      if (max === -1) problemi.push({ percorso: `${p}.${k}`, messaggio: String(v) });
      else add(controllaTesto(v, `${p}.${k}`, max ?? LIMITI.testo).problemi);
    }
    if (b.tipo === "tabella") {
      if (b.intestazioni.length > LIMITI.colonneTabella || b.righe.length > LIMITI.righeTabella) problemi.push({ percorso: p, messaggio: "tabella troppo grande" });
      b.righe.forEach((r, ri) => r.forEach((cella, ci) => add(controllaTesto(cella, `${p}.righe[${ri}][${ci}]`, 600).problemi)));
      if (b.righe.some((r) => r.length !== b.intestazioni.length)) problemi.push({ percorso: p, messaggio: "righe con un numero di colonne diverso dalle intestazioni" });
    }
    if (b.tipo === "collegamenti") for (const v of b.voci) if (!v.rif.startsWith("/") && !idRegistro.has(v.rif)) problemi.push({ percorso: p, messaggio: `destinazione inesistente «${v.rif}»` });
    if (b.tipo === "cta" && !b.azioni.every((a) => ["demo", "piani", "abbonati", "contatti", "ricerca-gare", "scopri", "accedi"].includes(a))) problemi.push({ percorso: p, messaggio: "azione della CTA non ammessa" });
  });
  return problemi;
}

export function controllaFonti(fonti: Fonte[]): Problema[] {
  return fonti.flatMap((f, i) => [
    ...controllaTesto(f.titolo, `fonti[${i}].titolo`, 300).problemi,
    ...(DOMINI_FONTI.test(f.url) ? [] : [{ percorso: `fonti[${i}].url`, messaggio: "la fonte deve essere un URL https di un dominio ufficiale" }]),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(f.verificataIl) ? [] : [{ percorso: `fonti[${i}].verificataIl`, messaggio: "data di verifica mancante" }]),
  ]);
}

export type BloccoEditor = Extract<Blocco, { tipo: TipoBloccoEditor }>;
