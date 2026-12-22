// Motore multiagente SEO & GEO (FASE 09 M4): tipi. Modulo PURO.
//
// Principi:
// - ogni FATTO che entra in un testo ha una provenienza (fonte ufficiale, dato dichiarato da una persona, dato della console);
// - i modelli scrivono solo dentro la struttura (blocchi dell'editor) e solo a partire dai fatti del contesto;
// - tutto ciò che un modello produce passa da un post-processing DETERMINISTICO (marchio, firma, fonti delle gare, promesse, numeri);
// - il motore produce una proposta «in attesa di revisione»: la bozza nel CMS la crea una persona; nessun agente approva o pubblica.
import type { Rappresentazione, SchemaScritto } from "../visual/rappresentazioni";
import type { Blocco, Fonte, IntentoRicerca } from "@/lib/seo/registro-tipi";
import type { DatiVersione, TipoCms } from "../cms/tipi";
import type { Avviso } from "../cms/workflow";
import type { CollegamentoEntrata, ModificaRevisione, PaginaAttuale, PropostaRevisione } from "../revisione-registro";

export type ProvenienzaFatto = "fonte_ufficiale" | "dichiarato" | "dato_console";
export type Fatto = { id: string; testo: string; provenienza: ProvenienzaFatto; riferimento: string };

/** «miglioramento» (FASE 09 BIS): nuova versione di un contenuto GIÀ nel CMS; la versione online resta finché una persona non ripubblica. */
export type OrigineBrief = { tipo: "manuale" | "piano" | "opportunita" | "miglioramento"; riferimento: string | null; opportunita?: string | null };

/**
 * AUT-2 BIS - revisione A1 di una pagina del Master Registry: la pagina attuale (blocchi con riferimento, componenti fissi), le indicazioni
 * delle opportunità approvate (keyword, Search Console, evidenze competitive, collegamenti) e i collegamenti in entrata proposti.
 */
export type RevisioneBrief = { id: string; attuale: PaginaAttuale; indicazioni: string[]; entrata: Omit<CollegamentoEntrata, "giaPresente">[] };

/** Cosa chiede la persona che avvia il motore. Nessun documento di clienti: solo fatti dichiarati e fonti pubbliche ufficiali. */
export type Brief = {
  tipo: TipoCms;
  argomento: string;
  slug: string;
  keywordPrincipale: string;
  keywordSecondarie: string[];
  intento: IntentoRicerca;
  cluster: string;
  pubblico: string;
  fatti: Fatto[];
  fonti: Fonte[];
  origine: OrigineBrief;
  /** AUT-2 BIS: contesto editoriale (cosa coprono i concorrenti, angolo proposto), ANONIMO: non sono fatti e non si citano. */
  indicazioni?: string[];
  /** AUT-2 BIS: nomi e domini di concorrenti che non devono MAI comparire nel testo (controllo deterministico del QA). */
  vietati?: string[];
  /** AUT-2 BIS: indicazioni approvate ma DA RISCONTRARE (attualità): non sono fatti, i loro numeri e riferimenti non sono ammessi nel testo. */
  daRiscontrare?: string[];
  /** Solo nella revisione A1: la pagina resta del registro (stesso URL), il motore propone e non scrive nel codice. */
  revisione?: RevisioneBrief;
  /** 86-bis: rappresentazioni grafiche previste dal piano della pagina (lo scrittore le compila come strutture, non come prosa). */
  rappresentazioni?: Rappresentazione[];
};

export type PaginaNota = { id: string; url: string; titolo: string; kw: string };
export type Contesto = { brief: Brief; pagine: PaginaNota[]; oggi: string };

export type LivelloRilievo = "bloccante" | "da_verificare" | "info";
export type Rilievo = { agente: string; livello: LivelloRilievo; messaggio: string };

