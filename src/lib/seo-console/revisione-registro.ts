// Revisione A1 delle pagine del Master Registry (AUT-2 BIS). Modulo PURO.
//
// Una pagina del registro (codice) si migliora SENZA trasferirla al CMS e senza un secondo URL:
//  1. la pagina attuale si scompone in blocchi con un riferimento (B1, B2…): i blocchi TESTUALI si possono riscrivere mantenendo la loro
//     forma (passi restano passi, tabelle restano tabelle con le stesse colonne), i COMPONENTI SPECIALI (schermate, anteprima della
//     relazione, inviti, piani, sicurezza, strumenti, indici, percorsi, collegamenti) e la CTA finale restano IDENTICI e al loro posto;
//  2. il motore editoriale esistente (pianificazione, scrittura, GEO + agenti deterministici) produce una PROPOSTA: solo i blocchi che
//     cambia o aggiunge, più title, description e H1;
//  3. il codice ricompone la pagina proposta in modo DETERMINISTICO, la confronta con l'attuale (differenze) e la controlla;
//  4. la proposta si guarda in anteprima privata e si confronta; si applica al codice SOLO con lo script scripts/seo-applica-revisione.ts,
//     lanciato da una persona dopo l'approvazione del titolare (impronta della proposta). Il motore non scrive mai nel repository.
// Invarianti: stesso id, URL, canonical, tipo, stato, indicizzabilità, date di pubblicazione; nessun trasferimento al CMS.
import { createHash } from "node:crypto";
import type { Ambito } from "@/lib/seo/ambito";
import { REGISTRO } from "@/lib/seo/registro";
import { contenuto as contenutoRegistro } from "@/lib/seo/contenuti";
import type { Blocco, ContenutoPagina, Cta, SchedaPagina } from "@/lib/seo/registro-tipi";
import { controllaContenuto } from "./cms/sanitizza";
import { serializzaCanonica, type DatiVersione, type TipoCms } from "./cms/tipi";
import { controlli, type Avviso, type Confronto } from "./cms/workflow";
import { h1SenzaMarchio, pulisciOggetto, taglia } from "./motore/postprocesso";

export const VERSIONE_REVISIONE = "a1-1";

/** Componenti del codice che il motore non tocca mai (restano identici e nella stessa posizione relativa). */
export const TIPI_FISSI = new Set<Blocco["tipo"]>(["schermata", "anteprima-relazione", "invito", "piani", "sicurezza", "strumento", "indice", "percorsi", "collegamenti", "cta"]);
/** Blocchi testuali riscrivibili, ognuno nella sua forma. */
export const TIPI_RISCRIVIBILI = new Set<Blocco["tipo"]>(["prosa", "elenco", "passi", "celle", "tabella", "riquadro", "approfondimento", "faq", "risposta", "flusso", "checklist"]);

/** Tipologia del CMS usata SOLO per le etichette dei prompt e le stime (la pagina resta del registro). */
export function tipoPerPrompt(s: Pick<SchedaPagina, "tipo">): TipoCms {
  return s.tipo === "guida" ? "guida" : s.tipo === "settore" ? "settore" : s.tipo === "glossario" ? "glossario" : "landing";
}

/** Pagine del registro che la revisione A1 accetta: niente strumenti né indici (generati dal codice). */
export function revisionabile(s: Pick<SchedaPagina, "tipo">): boolean {
  return s.tipo !== "strumento" && s.tipo !== "hub";
}

export type BloccoAttuale = { rif: string; tipo: Blocco["tipo"]; fisso: boolean; titolo: string; testo: string };
/** La pagina attuale come la vede il motore: i blocchi fissi solo con tipo e titolo, i riscrivibili con il loro testo. */
export type PaginaAttuale = {
  id: string;
  url: string;
  title: string;
  description: string;
  h1: string;
  occhiello: string;
  sottotitolo: string;
  cta: Cta[];
  collegamenti: string[];
  blocchi: BloccoAttuale[];
};

