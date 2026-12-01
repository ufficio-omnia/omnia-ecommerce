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

const URL_DB = process.env.SEO_COLLAUDO_SUPABASE_URL ?? "";
const ANON = process.env.SEO_COLLAUDO_ANON_KEY ?? "";
const SERVICE = process.env.SEO_COLLAUDO_SERVICE_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_DB) || !ANON || !SERVICE) {
  console.error("Collaudo degli adattatori: serve il Supabase LOCALE e le sue chiavi. Nessun altro indirizzo è ammesso.");
  process.exit(2);
}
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

async function sessione(email: string, password: string, admin: boolean) {
  const service = client(SERVICE);
  const esiste = (await service.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email);
  const id = esiste?.id ?? (await service.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
  await service.from("users").update({ role: admin ? "admin" : "cliente" }).eq("id", id);
  const s = await client(ANON).auth.signInWithPassword({ email, password });
  return { id, token: s.data.session!.access_token };
}

async function main() {
  const adm = await sessione("admin-seo@collaudo.invalid", "collaudo-Admin-2026!", true);
  const cli = await sessione("cliente-seo@collaudo.invalid", "collaudo-Cliente-2026!", false);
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
    errori.push(`eccezione: ${String(e).slice(0, 300)}`);
    console.log(`ERRORE ${String(e).slice(0, 300)}`);
  })
  .finally(() => {
    console.log(`\n${ok} controlli superati · ${errori.length} errori`);
    if (errori.length) process.exit(1);
  });
