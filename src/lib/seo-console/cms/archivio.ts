// Archivio del CMS (FASE 08). Solo server.
//
// Interfaccia unica, due realizzazioni:
// - ArchivioFile (QUESTA FASE): file JSON in una cartella LOCALE fuori dal repository (SEO_CMS_ARCHIVIO_LOCALE), per il collaudo delle
//   scritture con dati dichiarati di collaudo. Su Vercel il file system non è scrivibile: senza variabile la sezione dice «non configurato».
// - Supabase (A REGIME): tabelle seo_contenuti, seo_contenuti_versioni, seo_contenuti_eventi (SQL proposto in 41, NON applicato).
//   Stessa interfaccia: le pagine della console non cambiano.
//
// Versionamento: ogni salvataggio e ogni passaggio di stato crea una versione completa; il ripristino crea una NUOVA versione uguale a
// quella scelta (la cronologia non si riscrive mai) e riporta il contenuto in BOZZA, così ripassa da verifica e approvazione.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { descriviAttore, type Attore, type ContenutoCms, type Evento, type StatoCms, type Versione } from "./tipi";
import { puoPassare, type EsitoPassaggio } from "./workflow";
import { controllaStruttura } from "./sanitizza";

export interface ArchivioCms {
  elenca(): ContenutoCms[];
  leggi(id: string): ContenutoCms | null;
  crea(dati: Omit<ContenutoCms, "id" | "versione" | "creatoIl" | "aggiornatoIl" | "stato">, attore: Attore, adesso: Date): ContenutoCms;
  salva(id: string, modifiche: Partial<Omit<ContenutoCms, "id" | "versione" | "creatoIl" | "stato">>, attore: Attore, adesso: Date): EsitoPassaggio & { contenuto?: ContenutoCms };
  passa(id: string, a: StatoCms, attore: Attore, conferma: string | undefined, adesso: Date): EsitoPassaggio & { contenuto?: ContenutoCms };
  versioni(id: string): Versione[];
  eventi(id: string): Evento[];
  ripristina(id: string, numero: number, attore: Attore, adesso: Date): EsitoPassaggio & { contenuto?: ContenutoCms };
}

type Stato = { contenuti: ContenutoCms[]; versioni: Record<string, Versione[]>; eventi: Record<string, Evento[]> };

export function cartellaCms(env: Record<string, string | undefined>): string | null {
  const v = env.SEO_CMS_ARCHIVIO_LOCALE?.trim();
  if (!v || env.VERCEL || env.VERCEL_ENV) return null;
  return path.resolve(v);
}

/** Stati in cui il contenuto si può modificare. Approvato e pubblicato si toccano solo riportandoli in bozza (nuova versione). */
/** Stati in cui il contenuto si modifica; negli altri l'editor è in sola lettura e si riporta in bozza dal workflow. */
export const MODIFICABILI: StatoCms[] = ["pianificato", "bozza", "da_aggiornare"];

export class ArchivioFile implements ArchivioCms {
  private file: string;
  constructor(cartella: string) {
    fs.mkdirSync(cartella, { recursive: true });
    this.file = path.join(cartella, "cms.json");
  }
  private carica(): Stato {
    return fs.existsSync(this.file) ? (JSON.parse(fs.readFileSync(this.file, "utf8")) as Stato) : { contenuti: [], versioni: {}, eventi: {} };
  }
  private scrivi(s: Stato) {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
    fs.renameSync(tmp, this.file); // scrittura atomica: mai un file a metà
  }
  private versiona(s: Stato, c: ContenutoCms, attore: Attore, motivo: string, adesso: Date) {
    const { versione: _v, ...dati } = c;
    void _v;
    (s.versioni[c.id] ??= []).push({ numero: c.versione, il: adesso.toISOString(), da: descriviAttore(attore), stato: c.stato, motivo, dati });
  }
  private evento(s: Stato, id: string, e: Evento) {
    (s.eventi[id] ??= []).push(e);
  }

  elenca() {
    return this.carica().contenuti;
  }
  leggi(id: string) {
    return this.carica().contenuti.find((c) => c.id === id) ?? null;
  }
  versioni(id: string) {
    return this.carica().versioni[id] ?? [];
  }
  eventi(id: string) {
    return this.carica().eventi[id] ?? [];
  }

