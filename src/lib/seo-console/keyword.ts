// Keyword Intelligence Console (FASE 08). Solo server.
//
// Il Keyword Master NON è nel repository né nel bundle: vive nell'archivio permanente (cartella SEO_GEO_GROWTH_ENGINE/keyword-intelligence,
// fuori dal sito). La console lo legge dal percorso in SEO_KEYWORD_ARCHIVIO; senza variabile (es. su Vercel oggi) la sezione mostra
// «archivio non configurato», mai dati finti. Su Vercel l'archivio andrà nel database (tabelle seo_keyword_*, SQL proposto in 41).
//
// Regole del motore preservate: volumi delle varianti MAI sommati; concorrenza pubblicitaria (Google Ads) ≠ difficoltà SEO; volume
// mancante = «non disponibile», mai 0; nessun valore inventato.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { leggiEsportazione } from "@/lib/seo/keyword-intelligence/importatore";
import type { FonteKeyword, KeywordMaster, Volume } from "@/lib/seo/keyword-intelligence/tipi";
export type { KeywordMaster };
// I cluster del piano passano da qui: le pagine (anche della console) non importano mai il motore direttamente (verifica-keyword-intelligence).
export { CLUSTER } from "@/lib/seo/keyword-intelligence/piano-contenuti";

type Ambiente = Record<string, string | undefined>;

export type FileMaster = { generatoDa: string; fonti: string[]; statistiche: Record<string, unknown>; keyword: KeywordMaster[] };

/** Manifest delle esportazioni archiviate (provenienza, checksum, file originale). */
export function leggiManifest(cartella: string): FonteKeyword[] {
  const f = path.join(cartella, "fonti", "manifest.json");
  return fs.existsSync(f) ? ((JSON.parse(fs.readFileSync(f, "utf8")) as { fonti: FonteKeyword[] }).fonti ?? []) : [];
}

/** Cartella dell'archivio, o null se non configurata. Mai una cartella dentro public/ o dentro il bundle. */
export function cartellaArchivio(env: Ambiente): string | null {
  const v = env.SEO_KEYWORD_ARCHIVIO?.trim();
  if (!v) return null;
  const assoluta = path.resolve(v);
  if (/[\\/]public([\\/]|$)/.test(assoluta)) return null;
  return assoluta;
}

let memoria: { chiave: string; dati: FileMaster } | null = null;

/** Legge il Master (una volta per versione del file: chiave = dimensione + data di modifica). */
export function leggiMaster(cartella: string): FileMaster | null {
  const file = path.join(cartella, "uscite", "keyword-master.json");
  if (!fs.existsSync(file)) return null;
  const st = fs.statSync(file);
  const chiave = `${file}:${st.size}:${st.mtimeMs}`;
  if (memoria?.chiave === chiave) return memoria.dati;
  const dati = JSON.parse(fs.readFileSync(file, "utf8")) as FileMaster;
  memoria = { chiave, dati };
  return dati;
}

export const volumeTesto = (v: Volume | null) => (v === null ? "non disponibile" : v.tipo === "esatto" ? String(v.valore) : `${v.min}–${v.max}`);
const volumeOrdinabile = (v: Volume | null) => (v === null ? -1 : v.tipo === "esatto" ? v.valore : v.min);

export type FiltriKeyword = {
  q?: string;
  priorita?: string;
  cluster?: string;
  intento?: string;
  stato?: "con_pagina" | "senza_pagina";
  validazione?: string;
  ordina?: "punteggio" | "volume" | "keyword" | "variazione";
  verso?: "asc" | "desc";
  pagina?: number;
  perPagina?: number;
};

