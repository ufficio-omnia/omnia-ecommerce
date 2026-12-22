// Orchestrazione «ELABORA PAGINA COMPLETA» (FASE 09 RELEASE, AUT-6A BIS). Modulo PURO: contesto strategico persistente, piano a 13 passi,
// stime e brief del motore. Nessun accesso a rete o database: lo usano le azioni (server) e i collaudi.
//
// Principi:
//   - il contesto nasce dall'opportunità APPROVATA e dalla voce del piano INSIEME (campi complementari, mai alternativi), con la
//     provenienza di ogni campo; una persona può correggerlo prima dell'avvio;
//   - nessun dato viene ricopiato a mano tra agenti: il brief del motore si costruisce dal contesto e dai SOLI fatti approvati;
//   - nessun volume di ricerca inventato: le keyword secondarie vengono dal Keyword Master reale o dalla voce del piano.
import { rappresentazioniPreviste, rappresentazioniValide, type Rappresentazione } from "../visual/rappresentazioni";
import { ETICHETTA_NATURA, etichettaData, naturaFatto, notaAttualita } from "../ricerca/fonti";
import type { Fonte, IntentoRicerca } from "@/lib/seo/registro-tipi";
import { DOMINI_FONTI } from "../cms/sanitizza";
import { SLUG, SLUG_RISERVATI, TIPI_CMS, slugDi, urlValido, type TipoCms } from "../cms/tipi";
import type { Evidenza, KeywordIngresso, Opportunita } from "../crescita";
import { modelloPerTipo, type ModelloLayout } from "../layout/composizione";
import type { AgentePipeline } from "../motore/agenti";
import type { Brief, Fatto, OrigineBrief } from "../motore/tipi";

export const INTENTI_AMMESSI: IntentoRicerca[] = ["informativo", "commerciale", "comparativo", "transazionale", "navigazionale"];
export const PUBBLICO_PREDEFINITO = "uffici gare di imprese che partecipano ad appalti pubblici";

/** I 13 passi, nell'ordine di esecuzione. «umano» = il passo può sospendere l'elaborazione in attesa di una decisione di una persona. */
export const PASSI = [
  { id: "contesto", etichetta: "Contesto strategico", agenti: [] as AgentePipeline[], descrizione: "ricontrolla opportunità, voce del piano e impronta del contesto" },
  { id: "ricerca", etichetta: "Ricerca specialistica", agenti: [], descrizione: "solo se necessaria: fonti ufficiali, fatti da verificare (riusa i fatti già approvati dell'opportunità)" },
  { id: "verifica_fonti", etichetta: "Verifica delle fonti", agenti: [], umano: true, descrizione: "verifica deterministica, poi SOSPENSIONE finché una persona approva o respinge i fatti" },
  { id: "pianificazione", etichetta: "Pianificazione", agenti: ["ricerca-tecnica", "pianificazione"], descrizione: "fatti ammessi e struttura della pagina" },
  { id: "redazione", etichetta: "Redazione", agenti: ["scrittura"], descrizione: "testo nei blocchi dell'editor, solo dai fatti ammessi" },
  { id: "geo", etichetta: "GEO", agenti: ["geo"], descrizione: "risposta diretta e domande frequenti" },
  { id: "collegamenti", etichetta: "Collegamenti interni", agenti: ["collegamenti"], descrizione: "proposte verso pagine esistenti" },
  { id: "seo", etichetta: "Controlli SEO ed editoriali", agenti: ["fonti", "qualita"], descrizione: "frasi senza fatto, numeri e norme, qualità del testo" },
  { id: "qa", etichetta: "Controllo qualità", agenti: ["qa"], descrizione: "composizione della bozza e controlli del workflow" },
  { id: "bozza_cms", etichetta: "Bozza nel CMS", agenti: [], descrizione: "crea o aggiorna la bozza (mai la versione online), collegata a piano e opportunità" },
  { id: "visual", etichetta: "Visual", agenti: [], umano: true, descrizione: "elementi deterministici e, se autorizzate, immagini AI; tutto in BOZZA fino all'approvazione di una persona" },
  { id: "impaginazione", etichetta: "Impaginazione", agenti: [], descrizione: "figure APPROVATE e modello di composizione della tipologia" },
  { id: "anteprima", etichetta: "Anteprima e controlli finali", agenti: [], descrizione: "controlli bloccanti, anteprima privata, pronta per la revisione umana" },
] as const;
export type IdPasso = (typeof PASSI)[number]["id"];
export const ID_PASSI = PASSI.map((p) => p.id) as IdPasso[];

