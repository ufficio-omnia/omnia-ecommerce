// EDITORIAL FACTORY BIS (report 86-bis): rappresentazioni grafiche PREVISTE dal piano della pagina e verifica che siano state prodotte.
// Modulo PURO, nessun modello e nessuna rete. Nel primo lotto reale il piano diceva «albero decisionale», «matrice», «confronto», ma
// l'indicazione restava un testo libero della proposta: lo scrittore produceva solo prosa ed elenchi e il piano visivo solo l'apertura.
// Ora:
// - l'indicazione del piano diventa un elenco chiuso di rappresentazioni (questo modulo), portato nel contesto dell'elaborazione;
// - lo scrittore le riceve nel brief e le compila come STRUTTURE (tabella, passi, flusso, checklist, albero decisionale, timeline);
// - tabelle, passi, flussi e checklist sono componenti HTML del sito (accessibili e leggibili su mobile); albero decisionale e timeline
//   diventano figure SVG deterministiche (visual/svg.ts), costo zero;
// - il controllo qualità del CMS blocca la pagina se una rappresentazione prevista manca, e un confronto senza tabella.
// Nessun nuovo sistema grafico: si riusano i blocchi del sito e le forme «schema» già esistenti (AUT-3). L'organigramma non ha un
// componente: si rappresenta con una tabella dei ruoli.
import type { Blocco } from "@/lib/seo/registro-tipi";

export const RAPPRESENTAZIONI = ["tabella", "passi", "flusso", "checklist", "decisione", "timeline"] as const;
export type Rappresentazione = (typeof RAPPRESENTAZIONI)[number];

export const ETICHETTA_RAPPRESENTAZIONE: Record<Rappresentazione, string> = {
  tabella: "tabella comparativa o matrice",
  passi: "schema operativo per passi",
  flusso: "diagramma di flusso",
  checklist: "checklist grafica",
  decisione: "albero decisionale",
  timeline: "timeline",
};

/** Da un'indicazione libera del piano («processo + tabella», «checklist + matrice», «albero decisionale») all'elenco chiuso. */
export function rappresentazioniDa(testo: string | null | undefined): Rappresentazione[] {
  const t = (testo ?? "").toLowerCase();
  if (!t.trim() || /^nessun/.test(t.trim())) return [];
  const out = new Set<Rappresentazione>();
  if (/\b(tabell\w*|matric\w*|confront\w*|compara\w*|organigramm\w*)\b/.test(t)) out.add("tabella");
  if (/\b(process\w*|passi|procedur\w*|schema operativo|schemi operativi)\b/.test(t)) out.add("passi");
  if (/\b(fluss\w*|diagramm\w*)\b/.test(t)) out.add("flusso");
  if (/\bcheck-?list\b|lista di controllo/.test(t)) out.add("checklist");
  if (/\b(albero|decision\w*)\b/.test(t)) out.add("decisione");
  if (/\b(timeline|cronolog\w*|scadenzario|linea del tempo)\b/.test(t)) out.add("timeline");
  return RAPPRESENTAZIONI.filter((r) => out.has(r));
}

export const rappresentazioniValide = (x: unknown): Rappresentazione[] => (Array.isArray(x) ? RAPPRESENTAZIONI.filter((r) => x.includes(r)) : []);

/** Previste per una pagina: quelle dichiarate dal piano più quelle che la tipologia richiede (un confronto ha sempre una tabella). */
export function rappresentazioniPreviste(tipo: string, dichiarate: Rappresentazione[] = []): Rappresentazione[] {
  const s = new Set(dichiarate);
  if (tipo === "comparativa") s.add("tabella");
  return RAPPRESENTAZIONI.filter((r) => s.has(r));
}

// ───── Schemi scritti dallo scrittore (albero decisionale e timeline): diventano figure SVG deterministiche ─────
export type SchemaScritto =
  | { sezione: string; forma: "decisione"; domanda: string; rami: { condizione: string; esito: string }[] }
  | { sezione: string; forma: "timeline"; tappe: { quando: string; titolo: string; testo?: string }[] };