const titoloDi = (b: Blocco): string => ("titolo" in b && typeof b.titolo === "string" ? b.titolo : b.tipo === "invito" ? b.etichetta : b.tipo === "strumento" ? b.strumento : "");
function testoDi(b: Blocco): string {
  switch (b.tipo) {
    case "prosa":
    case "approfondimento":
    case "riquadro":
      return b.paragrafi.join("\n");
    case "elenco":
    case "checklist":
      return [b.intro ?? "", ...b.voci.map((v) => `- ${v}`)].filter(Boolean).join("\n");
    case "passi":
      return [b.intro ?? "", ...b.passi.map((p) => `- ${p.titolo}: ${p.testo}`)].filter(Boolean).join("\n");
    case "celle":
      return [b.intro ?? "", ...b.celle.map((p) => `- ${p.titolo}: ${p.testo}`)].filter(Boolean).join("\n");
    case "tabella":
      return [b.intro ?? "", b.intestazioni.join(" | "), ...b.righe.map((r) => r.join(" | "))].filter(Boolean).join("\n");
    case "faq":
      return b.voci.map((v) => `D: ${v.domanda}\nR: ${v.risposta}`).join("\n");
    case "risposta":
      return b.testo;
    case "flusso":
      return b.fasi.map((f) => `- ${f.titolo}${f.testo ? `: ${f.testo}` : ""}`).join("\n");
    default:
      return "";
  }
}

/** Testi di un blocco, frase per frase verificabili (agente «fonti» e «qualità»): solo il contenuto scritto, mai i titoli dei componenti. */
export function testiBlocco(b: Blocco): string[] {
  switch (b.tipo) {
    case "prosa":
    case "approfondimento":
    case "riquadro":
      return [...b.paragrafi];
    case "elenco":
    case "checklist":
      return [...(b.intro ? [b.intro] : []), ...b.voci];
    case "passi":
      return [...(b.intro ? [b.intro] : []), ...b.passi.map((p) => p.testo)];
    case "celle":
      return [...(b.intro ? [b.intro] : []), ...b.celle.map((p) => p.testo)];
    case "tabella":
      return [...(b.intro ? [b.intro] : []), ...b.righe.map((r) => r.join("; "))];
    case "faq":
      return b.voci.map((v) => v.risposta);
    case "risposta":
      return [b.testo];
    case "flusso":
      return b.fasi.flatMap((f) => (f.testo ? [f.testo] : []));
    default:
      return [];
  }
}

export function paginaAttuale(id: string): { scheda: SchedaPagina; contenuto: ContenutoPagina; attuale: PaginaAttuale } | null {
  const scheda = REGISTRO.find((s) => s.id === id);
  if (!scheda || !revisionabile(scheda)) return null;
  const contenuto = contenutoRegistro(id);
  return {
    scheda,
    contenuto,
    attuale: {
      id,
      url: scheda.url,
      title: scheda.title,
      description: scheda.description,
      h1: scheda.h1,
      occhiello: contenuto.occhiello,
      sottotitolo: contenuto.sottotitolo,
      cta: [...scheda.cta],
      collegamenti: [...scheda.collegamenti],
      blocchi: contenuto.blocchi.map((b, i) => ({ rif: `B${i + 1}`, tipo: b.tipo, fisso: TIPI_FISSI.has(b.tipo) || !TIPI_RISCRIVIBILI.has(b.tipo), titolo: titoloDi(b), testo: TIPI_RISCRIVIBILI.has(b.tipo) ? testoDi(b) : "" })),
    },
  };
}

// ───── Uscita del modello «scrittura» in revisione (schema dedicato, validato qui) ─────
export type ModificaRevisione = { rif: string; azione: "riscrivi" | "nuovo"; dopo: string | null; blocco: Blocco; motivo: string };
const str = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const ogg = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