/**
 * Una pagina che richiede la ricerca NON si scrive senza almeno un fatto approvato da una persona: senza fatti il testo sarebbe generico e
 * la spesa inutile (guida DGUE del 16/12). Restituisce il motivo del blocco, null se si può proseguire.
 */
export function bloccoSenzaFatti(x: { ricercaNecessaria: boolean; ammessi: number; daRivedere?: number; respintiDalCodice?: number }): string | null {
  if (!x.ricercaNecessaria || x.ammessi > 0 || (x.daRivedere ?? 0) > 0) return null;
  return `nessun fatto approvato${x.respintiDalCodice ? ` (${x.respintiDalCodice} non hanno superato la verifica automatica)` : ""}: la scrittura non parte e non c'è altra spesa. Per una nuova ricerca annulla questa elaborazione e preparane un'altra.`;
}

export type StatoElaborazione = "pronta" | "in_corso" | "in_attesa_verifica_fonti" | "in_attesa_approvazione_visual" | "completata" | "annullata" | "fallita";
export const ETICHETTA_STATO: Record<StatoElaborazione, string> = {
  pronta: "Pronta (da avviare)",
  in_corso: "In corso",
  in_attesa_verifica_fonti: "In attesa di verifica delle fonti",
  in_attesa_approvazione_visual: "In attesa di approvazione degli elementi visivi",
  completata: "Completata: pronta per la revisione umana",
  annullata: "Annullata",
  fallita: "Interrotta (riprendibile)",
};
export const TONO_STATO: Record<StatoElaborazione, "ok" | "avviso" | "errore" | "neutro"> = { pronta: "neutro", in_corso: "neutro", in_attesa_verifica_fonti: "avviso", in_attesa_approvazione_visual: "avviso", completata: "ok", annullata: "neutro", fallita: "errore" };

export type Provenienza = "opportunita" | "piano" | "contenuto" | "derivato" | "persona";
/** Contesto strategico persistente: identificativi, strategia, fonti e piano visivo. Fotografato (con impronta) all'avvio. */
export type ContestoElaborazione = {
  versione: 1;
  ids: { opportunita: string | null; rilevazione: string | null; concorrente: string | null; voce: string | null; contenuto: string | null; collegate?: string[] };
  versioni: { opportunita: string | null; voce: number | null; contenuto: number | null };
  tipo: TipoCms;
  url: string;
  slug: string;
  titolo: string;
  argomento: string;
  keywordPrincipale: string;
  keywordSecondarie: string[];
  intento: IntentoRicerca;
  cluster: string;
  pubblico: string;
  priorita: "P1" | "P2" | "P3";
  dataPrevista: string | null;
  motivazione: string;
  evidenze: Evidenza[];
  fonti: Fonte[];
  ricercaNecessaria: boolean;
  domandaRicerca: string;
  /** 86-bis: «rappresentazioni» = grafiche previste dal piano della pagina (facoltative: i contesti precedenti non le hanno). */
  visual: { immaginiAi: boolean; modelloLayout: ModelloLayout; rappresentazioni?: Rappresentazione[] };
  provenienza: Record<string, Provenienza>;
};

/** Scelte di una persona (o della Factory) sul contesto: ogni campo facoltativo, anche dentro «visual». */
export type PersonaContesto = Omit<Partial<ContestoElaborazione>, "visual"> & { visual?: Partial<ContestoElaborazione["visual"]> };

/** Opportunità come arriva dal database (colonne usate qui). */
export type OppContesto = {
  id: string;
  tipo: string;
  titolo: string;
  url_proposto: string | null;
  keyword: string | null;
  evidenze: Evidenza[];
  priorita: "P1" | "P2" | "P3";
  stato: string;
  motivazione?: string | null;
  impronta?: string | null;
  cluster?: string | null;
  intento?: string | null;
  keyword_secondarie?: string[] | null;
  pubblico?: string | null;
  concorrente_id?: string | null;
  rilevazione?: string | null;
};
/** Voce del piano come arriva dal database (colonne usate qui). */
export type VoceContesto = {
  url: string;
  tipo: string;
  cluster: string | null;
  intento: string | null;
  keyword_principale: string | null;
  keyword_secondarie: string[];
  priorita: "P1" | "P2" | "P3";
  data_prevista: string | null;
  note: string | null;
  motivazione: string | null;
  contenuto_id: string | null;
  revisione: number;
  opportunita_id?: string | null;
  argomento?: string | null;
  pubblico?: string | null;
};
export type ContenutoContesto = { id: string; tipo: TipoCms; url: string; revisione: number; stato: string; h1: string; kw: string };

