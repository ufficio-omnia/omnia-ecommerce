// Sanitizzazione dei contenuti del CMS (FASE 08). Modulo puro.
//
// I contenuti sono DATI strutturati (blocchi tipizzati), mai HTML, JavaScript o MDX: il sito li disegna con i componenti React esistenti,
// che trattano ogni testo come testo (nessun dangerouslySetInnerHTML). In più qui si rifiuta in ingresso tutto ciò che somiglia a markup o
// a codice, si limitano le lunghezze e si ammettono solo collegamenti interni ([testo](/percorso)) e fonti https di domini ufficiali.
import type { Blocco, ContenutoPagina, Fonte } from "@/lib/seo/registro-tipi";

/** Blocchi che l'editor può creare. Gli altri tipi (schermate, piani, strumenti) restano dei componenti del codice. */
// FASE 09: «indice» (ancore della pagina) e «flusso» (fasi in sequenza) servono alle guide del registro trasferite al CMS
export const BLOCCHI_EDITOR = ["risposta", "prosa", "elenco", "passi", "celle", "tabella", "riquadro", "faq", "checklist", "collegamenti", "indice", "flusso", "cta"] as const;
export type TipoBloccoEditor = (typeof BLOCCHI_EDITOR)[number];

export const LIMITI = { testo: 4000, titolo: 200, voci: 40, blocchi: 60, righeTabella: 60, colonneTabella: 8 } as const;

// AUT-2: allineato alle fonti ufficiali della ricerca specialistica (prima mancavano giustizia-amministrativa, mef, funzionepubblica, governo
// e agid: i fatti approvati da quelle fonti non diventavano fonti della pagina); sottodomini ufficiali ammessi (es. www, dati, servizi).
export const DOMINI_FONTI = /^https:\/\/([a-z0-9-]+\.)*(normattiva\.it|gazzettaufficiale\.it|mase\.gov\.it|anticorruzione\.it|store\.uni\.com|eur-lex\.europa\.eu|op\.europa\.eu|mit\.gov\.it|lavoro\.gov\.it|interno\.gov\.it|giustizia-amministrativa\.it|mef\.gov\.it|funzionepubblica\.gov\.it|governo\.it|agid\.gov\.it)\//;

// «on…=» solo con i NOMI di evento veri (FASE 09: «buono = 0,8» o «onere = 5%» sono testo, non attributi); i tag sono già bloccati
const MARKUP = /<\s*\/?\s*[a-z!?][^>]*>|<\s*script|javascript\s*:|data\s*:\s*text\/html|\bon(?:click|dblclick|load|unload|error|abort|mouse[a-z]*|pointer[a-z]*|touch[a-z]*|focus[a-z]*|blur|key[a-z]*|change|submit|input|reset|select|scroll|wheel|drag[a-z]*|drop|copy|cut|paste|toggle|animation[a-z]*|transition[a-z]*|begin|end|message|resize|show|invalid|contextmenu|beforeunload|hashchange|popstate|storage|play[a-z]*|pause|ended)\s*=|\{\{|\}\}|<%|%>|import\s+.*from\s+['"]|export\s+default/i;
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
      if ("ancora" in o) out.push([`voci[${i}].testo`, o.testo, LIMITI.titolo]);
    }
  });
  lista("fasi", (x, i) => {
    const o = (x ?? {}) as Record<string, unknown>;
    out.push([`fasi[${i}].titolo`, o.titolo, LIMITI.titolo]);
    if (o.testo !== undefined) out.push([`fasi[${i}].testo`, o.testo]);
  });
  lista("passi", (x, i) => out.push([`passi[${i}].titolo`, (x as Record<string, unknown>)?.titolo, LIMITI.titolo], [`passi[${i}].testo`, (x as Record<string, unknown>)?.testo]));
  lista("celle", (x, i) => out.push([`celle[${i}].titolo`, (x as Record<string, unknown>)?.titolo, LIMITI.titolo], [`celle[${i}].testo`, (x as Record<string, unknown>)?.testo]));
  lista("intestazioni", (x, i) => out.push([`intestazioni[${i}]`, x, LIMITI.titolo]));
  return out;
}