const S = { type: "string" } as const;
const ARR = (items: object) => ({ type: "array", items });
const OBJ = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
/** Schema JSON (structured outputs) della scrittura in revisione: un intervento per blocco cambiato o aggiunto. */
export const SCHEMA_SCRITTURA_REVISIONE = OBJ({
  interventi: ARR(OBJ({ rif: S, dopo: S, titolo: S, intro: S, paragrafi: ARR(S), elementi: ARR(OBJ({ titolo: S, testo: S })), righe: ARR(ARR(S)), motivo: S })),
});

/** Nuovo blocco nella forma del blocco originale (o prosa/celle per un blocco nuovo). Forma non rispettata → null (scartato). */
function bloccoDaIntervento(orig: Blocco | null, o: Record<string, unknown>): Blocco | null {
  const titolo = str(o.titolo, 160);
  const intro = str(o.intro, 600);
  const paragrafi = arr(o.paragrafi).map((p) => str(p, 1500)).filter(Boolean).slice(0, 8);
  const elementi = arr(o.elementi)
    .map((e) => ({ titolo: str(ogg(e).titolo, 200), testo: str(ogg(e).testo, 900) }))
    .filter((e) => e.titolo || e.testo)
    .slice(0, 12);
  const righe = arr(o.righe).map((r) => arr(r).map((c) => str(c, 400))).slice(0, 15);
  const base = orig ? { natura: orig.natura, interpretazione: orig.interpretazione } : {};
  const pulito = (b: Blocco): Blocco => JSON.parse(JSON.stringify({ ...b, ...base })) as Blocco;
  const t = orig?.tipo ?? (elementi.length >= 2 && elementi.every((e) => e.titolo && e.testo) ? "celle" : "prosa");
  switch (t) {
    case "prosa":
    case "approfondimento":
      if (!paragrafi.length) return null;
      return pulito(t === "prosa" ? { tipo: "prosa", ...(titolo ? { titolo } : {}), ...(orig && "ancora" in orig && orig.ancora ? { ancora: orig.ancora } : {}), paragrafi } : { tipo: "approfondimento", titolo: titolo || titoloDi(orig!), paragrafi });
    case "riquadro":
      return paragrafi.length && orig?.tipo === "riquadro" ? pulito({ tipo: "riquadro", titolo: titolo || orig.titolo, variante: orig.variante, paragrafi }) : null;
    case "elenco":
    case "checklist": {
      const voci = elementi.map((e) => (e.titolo && e.testo ? `${e.titolo}: ${e.testo}` : e.testo || e.titolo)).filter(Boolean);
      if (voci.length < 2) return null;
      return pulito(t === "elenco" ? { tipo: "elenco", ...(titolo ? { titolo } : {}), ...(intro ? { intro } : {}), voci } : { tipo: "checklist", titolo: titolo || titoloDi(orig!), ...(intro ? { intro } : {}), voci });
    }
    case "passi":
    case "celle": {
      const voci = elementi.filter((e) => e.titolo && e.testo);
      if (voci.length < 2) return null;
      const tt = titolo || (orig ? titoloDi(orig) : "");
      if (!tt) return null;
      return pulito(t === "passi" ? { tipo: "passi", titolo: tt, ...(intro ? { intro } : {}), passi: voci } : { tipo: "celle", titolo: tt, ...(intro ? { intro } : {}), celle: voci });
    }
    case "tabella": {
      if (orig?.tipo !== "tabella") return null;
      const n = orig.intestazioni.length;
      const valide = righe.filter((r) => r.length === n && r.every(Boolean));
      if (valide.length < 2) return null;
      return pulito({ tipo: "tabella", titolo: titolo || orig.titolo, ...(intro ? { intro } : orig.intro ? { intro: orig.intro } : {}), intestazioni: [...orig.intestazioni], righe: valide, ...(orig.nota ? { nota: orig.nota } : {}) });
    }
    case "faq": {
      const voci = elementi.filter((e) => e.titolo && e.testo).map((e) => ({ domanda: e.titolo, risposta: e.testo }));
      if (voci.length < 2) return null;
      return pulito({ tipo: "faq", titolo: titolo || titoloDi(orig!), voci });
    }
    case "risposta": {
      const testo = paragrafi.join(" ").slice(0, 700);
      return testo ? pulito({ tipo: "risposta", titolo: titolo || "In breve", testo }) : null;
    }
    case "flusso": {
      const fasi = elementi.filter((e) => e.titolo).map((e) => ({ titolo: e.titolo, ...(e.testo ? { testo: e.testo } : {}) }));
      if (fasi.length < 2 || orig?.tipo !== "flusso") return null;
      return pulito({ tipo: "flusso", titolo: titolo || orig.titolo, fasi, ...(orig.didascalia ? { didascalia: orig.didascalia } : {}) });
    }
    default:
      return null;
  }
}