export const tipoDaUrl = (url: string | null): TipoCms | null => {
  if (!url) return null;
  for (const [t, d] of Object.entries(TIPI_CMS) as [TipoCms, (typeof TIPI_CMS)[TipoCms]][]) if (url.startsWith(d.prefisso) && urlValido(t, url)) return t;
  return null;
};
const intentoValido = (x: string | null | undefined): IntentoRicerca | null => (INTENTI_AMMESSI.includes(x as IntentoRicerca) ? (x as IntentoRicerca) : null);
const pulito = (x: string | null | undefined) => (x ?? "").trim();

/** Intento dai segnali disponibili: dichiarato, tipologia, parole del titolo; altrimenti informativo. */
export function intentoDa(dichiarato: string | null | undefined, tipo: TipoCms | null, testo: string): IntentoRicerca {
  const d = intentoValido(dichiarato);
  if (d) return d;
  if (tipo === "comparativa" || /\b(vs|versus|confronto|alternativ[ae]|differenz[ae])\b/i.test(testo)) return "comparativo";
  if (tipo === "landing" || /\b(prezz[io]|costo|preventivo|software|piattaforma|demo|abbonamento)\b/i.test(testo)) return "commerciale";
  return "informativo";
}

/** Pubblico dai dati strategici: tipologia, intento e cluster (settore). Mai inventato oltre queste regole. */
export function pubblicoDa(intento: IntentoRicerca, tipo: TipoCms | null, cluster: string): string {
  const c = cluster && cluster !== "vari" ? cluster : "";
  if (tipo === "settore" && c) return `imprese del settore «${c}» che partecipano ad appalti pubblici`;
  if (tipo === "landing" || intento === "commerciale" || intento === "transazionale") return "titolari e responsabili gare che valutano strumenti per partecipare agli appalti";
  if (tipo === "comparativa" || intento === "comparativo") return "uffici gare che confrontano metodi e strumenti per le offerte";
  if (tipo === "glossario") return "chi si avvicina agli appalti pubblici e cerca definizioni chiare e affidabili";
  if (tipo === "approfondimento") return "uffici gare e consulenti che applicano il codice dei contratti pubblici";
  if (tipo === "magazine") return "uffici gare che seguono le novità normative e di mercato sugli appalti";
  if (c) return `${PUBBLICO_PREDEFINITO} (ambito «${c}»)`;
  return PUBBLICO_PREDEFINITO;
}

/**
 * 86-bis: la ricerca specialistica NON dipende più solo dalla tipologia. Per guide, approfondimenti, settori, confronti e Magazine resta
 * la regola (trattano norme, procedure o novità e fanno affermazioni fattuali). Per glossario, landing e casi di studio diventa necessaria
 * quando tema, brief o evidenze mostrano natura NORMATIVA (norme, articoli, istituti del codice, banche dati e piattaforme pubbliche),
 * ATTUALITÀ (novità, aggiornamenti, correttivi, anni, scadenze) o AFFERMAZIONI FATTUALI verificabili (soglie, importi, percentuali,
 * termini, obblighi). Prima del pilota il glossario la saltava sempre: la voce FVOE e PassOE è stata scritta senza fatti verificati.
 * Nessuna ricerca a pagamento obbligatoria per tutto: una voce senza questi segnali resta senza ricerca, e se l'opportunità ha già fatti
 * approvati il passo «ricerca» li riusa senza nuove chiamate (server.ts).
 */
