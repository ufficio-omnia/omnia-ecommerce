// Archivio del CMS (FASE 08 BIS). Solo server.
//
// Interfaccia unica, due realizzazioni con le STESSE regole:
// - ArchivioSupabase (produzione e staging): funzioni transazionali seo_cms_* (proposta seo_geo_01_operativa.sql) con la sessione
//   dell'amministratore; le regole stanno nel database (vedi archivio-supabase.ts);
// - ArchivioFile (SOLO sviluppo e collaudi): file JSON in una cartella locale fuori dal repository, rifiutata su Vercel; riproduce in
//   TypeScript le stesse regole delle funzioni SQL (il collaudo esegue lo stesso scenario su entrambe).
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { controllaStruttura } from "./sanitizza";
import { impronta, urlValido, type Attore, type ContenutoCms, type ContenutoConDati, type DatiVersione, type EsitoArchiviazione, type Evento, type Pubblicazione, type StatoCms, type TipoCms, type Versione, descriviAttore } from "./tipi";
import { MODIFICABILI, regola } from "./workflow";

export class ErroreCms extends Error {
  constructor(
    readonly codice: "conflitto" | "non_autorizzato" | "inesistente" | "regola" | "struttura" | "archivio",
    messaggio: string,
  ) {
    super(messaggio);
  }
}

export type FiltroElenco = { stato?: StatoCms; tipo?: TipoCms; testo?: string; pagina?: number; perPagina?: number };

export interface ArchivioCms {
  elenca(f?: FiltroElenco): Promise<{ righe: (ContenutoCms & { titolo: string; keyword: string })[]; totale: number }>;
  /** Tutti i contenuti non archiviati, solo i campi per i controlli di unicità (title, H1, keyword). */
  confronti(): Promise<{ id: string; url: string; title: string; h1: string; kw: string }[]>;
  leggi(id: string): Promise<ContenutoConDati | null>;
  crea(i: { url: string; tipo: TipoCms; dati: DatiVersione; priorita?: "P1" | "P2" | "P3"; dataPrevista?: string | null; collaudo?: boolean }, attore: Attore): Promise<ContenutoCms>;
  salva(id: string, revisione: number, dati: DatiVersione, attore: Attore, nuovoUrl?: string): Promise<ContenutoCms>;
  passa(id: string, revisione: number, a: StatoCms, attore: Attore, improntaEsaminata?: string): Promise<ContenutoCms>;
  pubblica(id: string, revisione: number, versione: number, improntaApprovata: string, attore: Attore): Promise<number>;
  ripubblica(id: string, revisione: number, versione: number, attore: Attore): Promise<number>;
  ripristina(id: string, revisione: number, numero: number, attore: Attore): Promise<ContenutoCms>;
  archivia(id: string, revisione: number, esito: EsitoArchiviazione, redirect: string | null, attore: Attore): Promise<number | null>;
  esitoPubblicazione(pubblicazione: number, cache: Pubblicazione["cache"] | null, verifica: Pubblicazione["verifica"] | null, dettaglio: string, attore: Attore): Promise<void>;
  versioni(id: string): Promise<Versione[]>;
  versione(id: string, numero: number): Promise<Versione | null>;
  eventi(id: string): Promise<Evento[]>;
  pubblicazioni(id: string): Promise<Pubblicazione[]>;
  pubblicazioniAperte(): Promise<(Pubblicazione & { contenutoId: string })[]>;
}

/** Cartella dell'archivio locale: solo fuori da Vercel e solo se dichiarata. */
export function cartellaCms(env: Record<string, string | undefined>): string | null {
  if (env.VERCEL || env.VERCEL_ENV) return null;
  const c = env.SEO_CMS_ARCHIVIO_LOCALE?.trim();
  return c ? path.resolve(c) : null;
}

type Stato = { contenuti: ContenutoCms[]; versioni: Record<string, Versione[]>; eventi: Record<string, Evento[]>; pubblicazioni: (Pubblicazione & { contenutoId: string })[] };

const soloPersona = (a: Attore) => {
  if (a.tipo !== "amministratore") throw new ErroreCms("non_autorizzato", "Serve un amministratore (persona), non un agente o un servizio.");
};
const PASSAGGI_AGENTE = (da: StatoCms, a: StatoCms) => (["pianificato", "da_aggiornare"].includes(da) && a === "bozza") || (da === "bozza" && a === "verifica") || (da === "pubblicato" && a === "da_aggiornare");