/** Valida l'uscita del modello rispetto alla pagina attuale: solo riferimenti esistenti e riscrivibili, forma dei blocchi rispettata. */
export function validaScritturaRevisione(x: unknown, attuale: Blocco[]): { modifiche: ModificaRevisione[]; scarti: string[] } {
  const modifiche: ModificaRevisione[] = [];
  const scarti: string[] = [];
  const visti = new Set<string>();
  const rifValido = (r: string) => /^B\d{1,3}$/.test(r) && Number(r.slice(1)) >= 1 && Number(r.slice(1)) <= attuale.length;
  for (const v of arr(ogg(x).interventi).slice(0, 14)) {
    const o = ogg(v);
    const rif = str(o.rif, 10).toUpperCase();
    const motivo = str(o.motivo, 300);
    if (rif === "NUOVO") {
      const dopo = str(o.dopo, 10).toUpperCase();
      const b = bloccoDaIntervento(null, o);
      if (!b) scarti.push(`nuovo blocco «${str(o.titolo, 60)}»: forma non valida`);
      else modifiche.push({ rif: `N${modifiche.filter((m) => m.azione === "nuovo").length + 1}`, azione: "nuovo", dopo: rifValido(dopo) ? dopo : null, blocco: b, motivo });
      continue;
    }
    if (!rifValido(rif)) {
      scarti.push(`riferimento inesistente «${rif}»`);
      continue;
    }
    const orig = attuale[Number(rif.slice(1)) - 1];
    if (!TIPI_RISCRIVIBILI.has(orig.tipo) || TIPI_FISSI.has(orig.tipo)) {
      scarti.push(`${rif} (${orig.tipo}) è un componente fisso: resta invariato`);
      continue;
    }
    if (visti.has(rif)) {
      scarti.push(`${rif} riscritto due volte: tenuta la prima versione`);
      continue;
    }
    const b = bloccoDaIntervento(orig, o);
    if (!b) {
      scarti.push(`${rif} (${orig.tipo}): forma del blocco non rispettata, resta l'originale`);
      continue;
    }
    visti.add(rif);
    modifiche.push({ rif, azione: "riscrivi", dopo: null, blocco: b, motivo });
  }
  return { modifiche, scarti };
}

// ───── Ricomposizione deterministica ─────
const parole = (s: string) => new Set(s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3));
function simili(a: string, b: string): boolean {
  const x = parole(a);
  const y = parole(b);
  if (!x.size || !y.size) return false;
  const comuni = [...x].filter((w) => y.has(w)).length;
  return comuni / Math.min(x.size, y.size) >= 0.6;
}

export type Geo = { risposta: { titolo: string; testo: string }; faq: { domanda: string; risposta: string }[] } | null;