export function filtriDaParametri(p: Record<string, string | string[] | undefined>): FiltriKeyword {
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string).slice(0, 80) : undefined);
  const ordina = s("ordina");
  return {
    q: s("q"),
    priorita: s("priorita"),
    cluster: s("cluster"),
    intento: s("intento"),
    stato: s("stato") === "con_pagina" || s("stato") === "senza_pagina" ? (s("stato") as "con_pagina" | "senza_pagina") : undefined,
    validazione: s("validazione"),
    ordina: ordina === "volume" || ordina === "keyword" || ordina === "variazione" ? ordina : "punteggio",
    verso: s("verso") === "asc" ? "asc" : "desc",
    pagina: Math.max(1, Math.min(1000, Number(s("pagina")) || 1)),
    perPagina: [25, 50, 100].includes(Number(s("per"))) ? Number(s("per")) : 50,
  };
}

/** Filtra, ordina e pagina SUL SERVER: al browser arriva solo la pagina richiesta, mai l'intero Master. */
export function interroga(master: KeywordMaster[], f: FiltriKeyword) {
  const q = f.q?.toLowerCase().trim();
  let righe = master.filter(
    (k) =>
      (!q || k.keyword.toLowerCase().includes(q) || k.varianti.some((v) => v.keyword.toLowerCase().includes(q))) &&
      (!f.priorita || k.priorita === f.priorita) &&
      (!f.cluster || k.cluster === f.cluster) &&
      (!f.intento || k.intento === f.intento) &&
      (!f.validazione || k.statoValidazione === f.validazione) &&
      (!f.stato || (f.stato === "con_pagina" ? Boolean(k.paginaAssociata) : !k.paginaAssociata)),
  );
  const segno = f.verso === "asc" ? 1 : -1;
  const valore = (k: KeywordMaster): number | string =>
    f.ordina === "volume" ? volumeOrdinabile(k.volumeMedioMensile) : f.ordina === "keyword" ? k.keyword : f.ordina === "variazione" ? (k.variazioneAnnuale ?? -1e9) : (k.punteggio ?? -1);
  righe = [...righe].sort((a, b) => {
    const x = valore(a);
    const y = valore(b);
    return (typeof x === "string" ? x.localeCompare(y as string, "it") : (x as number) - (y as number)) * segno || a.keyword.localeCompare(b.keyword, "it");
  });
  const perPagina = f.perPagina ?? 50;
  const pagine = Math.max(1, Math.ceil(righe.length / perPagina));
  const pagina = Math.min(f.pagina ?? 1, pagine);
  return { totale: righe.length, pagine, pagina, righe: righe.slice((pagina - 1) * perPagina, pagina * perPagina), tutte: righe };
}