export class ArchivioFile implements ArchivioCms {
  private readonly file: string;
  constructor(cartella: string) {
    fs.mkdirSync(cartella, { recursive: true });
    this.file = path.join(cartella, "cms-v2.json");
  }
  private carica(): Stato {
    if (!fs.existsSync(this.file)) return { contenuti: [], versioni: {}, eventi: {}, pubblicazioni: [] };
    return JSON.parse(fs.readFileSync(this.file, "utf8")) as Stato;
  }
  private scrivi(s: Stato) {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(s, null, 1));
    fs.renameSync(tmp, this.file); // scrittura atomica: mai un file a metà
  }
  /** Una «transazione»: carica, modifica, scrive tutto o niente. */
  private tx<T>(f: (s: Stato, ora: string) => T): T {
    const s = this.carica();
    const r = f(s, new Date().toISOString());
    this.scrivi(s);
    return r;
  }
  private blocca(s: Stato, id: string, revisione: number): ContenutoCms {
    const c = s.contenuti.find((x) => x.id === id);
    if (!c) throw new ErroreCms("inesistente", "Contenuto inesistente.");
    if (c.revisione !== revisione) throw new ErroreCms("conflitto", "Il contenuto è stato modificato da un'altra operazione: ricarica la pagina.");
    return c;
  }
  private evento(s: Stato, id: string, e: Omit<Evento, "il"> & { il: string }) {
    (s.eventi[id] ??= []).push(e);
  }
  private nuovaVersione(s: Stato, c: ContenutoCms, dati: DatiVersione, attore: Attore, motivo: string, ora: string, derivataDa: number | null = null) {
    const forma = controllaStruttura(dati.contenuto);
    if (forma.length) throw new ErroreCms("struttura", `Struttura non valida: ${forma[0].percorso} – ${forma[0].messaggio}`);
    const numero = (s.versioni[c.id]?.length ?? 0) + 1;
    (s.versioni[c.id] ??= []).push({ numero, il: ora, da: descriviAttore(attore), motivo, impronta: impronta(dati), derivataDa, dati: structuredClone(dati) });
    return numero;
  }

  async elenca(f: FiltroElenco = {}) {
    const s = this.carica();
    const testo = f.testo?.toLowerCase().trim();
    const tutte = s.contenuti
      .map((c) => {
        const d = s.versioni[c.id]?.[c.versioneLavoro - 1]?.dati;
        return { ...c, titolo: d?.h1 ?? c.url, keyword: d?.keywordPrincipale ?? "" };
      })
      .filter((c) => (!f.stato || c.stato === f.stato) && (!f.tipo || c.tipo === f.tipo) && (!testo || `${c.url} ${c.titolo} ${c.keyword}`.toLowerCase().includes(testo)))
      .sort((a, b) => b.aggiornatoIl.localeCompare(a.aggiornatoIl));
    const per = Math.min(Math.max(f.perPagina ?? 50, 1), 200);
    const pagina = Math.max(f.pagina ?? 1, 1);
    return { righe: tutte.slice((pagina - 1) * per, pagina * per), totale: tutte.length };
  }

  async confronti() {
    const s = this.carica();
    return s.contenuti
      .filter((c) => c.stato !== "archiviato")
      .map((c) => {
        const d = s.versioni[c.id][c.versioneLavoro - 1].dati;
        return { id: c.id, url: c.url, title: d.title, h1: d.h1, kw: d.keywordPrincipale };
      });
  }

  async leggi(id: string) {
    const s = this.carica();
    const c = s.contenuti.find((x) => x.id === id);
    if (!c) return null;
    const v = s.versioni[id] ?? [];
    return { contenuto: c, lavoro: v[c.versioneLavoro - 1].dati, pubblicata: c.versionePubblicata ? v[c.versionePubblicata - 1].dati : null };
  }

  async crea(i: { url: string; tipo: TipoCms; dati: DatiVersione; priorita?: "P1" | "P2" | "P3"; dataPrevista?: string | null; collaudo?: boolean }, attore: Attore) {
    return this.tx((s, ora) => {
      if (!urlValido(i.tipo, i.url)) throw new ErroreCms("regola", "URL fuori dai percorsi del CMS.");
      if (s.contenuti.some((x) => x.url === i.url)) throw new ErroreCms("regola", "URL già usato da un altro contenuto del CMS.");
      const c: ContenutoCms = {
        id: randomUUID(),
        url: i.url,
        tipo: i.tipo,
        stato: "pianificato",
        versioneLavoro: 1,
        versioneApprovata: null,
        improntaApprovata: null,
        versionePubblicata: null,
        pubblicatoIl: null,
        archiviatoIl: null,
        esitoArchiviazione: null,
        redirectA: null,
        revisione: 0,
        priorita: i.priorita ?? "P2",
        dataPrevista: i.dataPrevista ?? null,
        collaudo: i.collaudo ?? false,
        creatoIl: ora,
        aggiornatoIl: ora,
        creatoDa: descriviAttore(attore),
      };
      this.nuovaVersione(s, c, i.dati, attore, "creazione", ora);
      s.contenuti.push(c);
      this.evento(s, c.id, { il: ora, da: descriviAttore(attore), azione: "creazione", versione: 1, daStato: null, aStato: "pianificato", nota: null });
      return structuredClone(c);
    });
  }

  async salva(id: string, revisione: number, dati: DatiVersione, attore: Attore, nuovoUrl?: string) {
    return this.tx((s, ora) => {
      const c = this.blocca(s, id, revisione);
      if (!MODIFICABILI.includes(c.stato)) throw new ErroreCms("regola", `Un contenuto «${c.stato}» non si modifica: riportalo in bozza.`);
      if (nuovoUrl && nuovoUrl !== c.url) {
        if (c.versionePubblicata !== null) throw new ErroreCms("regola", "L'URL di un contenuto già pubblicato non cambia.");
        if (c.tipo === "pagina_registro" || !urlValido(c.tipo, nuovoUrl) || s.contenuti.some((x) => x.url === nuovoUrl)) throw new ErroreCms("regola", "Nuovo URL non valido o già usato.");
        c.url = nuovoUrl;
      }
      c.versioneLavoro = this.nuovaVersione(s, c, dati, attore, "modifica", ora);
      c.stato = "bozza";
      c.revisione++;
      c.aggiornatoIl = ora;
      this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "modifica", versione: c.versioneLavoro, daStato: null, aStato: "bozza", nota: null });
      return structuredClone(c);
    });
  }

  async passa(id: string, revisione: number, a: StatoCms, attore: Attore, improntaEsaminata?: string) {
    return this.tx((s, ora) => {
      const c = this.blocca(s, id, revisione);
      if (!regola(c.stato, a)) throw new ErroreCms("regola", `Passaggio ${c.stato} → ${a} non ammesso.`);
      if (!PASSAGGI_AGENTE(c.stato, a)) soloPersona(attore);
      const da = c.stato;
      if (a === "approvato") {
        const v = s.versioni[id][c.versioneLavoro - 1];
        if (!improntaEsaminata || v.impronta !== improntaEsaminata) throw new ErroreCms("regola", "La versione da approvare non coincide con quella esaminata (impronta diversa).");
        c.versioneApprovata = v.numero;
        c.improntaApprovata = v.impronta;
        this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "approvazione", versione: v.numero, daStato: da, aStato: a, nota: null });
      } else {
        c.versioneApprovata = null;
        c.improntaApprovata = null;
        this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "passaggio", versione: c.versioneLavoro, daStato: da, aStato: a, nota: null });
      }
      c.stato = a;
      c.revisione++;
      c.aggiornatoIl = ora;
      return structuredClone(c);
    });
  }

  private apri(s: Stato, c: ContenutoCms, operazione: Pubblicazione["operazione"], versione: number | null, attore: Attore, ora: string) {
    const pid = s.pubblicazioni.reduce((m, p) => Math.max(m, p.id), 0) + 1;
    s.pubblicazioni.push({ id: pid, contenutoId: c.id, operazione, versione, url: c.url, il: ora, da: descriviAttore(attore), cache: "da_invalidare", verifica: "da_verificare", dettaglio: null });
    return pid;
  }

  async pubblica(id: string, revisione: number, versione: number, improntaApprovata: string, attore: Attore) {
    return this.tx((s, ora) => {
      soloPersona(attore);
      const c = this.blocca(s, id, revisione);
      if (c.stato !== "approvato") throw new ErroreCms("regola", "Si pubblica solo un contenuto approvato.");
      if (c.versioneApprovata !== versione || c.improntaApprovata !== improntaApprovata) throw new ErroreCms("regola", "La versione da pubblicare non è quella approvata.");
      c.stato = "pubblicato";
      c.versionePubblicata = versione;
      c.versioneApprovata = null;
      c.improntaApprovata = null;
      c.pubblicatoIl ??= ora;
      c.archiviatoIl = null;
      c.esitoArchiviazione = null;
      c.redirectA = null;
      c.revisione++;
      c.aggiornatoIl = ora;
      this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "pubblicazione", versione, daStato: "approvato", aStato: "pubblicato", nota: null });
      return this.apri(s, c, "pubblicazione", versione, attore, ora);
    });
  }

  async ripubblica(id: string, revisione: number, versione: number, attore: Attore) {
    return this.tx((s, ora) => {
      soloPersona(attore);
      const c = this.blocca(s, id, revisione);
      if (!s.pubblicazioni.some((p) => p.contenutoId === id && p.versione === versione && p.operazione !== "archiviazione")) throw new ErroreCms("regola", "Si ripubblica solo una versione già pubblicata in passato.");
      c.versionePubblicata = versione;
      c.archiviatoIl = null;
      c.esitoArchiviazione = null;
      c.redirectA = null;
      if (c.stato === "archiviato") c.stato = "pubblicato";
      c.revisione++;
      c.aggiornatoIl = ora;
      this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "ripubblicazione", versione, daStato: null, aStato: null, nota: "rollback del sito" });
      return this.apri(s, c, "ripubblicazione", versione, attore, ora);
    });
  }

  async ripristina(id: string, revisione: number, numero: number, attore: Attore) {
    return this.tx((s, ora) => {
      soloPersona(attore);
      const c = this.blocca(s, id, revisione);
      if (c.stato === "archiviato") throw new ErroreCms("regola", "Un contenuto archiviato si ripubblica, non si ripristina.");
      const v = s.versioni[id]?.[numero - 1];
      if (!v) throw new ErroreCms("inesistente", "Versione inesistente.");
      c.versioneLavoro = this.nuovaVersione(s, c, v.dati, attore, "ripristino", ora, numero);
      c.stato = "bozza";
      c.versioneApprovata = null;
      c.improntaApprovata = null;
      c.revisione++;
      c.aggiornatoIl = ora;
      this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "ripristino", versione: c.versioneLavoro, daStato: null, aStato: "bozza", nota: `copia della versione ${numero}` });
      return structuredClone(c);
    });
  }

  async archivia(id: string, revisione: number, esito: EsitoArchiviazione, redirect: string | null, attore: Attore) {
    return this.tx((s, ora) => {
      soloPersona(attore);
      const c = this.blocca(s, id, revisione);
      if (esito === "redirect" && (!redirect || redirect === "/")) throw new ErroreCms("regola", "Il reindirizzamento richiede una pagina pertinente (non la home).");
      if (esito === "redirect" && !/^\/[a-z0-9/-]*$/.test(redirect ?? "")) throw new ErroreCms("regola", "Destinazione del reindirizzamento non valida.");
      const da = c.stato;
      c.stato = "archiviato";
      c.archiviatoIl = ora;
      c.esitoArchiviazione = esito;
      c.redirectA = esito === "redirect" ? redirect : null;
      c.versioneApprovata = null;
      c.improntaApprovata = null;
      c.revisione++;
      c.aggiornatoIl = ora;
      this.evento(s, id, { il: ora, da: descriviAttore(attore), azione: "archiviazione", versione: c.versionePubblicata, daStato: da, aStato: "archiviato", nota: esito + (redirect ? ` → ${redirect}` : "") });
      return c.versionePubblicata !== null ? this.apri(s, c, "archiviazione", c.versionePubblicata, attore, ora) : null;
    });
  }

  async esitoPubblicazione(pid: number, cache: Pubblicazione["cache"] | null, verifica: Pubblicazione["verifica"] | null, dettaglio: string, attore: Attore) {
    this.tx((s, ora) => {
      const p = s.pubblicazioni.find((x) => x.id === pid);
      if (!p) throw new ErroreCms("inesistente", "Pubblicazione inesistente.");
      if (cache) p.cache = cache;
      if (verifica) p.verifica = verifica;
      p.dettaglio = dettaglio.slice(0, 500);
      this.evento(s, p.contenutoId, { il: ora, da: descriviAttore(attore), azione: verifica ? "verifica_url" : "cache", versione: p.versione, daStato: null, aStato: null, nota: `${cache ?? ""} ${verifica ?? ""} · ${dettaglio.slice(0, 300)}` });
    });
  }

  async versioni(id: string) {
    return structuredClone(this.carica().versioni[id] ?? []).reverse();
  }
  async versione(id: string, numero: number) {
    return structuredClone(this.carica().versioni[id]?.[numero - 1] ?? null);
  }
  async eventi(id: string) {
    return structuredClone(this.carica().eventi[id] ?? []).reverse();
  }
  async pubblicazioni(id: string) {
    return this.carica().pubblicazioni.filter((p) => p.contenutoId === id).reverse();
  }
  async pubblicazioniAperte() {
    return this.carica().pubblicazioni.filter((p) => p.cache !== "invalidata" || p.verifica !== "ok").reverse();
  }
}