/**
 * Pagina proposta = attuale + modifiche + GEO. I blocchi fissi restano identici e nello stesso ordine relativo; i blocchi nuovi entrano
 * dopo il riferimento indicato (o prima della chiusura); la risposta sintetica GEO apre la pagina se manca; le domande GEO nuove si
 * aggiungono alle FAQ esistenti (senza doppioni, massimo 8). La CTA finale resta l'ultimo blocco.
 */
export function ricomponi(attuale: Blocco[], modifiche: ModificaRevisione[], geo: Geo): Blocco[] {
  const riscritti = new Map(modifiche.filter((m) => m.azione === "riscrivi").map((m) => [m.rif, m.blocco]));
  const nuovi = modifiche.filter((m) => m.azione === "nuovo");
  const out: Blocco[] = [];
  const chiusura = attuale.at(-1)?.tipo === "cta" ? attuale.length - 1 : -1;
  if (geo && !attuale.some((b) => b.tipo === "risposta")) out.push({ tipo: "risposta", titolo: geo.risposta.titolo || "In breve", testo: geo.risposta.testo });
  attuale.forEach((b, i) => {
    const rif = `B${i + 1}`;
    if (i === chiusura) for (const n of nuovi.filter((m) => m.dopo === null || m.dopo === rif)) out.push(n.blocco);
    out.push(riscritti.get(rif) ?? b);
    if (i !== chiusura) for (const n of nuovi.filter((m) => m.dopo === rif)) out.push(n.blocco);
  });
  if (chiusura < 0) for (const n of nuovi.filter((m) => m.dopo === null)) out.push(n.blocco);
  if (geo?.faq.length) {
    const i = out.findIndex((b) => b.tipo === "faq");
    if (i >= 0) {
      const f = out[i] as Extract<Blocco, { tipo: "faq" }>;
      const aggiunte = geo.faq.filter((q) => !f.voci.some((v) => simili(v.domanda, q.domanda))).slice(0, Math.max(0, 8 - f.voci.length));
      if (aggiunte.length) out[i] = { ...f, voci: [...f.voci, ...aggiunte] };
    } else {
      const c = out.at(-1)?.tipo === "cta" ? out.length - 1 : out.length;
      out.splice(c, 0, { tipo: "faq", titolo: "Domande frequenti", voci: geo.faq.slice(0, 6) });
    }
  }
  return out;
}

// ───── Proposta, differenze, controlli, impronta ─────
export type CollegamentoEntrata = { sorgente: string; url: string; motivo: string; giaPresente: boolean };
export type Differenza = { campo: string; azione: "invariato" | "modificato" | "aggiunto" | "rimosso"; prima: string; dopo: string; motivo?: string };
export type SchedaProposta = Pick<SchedaPagina, "title" | "description" | "h1" | "cta" | "collegamenti">;
export type PropostaRevisione = {
  versione: typeof VERSIONE_REVISIONE;
  id: string;
  url: string;
  canonical: string;
  scheda: SchedaProposta;
  contenuto: ContenutoPagina;
  entrata: CollegamentoEntrata[];
  modifiche: { rif: string; azione: ModificaRevisione["azione"]; tipo: Blocco["tipo"]; titolo: string; motivo: string }[];
  scarti: string[];
  differenze: Differenza[];
  controlli: { bloccanti: string[]; avvisi: string[] };
  simulata: boolean;
  impronta: string;
};

/** Impronta della proposta: ciò che l'applicazione al codice scriverà (scheda, contenuto, collegamenti in entrata). */
export const improntaProposta = (p: Pick<PropostaRevisione, "id" | "url" | "scheda" | "contenuto" | "entrata">) =>
  createHash("sha256").update(serializzaCanonica({ v: VERSIONE_REVISIONE, id: p.id, url: p.url, scheda: p.scheda, contenuto: p.contenuto, entrata: p.entrata.filter((e) => !e.giaPresente).map((e) => e.sorgente) })).digest("hex");

