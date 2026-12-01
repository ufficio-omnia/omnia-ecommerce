// Archivio della Keyword Intelligence (FASE 08 BIS). Solo server.
//
// Interfaccia unica, due realizzazioni:
// - ArchivioKeywordSupabase (staging, produzione): tabelle seo_keyword_* (proposta seo_geo_01_operativa.sql); esportazioni originali
//   conservate NEL DATABASE (privato, RLS, ≤ 1 MB ciascuna): nessun bucket da creare, nessun file pubblico;
// - ArchivioKeywordFile (SOLO sviluppo e collaudo): la cartella dell'archivio (manifest, originali, coda) più le versioni del Master
//   generate dalla console in versioni-console.json. Mai su Vercel.
// Il Master è VERSIONATO: ogni rigenerazione crea una versione candidata con il confronto; l'attivazione è esplicita e reversibile.
import fs from "node:fs";
import path from "node:path";
import { leggiEsportazione, sha256 } from "@/lib/seo/keyword-intelligence/importatore";
import type { FonteKeyword, KeywordMaster } from "@/lib/seo/keyword-intelligence/tipi";
import { interroga, leggiCoda, leggiManifest, leggiMaster, type FiltriKeyword } from "../keyword";
import { conteggiDa, type Confronto, type Conteggi, type Rigenerazione } from "./rigenerazione";
import { IMPRONTA_STRATEGICHE } from "@/lib/seo/keyword-intelligence/strategiche";
import type { Statistiche } from "@/lib/seo/keyword-intelligence/motore";

export type StatoFonte = "in_attesa" | "approvata" | "scartata";
export type FonteArchivio = FonteKeyword & { stato: StatoFonte; caricataDa: string; caricataIl: string; decisoDa: string | null; decisoIl: string | null };
export type StatoVersione = "candidata" | "attiva" | "superata" | "scartata";
export type VersioneMaster = {
  id: string;
  generataIl: string;
  generataDa: string;
  fonti: string[];
  improntaStrategiche: string;
  versioneMotore: string;
  conteggi: Conteggi;
  confronto: Confronto | null;
  stato: StatoVersione;
  attivataIl: string | null;
  attivataDa: string | null;
};
export type PaginaVoci = { totale: number; pagine: number; pagina: number; righe: KeywordMaster[] };

export class ErroreKeyword extends Error {}

export interface ArchivioKeyword {
  readonly origine: "file locale" | "Supabase";
  fonti(): Promise<FonteArchivio[]>;
  contenuto(id: string): Promise<Buffer | null>;
  carica(f: FonteKeyword, contenuto: Buffer, da: string): Promise<void>;
  decidi(id: string, decisione: "approvata" | "scartata", da: string): Promise<void>;
  versioni(): Promise<VersioneMaster[]>;
  attiva(): Promise<VersioneMaster | null>;
  /** Tutte le voci di una versione (≈ 1.000): SOLO per il confronto durante una rigenerazione, mai all'apertura delle pagine. */
  master(versione: string): Promise<KeywordMaster[]>;
  creaVersione(r: Rigenerazione, confronto: Confronto, fonti: string[], da: string): Promise<string>;
  attivaVersione(id: string, da: string): Promise<void>;
  scartaVersione(id: string, da: string): Promise<void>;
  /** Filtri, ordinamento e paginazione SUL SERVER (nel database, per Supabase). */
  interroga(versione: string, f: FiltriKeyword): Promise<PaginaVoci>;
}

/** Scheda di una nuova esportazione con il prossimo identificativo del giorno (kp-AAAA-MM-GG-NN). */
export function nuovaFonte(nomeFile: string, buf: Buffer, gruppo: string, acquisitaIl: string, idEsistenti: string[]): FonteKeyword {
  const e = leggiEsportazione(buf, "nuova");
  const prefisso = `kp-${acquisitaIl}`;
  const n = idEsistenti.filter((x) => x.startsWith(prefisso)).length + 1;
  return {
    id: `${prefisso}-${String(n).padStart(2, "0")}`,
    nomeFile: path.basename(nomeFile).slice(0, 200),
    fileArchivio: "",
    provenienza: "Google Ads – Keyword Planner (caricato dalla console)",
    gruppoRicerca: gruppo.slice(0, 120) || "Gruppo non indicato",
    associazioneGruppo: "indicato dall'amministratore nella console",
    acquisitaIl,
    periodo: e.periodo,
    periodoTesto: e.periodoTesto,
    localita: "Italia (da confermare)",
    lingua: "italiano (da confermare)",
    rete: "Google (da confermare)",
    righeDati: e.righe.length,
    checksumSha256: sha256(buf),
    codifica: e.codifica,
    separatore: e.separatore,
    anomalie: e.anomalie,
  };
}

// ───── Archivio su file (sviluppo e collaudo) ─────

type FileVersioni = { versioni: (VersioneMaster & { master: KeywordMaster[] })[] };