export const SEGNALI_RICERCA: { motivo: string; re: RegExp }[] = [
  { motivo: "natura normativa", re: /\b(d\.?\s?lgs|decreto|legge|codice dei contratti|codice appalti|art(\.|icol[oi])\s*\d|comma|allegato\s+[ivx\d]|direttiva|regolamento|norm[ae]|normativ\w*|giurisprudenz\w*|sentenz\w*|consiglio di stato|tar\b|anac|mepa|consip|bdncp|fvoe|passoe|dgue|cig\b|cup\b|durc|soa\b|white list|antimafia|soccorso istruttorio|avvalimento|subappalto|offerta anomala|accordo quadro|cam\b|criteri ambientali|ccnl|contratt[oi] collettiv\w*|clausola sociale|revisione prezzi|rup\b|commissione giudicatrice)\b/i },
  { motivo: "attualità", re: /\b(novit[àa]|aggiorna\w*|correttivo|nuov[aoie]\s+(norm|regol|disciplin|version|piattaform|soglie)\w*|dal\s+\d{1,2}\s+\w+|20(2[3-9]|3\d)|scadenz\w*|in vigore|entrata in vigore|abrogat\w*|2\.0)\b/i },
  { motivo: "affermazioni fattuali", re: /\b(soglia|soglie|percentual\w*|\d+\s?%|termin[ei] (di|per)|obblig\w*|sanzion\w*|esclusion\w*|requisiti di partecipazione)\b/i },
];
export function motiviRicerca(tipo: TipoCms, x: { titolo?: string; argomento?: string; keywordPrincipale?: string; keywordSecondarie?: string[]; motivazione?: string; evidenze?: { testo?: string }[] }): { necessaria: boolean; motivi: string[] } {
  if (!["glossario", "landing", "caso_studio"].includes(tipo)) return { necessaria: true, motivi: ["tipologia che tratta norme, procedure o novità"] };
  // tema e brief valgono sempre; le evidenze solo per natura normativa e attualità (i numeri dei concorrenti non bastano)
  const tema = [x.titolo, x.argomento, x.keywordPrincipale, ...(x.keywordSecondarie ?? []), x.motivazione].filter(Boolean).join(" \n ");
  const evid = (x.evidenze ?? []).map((e) => e.testo ?? "").join(" \n ");
  const motivi = SEGNALI_RICERCA.filter((s) => s.re.test(tema) || (s.motivo !== "affermazioni fattuali" && s.re.test(evid))).map((s) => s.motivo);
  return { necessaria: motivi.length > 0, motivi };
}
export const ricercaNecessariaPer = (tipo: TipoCms, x: Parameters<typeof motiviRicerca>[1] = {}) => motiviRicerca(tipo, x).necessaria;

/**
 * Contesto COMPLEMENTARE: ogni campo prende il primo valore disponibile tra voce del piano, opportunità e contenuto esistente, poi le
 * derivazioni (tipologia dal prefisso, intento, pubblico). Nessun «vari» quando l'opportunità o la voce hanno un cluster.
 */
