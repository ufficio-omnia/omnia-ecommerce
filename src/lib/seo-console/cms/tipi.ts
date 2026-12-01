// CMS interno dei contenuti SEO (FASE 08): tipi. Modulo puro.
//
// Architettura scelta (documento 40): IBRIDA.
// - Le pagine già pubblicate restano nel repository (Master Registry + contenuti/): versionate con git, servite statiche, zero Disk IO.
// - I nuovi contenuti nascono nel CMS (bozze, verifiche, approvazioni, versioni) e, a regime, vengono serviti dal database con cache e
//   rivalidazione mirata alla pubblicazione. Una regola impedisce la doppia fonte: un URL appartiene AL REGISTRO oppure AL CMS, mai a entrambi.
// - In questa fase l'archivio è LOCALE (file JSON fuori dal repository, dati di collaudo dichiarati): nessuna scrittura su database reali.
import type { ContenutoPagina, Fonte, IntentoRicerca, NavigazioneGlobale, TipoPagina } from "@/lib/seo/registro-tipi";

export const STATI_CMS = ["pianificato", "bozza", "verifica", "in_approvazione", "approvato", "pubblicato", "da_aggiornare", "archiviato"] as const;
export type StatoCms = (typeof STATI_CMS)[number];

export const ETICHETTE_STATO: Record<StatoCms, string> = {
  pianificato: "Pianificato",
  bozza: "Bozza",
  verifica: "Verifica",
  in_approvazione: "In approvazione",
  approvato: "Approvato",
  pubblicato: "Pubblicato",
  da_aggiornare: "Da aggiornare",
  archiviato: "Archiviato",
};

/**
 * Chi compie un'azione. Un agente AI è sempre un attore distinto e non può approvare né pubblicare (regole in workflow.ts). Nei registri
 * interni l'amministratore è identificato dal suo id e dalla sua email; in pagina la responsabilità resta «A cura di OMNIA AI».
 */
export type Attore = { tipo: "amministratore"; id: string; email: string } | { tipo: "agente"; agente: string };

export type ContenutoCms = {
  id: string;
  url: string;
  tipo: TipoPagina;
  cluster: string;
  keywordPrincipale: string;
  keywordSecondarie: string[];
  intento: IntentoRicerca;
  title: string;
  description: string;
  h1: string;
  canonical: string;
  genitore?: string;
  priorita: "P1" | "P2" | "P3";
  navigazione?: NavigazioneGlobale;
  collegamenti: string[];
  fonti: Fonte[];
  contenuto: ContenutoPagina;
  stato: StatoCms;
  /** Data prevista di pubblicazione (piano editoriale), AAAA-MM-GG. */
  dataPrevista?: string;
  versione: number;
  creatoIl: string;
  aggiornatoIl: string;
  pubblicatoIl?: string;
  /** Dati di collaudo locali: sempre dichiarati, mai mostrati come contenuti reali. */
  collaudo?: boolean;
};

export type Versione = { numero: number; il: string; da: string; stato: StatoCms; motivo: string; dati: Omit<ContenutoCms, "versione"> };
export type Evento = { il: string; da: string; azione: string; daStato?: StatoCms; aStato?: StatoCms; nota?: string };

export const descriviAttore = (a: Attore) => (a.tipo === "amministratore" ? `amministratore ${a.email}` : `agente ${a.agente}`);