  crea(dati: Omit<ContenutoCms, "id" | "versione" | "creatoIl" | "aggiornatoIl" | "stato">, attore: Attore, adesso: Date) {
    const forma = controllaStruttura(dati.contenuto);
    if (forma.length) throw new Error(`Contenuto con struttura non valida: ${forma[0].percorso} – ${forma[0].messaggio}`);
    const s = this.carica();
    const c: ContenutoCms = { ...dati, id: `cms-${randomUUID().slice(0, 8)}`, stato: "pianificato", versione: 1, creatoIl: adesso.toISOString(), aggiornatoIl: adesso.toISOString() };
    s.contenuti.push(c);
    this.versiona(s, c, attore, "creazione", adesso);
    this.evento(s, c.id, { il: adesso.toISOString(), da: descriviAttore(attore), azione: "creazione", aStato: "pianificato" });
    this.scrivi(s);
    return c;
  }

  salva(id: string, modifiche: Partial<Omit<ContenutoCms, "id" | "versione" | "creatoIl" | "stato">>, attore: Attore, adesso: Date) {
    const s = this.carica();
    const c = s.contenuti.find((x) => x.id === id);
    if (!c) return { ok: false as const, motivo: "Contenuto inesistente." };
    if (!MODIFICABILI.includes(c.stato)) return { ok: false as const, motivo: `Un contenuto «${c.stato}» non si modifica: riportalo in bozza.` };
    // difesa nell'archivio stesso (vale per qualunque chiamante, compresi i futuri agenti): mai una bozza che non si può disegnare
    const forma = modifiche.contenuto === undefined ? [] : controllaStruttura(modifiche.contenuto);
    if (forma.length) return { ok: false as const, motivo: `Struttura non valida: ${forma[0].percorso} – ${forma[0].messaggio}` };
    Object.assign(c, modifiche, { versione: c.versione + 1, aggiornatoIl: adesso.toISOString(), stato: c.stato === "pianificato" ? "bozza" : c.stato });
    this.versiona(s, c, attore, "modifica", adesso);
    this.evento(s, id, { il: adesso.toISOString(), da: descriviAttore(attore), azione: "modifica", aStato: c.stato });
    this.scrivi(s);
    return { ok: true as const, contenuto: c };
  }

  passa(id: string, a: StatoCms, attore: Attore, conferma: string | undefined, adesso: Date) {
    const s = this.carica();
    const c = s.contenuti.find((x) => x.id === id);
    if (!c) return { ok: false as const, motivo: "Contenuto inesistente." };
    const esito = puoPassare(c, a, attore, conferma, s.contenuti);
    if (!esito.ok) return esito;
    const da = c.stato;
    c.stato = a;
    c.versione++;
    c.aggiornatoIl = adesso.toISOString();
    // In questa fase «pubblicato» vale SOLO nell'archivio locale: nessuna pagina del sito, nessuna sitemap, nessuna cache reale cambia.
    if (a === "pubblicato") c.pubblicatoIl = adesso.toISOString().slice(0, 10);
    this.versiona(s, c, attore, `${da} → ${a}`, adesso);
    this.evento(s, id, { il: adesso.toISOString(), da: descriviAttore(attore), azione: "passaggio di stato", daStato: da, aStato: a });
    this.scrivi(s);
    return { ok: true as const, contenuto: c };
  }

  ripristina(id: string, numero: number, attore: Attore, adesso: Date) {
    if (attore.tipo !== "amministratore") return { ok: false as const, motivo: "Solo un amministratore può ripristinare una versione." };
    const s = this.carica();
    const c = s.contenuti.find((x) => x.id === id);
    const v = (s.versioni[id] ?? []).find((x) => x.numero === numero);
    if (!c || !v) return { ok: false as const, motivo: "Versione inesistente." };
    const da = c.stato;
    Object.assign(c, v.dati, { id, stato: "bozza" as StatoCms, versione: c.versione + 1, aggiornatoIl: adesso.toISOString(), pubblicatoIl: c.pubblicatoIl });
    this.versiona(s, c, attore, `ripristino della versione ${numero}`, adesso);
    this.evento(s, id, { il: adesso.toISOString(), da: descriviAttore(attore), azione: `ripristino della versione ${numero}`, daStato: da, aStato: "bozza" });
    this.scrivi(s);
    return { ok: true as const, contenuto: c };
  }
}