const firma = (b: Blocco) => serializzaCanonica(b);
export function differenze(scheda: SchedaPagina, attuale: ContenutoPagina, proposta: SchedaProposta, contenuto: ContenutoPagina, modifiche: ModificaRevisione[]): Differenza[] {
  const d: Differenza[] = [];
  const campo = (nome: string, prima: string, dopo: string) => d.push({ campo: nome, azione: prima === dopo ? "invariato" : "modificato", prima, dopo });
  campo("title", scheda.title, proposta.title);
  campo("description", scheda.description, proposta.description);
  campo("H1", scheda.h1, proposta.h1);
  campo("occhiello", attuale.occhiello, contenuto.occhiello);
  campo("sottotitolo", attuale.sottotitolo, contenuto.sottotitolo);
  campo("CTA dell'intestazione", scheda.cta.join(", "), proposta.cta.join(", "));
  for (const c of proposta.collegamenti.filter((x) => !scheda.collegamenti.includes(x))) d.push({ campo: "collegamento in uscita", azione: "aggiunto", prima: "", dopo: c });
  for (const c of scheda.collegamenti.filter((x) => !proposta.collegamenti.includes(x))) d.push({ campo: "collegamento in uscita", azione: "rimosso", prima: c, dopo: "" });
  const motivi = new Map(modifiche.map((m) => [firma(m.blocco), m.motivo]));
  const primi = new Set(attuale.blocchi.map(firma));
  const dopo = new Set(contenuto.blocchi.map(firma));
  attuale.blocchi.forEach((b, i) => {
    if (!dopo.has(firma(b))) {
      const nuovo = modifiche.find((m) => m.rif === `B${i + 1}`);
      if (nuovo) d.push({ campo: `blocco B${i + 1} (${b.tipo})`, azione: "modificato", prima: `${titoloDi(b)} — ${testoDi(b).slice(0, 300)}`, dopo: `${titoloDi(nuovo.blocco)} — ${testoDi(nuovo.blocco).slice(0, 300)}`, motivo: nuovo.motivo });
      else if (b.tipo === "faq") d.push({ campo: `blocco B${i + 1} (faq)`, azione: "modificato", prima: `${b.voci.length} domande`, dopo: "domande GEO aggiunte" });
      else d.push({ campo: `blocco B${i + 1} (${b.tipo})`, azione: "rimosso", prima: titoloDi(b), dopo: "" });
    }
  });
  for (const b of contenuto.blocchi) if (!primi.has(firma(b)) && !modifiche.some((m) => m.azione === "riscrivi" && firma(m.blocco) === firma(b)) && b.tipo !== "faq") d.push({ campo: `nuovo blocco (${b.tipo})`, azione: "aggiunto", prima: "", dopo: `${titoloDi(b)} — ${testoDi(b).slice(0, 300)}`, motivo: motivi.get(firma(b)) ?? (b.tipo === "risposta" ? "risposta sintetica GEO" : undefined) });
  return d;
}

