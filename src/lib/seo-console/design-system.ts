// Design system EDITORIALE dei contenuti SEO (FASE 09 M1, punto 6). Modulo puro: è il catalogo UNICO dei componenti che un contenuto può
// usare. Il sito li disegna con i SUOI componenti (src/components/omnia-ai/seo/pagina-registro.tsx) e il SUO foglio di stile: un testo
// (scritto da una persona o proposto da un agente) contiene solo DATI strutturati, mai HTML, CSS, JavaScript o MDX. La sanitizzazione
// (cms/sanitizza.ts) rifiuta markup, codice e collegamenti esterni anche nelle bozze.
import { BLOCCHI_EDITOR, type TipoBloccoEditor } from "./cms/sanitizza";

export type Componente = {
  id: string;
  nome: string;
  /** dove nasce: «pagina» = generato dal sito dai metadati (nessun input libero); «blocco» = scelto nell'editor; «predisposto» = non attivo. */
  origine: "pagina" | "blocco" | "predisposto";
  uso: string;
  regole: string[];
};

export const COMPONENTI_PAGINA: Componente[] = [
  { id: "hero", nome: "Intestazione (hero)", origine: "pagina", uso: "Occhiello, H1, sottotitolo e al massimo due pulsanti.", regole: ["un solo H1, senza «OMNIA AI»", "pulsanti scelti da un elenco chiuso (demo, piani, contatti…)"] },
  { id: "briciole", nome: "Briciole di pane", origine: "pagina", uso: "Home → indice → pagina, dai genitori del registro o della tipologia.", regole: ["mai un collegamento a una pagina non pubblicata (diventa testo)"] },
  { id: "fonti", nome: "Fonti ufficiali", origine: "pagina", uso: "Elenco delle fonti con data di verifica, in fondo alla pagina.", regole: ["solo domini ufficiali (Normattiva, Gazzetta Ufficiale, ANAC, ministeri, UNI, EUR-Lex)", "data di verifica obbligatoria"] },
  { id: "correlati", nome: "Contenuti correlati", origine: "pagina", uso: "«Per approfondire»: scelti a mano o pagine sorelle dello stesso indice.", regole: ["solo pagine visibili", "al massimo 12 collegamenti scelti"] },
  { id: "dati-strutturati", nome: "Dati strutturati", origine: "pagina", uso: "JSON-LD generato dal sito (pagina, briciole, FAQ).", regole: ["mai scritti a mano nel contenuto"] },
];

export const COMPONENTI_BLOCCO: Record<TipoBloccoEditor, Omit<Componente, "id" | "origine">> = {
  risposta: { nome: "Risposta in breve", uso: "Due o tre frasi che rispondono subito alla domanda della pagina (utile anche ai motori generativi).", regole: ["in apertura", "nessuna promessa di risultato"] },
  prosa: { nome: "Testo", uso: "Paragrafi con titolo di sezione facoltativo.", regole: ["paragrafi brevi", "collegamenti solo interni nella forma [testo](/percorso)"] },
  elenco: { nome: "Elenco puntato", uso: "Voci brevi e parallele.", regole: ["al massimo 40 voci"] },
  passi: { nome: "Passi numerati", uso: "Procedura in sequenza: titolo e descrizione per ogni passo.", regole: ["un'azione per passo"] },
  celle: { nome: "Riquadri affiancati (infografica a celle)", uso: "Concetti o cifre chiave affiancati: è l'INFOGRAFICA del design system, disegnata in HTML e CSS (nessuna immagine).", regole: ["cifre solo con fonte o dato verificato", "titoli brevi"] },
  tabella: { nome: "Tabella", uso: "Confronti e dati in righe e colonne.", regole: ["al massimo 8 colonne e 60 righe", "stesse colonne in ogni riga", "nota per la fonte dei dati"] },
  riquadro: { nome: "Box (nota o limiti)", uso: "Box evidenziato: «nota» per un chiarimento, «limiti» per ciò che il prodotto o la norma NON fa.", regole: ["usare «limiti» quando serve dichiarare un confine"] },
  faq: { nome: "Domande frequenti", uso: "Domande e risposte, con i dati strutturati FAQPage.", regole: ["risposte complete senza rimandi vaghi", "obbligatorio nella tipologia «Domande frequenti»"] },
  checklist: { nome: "Lista di controllo", uso: "Voci da spuntare, stampabili.", regole: ["voci verificabili"] },
  collegamenti: { nome: "Collegamenti interni", uso: "Rimandi a pagine del sito con una descrizione breve.", regole: ["solo destinazioni esistenti; il blocco sparisce se nessuna è visibile"] },
  indice: { nome: "Indice della pagina", uso: "Salti alle sezioni della stessa pagina (ancore).", regole: ["ogni voce punta a un'ancora esistente"] },
  flusso: { nome: "Diagramma di flusso", uso: "Fasi in sequenza con didascalia: è il DIAGRAMMA del design system, in HTML e CSS.", regole: ["da 2 a 12 fasi"] },
  cta: { nome: "Chiamata all'azione", uso: "Invito finale con al massimo due pulsanti.", regole: ["sempre in chiusura", "azioni da elenco chiuso"] },
};

export const COMPONENTI_PREDISPOSTI: Componente[] = [
  {
    id: "immagini",
    nome: "Immagini e figure",
    origine: "predisposto",
    uso: "Architettura predisposta (testo alternativo, didascalia, provenienza, diritti), NON attiva.",
    regole: ["nessun caricamento sul sito pubblico in questa fase", "nessuna immagine generata da AI senza autorizzazione", "diritti e provenienza obbligatori quando sarà attiva"],
  },
];

/** Catalogo completo, in ordine di presentazione. */
export function catalogo(): Componente[] {
  return [...COMPONENTI_PAGINA, ...BLOCCHI_EDITOR.map((id) => ({ id, origine: "blocco" as const, ...COMPONENTI_BLOCCO[id] })), ...COMPONENTI_PREDISPOSTI];
}