// ───── Uscite degli agenti ─────
export type SezionePiano = { titolo: string; scopo: string; fatti: string[] };
export type UscitaPianificazione = { title: string; description: string; h1: string; etichetta: string; riassunto: string; sezioni: SezionePiano[] };
export type NotaRicerca = { fatto: string; testo: string; provenienza: ProvenienzaFatto; riferimento: string };
export type UscitaRicerca = { note: NotaRicerca[]; mancanze: string[] };
/** In revisione (A1) «blocchi» sono SOLO quelli cambiati o aggiunti (verificati dagli agenti deterministici); «revisione» dice dove vanno. */
export type UscitaScrittura = { blocchi: Blocco[]; revisione?: { modifiche: ModificaRevisione[]; scarti: string[] }; schemi?: SchemaScritto[] };
export type PropostaCollegamento = { url: string; titolo: string; motivo: string };
export type UscitaCollegamenti = { proposte: PropostaCollegamento[] };
export type UscitaGeo = { risposta: { titolo: string; testo: string }; faq: { domanda: string; risposta: string }[] };
export type FraseVerificata = { testo: string; esito: "con_fatto" | "senza_dati" | "non_verificata"; fatti: string[] };
export type UscitaFonti = { frasi: FraseVerificata[]; rilievi: Rilievo[] };
export type UscitaQualita = { rilievi: Rilievo[]; parole: number };
export type UscitaQa = { bozza: DatiVersione; url: string; avvisi: Avviso[]; rilievi: Rilievo[]; modifiche: string[]; simulata: boolean; revisione?: PropostaRevisione };

export type Uscite = {
  pianificazione?: UscitaPianificazione;
  "ricerca-tecnica"?: UscitaRicerca;
  scrittura?: UscitaScrittura;
  collegamenti?: UscitaCollegamenti;
  geo?: UscitaGeo;
  fonti?: UscitaFonti;
  qualita?: UscitaQualita;
  qa?: UscitaQa;
};

/** Configurazione «motore» (seo_configurazione). Il database rifiuta da sé i job a pagamento oltre i tetti o a motore spento. */
/**
 * Le OTTO responsabilità del Growth Engine (FASE 09 TER), ognuna con il proprio modello configurabile. Non è obbligatoria una chiamata
 * separata per ciascuna: dove il codice è più affidabile la responsabilità resta deterministica e il modello non viene usato (modo).
 */
export type ResponsabilitaModello = "strategia" | "ricerca" | "pianificazione" | "scrittura" | "geo" | "visual" | "impaginazione" | "qualita";
export type ModoResponsabilita = "modello" | "modello_facoltativo" | "deterministico";
/** Responsabilità con un modello configurabile: etichetta per la console, modo e dove vive il codice. */
export const RESPONSABILITA_INFO: Record<ResponsabilitaModello, { etichetta: string; modo: ModoResponsabilita; dove: string }> = {
  strategia: { etichetta: "l'analisi strategica e competitiva", modo: "modello", dove: "strategia.ts, concorrenti/analisi-ai.ts" },
  ricerca: { etichetta: "la ricerca specialistica", modo: "modello", dove: "ricerca/agente.ts (ricerca e lettura web solo su fonti ufficiali)" },
  pianificazione: { etichetta: "la pianificazione", modo: "modello", dove: "motore/agenti.ts" },
  scrittura: { etichetta: "la redazione", modo: "modello", dove: "motore/agenti.ts" },
  geo: { etichetta: "il GEO", modo: "modello", dove: "motore/agenti.ts" },
  visual: { etichetta: "il piano visivo", modo: "modello_facoltativo", dove: "visual/piano.ts (senza modello: piano deterministico dai blocchi)" },
  impaginazione: { etichetta: "l'impaginazione", modo: "modello_facoltativo", dove: "layout/composizione.ts (senza modello: modello di tipologia)" },
  qualita: { etichetta: "il controllo qualità", modo: "deterministico", dove: "motore/agenti.ts, postprocesso.ts, ricerca/verifica.ts: controlli dal codice, più affidabili di un modello" },
};
export const RESPONSABILITA_MODELLO: [ResponsabilitaModello, string][] = (Object.keys(RESPONSABILITA_INFO) as ResponsabilitaModello[]).map((r) => [r, RESPONSABILITA_INFO[r].etichetta]);
/**
 * «modello» è il predefinito; «modelli» lo sostituisce per singola responsabilità (FASE 09 BIS: nessun obbligo di usare lo stesso modello
 * per tutti). Un modello non previsto nel listino ferma il motore (motiviBloccoMotore).
 */
export type ConfigMotore = { attivo: boolean; fornitore: "simulato" | "anthropic"; modello: string; modelli?: Partial<Record<ResponsabilitaModello, string>>; tettoPerJobUsd: number; tettoMensileUsd: number };
export const CONFIG_MOTORE_PREDEFINITA: ConfigMotore = { attivo: false, fornitore: "simulato", modello: "claude-opus-5-5", tettoPerJobUsd: 0, tettoMensileUsd: 0 };
