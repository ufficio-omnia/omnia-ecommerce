// Classificazione delle query di Search Console (FASE 08, marchio rivisto nella FASE 09 M1). Modulo puro. Ogni query riceve tutte le classi
// che le corrispondono (può essere «non brand» e «commerciale» e «settoriale»), con la regola che l'ha decisa. Nessun dato inventato: si
// classificano solo le query restituite da Google (quelle anonimizzate non ci sono).
//
// MARCHIO (FASE 09 M1, segnalazione del titolare: «omniaia» risultava Non brand):
//  - si confronta la query NORMALIZZATA (minuscole, senza accenti, punteggiatura → spazio) e la sua forma COMPATTA (senza spazi): così
//    «omniaia», «omniaai», «omnia ia», «omnia-ai.it», «omnia.ai» sono riconosciute come varianti del marchio;
//  - la sola parola «omnia» NON basta: «Omnia» è un nome usato da altre aziende. Senza una variante certa la query è «Da verificare» e si
//    conta A PARTE (mai sommata né al brand né al non brand);
//  - le ESCLUSIONI (es. il nome di un'altra azienda) tolgono la query dal marchio;
//  - varianti, termini ambigui ed esclusioni si gestiscono dalla console (tabella seo_query_marchio); qui ci sono i valori di partenza.
export type ClasseQuery = "brand" | "non_brand" | "da_verificare" | "commerciale" | "informativa" | "settoriale" | "normativa" | "strumenti";

export type Regola = { classe: Exclude<ClasseQuery, "non_brand" | "brand" | "da_verificare">; re: RegExp; nota: string };

export type TipoTermineMarchio = "variante" | "ambiguo" | "esclusione";
export type TermineMarchio = { termine: string; tipo: TipoTermineMarchio; nota?: string | null; origine?: "predefinito" | "console" };

/** Valori di partenza (non dati inventati: nomi e domini propri di OMNIA AI / OMNIA Italia e le loro forme scritte di fretta). */
export const MARCHIO_PREDEFINITO: TermineMarchio[] = [
  { termine: "omnia ai", tipo: "variante", nota: "nome del prodotto" },
  { termine: "omnia ia", tipo: "variante", nota: "nome del prodotto con «IA» all'italiana" },
  { termine: "omnia-ai.it", tipo: "variante", nota: "dominio del prodotto" },
  { termine: "omnia.ai", tipo: "variante", nota: "forma con il punto" },
  { termine: "omniaitalia", tipo: "variante", nota: "dominio della società" },
  { termine: "omnia italia", tipo: "variante", nota: "nome della società" },
  { termine: "omnia", tipo: "ambiguo", nota: "parola usata anche da altre aziende: da verificare caso per caso" },
  { termine: "omnia consulting", tipo: "ambiguo", nota: "denominazione non verificata come propria" },
];

