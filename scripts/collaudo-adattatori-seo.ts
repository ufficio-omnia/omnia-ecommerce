// Collaudo degli ADATTATORI Supabase della console SEO & GEO (FASE 08 BIS) sul Supabase LOCALE isolato (Docker, nessun dato reale).
//   SEO_COLLAUDO_SUPABASE_URL=http://127.0.0.1:54321 SEO_COLLAUDO_ANON_KEY=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/collaudo-adattatori-seo.ts
// Presuppone la proposta SQL già applicata (scripts/collaudo-sql-seo.ts). GUARDIA: solo indirizzi locali.
// - ArchivioSupabase con una VERA sessione di amministratore (RLS is_admin) e, per l'agente, con la service role: stesso scenario del
//   CMS eseguito sull'archivio file nella batteria (scripts/scenario-cms.ts);
// - ArchivioGoogleSupabase: più «istanze» ClientGoogle sulla stessa cache persistente → una sola chiamata, contatori condivisi;
// - lettura pubblica con la chiave anonima: solo versioni pubblicate.
import { createClient } from "@supabase/supabase-js";
import { ArchivioSupabase } from "../src/lib/seo-console/cms/archivio-supabase";
import type { Attore } from "../src/lib/seo-console/cms/tipi";
import { ArchivioGoogleSupabase } from "../src/lib/seo-console/google/archivio-supabase";
import { ClientGoogle } from "../src/lib/seo-console/google/chiamate";
import { ArchivioKeywordSupabase } from "../src/lib/seo-console/keyword/archivio-supabase";
import { nuovaFonte } from "../src/lib/seo-console/keyword/archivio";
import { confronta, rigenera } from "../src/lib/seo-console/keyword/rigenerazione";
import { scenarioCms } from "./scenario-cms";

import { destinazione, sessioneCollaudo, type Destinazione } from "./seo-staging/destinazione";

// FASE 08 TER: con «--staging» gira sullo staging verificato, solo dal lanciatore con un'autorizzazione registrata (scrittura_prova).
let D: Destinazione;
let URL_DB = "";
let ANON = "";
let SERVICE = "";
let ok = 0;
const errori: string[] = [];
const atteso = (n: string, c: boolean, d?: unknown) => {
  if (c) {
    ok++;
    console.log(`ok     ${n}`);
  } else {
    errori.push(n);
    console.log(`ERRORE ${n}${d === undefined ? "" : ` → ${JSON.stringify(d).slice(0, 300)}`}`);
  }
};
const client = (k: string, token?: string) => createClient(URL_DB, k, { auth: { persistSession: false, autoRefreshToken: false }, global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined });

