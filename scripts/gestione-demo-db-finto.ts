// Strumento dei test (NON fa parte dell'applicazione): un client Supabase FINTO che conosce lo schema VERO della Gestione Demo, letto
// dal file della migrazione 0155, e risponde come PostgREST. Serve a far passare il codice vero (archivioSupabase in
// src/lib/demo-promemoria/archivio.ts) per le stesse regole del database di produzione, senza rete e senza database:
// - colonne inesistenti nel corpo (PGRST204) o nei filtri, negli ordinamenti e nelle selezioni (42703);
// - campi obbligatori (23502): con un ELENCO di righe le chiavi mancanti in una riga ma presenti in un'altra diventano NULL, come fa
//   supabase-js (parametro «columns», defaultToNull); con una riga sola le chiavi assenti prendono il valore predefinito;
// - valori ammessi «check (colonna in (...))» e i controlli di riga della 0155 (23514), unicità (23505), chiavi esterne (23503);
// - i trigger: registri solo-aggiunte, appuntamenti non cancellabili, regole delle comunicazioni (P0001);
// - le date restituite come le restituisce il database: «2027-01-14T09:00:00+00:00», non «…000Z».
// Nato il 17/12/2026 dopo il primo giro in produzione: calendar_id spariva dalla riga dell'appuntamento e nessun test lo vedeva,
// perché i test usavano solo l'archivio in memoria (gestione-demo-finto.ts) e mai la traduzione verso le colonne.
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

type Riga = Record<string, unknown>;
type Errore = { code: string; message: string };
type Colonna = { nome: string; tipo: string; obbligatoria: boolean; predefinito: string | null; valori: string[] | null; unica: boolean; riferimento: string | null };
type Tabella = { nome: string; colonne: Map<string, Colonna>; unici: string[][] };

