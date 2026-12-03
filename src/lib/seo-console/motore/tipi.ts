// Motore multiagente SEO & GEO (FASE 09 M4): tipi. Modulo PURO.
//
// Principi:
// - ogni FATTO che entra in un testo ha una provenienza (fonte ufficiale, dato dichiarato da una persona, dato della console);
// - i modelli scrivono solo dentro la struttura (blocchi dell'editor) e solo a partire dai fatti del contesto;
// - tutto ciò che un modello produce passa da un post-processing DETERMINISTICO (marchio, firma, fonti delle gare, promesse, numeri);
// - il motore produce una proposta «in attesa di revisione»: la bozza nel CMS la crea una persona; nessun agente approva o pubblica.
import type { Blocco, Fonte, IntentoRicerca } from "@/lib/seo/registro-tipi";
import type { DatiVersione, TipoCms } from "../cms/tipi";
import type { Avviso } from "../cms/workflow";

export type ProvenienzaFatto = "fonte_ufficiale" | "dichiarato" | "dato_console";
export type Fatto = { id: string; testo: string; provenienza: ProvenienzaFatto; riferimento: string };

/** «miglioramento» (FASE 09 BIS): nuova versione di un contenuto GIÀ nel CMS; la versione online resta finché una persona non ripubblica. */
export type OrigineBrief = { tipo: "manuale" | "piano" | "opportunita" | "miglioramento"; riferimento: string | null; opportunita?: string | null };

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
export type UscitaScrittura = { blocchi: Blocco[] };
export type PropostaCollegamento = { url: string; titolo: string; motivo: string };
export type UscitaCollegamenti = { proposte: PropostaCollegamento[] };
export type UscitaGeo = { risposta: { titolo: string; testo: string }; faq: { domanda: string; risposta: string }[] };
export type FraseVerificata = { testo: string; esito: "con_fatto" | "senza_dati" | "non_verificata"; fatti: string[] };
export type UscitaFonti = { frasi: FraseVerificata[]; rilievi: Rilievo[] };
export type UscitaQualita = { rilievi: Rilievo[]; parole: number };
export type UscitaQa = { bozza: DatiVersione; url: string; avvisi: Avviso[]; rilievi: Rilievo[]; modifiche: string[]; simulata: boolean };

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
/** Responsabilità che usano un modello: i tre agenti della pipeline «bozza» e l'analisi strategica del Growth Engine (FASE 09 BIS). */
export type ResponsabilitaModello = "pianificazione" | "scrittura" | "geo" | "strategia";
/** Responsabilità con un modello configurabile (etichetta per la console). */
export const RESPONSABILITA_MODELLO: [ResponsabilitaModello, string][] = [
  ["pianificazione", "la pianificazione"],
  ["scrittura", "la scrittura"],
  ["geo", "il GEO"],
  ["strategia", "l'analisi strategica"],
];
/**
 * «modello» è il predefinito; «modelli» lo sostituisce per singola responsabilità (FASE 09 BIS: nessun obbligo di usare lo stesso modello
 * per tutti). Un modello non previsto nel listino ferma il motore (motiviBloccoMotore).
 */
export type ConfigMotore = { attivo: boolean; fornitore: "simulato" | "anthropic"; modello: string; modelli?: Partial<Record<ResponsabilitaModello, string>>; tettoPerJobUsd: number; tettoMensileUsd: number };
export const CONFIG_MOTORE_PREDEFINITA: ConfigMotore = { attivo: false, fornitore: "simulato", modello: "claude-opus-5-5", tettoPerJobUsd: 0, tettoMensileUsd: 0 };