export function contestoDa(x: { opp?: OppContesto | null; voce?: VoceContesto | null; contenuto?: ContenutoContesto | null; persona?: PersonaContesto }): { contesto: ContestoElaborazione | null; errori: string[] } {
  const { opp = null, voce = null, contenuto = null } = x;
  const prov: Record<string, Provenienza> = {};
  const scegli = <T>(campo: string, ...cand: [Provenienza, T | null | undefined][]): T | undefined => {
    for (const [p, v] of cand) {
      if (v === null || v === undefined) continue;
      if (typeof v === "string" && !v.trim()) continue;
      if (Array.isArray(v) && !v.length) continue;
      prov[campo] = p;
      return v;
    }
    return undefined;
  };
  // l'URL indicato da una persona vale solo se l'opportunità non ne propone uno (es. temi del Magazine) e non c'è una voce del piano
  const url = scegli<string>("url", ["contenuto", contenuto?.url], ["piano", voce?.url], ["opportunita", opp?.url_proposto], ["persona", x.persona?.url]) ?? "";
  const tipo = (contenuto?.tipo ?? tipoDaUrl(url)) as TipoCms | null;
  prov.tipo = contenuto ? "contenuto" : "derivato";
  const errori: string[] = [];
  if (!url || !tipo) errori.push(url ? `URL ${url} fuori dalle tipologie del CMS (prefissi ${Object.values(TIPI_CMS).map((t) => t.prefisso).join(", ")})` : "nessun URL: l'opportunità non propone una pagina e non c'è una voce del piano");
  if (opp && opp.stato !== "pianificata") errori.push("l'opportunità non è approvata («pianificata»)");
  const titolo = scegli<string>("titolo", ["persona", x.persona?.titolo], ["opportunita", opp?.titolo], ["piano", voce?.argomento], ["contenuto", contenuto?.h1]) ?? "";
  const argomento = (scegli<string>("argomento", ["persona", x.persona?.argomento], ["piano", voce?.argomento], ["opportunita", opp?.titolo], ["contenuto", contenuto?.h1], ["piano", voce?.note]) ?? "").replace(/^\[SIMULATA\]\s*/, "").slice(0, 160);
  const keywordPrincipale = (scegli<string>("keywordPrincipale", ["persona", x.persona?.keywordPrincipale], ["piano", voce?.keyword_principale], ["opportunita", opp?.keyword], ["contenuto", contenuto?.kw]) ?? "").slice(0, 120);
  const secondarie = [...new Set([...(x.persona?.keywordSecondarie ?? []), ...(voce?.keyword_secondarie ?? []), ...(opp?.keyword_secondarie ?? [])].map((k) => k.trim().slice(0, 120)).filter((k) => k && k !== keywordPrincipale))].slice(0, 10);
  prov.keywordSecondarie = x.persona?.keywordSecondarie?.length ? "persona" : voce?.keyword_secondarie?.length ? "piano" : opp?.keyword_secondarie?.length ? "opportunita" : "derivato";
  const clusterVoce = pulito(voce?.cluster) === "vari" ? "" : voce?.cluster;
  const cluster = (scegli<string>("cluster", ["persona", x.persona?.cluster], ["piano", clusterVoce], ["opportunita", opp?.cluster]) ?? "vari").slice(0, 80);
  if (!prov.cluster) prov.cluster = "derivato";
  const intentoDich = scegli<string>("intento", ["persona", x.persona?.intento], ["piano", intentoValido(voce?.intento)], ["opportunita", intentoValido(opp?.intento)]);
  const intento = intentoDa(intentoDich, tipo, `${titolo} ${keywordPrincipale}`);
  if (!intentoDich) prov.intento = "derivato";
  const pubblico = (scegli<string>("pubblico", ["persona", x.persona?.pubblico], ["piano", voce?.pubblico], ["opportunita", opp?.pubblico]) ?? pubblicoDa(intento, tipo, cluster)).slice(0, 200);
  if (!prov.pubblico) prov.pubblico = "derivato";
  const priorita = scegli<"P1" | "P2" | "P3">("priorita", ["piano", voce?.priorita], ["opportunita", opp?.priorita]) ?? "P2";
  const dataPrevista = scegli<string>("dataPrevista", ["piano", voce?.data_prevista]) ?? null;
  const motivazione = [opp?.motivazione, voce?.motivazione].map(pulito).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" — ").slice(0, 2000);
  const evidenze = (opp?.evidenze ?? []).filter((e) => e && e.testo).slice(0, 12);
  if (argomento.length < 8) errori.push("argomento troppo breve (almeno 8 caratteri): correggilo nel contesto");
  if (keywordPrincipale.length < 3) errori.push("keyword principale mancante: indicala nel contesto (dal Keyword Master, mai un volume inventato)");
  const slug = url ? slugDi(url) : "";
  if (slug && (!SLUG.test(slug) || (SLUG_RISERVATI as readonly string[]).includes(slug))) errori.push("slug non valido");
  if (errori.length || !tipo) return { contesto: null, errori };
  const ricercaNecessaria = x.persona?.ricercaNecessaria ?? ricercaNecessariaPer(tipo, { titolo, argomento, keywordPrincipale, keywordSecondarie: secondarie, motivazione, evidenze });
  if (x.persona?.ricercaNecessaria === undefined) prov.ricercaNecessaria = "derivato";
  const contesto: ContestoElaborazione = {
    versione: 1,
    ids: { opportunita: opp?.id ?? voce?.opportunita_id ?? null, rilevazione: opp?.rilevazione ?? null, concorrente: opp?.concorrente_id ?? null, voce: voce?.url ?? null, contenuto: contenuto?.id ?? voce?.contenuto_id ?? null },
    versioni: { opportunita: opp?.impronta ?? null, voce: voce?.revisione ?? null, contenuto: contenuto?.revisione ?? null },
    tipo,
    url,
    slug,
    titolo: titolo.slice(0, 200),
    argomento,
    keywordPrincipale,
    keywordSecondarie: secondarie,
    intento,
    cluster,
    pubblico,
    priorita,
    dataPrevista,
    motivazione,
    evidenze,
    fonti: x.persona?.fonti ?? [],
    ricercaNecessaria,
    domandaRicerca: (x.persona?.domandaRicerca ?? `${argomento}: norme, prassi e fonti ufficiali aggiornate su «${keywordPrincipale}»`).slice(0, 500),
    visual: {
      immaginiAi: x.persona?.visual?.immaginiAi ?? false,
      modelloLayout: x.persona?.visual?.modelloLayout ?? modelloPerTipo(tipo),
      ...(rappresentazioniValide(x.persona?.visual?.rappresentazioni).length ? { rappresentazioni: rappresentazioniValide(x.persona?.visual?.rappresentazioni) } : {}),
    },
    provenienza: prov,
  };
  return { contesto, errori: [] };
}