export function schema0155(): Map<string, Tabella> {
  const sql = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "0155_demo_promemoria.sql"), "utf-8").replace(/\r\n/g, "\n");
  const tabelle = new Map<string, Tabella>();
  for (const m of sql.matchAll(/create table if not exists public\.(\w+) \(\n([\s\S]*?)\n\);/g)) {
    const t: Tabella = { nome: m[1], colonne: new Map(), unici: [] };
    for (const grezza of m[2].split("\n")) {
      const riga = grezza.replace(/\s+--.*$/, "").trim().replace(/,$/, "");
      if (!riga || riga.startsWith("--")) continue;
      const unico = riga.match(/^unique \(([^)]+)\)$/);
      if (unico) {
        t.unici.push(unico[1].split(",").map((x) => x.trim()));
        continue;
      }
      if (/^(check|primary key|constraint)\b/.test(riga)) continue;
      const c = riga.match(/^(\w+) (\w+(?:\[\])?)(.*)$/);
      if (!c) throw new Error(`schema 0155: riga non capita in ${t.nome}: ${riga}`);
      const resto = c[3];
      const predefinito = c[2] === "bigserial" ? "serial" : (resto.match(/ default ((?:'[^']*'(?:::\w+)?)|[\w.]+(?:\(\))?)/)?.[1] ?? null);
      const valori = resto.match(new RegExp(`check \\(${c[1]} in \\(([^)]*)\\)\\)`))?.[1].split(",").map((v) => v.trim().replace(/^'|'$/g, "")) ?? null;
      t.colonne.set(c[1], {
        nome: c[1],
        tipo: c[2],
        obbligatoria: / not null|primary key/.test(resto),
        predefinito,
        valori,
        unica: / unique\b|primary key/.test(resto),
        riferimento: resto.match(/references public\.(\w+) \(id\)/)?.[1] ?? null,
      });
    }
    tabelle.set(t.nome, t);
  }
  if (tabelle.size !== 8) throw new Error(`schema 0155: attese 8 tabelle, lette ${tabelle.size}`);
  return tabelle;
}

// Come il database restituisce un timestamptz in JSON (sessione in UTC): niente «Z», niente millesimi a zero.
export function istanteComeDb(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  const t = Date.parse(String(v));
  if (!Number.isFinite(t)) return v;
  const iso = new Date(t).toISOString().replace("Z", "");
  const [base, frazione] = iso.split(".");
  const f = (frazione ?? "").replace(/0+$/, "");
  return `${base}${f ? `.${f}` : ""}+00:00`;
}

// Controlli di riga della 0155 che non stanno su una sola colonna (riportati a mano: se la migrazione cambia, vanno aggiornati).
const CONTROLLI_DI_RIGA: Record<string, ((r: Riga) => string | null)[]> = {
  demo_pm_appuntamenti: [(r) => (r.meet_link === null || String(r.meet_link).startsWith("https://meet.google.com/") ? null : "meet_link non Google Meet")],
  demo_pm_comunicazioni: [
    (r) => (r.appuntamento_id !== null || r.prova === true ? null : "comunicazione senza appuntamento e non di prova"),
    (r) => ((r.tipo === "conferma_google") === (r.sistema === "google_calendar") ? null : "tipo e sistema incoerenti"),
    (r) => (r.sistema === "resend" || ["gestita_da_google", "non_applicabile"].includes(String(r.stato)) ? null : "stato non ammesso per Google Calendar"),
    (r) => (r.meet_link === null || String(r.meet_link).startsWith("https://meet.google.com/") ? null : "meet_link non Google Meet"),
  ],
  demo_pm_evidenze: [(r) => (r.percorso_file !== null || r.identificativo_messaggio !== null ? null : "evidenza senza file e senza identificativo")],
  demo_pm_impostazioni: [(r) => (Number(r.conservazione_mesi) >= 6 && Number(r.conservazione_mesi) <= 120 ? null : "conservazione fuori intervallo")],
};
const SOLO_AGGIUNTE = ["demo_pm_versioni", "demo_pm_eventi", "demo_pm_evidenze", "demo_pm_audit"];

export type DbFinto = {
  client: SupabaseClient;
  righe: (tabella: string) => Riga[];
  file: Map<string, Uint8Array>;
  violazioni: string[];
  // regole del trigger demo_pm_comunicazioni_regole, fornite dal test (stesse dell'archivio in memoria)
  regoleComunicazioni: ((vecchia: Riga, nuova: Riga) => void) | null;
};

export function dbFinto(): DbFinto {
  const schema = schema0155();
  const dati = new Map<string, Riga[]>([...schema.keys()].map((t) => [t, []]));
  const seriali = new Map<string, number>();
  const file = new Map<string, Uint8Array>();
  const violazioni: string[] = [];
  const db: DbFinto = { client: null as unknown as SupabaseClient, righe: (t) => dati.get(t) ?? [], file, violazioni, regoleComunicazioni: null };
  const errore = (code: string, message: string): Errore => {
    violazioni.push(`${code} ${message}`);
    return { code, message };
  };

  const predefinito = (t: Tabella, c: Colonna): unknown => {
    const p = c.predefinito;
    if (p === null) return null;
    if (p === "serial") {
      const n = (seriali.get(t.nome) ?? 0) + 1;
      seriali.set(t.nome, n);
      return n;
    }
    if (p === "gen_random_uuid()") return randomUUID();
    if (p === "now()") return istanteComeDb(new Date().toISOString());
    if (p === "true" || p === "false") return p === "true";
    if (/^\d+$/.test(p)) return Number(p);
    if (p.startsWith("'{}'")) return {};
    if (p.startsWith("'")) return p.replace(/^'|'(::\w+)?$/g, "");
    throw new Error(`predefinito non capito: ${t.nome}.${c.nome} ${p}`);
  };
  const comeDb = (c: Colonna, v: unknown) => (c.tipo === "timestamptz" ? istanteComeDb(v) : v);
  const valoreConfronto = (t: Tabella, colonna: string, v: unknown) => (t.colonne.get(colonna)?.tipo === "timestamptz" && v !== null && v !== undefined ? Date.parse(String(v)) : v);

  // controlli di una riga completa (dopo i predefiniti)
  const controllaRiga = (t: Tabella, r: Riga, esclusa: Riga | null): Errore | null => {
    for (const c of t.colonne.values()) {
      const v = r[c.nome];
      if (c.obbligatoria && (v === null || v === undefined)) return errore("23502", `${t.nome}.${c.nome} è obbligatoria`);
      if (c.valori && v !== null && v !== undefined && !c.valori.includes(String(v))) return errore("23514", `${t.nome}.${c.nome} = ${String(v)} non ammesso`);
      if (c.riferimento && v !== null && v !== undefined && !(dati.get(c.riferimento) ?? []).some((x) => x.id === v)) return errore("23503", `${t.nome}.${c.nome} punta a una riga inesistente`);
    }
    for (const controllo of CONTROLLI_DI_RIGA[t.nome] ?? []) {
      const motivo = controllo(r);
      if (motivo) return errore("23514", `${t.nome}: ${motivo}`);
    }
    const gruppi = [...t.unici, ...[...t.colonne.values()].filter((c) => c.unica).map((c) => [c.nome])];
    for (const g of gruppi) {
      if (g.some((k) => r[k] === null || r[k] === undefined)) continue; // in Postgres i NULL non sono mai doppioni
      if ((dati.get(t.nome) ?? []).some((x) => x !== esclusa && g.every((k) => String(valoreConfronto(t, k, x[k])) === String(valoreConfronto(t, k, r[k]))))) return { code: "23505", message: `${t.nome} (${g.join(", ")}) già presente` };
    }
    return null;
  };

  const colonneNote = (t: Tabella, nomi: string[], codice: string): Errore | null => {
    for (const n of nomi) if (!t.colonne.has(n)) return errore(codice, `${t.nome}.${n} non esiste`);
    return null;
  };

  class Interrogazione {
    private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
    private valori: Riga | Riga[] | null = null;
    private upsertOpzioni: { onConflict?: string; ignoreDuplicates?: boolean } = {};
    private filtri: ((r: Riga) => boolean)[] = [];
    private ordini: { colonna: string; crescente: boolean }[] = [];
    private limite: number | null = null;
    private singolo: "no" | "forse" | "uno" = "no";
    private proiezione: string | null = null;
    private ritorno = false;
    private problema: Errore | null = null;
    constructor(private t: Tabella) {}

    private colonna(n: string) {
      if (!this.problema && !this.t.colonne.has(n)) this.problema = errore("42703", `${this.t.nome}.${n} non esiste (filtro o ordinamento)`);
    }
    select(colonne = "*") {
      const nomi = colonne === "*" ? [] : colonne.split(",").map((x) => x.trim());
      for (const n of nomi) this.colonna(n);
      this.proiezione = colonne;
      if (this.op !== "select") this.ritorno = true;
      return this;
    }
    insert(v: Riga | Riga[]) {
      this.op = "insert";
      this.valori = v;
      return this;
    }
    upsert(v: Riga | Riga[], o: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
      this.op = "upsert";
      this.valori = v;
      this.upsertOpzioni = o;
      return this;
    }
    update(v: Riga) {
      this.op = "update";
      this.valori = v;
      return this;
    }
    delete() {
      this.op = "delete";
      return this;
    }
    private filtro(n: string, f: (v: unknown) => boolean) {
      this.colonna(n);
      this.filtri.push((r) => f(valoreConfronto(this.t, n, r[n])));
      return this;
    }
    eq(n: string, v: unknown) {
      const x = valoreConfronto(this.t, n, v);
      return this.filtro(n, (a) => a !== null && a !== undefined && String(a) === String(x));
    }
    neq(n: string, v: unknown) {
      const x = valoreConfronto(this.t, n, v);
      return this.filtro(n, (a) => a !== null && a !== undefined && String(a) !== String(x));
    }
    in(n: string, vs: unknown[]) {
      const xs = vs.map((v) => String(valoreConfronto(this.t, n, v)));
      return this.filtro(n, (a) => a !== null && a !== undefined && xs.includes(String(a)));
    }
    is(n: string, v: null | boolean) {
      return this.filtro(n, (a) => (v === null ? a === null || a === undefined : a === v));
    }
    gte(n: string, v: unknown) {
      const x = valoreConfronto(this.t, n, v) as number;
      return this.filtro(n, (a) => a !== null && a !== undefined && (a as number) >= x);
    }
    gt(n: string, v: unknown) {
      const x = valoreConfronto(this.t, n, v) as number;
      return this.filtro(n, (a) => a !== null && a !== undefined && (a as number) > x);
    }
    lte(n: string, v: unknown) {
      const x = valoreConfronto(this.t, n, v) as number;
      return this.filtro(n, (a) => a !== null && a !== undefined && (a as number) <= x);
    }
    lt(n: string, v: unknown) {
      const x = valoreConfronto(this.t, n, v) as number;
      return this.filtro(n, (a) => a !== null && a !== undefined && (a as number) < x);
    }
    or(espressione: string) {
      const parti = espressione.split(",").map((p) => p.match(/^(\w+)\.ilike\.(.*)$/));
      if (parti.some((p) => !p)) {
        this.problema = errore("PGRST100", `or() non capito: ${espressione}`);
        return this;
      }
      for (const p of parti) this.colonna(p![1]);
      const prove = parti.map((p) => {
        const re = new RegExp(`^${p![2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`, "i");
        return (r: Riga) => typeof r[p![1]] === "string" && re.test(r[p![1]] as string);
      });
      this.filtri.push((r) => prove.some((f) => f(r)));
      return this;
    }
    order(n: string, o: { ascending?: boolean } = {}) {
      this.colonna(n);
      this.ordini.push({ colonna: n, crescente: o.ascending !== false });
      return this;
    }
    limit(n: number) {
      this.limite = n;
      return this;
    }
    maybeSingle() {
      this.singolo = "forse";
      return this;
    }
    single() {
      this.singolo = "uno";
      return this;
    }
    then<A, B>(ok: (v: { data: unknown; error: Errore | null }) => A, ko?: (e: unknown) => B) {
      return Promise.resolve().then(() => this.esegui()).then(ok, ko);
    }

    private proietta(r: Riga): Riga {
      const copia = structuredClone(r);
      if (!this.proiezione || this.proiezione === "*") return copia;
      return Object.fromEntries(this.proiezione.split(",").map((x) => x.trim()).map((k) => [k, copia[k]]));
    }
    private risultato(righe: Riga[]): { data: unknown; error: Errore | null } {
      let out = [...righe];
      for (const o of this.ordini) {
        out.sort((a, b) => {
          const x = valoreConfronto(this.t, o.colonna, a[o.colonna]) as number | string;
          const y = valoreConfronto(this.t, o.colonna, b[o.colonna]) as number | string;
          return (x === y ? 0 : x === null || x === undefined ? 1 : y === null || y === undefined ? -1 : x < y ? -1 : 1) * (o.crescente ? 1 : -1);
        });
      }
      if (this.limite !== null) out = out.slice(0, this.limite);
      const proiettate = out.map((r) => this.proietta(r));
      if (this.singolo === "forse") return proiettate.length > 1 ? { data: null, error: errore("PGRST116", "più di una riga") } : { data: proiettate[0] ?? null, error: null };
      if (this.singolo === "uno") return proiettate.length !== 1 ? { data: null, error: errore("PGRST116", `${proiettate.length} righe invece di una`) } : { data: proiettate[0], error: null };
      return { data: proiettate, error: null };
    }

    private esegui(): { data: unknown; error: Errore | null } {
      if (this.problema) return { data: null, error: this.problema };
      const t = this.t;
      const tutte = dati.get(t.nome)!;
      const scelte = () => tutte.filter((r) => this.filtri.every((f) => f(r)));
      if (this.op === "select") return this.risultato(scelte());

      if (this.op === "insert" || this.op === "upsert") {
        const elenco = Array.isArray(this.valori) ? this.valori : [this.valori!];
        const unione = Array.isArray(this.valori) ? [...new Set(elenco.flatMap((r) => Object.keys(r)))] : null;
        const nuove: Riga[] = [];
        for (const v of elenco) {
          const chiavi = unione ?? Object.keys(v);
          const ignota = colonneNote(t, chiavi, "PGRST204");
          if (ignota) return { data: null, error: ignota };
          const r: Riga = {};
          for (const c of t.colonne.values()) {
            if (chiavi.includes(c.nome)) r[c.nome] = comeDb(c, v[c.nome] === undefined ? null : v[c.nome]); // supabase-js: mancante = NULL
            else r[c.nome] = predefinito(t, c);
          }
          const e = controllaRiga(t, r, null);
          if (e?.code === "23505" && this.op === "upsert" && this.upsertOpzioni.ignoreDuplicates) continue;
          if (e) return { data: null, error: e };
          tutte.push(r);
          nuove.push(r);
        }
        return this.ritorno ? this.risultato(nuove) : { data: null, error: null };
      }

      if (this.op === "update") {
        const patch = this.valori as Riga;
        const ignota = colonneNote(t, Object.keys(patch), "PGRST204");
        if (ignota) return { data: null, error: ignota };
        const cambiate: Riga[] = [];
        for (const r of scelte()) {
          if (SOLO_AGGIUNTE.includes(t.nome)) return { data: null, error: errore("P0001", `${t.nome}: registro solo-aggiunte, UPDATE vietato`) };
          const nuova: Riga = { ...r };
          for (const [k, v] of Object.entries(patch)) nuova[k] = comeDb(t.colonne.get(k)!, v === undefined ? null : v);
          const e = controllaRiga(t, nuova, r);
          if (e) return { data: null, error: e };
          if (t.nome === "demo_pm_comunicazioni" && db.regoleComunicazioni) {
            try {
              db.regoleComunicazioni(r, nuova);
            } catch (x) {
              return { data: null, error: errore("P0001", `regole delle comunicazioni: ${x instanceof Error ? x.message : String(x)}`) };
            }
          }
          Object.assign(r, nuova);
          cambiate.push(r);
        }
        return this.ritorno ? this.risultato(cambiate) : { data: null, error: null };
      }

      // delete
      if (SOLO_AGGIUNTE.includes(t.nome) || t.nome === "demo_pm_appuntamenti" || t.nome === "demo_pm_comunicazioni") return { data: null, error: errore("P0001", `${t.nome}: cancellazione vietata`) };
      const via = scelte();
      dati.set(t.nome, tutte.filter((r) => !via.includes(r)));
      return { data: null, error: null };
    }
  }

  const client = {
    from(nome: string) {
      const t = schema.get(nome);
      if (!t) throw new Error(`tabella sconosciuta allo schema 0155: ${nome}`);
      return new Interrogazione(t);
    },
    async rpc(nome: string, argomenti: Record<string, unknown>) {
      if (nome !== "demo_pm_conservazione") return { data: null, error: errore("PGRST202", `funzione ${nome} inesistente`) };
      const attesi = ["p_chi_email", "p_adesso"];
      if (Object.keys(argomenti).some((k) => !attesi.includes(k))) return { data: null, error: errore("PGRST202", "argomenti della funzione diversi dalla 0155") };
      return { data: [{ appuntamenti: 0, percorsi_file: [] }], error: null };
    },
    storage: {
      from(bucket: string) {
        if (bucket !== "demo-evidenze") throw new Error(`bucket sconosciuto: ${bucket}`);
        return {
          async upload(percorso: string, contenuto: Uint8Array, o: { upsert?: boolean } = {}) {
            if (file.has(percorso) && !o.upsert) return { data: null, error: { message: "esiste già" } };
            file.set(percorso, contenuto);
            return { data: { path: percorso }, error: null };
          },
          async download(percorso: string) {
            const c = file.get(percorso);
            return c ? { data: new Blob([new Uint8Array(c)]), error: null } : { data: null, error: { message: "non trovato" } };
          },
          async remove(percorsi: string[]) {
            for (const p of percorsi) file.delete(p);
            return { data: [], error: null };
          },
        };
      },
    },
  };
  db.client = client as unknown as SupabaseClient;

  // righe iniziali create dalla migrazione
  for (const t of ["demo_pm_impostazioni", "demo_pm_stato"]) {
    const tab = schema.get(t)!;
    const r: Riga = {};
    for (const c of tab.colonne.values()) r[c.nome] = predefinito(tab, c);
    r.id = 1;
    dati.get(t)!.push(r);
  }
  return db;
}