/** Cella CSV sicura: neutralizza le formule (=, +, -, @, tab, a capo iniziale) che un foglio di calcolo eseguirebbe. */
export function cellaSicura(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function esportaCsv(righe: KeywordMaster[]): string {
  const intest = ["keyword", "priorita", "punteggio", "cluster", "intento", "volume_medio_mensile", "variazione_annua_%", "concorrenza_ads (NON difficoltà SEO)", "offerta_max_parte_sup_EUR (NON CPC effettivo)", "pagina_associata", "opportunita_editoriale", "stato_validazione", "fonti", "periodo", "simili_intento_diverso"];
  const righeCsv = righe.map((k) =>
    [k.keyword, k.priorita, k.punteggio, k.cluster, k.intento, volumeTesto(k.volumeMedioMensile), k.variazioneAnnuale, k.concorrenzaAds, k.offertaMaxPaginaSuperiore, k.paginaAssociata, k.opportunitaEditoriale, k.statoValidazione, k.fonti.join(" "), k.periodo ? `${k.periodo.da}/${k.periodo.a}` : "", k.similiIntentoDiverso.length].map(cellaSicura).join(";"),
  );
  return "﻿" + [intest.map(cellaSicura).join(";"), ...righeCsv].join("\r\n");
}

// ───── Importazione amministrativa di nuove esportazioni di Keyword Planner ─────

// sotto il limite predefinito del corpo delle azioni del server (1 MB): nessuna modifica alla configurazione globale di Next
export const LIMITE_BYTE = 900 * 1024;
export const LIMITE_RIGHE = 20_000;
const ESTENSIONI = /\.(csv|tsv|txt)$/i;

export type Anteprima = {
  ok: boolean;
  errori: string[];
  avvisi: string[];
  sha256: string;
  giaImportato: string | null;
  codifica?: string;
  separatore?: string;
  periodo?: { da: string; a: string } | null;
  righe?: number;
  campione?: { keyword: string; volume: string; concorrenza: string }[];
  formuleNeutralizzate?: number;
};

/**
 * Anteprima di un file caricato dall'amministratore: valida estensione, dimensione, struttura, codifica e separatore; riconosce un file
 * già importato (stesso SHA-256); segnala le celle che inizierebbero una formula. NON scrive nulla.
 */
export function anteprimaImportazione(nomeFile: string, buf: Buffer, fontiEsistenti: Pick<FonteKeyword, "id" | "checksumSha256">[]): Anteprima {
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const giaImportato = fontiEsistenti.find((f) => f.checksumSha256 === sha256)?.id ?? null;
  const errori: string[] = [];
  const avvisi: string[] = [];
  if (!ESTENSIONI.test(nomeFile)) errori.push("Formato non ammesso: solo esportazioni di Keyword Planner in .csv, .tsv o .txt.");
  if (buf.length === 0) errori.push("File vuoto.");
  if (buf.length > LIMITE_BYTE) errori.push(`File troppo grande (${Math.round(buf.length / 1024)} KB, massimo ${LIMITE_BYTE / 1024} KB).`);
  if (buf.subarray(0, 4).toString("latin1") === "PK\u0003\u0004") errori.push("Il file è un archivio o un foglio Excel, non un CSV.");
  if (giaImportato) avvisi.push(`File già importato come ${giaImportato}: non verrà duplicato.`);
  if (errori.length) return { ok: false, errori, avvisi, sha256, giaImportato };
  try {
    const e = leggiEsportazione(buf, "anteprima");
    if (e.righe.length > LIMITE_RIGHE) errori.push(`Troppe righe (${e.righe.length}, massimo ${LIMITE_RIGHE}).`);
    if (e.righe.length === 0) errori.push("Nessuna keyword trovata.");
    const formule = e.righe.filter((r) => /^[=+\-@]/.test(r.keywordOriginale)).length;
    if (formule) avvisi.push(`${formule} keyword iniziano con un carattere di formula: verranno conservate come testo e neutralizzate nelle esportazioni.`);
    avvisi.push(...e.anomalie.slice(0, 10));
    return {
      ok: errori.length === 0,
      errori,
      avvisi,
      sha256,
      giaImportato,
      codifica: e.codifica,
      separatore: e.separatore === "\t" ? "tabulazione" : e.separatore,
      periodo: e.periodo,
      righe: e.righe.length,
      campione: e.righe.slice(0, 8).map((r) => ({ keyword: r.keywordOriginale.slice(0, 120), volume: volumeTesto(r.volume), concorrenza: r.concorrenzaAds })),
      formuleNeutralizzate: formule,
    };
  } catch (err) {
    return { ok: false, errori: [`Struttura non riconosciuta: ${(err as Error).message}`], avvisi, sha256, giaImportato };
  }
}

export type InAttesa = { sha256: string; nomeFile: string; caricatoIl: string; caricatoDa: string; righe: number; gruppoRicerca: string; stato: "in_attesa" | "approvato" | "scartato"; decisoIl?: string; decisoDa?: string };

const fileCoda = (cartella: string) => path.join(cartella, "fonti", "in-attesa", "coda.json");

export function leggiCoda(cartella: string): InAttesa[] {
  const f = fileCoda(cartella);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as InAttesa[]) : [];
}

