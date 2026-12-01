// Workflow editoriale del CMS (FASE 08). Modulo puro.
//
//   PIANIFICATO → BOZZA → VERIFICA → IN APPROVAZIONE → APPROVATO → PUBBLICATO → DA AGGIORNARE → (BOZZA) … → ARCHIVIATO
//
// Regole fisse:
// - un agente AI può creare e modificare bozze, chiedere la verifica e segnalare un contenuto da aggiornare; NON può mandare in
//   approvazione, approvare, pubblicare, archiviare o ripristinare versioni;
// - approvare e pubblicare richiedono un amministratore e una conferma esplicita (la frase scritta), mai un clic distratto;
// - ogni passaggio verso VERIFICA o oltre richiede i controlli SEO e di contenuto superati (controlliPubblicazione);
// - la responsabilità pubblica resta «A cura di OMNIA AI»: il registro interno traccia chi ha fatto cosa, la pagina non mostra nomi.
import { REGISTRO } from "@/lib/seo/registro";
import { controllaContenuto, controllaFonti, type Problema } from "./sanitizza";
import type { Attore, ContenutoCms, StatoCms } from "./tipi";

type Regola = { da: StatoCms[]; a: StatoCms; agente: boolean; conferma?: string; controlli: boolean };

export const FRASE_APPROVA = "APPROVO";
export const FRASE_PUBBLICA = "PUBBLICA";

export const REGOLE: Regola[] = [
  { da: ["pianificato", "da_aggiornare"], a: "bozza", agente: true, controlli: false },
  { da: ["bozza"], a: "verifica", agente: true, controlli: true },
  { da: ["verifica", "in_approvazione"], a: "bozza", agente: false, controlli: false },
  { da: ["verifica"], a: "in_approvazione", agente: false, controlli: true },
  { da: ["in_approvazione"], a: "approvato", agente: false, conferma: FRASE_APPROVA, controlli: true },
  { da: ["approvato"], a: "pubblicato", agente: false, conferma: FRASE_PUBBLICA, controlli: true },
  { da: ["pubblicato"], a: "da_aggiornare", agente: true, controlli: false },
  { da: ["pianificato", "bozza", "verifica", "in_approvazione", "approvato", "pubblicato", "da_aggiornare"], a: "archiviato", agente: false, conferma: "ARCHIVIA", controlli: false },
];

export function passaggiPossibili(da: StatoCms, attore: Attore): StatoCms[] {
  return REGOLE.filter((r) => r.da.includes(da) && (attore.tipo === "amministratore" || r.agente)).map((r) => r.a);
}

export type EsitoPassaggio = { ok: true } | { ok: false; motivo: string; problemi?: Problema[] };

export function puoPassare(c: ContenutoCms, a: StatoCms, attore: Attore, conferma: string | undefined, altri: ContenutoCms[]): EsitoPassaggio {
  const regola = REGOLE.find((r) => r.da.includes(c.stato) && r.a === a);
  if (!regola) return { ok: false, motivo: `Passaggio non previsto: ${c.stato} → ${a}.` };
  if (attore.tipo === "agente" && !regola.agente) return { ok: false, motivo: "Un agente AI non può compiere questo passaggio: serve un amministratore." };
  if (regola.conferma && conferma?.trim() !== regola.conferma) return { ok: false, motivo: `Conferma mancante: scrivi «${regola.conferma}».` };
  if (regola.controlli) {
    const problemi = controlliPubblicazione(c, altri);
    if (problemi.length) return { ok: false, motivo: "Controlli non superati.", problemi };
  }
  return { ok: true };
}

/**
 * Controlli SEO e di contenuto, gli stessi principi del Master Registry: URL e canonical, title/description/H1, H1 senza «OMNIA AI»,
 * unicità rispetto al registro e agli altri contenuti, fonti ufficiali con data se il testo cita norme, chiamata all'azione in chiusura,
 * nessuna doppia fonte di verità (un URL del registro non può essere gestito dal CMS).
 */
export function controlliPubblicazione(c: ContenutoCms, altri: ContenutoCms[]): Problema[] {
  const p: Problema[] = [];
  const no = (percorso: string, messaggio: string) => p.push({ percorso, messaggio });
  if (!/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(c.url)) no("url", "URL non valido (minuscole, cifre e trattini, con la barra iniziale)");
  if (c.canonical !== c.url) no("canonical", "il canonical deve coincidere con l'URL");
  if (!c.title.trim() || c.title.length > 70) no("title", "title mancante o oltre 70 caratteri");
  if (!c.description.trim() || c.description.length > 170) no("description", "description mancante o oltre 170 caratteri");
  if (!c.h1.trim()) no("h1", "H1 mancante");
  if (/OMNIA AI/i.test(c.h1)) no("h1", "l'H1 non contiene «OMNIA AI» (regola SEO del sito)");
  if (!c.keywordPrincipale.trim()) no("keywordPrincipale", "keyword principale mancante");
  if (REGISTRO.some((s) => s.url === c.url)) no("url", "URL già gestito dal Master Registry: un URL ha una sola fonte di verità");
  const confronto = [...REGISTRO.map((s) => ({ id: s.id, url: s.url, title: s.title, h1: s.h1, kw: s.keywordPrincipale })), ...altri.filter((x) => x.id !== c.id && x.stato !== "archiviato").map((x) => ({ id: x.id, url: x.url, title: x.title, h1: x.h1, kw: x.keywordPrincipale }))];
  for (const x of confronto) {
    if (x.url === c.url && x.id !== c.id) no("url", `URL già usato da ${x.id}`);
    if (x.title === c.title) no("title", `title identico a ${x.id}`);
    if (x.h1 === c.h1) no("h1", `H1 identico a ${x.id}`);
    if (x.kw.toLowerCase() === c.keywordPrincipale.toLowerCase()) no("keywordPrincipale", `keyword principale già assegnata a ${x.id} (possibile cannibalizzazione da valutare)`);
  }
  const idRegistro = new Set(REGISTRO.map((s) => s.id));
  p.push(...controllaContenuto(c.contenuto, idRegistro), ...controllaFonti(c.fonti));
  const testo = JSON.stringify(c.contenuto);
  if (/\bart(?:icolo|\.)\s?\d|\bD\.Lgs\.|\bD\.M\.|Bando tipo|Regolamento \(/.test(testo) && c.fonti.length === 0) no("fonti", "il testo cita norme: servono le fonti ufficiali con la data di verifica");
  if (c.contenuto.blocchi.at(-1)?.tipo !== "cta" && c.tipo !== "hub") no("blocchi", "manca la chiamata all'azione in chiusura");
  if (/\b(garantiamo|garantito|vincerai|aggiudicazione (?:certa|sicura))\b/i.test(testo)) no("contenuto", "promessa di risultato non ammessa");
  if (/\b(Sintel|SardegnaCAT|TuttoGare|SATER|EmPULIA|SIAPS|TED|PVL)\b/.test(testo)) no("contenuto", "il sito non nomina le fonti delle gare");
  return p;
}