// ───── AUT-2 BIS: opportunità COLLEGATE (stesso tema, altri concorrenti) in UNA sola pagina ─────
export const PREFISSO_COLLEGATA = "Collegata · ";
export const MAX_COLLEGATE = 4;
/** Radice tematica per proporre le collegate: la prima parola significativa della keyword principale (es. «dgue»). */
export function radiceTema(kw: string): string | null {
  return (
    kw
      .toLowerCase()
      .split(/[^a-zà-ù0-9]+/)
      .find((p) => p.length >= 4 && !["gara", "gare", "appalto", "appalti", "guida", "come", "della", "delle"].includes(p)) ?? null
  );
}
/**
 * Unisce al contesto le evidenze e gli angoli di opportunità COLLEGATE scelte da una persona (stesso tema, URL diverso): la pagina resta
 * una sola, le evidenze di tutti i concorrenti entrano nel brief. Ricalcolabile: le evidenze collegate portano il prefisso e si
 * sostituiscono a ogni salvataggio (nessun accumulo). Le opportunità in produzione NON cambiano: la loro chiusura è una decisione a parte.
 */
export function uniscicollegate(c: ContestoElaborazione, collegate: OppContesto[]): { contesto: ContestoElaborazione; errori: string[] } {
  const errori: string[] = [];
  const valide = collegate.filter((o) => {
    if (o.id === c.ids.opportunita) errori.push("l'opportunità principale non può essere anche collegata");
    else if (!["nuova", "pianificata"].includes(o.stato)) errori.push(`«${o.titolo.slice(0, 60)}» è «${o.stato}»: si collegano solo opportunità aperte`);
    else if (o.tipo !== "nuovo_contenuto") errori.push(`«${o.titolo.slice(0, 60)}» non è un nuovo contenuto`);
    else return true;
    return false;
  });
  if (valide.length > MAX_COLLEGATE) errori.push(`al massimo ${MAX_COLLEGATE} opportunità collegate`);
  if (errori.length) return { contesto: c, errori };
  const proprie = c.evidenze.filter((e) => !String(e.fonte ?? "").startsWith(PREFISSO_COLLEGATA));
  const viste = new Set(proprie.map((e) => e.testo));
  const aggiunte: Evidenza[] = [];
  for (const o of valide)
    for (const e of o.evidenze ?? [])
      if (e?.testo && !viste.has(e.testo) && e.fonte !== "Raggruppamento") {
        viste.add(e.testo);
        aggiunte.push({ ...e, fonte: `${PREFISSO_COLLEGATA}${e.fonte ?? "evidenza"}` });
      }
  const base = c.motivazione.split("\n\nAngoli delle opportunità collegate:")[0];
  const angoli = valide.map((o) => `«${o.titolo}»: ${(o.motivazione ?? "").replace(/\s+/g, " ").slice(0, 400)}`).join(" — ");
  return {
    contesto: { ...c, ids: { ...c.ids, collegate: valide.map((o) => o.id) }, evidenze: [...proprie, ...aggiunte].slice(0, 24), motivazione: (valide.length ? `${base}\n\nAngoli delle opportunità collegate: ${angoli}` : base).slice(0, 3000) },
    errori: [],
  };
}