const s = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Validazione deterministica (stessi limiti delle forme SVG di AUT-3: albero 2–4 rami, timeline 3–8 tappe). */
export function schemiValidi(x: unknown): SchemaScritto[] {
  if (!Array.isArray(x)) return [];
  const out: SchemaScritto[] = [];
  for (const g of x.slice(0, 4)) {
    const o = (g && typeof g === "object" ? g : {}) as Record<string, unknown>;
    const sezione = s(o.sezione, 160);
    if (!sezione) continue;
    if (o.forma === "decisione") {
      const rami = (Array.isArray(o.rami) ? o.rami : []).map((r) => ({ condizione: s((r as Record<string, unknown>)?.condizione, 60), esito: s((r as Record<string, unknown>)?.esito, 160) })).filter((r) => r.condizione && r.esito).slice(0, 4);
      const domanda = s(o.domanda, 140);
      if (domanda && rami.length >= 2) out.push({ sezione, forma: "decisione", domanda, rami });
    } else if (o.forma === "timeline") {
      const tappe = (Array.isArray(o.tappe) ? o.tappe : []).map((r) => ({ quando: s((r as Record<string, unknown>)?.quando, 50), titolo: s((r as Record<string, unknown>)?.titolo, 60), testo: s((r as Record<string, unknown>)?.testo, 140) })).filter((r) => r.quando && r.titolo).slice(0, 8);
      if (tappe.length >= 3) out.push({ sezione, forma: "timeline", tappe: tappe.map((t) => (t.testo ? t : { quando: t.quando, titolo: t.titolo })) });
    }
  }
  return out;
}
/** Testi degli schemi, per la verifica delle fonti e i controlli (un numero in un grafico vale come un numero nel testo). */
export const testiSchemi = (schemi: SchemaScritto[] = []): string[] =>
  schemi.flatMap((x) => (x.forma === "decisione" ? [x.domanda, ...x.rami.flatMap((r) => [r.condizione, r.esito])] : x.tappe.flatMap((t) => [t.quando, t.titolo, t.testo ?? ""]))).filter(Boolean);

// ───── Verifica: la rappresentazione prevista è stata prodotta? ─────
type Fig = { tipo: string };
/**
 * Albero decisionale e timeline si soddisfano con la figura SVG («schema») oppure, se una persona preferisce, con un componente HTML
 * equivalente nell'editor (tabella «se… allora…» o flusso). Una figura decorativa (immagine di apertura) non soddisfa nulla.
 */
export function rappresentazioneProdotta(r: Rappresentazione, blocchi: Blocco[], immagini: Fig[] = []): boolean {
  const b = (t: string) => blocchi.some((x) => x.tipo === t);
  const f = (...t: string[]) => immagini.some((x) => t.includes(x.tipo));
  switch (r) {
    case "tabella":
      return b("tabella") || f("tabella", "confronto");
    case "passi":
      return b("passi") || b("flusso") || f("schema", "diagramma");
    case "flusso":
      return b("flusso") || b("passi") || f("schema", "diagramma");
    case "checklist":
      return b("checklist");
    case "decisione":
      return f("schema") || b("tabella") || b("flusso");
    case "timeline":
      return f("schema") || b("flusso") || b("passi");
  }
}
export function rappresentazioniMancanti(previste: Rappresentazione[], blocchi: Blocco[], immagini: Fig[] = []): Rappresentazione[] {
  // due schemi SVG previsti (albero e timeline) richiedono due figure «schema»: una sola non li soddisfa entrambi
  const schemiPrevisti = previste.filter((r) => r === "decisione" || r === "timeline").length;
  const figureSchema = immagini.filter((x) => x.tipo === "schema").length;
  return previste.filter((r) => {
    if ((r === "decisione" || r === "timeline") && schemiPrevisti > 1 && figureSchema < schemiPrevisti && !blocchi.some((x) => x.tipo === "tabella" || x.tipo === "flusso")) return true;
    return !rappresentazioneProdotta(r, blocchi, immagini);
  });
}

/**
 * Elementi del piano visivo dagli schemi scritti: ogni albero decisionale o timeline diventa una figura SVG «schema» subito dopo la
 * sezione a cui appartiene (blocco di prosa con lo stesso titolo). Testo alternativo completo: la figura si legge anche senza vederla.
 */
export function elementiDaSchemi(schemi: SchemaScritto[], blocchi: Blocco[]): Record<string, unknown>[] {
  return schemi.flatMap((x, n): Record<string, unknown>[] => {
    const i = blocchi.findIndex((b) => b.tipo === "prosa" && (b as { titolo?: string }).titolo === x.sezione);
    if (i < 0) return [];
    // dopo la prosa e gli eventuali componenti della stessa sezione (elenco, tabella, passi, flusso, checklist senza titolo proprio di sezione)
    let dopo = i;
    while (dopo + 1 < blocchi.length && ["elenco", "tabella", "passi", "flusso", "checklist"].includes(blocchi[dopo + 1].tipo)) dopo++;
    if (x.forma === "decisione")
      return [{ id: `decisione-${n}`, tipo: "schema", posizione: `dopo:${dopo}`, rapporto: "16:9", testoAlternativo: `Albero decisionale. ${x.domanda} ${x.rami.map((r) => `${r.condizione}: ${r.esito}`).join("; ")}`.slice(0, 300), didascalia: x.sezione.slice(0, 200), specifica: { forma: "decisione", domanda: x.domanda, rami: x.rami }, motivo: "albero decisionale previsto dal piano della pagina" }];
    return [{ id: `timeline-${n}`, tipo: "schema", posizione: `dopo:${dopo}`, rapporto: "16:9", testoAlternativo: `Timeline: ${x.tappe.map((t) => `${t.quando}, ${t.titolo}`).join("; ")}`.slice(0, 300), didascalia: x.sezione.slice(0, 200), specifica: { forma: "timeline", tappe: x.tappe }, motivo: "timeline prevista dal piano della pagina" }];
  });
}