export const REGOLE_QUERY: Regola[] = [
  { classe: "commerciale", re: /\b(software|programma|piattaforma|prezz[oi]|cost[oi]|abbonament|demo|servizio di|consulen|redazione|preventiv)/i, nota: "intenzione d'acquisto o di valutazione" },
  { classe: "informativa", re: /\b(come|cos[' ]?[eè]|cosa|guida|esempio|fac ?simile|modello|significato|definizione|quando|perch[eé])\b/i, nota: "domanda o ricerca di spiegazioni" },
  { classe: "settoriale", re: /\b(pulizi|sanificazion|facility|portierat|vigilanz|facchinagg|ausiliar|ristorazion|mensa|multiservizi)/i, nota: "settori presidiati" },
  { classe: "normativa", re: /\b(d\.?\s?lgs|codice (dei )?contratti|codice appalti|art(icolo|\.)?\s?\d+|anac|bando tipo|cam\b|clausola sociale|oepv|riparametrazion|soglia di anomalia|rup\b)/i, nota: "norme, bandi tipo, istituti del Codice" },
  { classe: "strumenti", re: /\b(cpv|calcol|ribasso|convers|ore e minuti|incidenza|iva\b|scadenz)/i, nota: "temi degli strumenti gratuiti" },
];

/** minuscole, senza accenti, punteggiatura → spazio, spazi singoli */
export function normalizzaQuery(q: string): string {
  return q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
const compatta = (s: string) => s.replace(/ /g, "");
const contieneParole = (testo: string, termine: string) => (` ${testo} `).includes(` ${termine} `);

/**
 * Esito sul marchio. Una variante si riconosce come parole intere nella forma normalizzata oppure, se lunga almeno 6 caratteri compatti,
 * dentro la forma compatta («omniaia» contiene «omniaia»). Le esclusioni vincono sulle varianti; i termini ambigui valgono solo come
 * parole intere e senza varianti certe.
 */
export function esitoMarchio(query: string, termini: TermineMarchio[] = MARCHIO_PREDEFINITO): { esito: "brand" | "da_verificare" | "non_brand"; motivo: string | null } {
  const n = normalizzaQuery(query);
  const c = compatta(n);
  const norm = termini.map((t) => ({ ...t, n: normalizzaQuery(t.termine) })).filter((t) => t.n);
  const esclusione = norm.find((t) => t.tipo === "esclusione" && contieneParole(n, t.n));
  if (esclusione) return { esito: "non_brand", motivo: `esclusione: «${esclusione.termine}»${esclusione.nota ? ` (${esclusione.nota})` : ""}` };
  const variante = norm.find((t) => t.tipo === "variante" && (contieneParole(n, t.n) || (compatta(t.n).length >= 6 && c.includes(compatta(t.n)))));
  if (variante) return { esito: "brand", motivo: `variante del marchio: «${variante.termine}»` };
  // varianti scritte attaccate o con «ia»/«ai» incollati: «omniaai», «omniaia»
  if (/\bomnia ?(ai|ia)\b/.test(n) || /(^|[^a-z])omnia(ai|ia)([^a-z]|$)/.test(n) || /^omnia(ai|ia)/.test(c)) return { esito: "brand", motivo: "variante del marchio: «omnia» + «ai/ia»" };
  const ambiguo = norm.find((t) => t.tipo === "ambiguo" && contieneParole(n, t.n));
  if (ambiguo) return { esito: "da_verificare", motivo: `termine ambiguo: «${ambiguo.termine}»${ambiguo.nota ? ` (${ambiguo.nota})` : ""}` };
  return { esito: "non_brand", motivo: null };
}

export function classificaQuery(query: string, regole: Regola[] = REGOLE_QUERY, termini: TermineMarchio[] = MARCHIO_PREDEFINITO): { classi: ClasseQuery[]; motivi: string[] } {
  const m = esitoMarchio(query, termini);
  const trovate = regole.filter((r) => r.re.test(query));
  const classi = new Set<ClasseQuery>([m.esito, ...trovate.map((r) => r.classe)]);
  return { classi: [...classi], motivi: [...(m.motivo ? [`${ETICHETTE_CLASSI[m.esito]}: ${m.motivo}`] : []), ...trovate.map((r) => `${r.classe}: ${r.nota}`)] };
}

/** Termini della console + predefiniti (quelli della console prevalgono sullo stesso termine). */
export function terminiMarchio(daConsole: TermineMarchio[]): TermineMarchio[] {
  const chiave = (t: TermineMarchio) => normalizzaQuery(t.termine);
  const dallaConsole = new Set(daConsole.map(chiave));
  return [...daConsole.map((t) => ({ ...t, origine: "console" as const })), ...MARCHIO_PREDEFINITO.filter((t) => !dallaConsole.has(chiave(t))).map((t) => ({ ...t, origine: "predefinito" as const }))];
}

export const ETICHETTE_CLASSI: Record<ClasseQuery, string> = {
  brand: "Brand",
  non_brand: "Non brand",
  da_verificare: "Da verificare (marchio ambiguo)",
  commerciale: "Commerciali",
  informativa: "Informative",
  settoriale: "Settoriali",
  normativa: "Normative",
  strumenti: "Strumenti gratuiti",
};