/** Fatti «console» dalle evidenze dell'opportunità (escluse le motivazioni del modello, che non sono fatti). */
// AUT-2 BIS: le evidenze sui CONCORRENTI, gli angoli proposti dall'AI e le note di raggruppamento NON sono fatti sul tema: prima passava
// «Analisi competitiva AI» (il filtro conosceva solo «Analisi strategica AI») e le citazioni dei siti concorrenti finivano tra i fatti.
const NON_FATTI = /^(Collegata · )?(Analisi (strategica|competitiva) AI|Raggruppamento|Abbinamento|Concorrenti\b)/;
const URL_IN_TESTO = /\(?https?:\/\/[^\s)»"]+\)?/g;
/** Nomi e domini dei concorrenti presenti nelle evidenze: non devono mai comparire nel testo pubblicato. */
export function vietatiDaEvidenze(evidenze: { fonte?: string; testo?: string }[]): string[] {
  const nomi = new Set<string>();
  for (const e of evidenze) {
    const m = /Concorrenti · ([^|]+)/.exec(e.fonte ?? "");
    if (m) nomi.add(m[1].trim());
    for (const u of (e.testo ?? "").match(URL_IN_TESTO) ?? [])
      try {
        if (/Concorrenti/.test(e.fonte ?? "")) nomi.add(new URL(u.replace(/^\(|\)$/g, "")).hostname.replace(/^www\./, ""));
      } catch {
        // URL non valido: ignorato
      }
  }
  return [...nomi].filter((n) => n.length >= 3).slice(0, 20);
}
/** Sostituisce nomi e domini vietati con «un concorrente» e toglie gli URL. */
export function anonimizza(t: string, vietati: string[]): string {
  return vietati.reduce((s, n) => s.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "un concorrente"), t.replace(URL_IN_TESTO, ""));
}
/** Indicazioni editoriali ANONIME (cosa trattano i concorrenti, angolo proposto): contesto per il redattore, mai fatti né citazioni. */
export function indicazioniDaEvidenze(evidenze: { fonte?: string; testo?: string }[]): string[] {
  const vietati = vietatiDaEvidenze(evidenze);
  const anonimo = (t: string) => anonimizza(t.replace(/^K\d+:\s*/, ""), vietati);
  return evidenze
    .filter((e) => /Concorrenti|Analisi (strategica|competitiva) AI/.test(e.fonte ?? "") && e.testo)
    .map((e) => `${/Analisi/.test(e.fonte ?? "") ? "Angolo proposto" : "Copertura di un concorrente"}: ${anonimo(e.testo ?? "").replace(/\s+/g, " ").trim().slice(0, 300)}`)
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 14);
}

export function fattiDaEvidenze(evidenze: Evidenza[]): Fatto[] {
  return evidenze
    .filter((e) => !NON_FATTI.test(e.fonte ?? ""))
    .slice(0, 10)
    .map((e, i) => ({ id: `C${i + 1}`, testo: e.testo.slice(0, 600), provenienza: "dato_console", riferimento: `console: ${e.fonte}${e.data ? ` ${e.data}` : ""}` }) as Fatto)
    .filter((f) => f.testo.length >= 5);
}

export type FattoAmmesso = { id: number; testo: string; url: string; titolo_fonte: string | null; data_fonte: string | null; rivisto_il: string | null };

/** Brief del motore dal contesto: evidenze della console + SOLI fatti approvati (fonte ufficiale con URL). Nessuna copia a mano. */
export function briefDaContesto(c: ContestoElaborazione, ammessi: FattoAmmesso[], origine: OrigineBrief): Brief {
  // AUT-2: ogni fatto porta la sua NATURA (norma, interpretazione, indicazione operativa) e, se serve, una nota di attualità
  const oggi = new Date().toISOString().slice(0, 10);
  // AUT-2 BIS: la natura considera anche il testo (non solo il dominio); la data è quella della fonte, non la vigenza; un fatto con una
  // nota di attualità («riscontrarne l'attualità») NON è un fatto utilizzabile: va in «daRiscontrare», senza numeri ammessi nel testo.
  const ufficiali: Fatto[] = [];
  const daRiscontrare: string[] = [];
  for (const f of ammessi.slice(0, 30)) {
    const natura = naturaFatto(f.url, f.testo);
    const nota = notaAttualita(natura, f.data_fonte, oggi);
    if (nota) {
      daRiscontrare.push(`${f.testo.slice(0, 240)} (${nota}; ${f.url.slice(0, 160)})`);
      continue;
    }
    const data = etichettaData(natura, f.data_fonte);
    const testa = `[${ETICHETTA_NATURA[natura]}${data ? ` · ${data}` : ""}] `;
    if (ufficiali.length < 20) ufficiali.push({ id: `R${f.id}`, testo: `${testa}${f.testo}`.slice(0, 600), provenienza: "fonte_ufficiale", riferimento: f.url.slice(0, 400) });
  }
  const fonti = new Map<string, Fonte>(c.fonti.map((f) => [f.url, f]));
  for (const f of ammessi) if (DOMINI_FONTI.test(f.url) && !fonti.has(f.url)) fonti.set(f.url, { titolo: (f.titolo_fonte ?? f.url).slice(0, 300), url: f.url.slice(0, 400), verificataIl: (f.rivisto_il ?? f.data_fonte ?? "").slice(0, 10) || new Date().toISOString().slice(0, 10) });
  return {
    tipo: c.tipo,
    argomento: c.argomento,
    slug: c.slug,
    keywordPrincipale: c.keywordPrincipale,
    keywordSecondarie: c.keywordSecondarie.slice(0, 10),
    intento: c.intento,
    cluster: c.cluster,
    pubblico: c.pubblico,
    fatti: [...fattiDaEvidenze(c.evidenze), ...ufficiali].slice(0, 30),
    fonti: [...fonti.values()].slice(0, 15),
    origine,
    ...(rappresentazioniPreviste(c.tipo, c.visual.rappresentazioni ?? []).length ? { rappresentazioni: rappresentazioniPreviste(c.tipo, c.visual.rappresentazioni ?? []) } : {}),
    ...(daRiscontrare.length ? { daRiscontrare: daRiscontrare.slice(0, 10) } : {}),
    ...(c.evidenze.length ? { indicazioni: indicazioniDaEvidenze(c.evidenze), vietati: vietatiDaEvidenze(c.evidenze) } : {}),
  };
}