async function main() {
  try {
    D = await destinazione("collaudo-adattatori-seo.ts", { scrive: true });
  } catch (e) {
    console.error(`Collaudo degli adattatori: ${(e as Error).message}`);
    process.exit(2);
  }
  ({ url: URL_DB, anon: ANON, service: SERVICE } = D);
  const adm = await sessioneCollaudo(D, "admin");
  const cli = await sessioneCollaudo(D, "cliente");
  const dbAdmin = client(ANON, adm.token);
  const admin: Attore = { tipo: "amministratore", id: adm.id, email: "admin-seo@collaudo.invalid" };
  const agente: Attore = { tipo: "agente", agente: "scrittura" };
  const prefisso = `sb${Date.now().toString(36)}`;

  console.log("--- Scenario del CMS su ArchivioSupabase (sessione admin vera; agente = service role) ---");
  const id = await scenarioCms(new ArchivioSupabase(dbAdmin), atteso, { admin, agente, prefisso, nome: "supabase", archAgente: new ArchivioSupabase(client(SERVICE)) });

  console.log("--- Un utente autenticato NON amministratore ---");
  const archCliente = new ArchivioSupabase(client(ANON, cli.token));
  atteso("non vede nessun contenuto (RLS)", (await archCliente.elenca()).totale === 0);
  atteso("non legge la scheda né le versioni (IDOR: l'id non basta)", (await archCliente.leggi(id)) === null && (await archCliente.versioni(id)).length === 0);
  let negato = false;
  try {
    await archCliente.crea({ url: `/guide/${prefisso}-intrusa`, tipo: "guida", dati: (await new ArchivioSupabase(dbAdmin).leggi(id))!.lavoro }, admin);
  } catch {
    negato = true;
  }
  atteso("non crea contenuti, anche dichiarandosi «amministratore» nell'attore", negato);

  console.log("--- Lettura pubblica (chiave anonima) ---");
  const anon = client(ANON);
  const indice = (await anon.rpc("seo_cms_elenco_pubblicati")).data as { url: string; stato: string; meta: Record<string, unknown> | null }[];
  const mio = indice.find((r) => r.url === `/guide/${prefisso}-scenario`);
  atteso("il contenuto ripubblicato è nell'indice pubblico, con i soli metadati", mio?.stato === "pubblicato" && !!mio.meta && !("contenuto" in (mio.meta ?? {})));
  const pagina = (await anon.rpc("seo_cms_pubblicato", { p_url: `/guide/${prefisso}-scenario` })).data as { stato: string; versione: number; dati: { riassunto: string } };
  atteso("la pagina pubblica serve la versione pubblicata, non la bozza", pagina.stato === "pubblicato" && pagina.dati.riassunto !== "Bozza nuova, non online.");

  console.log("--- Confini di accesso via API (doc 46): anon, cliente, admin, service role ---");
  const TABELLE = ["seo_contenuti", "seo_contenuti_versioni", "seo_contenuti_eventi", "seo_pubblicazioni", "seo_keyword_fonti", "seo_keyword_master_versioni", "seo_keyword_voci", "seo_google_cache", "seo_google_quote"];
  const dbCli = client(ANON, cli.token);
  const negata = async (p: PromiseLike<{ error: unknown; data: unknown }>) => {
    const r = await p;
    return !!r.error;
  };
  // una funzione è «negata» solo se ESISTE (errore diverso da «funzione non trovata», PGRST202): altrimenti la prova non proverebbe nulla
  const rpcNegata = async (p: PromiseLike<{ error: { code?: string } | null; data: unknown }>) => {
    const r = await p;
    return !!r.error && r.error.code !== "PGRST202";
  };
  const vuota = async (p: PromiseLike<{ error: unknown; data: unknown }>) => {
    const r = await p;
    return !!r.error || (Array.isArray(r.data) && r.data.length === 0);
  };
  for (const t of TABELLE) {
    atteso(`anon: nessuna lettura di ${t}`, await negata(anon.from(t).select("*").limit(1)));
    atteso(`cliente: nessuna riga di ${t} (RLS)`, await vuota(dbCli.from(t).select("*").limit(1)));
  }
  atteso("anon: inserimento diretto in seo_contenuti negato", await negata(anon.from("seo_contenuti").insert({ url: `/guide/${prefisso}-anon`, tipo: "guida" })));
  atteso("cliente: inserimento diretto in seo_contenuti negato", await negata(dbCli.from("seo_contenuti").insert({ url: `/guide/${prefisso}-cli`, tipo: "guida" })));
  atteso("admin: inserimento diretto in seo_contenuti negato (solo tramite le funzioni)", await negata(dbAdmin.from("seo_contenuti").insert({ url: `/guide/${prefisso}-adm`, tipo: "guida", collaudo: true })));
  atteso("admin: modifica diretta di una versione negata", await negata(dbAdmin.from("seo_contenuti_versioni").update({ creata_da: "x" }).eq("contenuto_id", id)));
  atteso("admin: cancellazione diretta delle voci del Master negata", await negata(dbAdmin.from("seo_keyword_voci").delete().eq("versione_id", -1)));
  const VIETATE: [string, Record<string, unknown>][] = [
    ["seo_cms_crea", { p_url: `/guide/${prefisso}-rpc`, p_tipo: "guida", p_dati: {}, p_impronta: "x", p_da: "intruso@collaudo.invalid", p_collaudo: true }],
    ["seo_cms_pubblica", { p_id: id, p_revisione: 1, p_versione: 1, p_impronta: "x", p_da: "intruso@collaudo.invalid" }],
    ["seo_cms_passa", { p_id: id, p_revisione: 1, p_a: "approvato", p_da: "intruso@collaudo.invalid", p_impronta: "x" }],
    ["seo_keyword_attiva", { p_versione: -1, p_da: "intruso@collaudo.invalid" }],
    ["seo_keyword_carica_fonte", { p_fonte: {}, p_contenuto: "\\x00", p_da: "intruso@collaudo.invalid" }],
    ["seo_google_scrivi", { p_chiave: "collaudo-x", p_api: "ga4", p_dati: {}, p_acquisito: new Date().toISOString(), p_scade: new Date().toISOString() }],
    ["seo_pulizia_collaudo", {}],
    // funzione d'appoggio senza controllo del chiamante: MAI eseguibile da anon o da un cliente (restituirebbe la riga del contenuto)
    ["seo_blocca", { p_id: id, p_revisione: 0 }],
  ];
  for (const [f, a] of VIETATE) {
    atteso(`anon: ${f} negata`, await rpcNegata(anon.rpc(f, a)));
    atteso(`cliente: ${f} negata`, await rpcNegata(dbCli.rpc(f, a)));
  }
  atteso("admin: seo_pulizia_collaudo negata (solo service role)", await rpcNegata(dbAdmin.rpc("seo_pulizia_collaudo")));
  atteso("service role: la storia delle versioni resta immutabile (modifica rifiutata dal trigger)", await negata(client(SERVICE).from("seo_contenuti_versioni").update({ creata_da: "x" }).eq("contenuto_id", id)));
  atteso("anon: una bozza non esce dalla lettura pubblica", ((await anon.rpc("seo_cms_pubblicato", { p_url: `/guide/${prefisso}-mai-esistita` })).data ?? null) === null);

  console.log("--- Keyword Master persistente (sessione admin, filtri e paginazione nel database) ---");
  const kw = new ArchivioKeywordSupabase(dbAdmin);
  const attivaKw = await kw.attiva();
  if (!attivaKw || attivaKw.conteggi.voci !== 953) {
    atteso("Keyword Master attivo con 953 voci (eseguire prima scripts/keyword-caricamento-iniziale.ts)", false, attivaKw?.conteggi.voci);
  } else {
    atteso("versione attiva: 953 voci, 229 varianti con domanda propria, 86 dalla lista strategica, 7 fonti", attivaKw.conteggi.variantiConDomandaPropria === 229 && attivaKw.conteggi.soloListaStrategica === 86 && attivaKw.fonti.length >= 7);
    const p1 = await kw.interroga(attivaKw.id, { pagina: 1, perPagina: 50, ordina: "punteggio", verso: "desc" });
    atteso("pagina 1: 50 righe su 953, ordinate per punteggio decrescente", p1.totale === 953 && p1.righe.length === 50 && p1.righe.every((r, i) => i === 0 || (p1.righe[i - 1].punteggio ?? -1) >= (r.punteggio ?? -1)));
    const p20 = await kw.interroga(attivaKw.id, { pagina: 20, perPagina: 50 });
    atteso("ultima pagina: 3 righe (953 = 19 × 50 + 3)", p20.pagina === 20 && p20.righe.length === 3);
    const pP1 = await kw.interroga(attivaKw.id, { priorita: "P1", pagina: 1, perPagina: 100 });
    atteso("filtro priorità P1 nel database (stesso numero del riepilogo)", pP1.totale === (attivaKw.conteggi.perPriorita.P1 ?? -1) && pP1.righe.every((r) => r.priorita === "P1"), { db: pP1.totale, riepilogo: attivaKw.conteggi.perPriorita.P1 });
    const pq = await kw.interroga(attivaKw.id, { q: "offerta tecnica", pagina: 1, perPagina: 25 });
    atteso("ricerca testuale su keyword e varianti", pq.totale > 0 && pq.righe.every((r) => [r.keyword, ...r.varianti.map((v) => v.keyword)].join(" ").toLowerCase().includes("offerta tecnica")));
    const senza = await kw.interroga(attivaKw.id, { stato: "senza_pagina", pagina: 1, perPagina: 25 });
    atteso("filtro «senza pagina» nel database", senza.righe.every((r) => r.paginaAssociata === null));
    const cliKw = new ArchivioKeywordSupabase(client(ANON, cli.token));
    atteso("cliente: nessuna versione, nessuna fonte (RLS)", (await cliKw.attiva()) === null && (await cliKw.fonti()).length === 0);

    console.log("--- Rigenerazione con una nuova esportazione, confronto, attivazione e rollback ---");
    // nuova esportazione di collaudo: la più piccola delle fonti con UNA keyword nuova in coda (stessa codifica UTF-16 e struttura)
    const fonti = (await kw.fonti()).filter((f) => f.stato === "approvata" && f.id.startsWith("kp-2026-11-30"));
    const piccola = fonti.sort((x, y) => x.righeDati - y.righeDati)[0];
    const originale = (await kw.contenuto(piccola.id))!;
    const testo = originale.toString("utf16le");
    const riga = testo.split(/\r?\n/).filter((l) => l.trim()).at(-1)!;
    const nuova = riga.replace(/^[^\t]+/, `keyword di collaudo ${prefisso}`);
    const buf = Buffer.concat([Buffer.from(testo.replace(/\s*$/, ""), "utf16le"), Buffer.from(`\r\n${nuova}\r\n`, "utf16le")]);
    const f = nuovaFonte(`collaudo-${prefisso}.csv`, buf, "Collaudo", "2026-12-02", (await kw.fonti()).map((x) => x.id));
    await kw.carica(f, buf, "admin-seo@collaudo.invalid");
    await kw.decidi(f.id, "approvata", "admin-seo@collaudo.invalid");
    const approvate = (await kw.fonti()).filter((x) => x.stato === "approvata" && (x.id.startsWith("kp-2026-11-30") || x.id === f.id));
    const r = rigenera(await Promise.all(approvate.map(async (x) => ({ fonte: x, contenuto: (await kw.contenuto(x.id))! }))));
    const c = confronta(await kw.master(attivaKw.id), r);
    atteso("confronto: la nuova keyword risulta aggiunta, nessuna voce strategica rimossa", c.aggiunte.some((k) => k.includes(prefisso)) && c.strategicheRimosse.length === 0, { aggiunte: c.aggiunte.length, strategiche: c.strategicheRimosse.length });
    const idC = await kw.creaVersione(r, c, approvate.map((x) => x.id), "admin-seo@collaudo.invalid");
    atteso("versione candidata creata; l'attiva NON cambia finché non si attiva", (await kw.attiva())!.id === attivaKw.id && (await kw.versioni()).find((v) => v.id === idC)?.stato === "candidata");
    await kw.attivaVersione(idC, "admin-seo@collaudo.invalid");
    const dopo = (await kw.attiva())!;
    atteso("attivata: 954 voci, ancora 86 dalla lista strategica", dopo.id === idC && dopo.conteggi.voci === 954 && dopo.conteggi.soloListaStrategica === 86, dopo.conteggi.voci);
    await kw.attivaVersione(attivaKw.id, "admin-seo@collaudo.invalid");
    atteso("rollback: di nuovo attiva la versione con 953 voci", (await kw.attiva())!.id === attivaKw.id && (await kw.attiva())!.conteggi.voci === 953);
    let senzaLista = false;
    try {
      await kw.creaVersione({ ...r, improntaStrategiche: "" }, c, approvate.map((x) => x.id), "x");
    } catch {
      senzaLista = true;
    }
    atteso("una versione senza lista strategica è rifiutata dal database", senzaLista);
  }

  console.log("--- Cache e quote Google persistenti tra istanze (archivio Supabase, sessione admin) ---");
  let chiamate = 0;
  const finto = (async () => {
    chiamate++;
    await new Promise((r) => setTimeout(r, 150));
    return new Response(JSON.stringify({ rows: [{ clicks: 1 }] }), { status: 200 });
  }) as typeof fetch;
  const chiave = `gsc:sa:collaudo-${prefisso}`;
  const istanze = [1, 2, 3, 4, 5].map(() => new ClientGoogle(new ArchivioGoogleSupabase(client(ANON, adm.token)), finto));
  const esiti = await Promise.all(istanze.map((c) => c.richiedi({ api: "searchAnalytics", chiave, url: "https://x", token: async () => "t", corpo: {}, ttlMs: 60_000, forza: true })));
  atteso("cinque istanze, stessa chiave: UNA sola chiamata a Google", chiamate === 1, { chiamate, esiti: esiti.map((e) => e.ok) });
  const daAltra = await new ClientGoogle(new ArchivioGoogleSupabase(client(ANON, adm.token)), finto).inCache(chiave);
  atteso("un'altra istanza legge il dato dalla cache persistente senza chiamare", !!daAltra?.ok && chiamate === 1);
  const q = await istanze[0].quote();
  atteso("contatore dei tentativi condiviso tra istanze", q.searchAnalytics.tentativi >= 1);
  const cliG = new ClientGoogle(new ArchivioGoogleSupabase(client(ANON, cli.token)), finto);
  let negatoG = false;
  try {
    await cliG.richiedi({ api: "ga4", chiave: "x", url: "https://x", token: async () => "t", ttlMs: 1000 });
  } catch {
    negatoG = true;
  }
  atteso("un cliente non usa la cache né le quote Google (funzioni negate)", negatoG || (await cliG.inCache(chiave)) === null);
}

main()
  .catch((e) => {
    const t = D ? D.pulisci(String(e)) : String(e);
    errori.push(`eccezione: ${t.slice(0, 300)}`);
    console.log(`ERRORE ${t.slice(0, 300)}`);
  })
  .finally(() => {
    console.log(`\n${ok} controlli superati · ${errori.length} errori`);
    if (errori.length) process.exit(1);
  });