/** Mette il file in attesa di approvazione (copia identica, nome = SHA-256). NON tocca il Master né il manifest. */
export function mettiInAttesa(cartella: string, nomeFile: string, buf: Buffer, a: { da: string; gruppoRicerca: string; righe: number; adesso: Date }): InAttesa {
  const dir = path.join(cartella, "fonti", "in-attesa");
  fs.mkdirSync(dir, { recursive: true });
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const coda = leggiCoda(cartella);
  const gia = coda.find((x) => x.sha256 === sha256 && x.stato !== "scartato");
  if (gia) return gia;
  fs.writeFileSync(path.join(dir, `${sha256}.csv`), buf);
  const voce: InAttesa = { sha256, nomeFile: path.basename(nomeFile).slice(0, 200), caricatoIl: a.adesso.toISOString(), caricatoDa: a.da, righe: a.righe, gruppoRicerca: a.gruppoRicerca.slice(0, 120), stato: "in_attesa" };
  fs.writeFileSync(fileCoda(cartella), JSON.stringify([...coda, voce], null, 2));
  return voce;
}

/**
 * Decisione dell'amministratore. «Approvato» registra il file nel manifest delle fonti (copia in originali/, stesso SHA-256), come il
 * comando `keyword:importa`; il Master NON si rigenera da solo: la rielaborazione resta un passaggio esplicito (`keyword:elabora` con la
 * lista strategica), così i raggruppamenti già approvati non cambiano senza una decisione.
 */
export function decidi(cartella: string, sha256: string, decisione: "approvato" | "scartato", a: { da: string; adesso: Date; provenienza: string; acquisitaIl: string }): InAttesa | null {
  const coda = leggiCoda(cartella);
  const v = coda.find((x) => x.sha256 === sha256 && x.stato === "in_attesa");
  if (!v) return null;
  v.stato = decisione;
  v.decisoIl = a.adesso.toISOString();
  v.decisoDa = a.da;
  if (decisione === "approvato") {
    const manifestFile = path.join(cartella, "fonti", "manifest.json");
    const manifest = fs.existsSync(manifestFile) ? (JSON.parse(fs.readFileSync(manifestFile, "utf8")) as { versione: 1; fonti: FonteKeyword[] }) : { versione: 1 as const, fonti: [] };
    if (!manifest.fonti.some((f) => f.checksumSha256 === sha256)) {
      const buf = fs.readFileSync(path.join(cartella, "fonti", "in-attesa", `${sha256}.csv`));
      const e = leggiEsportazione(buf, "nuova");
      const prefisso = `kp-${a.acquisitaIl}`;
      const n = manifest.fonti.filter((f) => f.id.startsWith(prefisso)).length + 1;
      const id = `${prefisso}-${String(n).padStart(2, "0")}`;
      const dirOriginali = path.join(cartella, "fonti", "originali");
      fs.mkdirSync(dirOriginali, { recursive: true });
      const nomeArchivio = `${id}__${v.nomeFile.replace(/[^\w.-]+/g, "_")}`;
      fs.writeFileSync(path.join(dirOriginali, nomeArchivio), buf);
      manifest.fonti.push({
        id,
        nomeFile: v.nomeFile,
        fileArchivio: `fonti/originali/${nomeArchivio}`,
        provenienza: a.provenienza,
        gruppoRicerca: v.gruppoRicerca,
        associazioneGruppo: "indicato dall'amministratore nella console",
        acquisitaIl: a.acquisitaIl,
        periodo: e.periodo,
        periodoTesto: e.periodoTesto,
        localita: "Italia (da confermare)",
        lingua: "italiano (da confermare)",
        rete: "Google (da confermare)",
        righeDati: e.righe.length,
        checksumSha256: sha256,
        codifica: e.codifica,
        separatore: e.separatore,
        anomalie: e.anomalie,
      });
      fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
    }
  }
  fs.writeFileSync(fileCoda(cartella), JSON.stringify(coda, null, 2));
  return v;
}