/** Stima per passo (USD), mostrata PRIMA dell'avvio. Le funzioni di stima sono iniettate (motore, ricerca, immagini). */
export function stimaPassi(c: ContestoElaborazione, s: { agente: (a: AgentePipeline) => number; ricerca: () => number; immagine: () => number; maxImmagini: number }): { passo: IdPasso; usd: number }[] {
  return PASSI.map((p) => {
    let usd = 0;
    if (p.id === "ricerca" && c.ricercaNecessaria) usd = s.ricerca();
    else if (p.id === "visual" && c.visual.immaginiAi) usd = s.immagine() * Math.min(1, s.maxImmagini);
    else for (const a of p.agenti) usd += s.agente(a) * (a === "pianificazione" ? 1 : 1.2);
    return { passo: p.id, usd: Math.round(usd * 10000) / 10000 };
  });
}

/** Prossimo passo da eseguire (il primo non concluso con successo). */
export const prossimoPasso = (passi: Record<string, { esito?: string }>): IdPasso | null => ID_PASSI.find((p) => passi[p]?.esito !== "completato") ?? null;

/** Contesto canonico per l'impronta (ordine delle chiavi stabile). */
export const canonico = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonico).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonico((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v ?? null);

// ───── Arricchimento delle opportunità alla registrazione (lacune 2–3) ─────
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const parole = (s: string) => new Set(norm(s).split(" ").filter((p) => p.length > 3));

export type ContestoRegistrazione = { rilevazione: string; concorrente?: string | null; master: KeywordIngresso[] };
export type OpportunitaArricchita = Opportunita & { cluster?: string | null; intento?: IntentoRicerca; keywordSecondarie?: string[]; pubblico?: string; rilevazione?: string; concorrente?: string | null };

/**
 * Aggiunge il contesto strategico a ogni opportunità: cluster e intento dal Keyword Master REALE (keyword uguale, poi pagina associata),
 * keyword secondarie dal Master (stesso cluster, parole in comune), pubblico derivato, rilevazione e concorrente. Nessun volume.
 */
export function arricchisciOpportunita<T extends Opportunita>(righe: T[], x: ContestoRegistrazione): (T & OpportunitaArricchita)[] {
  const perKw = new Map(x.master.map((k) => [norm(k.keyword), k]));
  return righe.map((o) => {
    const kw = o.keyword ? perKw.get(norm(o.keyword)) : undefined;
    const perPagina = !kw && o.urlProposto ? x.master.find((k) => k.paginaAssociata === o.urlProposto) : undefined;
    const rif = kw ?? perPagina;
    const tipo = tipoDaUrl(o.urlProposto);
    const cluster = rif?.cluster && rif.cluster !== "vari" ? rif.cluster.slice(0, 80) : null;
    const intento = intentoDa(rif?.intento ?? null, tipo, `${o.titolo} ${o.keyword ?? ""}`);
    const base = parole(`${o.keyword ?? ""} ${o.titolo}`);
    const secondarie = cluster
      ? x.master
          .filter((k) => k.cluster === cluster && norm(k.keyword) !== norm(o.keyword ?? "") && [...parole(k.keyword)].some((p) => base.has(p)))
          .sort((a, b) => (b.punteggio ?? 0) - (a.punteggio ?? 0))
          .slice(0, 6)
          .map((k) => k.keyword.slice(0, 120))
      : [];
    return { ...o, cluster, intento, keywordSecondarie: secondarie, pubblico: pubblicoDa(intento, tipo, cluster ?? ""), rilevazione: x.rilevazione, concorrente: x.concorrente ?? null };
  });
}