export class ArchivioKeywordFile implements ArchivioKeyword {
  readonly origine = "file locale" as const;
  constructor(private readonly cartella: string) {}
  private get fileVersioni() {
    return path.join(this.cartella, "versioni-console.json");
  }
  private leggiVersioni(): FileVersioni {
    if (fs.existsSync(this.fileVersioni)) return JSON.parse(fs.readFileSync(this.fileVersioni, "utf8")) as FileVersioni;
    // prima versione: il Master generato dal comando keyword:elabora (se presente), attiva
    const m = leggiMaster(this.cartella);
    if (!m) return { versioni: [] };
    const ora = new Date(fs.statSync(path.join(this.cartella, "uscite", "keyword-master.json")).mtimeMs).toISOString();
    return { versioni: [{ id: "1", generataIl: ora, generataDa: "comando keyword:elabora", fonti: m.fonti, improntaStrategiche: IMPRONTA_STRATEGICHE, versioneMotore: m.generatoDa, conteggi: conteggiDa(m.keyword, m.statistiche as unknown as Statistiche, m.fonti.length), confronto: null, stato: "attiva", attivataIl: ora, attivataDa: "comando keyword:elabora", master: m.keyword }] };
  }
  private scriviVersioni(v: FileVersioni) {
    const tmp = `${this.fileVersioni}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(v));
    fs.renameSync(tmp, this.fileVersioni);
  }

  async fonti(): Promise<FonteArchivio[]> {
    const approvate = leggiManifest(this.cartella).map((f): FonteArchivio => ({ ...f, stato: "approvata", caricataDa: "archivio", caricataIl: f.acquisitaIl, decisoDa: null, decisoIl: null }));
    const coda = leggiCoda(this.cartella)
      .filter((c) => c.stato !== "approvato")
      .map((c): FonteArchivio => ({ ...(c as unknown as FonteKeyword), id: c.sha256.slice(0, 12), checksumSha256: c.sha256, nomeFile: c.nomeFile, gruppoRicerca: c.gruppoRicerca, righeDati: c.righe, stato: c.stato === "scartato" ? "scartata" : "in_attesa", caricataDa: c.caricatoDa, caricataIl: c.caricatoIl, decisoDa: c.decisoDa ?? null, decisoIl: c.decisoIl ?? null }));
    return [...approvate, ...coda];
  }
  async contenuto(id: string) {
    const f = leggiManifest(this.cartella).find((x) => x.id === id);
    if (f) return fs.readFileSync(path.join(this.cartella, f.fileArchivio));
    const c = leggiCoda(this.cartella).find((x) => x.sha256.startsWith(id));
    return c ? fs.readFileSync(path.join(this.cartella, "fonti", "in-attesa", `${c.sha256}.csv`)) : null;
  }
  async carica(f: FonteKeyword, contenuto: Buffer, da: string) {
    const { mettiInAttesa } = await import("../keyword");
    if ((await this.fonti()).some((x) => x.checksumSha256 === f.checksumSha256 && x.stato !== "scartata")) throw new ErroreKeyword("File già importato: nessuna duplicazione.");
    mettiInAttesa(this.cartella, f.nomeFile, contenuto, { da, gruppoRicerca: f.gruppoRicerca, righe: f.righeDati, adesso: new Date() });
  }
  async decidi(id: string, decisione: "approvata" | "scartata", da: string) {
    const { decidi } = await import("../keyword");
    const c = leggiCoda(this.cartella).find((x) => x.sha256.startsWith(id) && x.stato === "in_attesa");
    if (!c) throw new ErroreKeyword("Fonte inesistente o già decisa.");
    decidi(this.cartella, c.sha256, decisione === "approvata" ? "approvato" : "scartato", { da, adesso: new Date(), provenienza: "Google Ads – Keyword Planner (caricato dalla console)", acquisitaIl: new Date().toISOString().slice(0, 10) });
  }
  async versioni() {
    return this.leggiVersioni()
      .versioni.map((v) => {
        const { master, ...testata } = v;
        void master; // le voci restano nel file: qui solo la testata della versione
        return testata;
      })
      .reverse();
  }
  async attiva() {
    return (await this.versioni()).find((v) => v.stato === "attiva") ?? null;
  }
  async master(versione: string) {
    return this.leggiVersioni().versioni.find((v) => v.id === versione)?.master ?? [];
  }
  async creaVersione(r: Rigenerazione, confronto: Confronto, fonti: string[], da: string) {
    if (!/^[0-9a-f]{64}$/.test(r.improntaStrategiche)) throw new ErroreKeyword("Rigenerazione senza lista strategica rifiutata.");
    const v = this.leggiVersioni();
    const id = String(v.versioni.reduce((m, x) => Math.max(m, Number(x.id)), 0) + 1);
    v.versioni.push({ id, generataIl: new Date().toISOString(), generataDa: da, fonti, improntaStrategiche: r.improntaStrategiche, versioneMotore: r.versioneMotore, conteggi: r.conteggi, confronto, stato: "candidata", attivataIl: null, attivataDa: null, master: r.master });
    this.scriviVersioni(v);
    return id;
  }
  async attivaVersione(id: string, da: string) {
    const v = this.leggiVersioni();
    const x = v.versioni.find((y) => y.id === id);
    if (!x || !["candidata", "superata"].includes(x.stato)) throw new ErroreKeyword("Si attiva solo una versione candidata o superata (rollback).");
    for (const y of v.versioni) if (y.stato === "attiva") y.stato = "superata";
    x.stato = "attiva";
    x.attivataIl = new Date().toISOString();
    x.attivataDa = da;
    this.scriviVersioni(v);
  }
  async scartaVersione(id: string) {
    const v = this.leggiVersioni();
    const x = v.versioni.find((y) => y.id === id && y.stato === "candidata");
    if (!x) throw new ErroreKeyword("Si scarta solo una versione candidata.");
    x.stato = "scartata";
    x.master = [];
    this.scriviVersioni(v);
  }
  async interroga(versione: string, f: FiltriKeyword) {
    const r = interroga(await this.master(versione), f);
    return { totale: r.totale, pagine: r.pagine, pagina: r.pagina, righe: r.righe };
  }
}

/** Cartella dell'archivio file: solo fuori da Vercel. */
export function cartellaKeyword(env: Record<string, string | undefined>): string | null {
  if (env.VERCEL || env.VERCEL_ENV) return null;
  const v = env.SEO_KEYWORD_ARCHIVIO?.trim();
  if (!v) return null;
  const a = path.resolve(v);
  return /[\\/]public([\\/]|$)/.test(a) ? null : a;
}