/** Controlli della proposta: invarianti del registro, componenti fissi intatti, regole del workflow (stesse del CMS) sui blocchi testuali. */
export function controlliRevisione(scheda: SchedaPagina, attuale: ContenutoPagina, proposta: SchedaProposta, contenuto: ContenutoPagina, altri: Confronto[]): { bloccanti: string[]; avvisi: string[] } {
  const bloccanti: string[] = [];
  const avvisi: string[] = [];
  const fissiPrima = attuale.blocchi.filter((b) => !TIPI_RISCRIVIBILI.has(b.tipo) || TIPI_FISSI.has(b.tipo)).map(firma);
  const fissiDopo = contenuto.blocchi.filter((b) => !TIPI_RISCRIVIBILI.has(b.tipo) || TIPI_FISSI.has(b.tipo)).map(firma);
  if (fissiPrima.join("\n") !== fissiDopo.join("\n")) bloccanti.push("i componenti speciali non sono identici o non sono nello stesso ordine");
  if (attuale.blocchi.at(-1)?.tipo === "cta" && firma(contenuto.blocchi.at(-1)!) !== firma(attuale.blocchi.at(-1)!)) bloccanti.push("la CTA finale non è più l'ultimo blocco o è cambiata");
  if (proposta.cta.join() !== scheda.cta.join()) bloccanti.push("le CTA dell'intestazione sono cambiate (restano decise dal codice)");
  const idRegistro = new Set(REGISTRO.map((s) => s.id));
  for (const c of proposta.collegamenti) if (!c.startsWith("/") && !idRegistro.has(c)) bloccanti.push(`collegamento a «${c}» inesistente`);
  // stesse regole del workflow del CMS sui soli blocchi testuali (i componenti speciali li valida il registro)
  const testuali: ContenutoPagina = { ...contenuto, blocchi: contenuto.blocchi.filter((b) => TIPI_RISCRIVIBILI.has(b.tipo) || b.tipo === "cta") };
  for (const p of controllaContenuto(testuali, idRegistro)) bloccanti.push(`${p.percorso}: ${p.messaggio}`);
  const dati: DatiVersione = {
    title: proposta.title,
    description: proposta.description,
    h1: proposta.h1,
    etichetta: scheda.etichetta,
    riassunto: scheda.riassunto ?? scheda.description,
    keywordPrincipale: scheda.keywordPrincipale,
    keywordSecondarie: scheda.keywordSecondarie,
    intento: scheda.intento,
    cluster: scheda.cluster,
    collegamenti: proposta.collegamenti,
    fonti: scheda.fonti,
    indicizzabile: scheda.indicizzabile,
    cta: proposta.cta,
    contenuto: testuali,
  };
  for (const a of controlli(`revisione:${scheda.id}`, "pagina_registro", scheda.url, dati, altri.filter((x) => x.url !== scheda.url)) as Avviso[]) {
    if (a.percorso.startsWith("blocchi") && /blocco|tipo/.test(a.messaggio) && bloccanti.some((b) => b.includes(a.messaggio))) continue;
    (a.livello === "bloccante" ? bloccanti : avvisi).push(`${a.percorso}: ${a.messaggio}`);
  }
  return { bloccanti: [...new Set(bloccanti)], avvisi: [...new Set(avvisi)] };
}