// Campi obbligatori di ogni blocco dell'editor (stessa forma di registro-tipi.ts). Senza questo controllo un JSON con la forma sbagliata
// entrerebbe nelle bozze e farebbe cadere l'anteprima (BloccoVista) e i controlli stessi.
type Forma = "testo" | "testi" | "coppie" | "matrice" | "azioni";
const FORME: Record<TipoBloccoEditor, Record<string, Forma>> = {
  risposta: { titolo: "testo", testo: "testo" },
  prosa: { paragrafi: "testi" },
  elenco: { voci: "testi" },
  passi: { titolo: "testo", passi: "coppie" },
  celle: { titolo: "testo", celle: "coppie" },
  tabella: { titolo: "testo", intestazioni: "testi", righe: "matrice" },
  riquadro: { titolo: "testo", paragrafi: "testi" },
  faq: { titolo: "testo", voci: "coppie" },
  checklist: { titolo: "testo", voci: "testi" },
  collegamenti: { titolo: "testo", voci: "coppie" },
  indice: { titolo: "testo", voci: "coppie" },
  flusso: { titolo: "testo", fasi: "coppie" },
  cta: { titolo: "testo", testo: "testo", azioni: "azioni" },
};
const CHIAVI_COPPIA: Record<string, string[]> = { passi: ["titolo", "testo"], celle: ["titolo", "testo"], faq: ["domanda", "risposta"], collegamenti: ["rif", "testo"], indice: ["testo", "ancora"], flusso: ["titolo"] };
const eTesto = (v: unknown) => typeof v === "string";
const eTesti = (v: unknown) => Array.isArray(v) && v.every(eTesto);

/** Struttura del contenuto: tipi dei campi obbligatori di ogni blocco. Un problema qui blocca SEMPRE il salvataggio, anche delle bozze. */
export function controllaStruttura(c: unknown): Problema[] {
  const problemi: Problema[] = [];
  if (!c || typeof c !== "object" || Array.isArray(c)) return [{ percorso: "contenuto", messaggio: "struttura non valida: serve un oggetto" }];
  const o = c as Record<string, unknown>;
  for (const k of ["occhiello", "sottotitolo"]) if (!eTesto(o[k])) problemi.push({ percorso: k, messaggio: "struttura non valida: serve un testo" });
  if (!Array.isArray(o.blocchi)) return [...problemi, { percorso: "blocchi", messaggio: "struttura non valida: serve una lista di blocchi" }];
  o.blocchi.forEach((b, i) => {
    const p = `blocchi[${i}]`;
    if (!b || typeof b !== "object" || Array.isArray(b)) return void problemi.push({ percorso: p, messaggio: "struttura non valida: serve un oggetto" });
    const r = b as Record<string, unknown>;
    const forma = FORME[r.tipo as TipoBloccoEditor];
    if (!forma) return; // il tipo non ammesso lo segnala controllaContenuto
    for (const [campo, f] of Object.entries(forma)) {
      const v = r[campo];
      const coppia = CHIAVI_COPPIA[r.tipo as string] ?? CHIAVI_COPPIA[campo];
      const ok =
        f === "testo" ? eTesto(v)
        : f === "testi" || f === "azioni" ? eTesti(v)
        : f === "matrice" ? Array.isArray(v) && v.every(eTesti)
        : Array.isArray(v) && v.every((x) => x && typeof x === "object" && coppia.every((k) => eTesto((x as Record<string, unknown>)[k])));
      if (!ok) {
        const atteso = f === "coppie" ? `una lista di { ${coppia.join(", ")} }` : f === "matrice" ? "una lista di righe di testi" : f === "testo" ? "un testo" : "una lista di testi";
        problemi.push({ percorso: `${p}.${campo}`, messaggio: `struttura non valida: serve ${atteso}` });
      }
    }
  });
  return problemi;
}

/** Controlla un contenuto completo. Restituisce l'elenco dei problemi (vuoto = ammesso). Non modifica mai il contenuto in silenzio. */
export function controllaContenuto(c: ContenutoPagina, idRegistro: Set<string>): Problema[] {
  const struttura = controllaStruttura(c);
  if (struttura.length) return struttura; // gli altri controlli presuppongono la forma giusta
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
    if (b.tipo === "indice") {
      // ogni voce punta a un'ancora ESISTENTE della stessa pagina (nessun collegamento esterno, nessun salto a vuoto)
      const ancore = new Set(c.blocchi.flatMap((x) => ("ancora" in x && typeof x.ancora === "string" ? [x.ancora] : [])));
      for (const v of b.voci) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.ancora) || !ancore.has(v.ancora)) problemi.push({ percorso: p, messaggio: `ancora «${v.ancora}» inesistente nella pagina` });
    }
    if ("ancora" in b && b.ancora !== undefined && (typeof b.ancora !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.ancora))) problemi.push({ percorso: `${p}.ancora`, messaggio: "ancora non valida (minuscole, cifre e trattini)" });
    if (b.tipo === "flusso" && (b.fasi.length < 2 || b.fasi.length > 12)) problemi.push({ percorso: p, messaggio: "un flusso ha da 2 a 12 fasi" });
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
