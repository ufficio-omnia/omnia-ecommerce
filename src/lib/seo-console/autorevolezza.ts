// Autorevolezza esterna (FASE 09 M2, punto 6). Modulo PURO.
// Fonti ammesse, sempre dichiarate su ogni riga: esportazione del rapporto «Link» di Search Console (non esiste un'API: si scarica
// dall'interfaccia), Bing Webmaster Tools, un fornitore autorizzato (nessuno attivo), osservazione manuale. Metriche proprietarie dei
// fornitori (DR, Trust Flow, DA…) NON sono dati Google e qui non si salvano. Nessun acquisto di link, nessuna tecnica manipolativa:
// le «opportunità» sono portali, directory, partnership e citazioni editoriali da ottenere con contenuti e relazioni reali.
import { dominioDa } from "./concorrenti/modello";

export type TipoAutorevolezza = "dominio_referente" | "backlink" | "menzione" | "citazione" | "portale" | "directory" | "partnership";
export type StatoAutorevolezza = "osservato" | "da_verificare" | "opportunita" | "contattato" | "ottenuto" | "scartato";
export const TIPI_AUTOREVOLEZZA: Record<TipoAutorevolezza, string> = {
  dominio_referente: "Dominio referente",
  backlink: "Backlink",
  menzione: "Menzione aziendale",
  citazione: "Citazione editoriale",
  portale: "Portale professionale",
  directory: "Directory pertinente",
  partnership: "Opportunità di partnership",
};
export const STATI_AUTOREVOLEZZA: Record<StatoAutorevolezza, string> = { osservato: "Osservato", da_verificare: "Da verificare", opportunita: "Opportunità", contattato: "Contattato", ottenuto: "Ottenuto", scartato: "Scartato" };

export type RigaAutorevolezza = { soggetto: string; tipo: TipoAutorevolezza; dominioSorgente: string; urlSorgente?: string | null; urlDestinazione?: string | null; fonte: string; stato?: StatoAutorevolezza; note?: string | null; rilevatoIl: string };

/** Separatore e campi di una riga CSV (virgolette doppie, separatore «,» o «;»). */
function campi(riga: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < riga.length; i++) {
    const c = riga[i];
    if (q) {
      if (c === '"' && riga[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Legge un CSV esportato dal rapporto «Link» di Search Console (tabelle «Siti che rimandano più spesso» / «Top linking sites» o «Pagine
 * esterne che rimandano»): la colonna con il sito o la pagina sorgente diventa una riga «dominio_referente» o «backlink».
 * Le intestazioni non sono documentate da Google: si riconoscono per nome (italiano/inglese) e, se non riconosciute, si rifiuta il file.
 */
export function leggiEsportazioneLink(csv: string, soggetto: string, rilevatoIl: string): { righe: RigaAutorevolezza[]; avvisi: string[] } {
  const testo = csv.replace(/^﻿/, "");
  const linee = testo.split(/\r?\n/).filter((l) => l.trim());
  if (linee.length < 2) return { righe: [], avvisi: ["file vuoto o senza righe di dati"] };
  const sep = (linee[0].match(/;/g)?.length ?? 0) > (linee[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const intest = campi(linee[0], sep).map((h) => h.toLowerCase());
  const iSito = intest.findIndex((h) => /^(sito|siti|site|sites|linking site|sito di collegamento|siti di collegamento principali|top linking sites)/.test(h));
  const iPagina = intest.findIndex((h) => /(pagina|page|url)/.test(h) && !/destinazion|target/.test(h));
  const iDest = intest.findIndex((h) => /(destinazion|target|pagina di destinazione|landing)/.test(h));
  if (iSito < 0 && iPagina < 0) return { righe: [], avvisi: [`intestazioni non riconosciute (${intest.join(", ").slice(0, 120)}): nessuna riga importata`] };
  const righe: RigaAutorevolezza[] = [];
  const avvisi: string[] = [];
  for (const l of linee.slice(1, 5001)) {
    const c = campi(l, sep);
    const grezzo = (iPagina >= 0 ? c[iPagina] : c[iSito]) ?? "";
    const dom = dominioDa(grezzo);
    if (!dom) {
      avvisi.push(`riga ignorata: «${grezzo.slice(0, 60)}» non è un sito valido`);
      continue;
    }
    const urlSorgente = /^https?:\/\//.test(grezzo) ? grezzo.slice(0, 600) : null;
    const dest = iDest >= 0 && /^https?:\/\//.test(c[iDest] ?? "") ? c[iDest].slice(0, 600) : null;
    righe.push({ soggetto, tipo: urlSorgente ? "backlink" : "dominio_referente", dominioSorgente: dom, urlSorgente, urlDestinazione: dest, fonte: "gsc_esportazione", stato: "osservato", rilevatoIl });
  }
  if (linee.length > 5001) avvisi.push("oltre 5.000 righe: importate solo le prime 5.000");
  return { righe, avvisi: avvisi.slice(0, 20) };
}

/** Riepilogo per stato e tipo (nessun punteggio: solo conteggi di osservazioni con fonte). */
export function riepilogo(righe: { tipo: TipoAutorevolezza; stato: StatoAutorevolezza; dominio_sorgente: string; soggetto: string }[], soggetto: string) {
  const mie = righe.filter((r) => r.soggetto === soggetto);
  return {
    dominiReferenti: new Set(mie.filter((r) => r.tipo === "dominio_referente" || r.tipo === "backlink").map((r) => r.dominio_sorgente)).size,
    perTipo: Object.keys(TIPI_AUTOREVOLEZZA).map((t) => ({ tipo: t as TipoAutorevolezza, n: mie.filter((r) => r.tipo === t).length })),
    opportunita: mie.filter((r) => r.stato === "opportunita").length,
  };
}

/** Fornitori valutati il 03/12/2026 (listini pubblici, da riverificare): nessuno attivo. */
export const FORNITORI_AUTOREVOLEZZA = [
  { nome: "Search Console · rapporto Link", costo: "gratuito", come: "esportazione manuale CSV dall'interfaccia (nessuna API)", nota: "fonte primaria per omnia-ai.it" },
  { nome: "Bing Webmaster Tools · backlink", costo: "gratuito", come: "interfaccia; confronto fino a 2 siti; API REST da verificare", nota: "seconda fonte gratuita" },
  { nome: "DataForSEO · Backlinks API", costo: "a consumo, ≈1 USD/mese per 10 domini (impegno minimo da verificare)", come: "API", nota: "consigliato se servono i backlink dei concorrenti" },
  { nome: "SE Ranking · Backlinks", costo: "≈45 EUR per 250.000 crediti", come: "API", nota: "alternativa a crediti" },
  { nome: "Ahrefs / Semrush / Majestic", costo: "da ≈119 a ≈480 EUR/mese", come: "API", nota: "sproporzionati per questo volume" },
] as const;