/** Uscite del motore → proposta completa (post-processing deterministico su title, description, H1 e testi). */
export function componiProposta(
  id: string,
  u: { pianificazione?: { title: string; description: string; h1: string; riassunto: string }; modifiche: ModificaRevisione[]; scarti: string[]; geo: Geo; collegamenti: string[]; entrata: Omit<CollegamentoEntrata, "giaPresente">[] },
  altri: Confronto[],
  simulata: boolean,
): PropostaRevisione {
  const pa = paginaAttuale(id);
  if (!pa) throw new Error(`pagina del registro non revisionabile: ${id}`);
  const { scheda, contenuto: attuale } = pa;
  const modifichePulizia: string[] = [];
  const p = u.pianificazione;
  const h1 = h1SenzaMarchio(pulisciOggetto(p?.h1 || scheda.h1, modifichePulizia));
  const blocchi = pulisciOggetto(ricomponi(attuale.blocchi, u.modifiche, u.geo), modifichePulizia);
  const sottotitolo = p?.riassunto && p.riassunto.length >= 80 ? pulisciOggetto(p.riassunto, modifichePulizia) : attuale.sottotitolo;
  const contenuto: ContenutoPagina = { occhiello: attuale.occhiello, sottotitolo, blocchi };
  // collegamenti in uscita: quelli di oggi + al massimo tre proposti dal motore (solo pagine del registro esistenti e diverse da sé)
  const idPerUrl = new Map(REGISTRO.map((s) => [s.url, s.id]));
  const nuoviUscita = u.collegamenti.map((x) => idPerUrl.get(x) ?? x).filter((x) => x !== id && REGISTRO.some((s) => s.id === x) && !scheda.collegamenti.includes(x)).slice(0, 3);
  const proposta: SchedaProposta = {
    title: taglia(pulisciOggetto(p?.title || scheda.title, modifichePulizia), 70),
    description: taglia(pulisciOggetto(p?.description || scheda.description, modifichePulizia), 170),
    h1,
    cta: [...scheda.cta],
    collegamenti: [...scheda.collegamenti, ...nuoviUscita],
  };
  const entrata: CollegamentoEntrata[] = u.entrata
    .filter((e) => e.sorgente !== id && REGISTRO.some((s) => s.id === e.sorgente))
    .map((e) => ({ ...e, giaPresente: !!REGISTRO.find((s) => s.id === e.sorgente)?.collegamenti.includes(id) }));
  const ctl = controlliRevisione(scheda, attuale, proposta, contenuto, altri);
  if (simulata) ctl.bloccanti.unshift("proposta del fornitore SIMULATO: testi segnaposto (collaudo del meccanismo, non un contenuto reale)");
  const base = { id, url: scheda.url, scheda: proposta, contenuto, entrata };
  return {
    versione: VERSIONE_REVISIONE,
    ...base,
    canonical: scheda.canonical,
    modifiche: u.modifiche.map((m) => ({ rif: m.rif, azione: m.azione, tipo: m.blocco.tipo, titolo: titoloDi(m.blocco), motivo: m.motivo })),
    scarti: [...u.scarti, ...modifichePulizia.map((m) => `post-processing: ${m}`)],
    differenze: differenze(scheda, attuale, proposta, contenuto, u.modifiche),
    controlli: ctl,
    simulata,
    impronta: improntaProposta(base),
  };
}

/** Ambito di rendering della proposta: il registro con la scheda e il contenuto PROPOSTI per questa pagina (solo per l'anteprima privata). */
export function ambitoRevisione(p: Pick<PropostaRevisione, "id" | "scheda" | "contenuto">): Ambito {
  return {
    registro: REGISTRO.map((s) => (s.id === p.id ? { ...s, title: p.scheda.title, description: p.scheda.description, h1: p.scheda.h1, cta: p.scheda.cta, collegamenti: p.scheda.collegamenti } : s)),
    contenutoDi: (x) => (x === p.id ? p.contenuto : contenutoRegistro(x)),
    cms: new Map(),
    avvisi: [],
  };
}

/**
 * Collegamenti in ENTRATA (pagina sorgente → questa pagina) dalle evidenze «Abbinamento alle pagine» delle opportunità approvate:
 * «sorgenti: /a, /guide/*». Un percorso con «*» vale per le pagine del registro sotto quel percorso dello STESSO cluster.
 */
export function entrataDaEvidenze(id: string, evidenze: { fonte?: string; testo?: string }[]): Omit<CollegamentoEntrata, "giaPresente">[] {
  const s = REGISTRO.find((x) => x.id === id);
  if (!s) return [];
  const out = new Map<string, Omit<CollegamentoEntrata, "giaPresente">>();
  for (const e of evidenze) {
    const m = /sorgenti:\s*([^·]+)/.exec(e.testo ?? "");
    if (!m) continue;
    for (const pat of m[1].split(",").map((x) => x.trim()).filter((x) => x.startsWith("/"))) {
      const candidati = pat.endsWith("/*") ? REGISTRO.filter((r) => r.url.startsWith(pat.slice(0, -1)) && r.cluster === s.cluster && r.tipo !== "hub") : REGISTRO.filter((r) => r.url === pat);
      for (const r of candidati) if (r.id !== id && revisionabile(r)) out.set(r.id, { sorgente: r.id, url: r.url, motivo: `opportunità approvata: collegamento da ${pat} verso ${s.url}` });
    }
  }
  return [...out.values()];
}
