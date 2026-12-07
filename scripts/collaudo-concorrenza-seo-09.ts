// Collaudo DETERMINISTICO della concorrenza dei passi dell'elaborazione (AUT-6C BIS, difetto del rapporto 62: con due schede aperte
// «ricerca» e «verifica_fonti» eseguite due volte). Sul Supabase LOCALE isolato (Docker), DOPO scripts/collaudo-sql-seo-09.ts, che
// installa la 0147 + la FASE 09 e crea gli utenti di collaudo. Nessun dato reale, nessun indirizzo remoto.
//
//   SEO_COLLAUDO_SUPABASE_URL=http://127.0.0.1:54321 SEO_COLLAUDO_ANON_KEY=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/collaudo-concorrenza-seo-09.ts
//
// Nessuna prova dipende dai tempi: le richieste «simultanee» si accodano su un blocco della riga tenuto da una terza connessione e
// il blocco si rilascia SOLO dopo aver visto, in pg_stat_activity, entrambe le richieste in attesa. Due sessioni VERE (due accessi
// dello stesso amministratore, come due schede) passano da PostgREST come l'applicazione.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { ID_PASSI, prossimoPasso } from "../src/lib/seo-console/elaborazione/contesto";
import { conflittoDaErrore } from "../src/lib/seo-console/elaborazione/server";

const URL_DB = process.env.SEO_COLLAUDO_SUPABASE_URL ?? "";
const ANON = process.env.SEO_COLLAUDO_ANON_KEY ?? "";
const SERVICE = process.env.SEO_COLLAUDO_SERVICE_KEY ?? "";
const CONTAINER = process.env.SEO_COLLAUDO_CONTAINER ?? "supabase_db_omnia-seo-collaudo";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_DB) || !ANON || !SERVICE) {
  console.error("Collaudo concorrenza: serve il Supabase LOCALE (http://127.0.0.1:porta) e le sue chiavi. Nessun altro indirizzo è ammesso.");
  process.exit(2);
}

let ok = 0;
const errori: string[] = [];
function atteso(nome: string, cond: boolean, dettaglio?: unknown) {
  if (cond) {
    ok++;
    console.log(`ok     ${nome}`);
  } else {
    errori.push(nome);
    console.log(`ERRORE ${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 300)}`}`);
  }
}
const psql = (sql: string) => execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"], { input: sql, encoding: "utf8" }).trim();
const client = (chiave: string, token?: string) =>
  createClient(URL_DB, chiave, { auth: { persistSession: false, autoRefreshToken: false }, global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined });
const attendi = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function sessioneAdmin(): Promise<SupabaseClient> {
  const s = await client(ANON).auth.signInWithPassword({ email: "admin-seo@collaudo.invalid", password: "collaudo-Admin-2026!" });
  if (!s.data.session) throw new Error("utente di collaudo assente: eseguire prima scripts/collaudo-sql-seo-09.ts");
  return client(ANON, s.data.session.access_token);
}

const PREFISSO = "/approfondimenti/collaudo-concorrenza-";
let n = 0;
/** Nuova elaborazione «in corso» (inserita direttamente: la preparazione è collaudata altrove). */
function nuovaElaborazione(autorizzato = 10): { id: string; pipeline: string } {
  n++;
  const r = psql(`insert into public.seo_elaborazioni (url, tipo, origine, contesto, impronta_contesto, stato, autorizzato_usd, creato_da)
    values ('${PREFISSO}${n}', 'approfondimento', 'piano', '{"collaudo":"concorrenza"}', repeat('c', 64), 'in_corso', ${autorizzato}, 'collaudo-concorrenza')
    returning id || '|' || pipeline`);
  const [id, pipeline] = r.split("|");
  return { id, pipeline };
}
type Foto = { job: number; costo: string; eventi: number; avviati: number; token: string; passo: string; passi: string; checkpoint: string; stato: string };
function foto(id: string, pipeline: string): Foto {
  const [job, costo, eventi, avviati, token, passo, passi, checkpoint, stato] = psql(`select
      (select count(*) from public.seo_job_agenti where pipeline = '${pipeline}') || '§' ||
      (select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) from public.seo_job_agenti where pipeline = '${pipeline}') || '§' ||
      (select count(*) from public.seo_elaborazioni_eventi where elaborazione_id = e.id) || '§' ||
      (select count(*) from public.seo_elaborazioni_eventi where elaborazione_id = e.id and azione = 'passo_avviato') || '§' ||
      coalesce(e.token::text, '-') || '§' || coalesce(e.passo, '-') || '§' ||
      (select coalesce(string_agg(k || '=' || (e.passi -> k ->> 'esito'), ',' order by k), '') from jsonb_object_keys(e.passi) k) || '§' ||
      e.checkpoint::text || '§' || e.stato
    from public.seo_elaborazioni e where id = '${id}'`).split("§");
  return { job: Number(job), costo, eventi: Number(eventi), avviati: Number(avviati), token, passo, passi, checkpoint, stato };
}
const passiDb = async (s: SupabaseClient, id: string) => ((await s.from("seo_elaborazioni").select("passi").eq("id", id).single()).data?.passi ?? {}) as Record<string, { esito?: string }>;

/** Blocco della riga tenuto da una terza connessione: le richieste si accodano; si rilascia solo quando ne vede `attese` in attesa. */
async function conBloccoDellaRiga<T>(id: string, attese: number, richieste: () => Promise<T>[]): Promise<{ esiti: T[]; viste: number }> {
  const tieni = spawn("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-q", "-t", "-A"], { stdio: ["pipe", "pipe", "pipe"] });
  let uscita = "";
  tieni.stdout.on("data", (d) => (uscita += String(d)));
  tieni.stdin.write(`begin; select 'BLOCCATA:' || id from public.seo_elaborazioni where id = '${id}' for update;\n`);
  for (let i = 0; i < 200 && !uscita.includes("BLOCCATA:"); i++) await attendi(50);
  if (!uscita.includes("BLOCCATA:")) throw new Error("blocco della riga non ottenuto");
  const promesse = richieste();
  let viste = 0;
  for (let i = 0; i < 400; i++) {
    viste = Number(psql(`select count(*) from pg_stat_activity where wait_event_type = 'Lock' and query ilike '%seo_elaborazione_passo_inizia%'`));
    if (viste >= attese) break;
    await attendi(25);
  }
  tieni.stdin.write("commit;\n");
  tieni.stdin.end();
  const esiti = await Promise.all(promesse);
  await new Promise((r) => tieni.on("close", r));
  return { esiti, viste };
}

type Rpc = { data: unknown; error: PostgrestError | null };
const dettaglio = (r: Rpc) => (r.error ? `${r.error.code}/${r.error.details ?? ""}` : "ok");

async function main() {
  const fileSql = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "0149_seo_geo_crescita.sql"), "utf8");
  const ordineSql = /ordine constant text\[\] := array\[([^\]]+)\]/.exec(fileSql)?.[1].match(/'([a-z_]+)'/g)?.map((x) => x.slice(1, -1)) ?? [];
  atteso("ordine dei 13 passi nella 0149 = ID_PASSI del codice (contesto.ts)", ordineSql.length === 13 && ordineSql.join(",") === ID_PASSI.join(","), { ordineSql, ID_PASSI });
  const proposta = fs.readFileSync(path.join(__dirname, "..", "supabase", "proposte", "seo_geo_09_crescita.sql"), "utf8");
  const corpo = (s: string) => /create or replace function public\.seo_elaborazione_passo_inizia[\s\S]*?end \$\$;/.exec(s)?.[0] ?? "";
  atteso("seo_elaborazione_passo_inizia identica nella 0149 e nella proposta", corpo(fileSql) !== "" && corpo(fileSql) === corpo(proposta));
  atteso("funzione installata nel Supabase locale = quella del file (controllo «passo_completato» presente)", psql(`select count(*) from pg_proc where proname = 'seo_elaborazione_passo_inizia' and prosrc like '%passo_completato%' and prosrc like '%passo_non_coerente%'`) === "1");

  const s1 = await sessioneAdmin();
  const s2 = await sessioneAdmin();
  const inizia = (s: SupabaseClient, id: string, passo: string, costo = 0): Promise<Rpc> => Promise.resolve(s.rpc("seo_elaborazione_passo_inizia", { p_id: id, p_passo: passo, p_costo: costo }));
  const concludi = (s: SupabaseClient, id: string, token: unknown, passo: string, extra: Record<string, unknown> = {}): Promise<Rpc> =>
    Promise.resolve(s.rpc("seo_elaborazione_passo_concludi", { p_id: id, p_token: token, p_esito: "completato", p_dati: {}, p_checkpoint: { [passo]: { da: "collaudo" } }, p_stato: "in_corso", p_contenuto: null, p_ricerca: null, p_fatti: null, ...extra }));
  const job = (s: SupabaseClient, pipeline: string, passo: string) => s.rpc("seo_job_crea", { p_pipeline: pipeline, p_agente: "scrittura", p_opportunita: null, p_contenuto: null, p_ingresso: { passo }, p_fornitore: "simulato", p_costo_stimato: 0, p_versione: "concorrenza" });

  // ── A. Il difetto del rapporto 62, riprodotto su TUTTI i 13 passi: due sessioni leggono lo stesso passo, una lo esegue ──
  console.log("--- A. Lettura doppia dello stesso passo, esecuzione da una sola sessione, richiesta obsoleta dell'altra (13 passi) ---");
  {
    const { id, pipeline } = nuovaElaborazione();
    let ruoli: [SupabaseClient, SupabaseClient] = [s1, s2];
    for (const [i, P] of ID_PASSI.entries()) {
      const [esegue, obsoleta] = ruoli;
      const letto1 = prossimoPasso(await passiDb(esegue, id)); // 1. la sessione 1 legge il passo
      const letto2 = prossimoPasso(await passiDb(obsoleta, id)); // 2. la sessione 2 legge lo stesso passo
      const t = await inizia(esegue, id, letto1 ?? "-"); // 3. la sessione 1 lo acquisisce…
      const j = await job(esegue, pipeline, P); //    …il suo lavoro registra un job…
      const k = await concludi(esegue, id, t.data, P); //    …e lo completa
      const prima = foto(id, pipeline);
      const r2 = await inizia(obsoleta, id, letto2 ?? "-"); // 4. la sessione 2 tenta l'acquisizione
      const dopo = foto(id, pipeline);
      const prossimo = prossimoPasso(await passiDb(obsoleta, id)); // la sessione 2 si aggiorna
      atteso(`[${String(i + 1).padStart(2)}] ${P}: lette due volte, eseguito una sola volta`,
        letto1 === P && letto2 === P && !t.error && !j.error && !k.error, { letto1, letto2, t: t.error?.message, j: j.error?.message, k: k.error?.message });
      atteso(`[${String(i + 1).padStart(2)}] ${P}: richiesta obsoleta RIFIUTATA dal database (PT409 passo_completato)`, dettaglio(r2) === "PT409/passo_completato" && conflittoDaErrore(r2.error!) === "passo_completato", dettaglio(r2));
      atteso(`[${String(i + 1).padStart(2)}] ${P}: nessun nuovo job, nessun consumo, nessun evento, nessun gettone`,
        dopo.job === prima.job && dopo.job === i + 1 && dopo.costo === prima.costo && dopo.eventi === prima.eventi && dopo.avviati === i + 1 && dopo.token === "-", { prima, dopo });
      const cp = JSON.parse(dopo.checkpoint) as Record<string, unknown>;
      atteso(`[${String(i + 1).padStart(2)}] ${P}: checkpoint corretto (passo completato una volta, ${i + 1}/13) e prosecuzione dal passo giusto`,
        dopo.passi.split(",").filter((x) => x.endsWith("=completato")).length === i + 1 && P in cp && dopo.stato === "in_corso" && prossimo === (ID_PASSI[i + 1] ?? null), { passi: dopo.passi, prossimo });
      ruoli = [obsoleta, esegue]; // 9. l'elaborazione prosegue: il passo dopo lo esegue l'ALTRA sessione, aggiornata
    }
    const fine = foto(id, pipeline);
    atteso("A: 13 passi, 13 avvii, 13 job, nessun doppione", fine.avviati === 13 && fine.job === 13 && fine.passi.split(",").length === 13, fine);
    for (const P of ["anteprima", "contesto"]) atteso(`A: a passi tutti completati «${P}» resta rifiutato`, dettaglio(await inizia(s1, id, P)) === "PT409/passo_completato");
  }

  // ── B. Acquisizioni SIMULTANEE dello stesso passo (accodate sul blocco della riga), su tutti i 13 passi ──
  console.log("--- B. Acquisizioni simultanee dello stesso passo da due sessioni (13 passi, accodate sul blocco della riga) ---");
  {
    const { id, pipeline } = nuovaElaborazione();
    for (const [i, P] of ID_PASSI.entries()) {
      const prima = foto(id, pipeline);
      const { esiti, viste } = await conBloccoDellaRiga(id, 2, () => [inizia(s1, id, P), inizia(s2, id, P)]);
      const vinti = esiti.filter((r) => !r.error);
      const persi = esiti.filter((r) => r.error);
      const dopo = foto(id, pipeline);
      atteso(`[${String(i + 1).padStart(2)}] ${P}: due richieste in attesa sul blocco, UNA sola acquisisce, l'altra PT409 passo_in_esecuzione`,
        viste >= 2 && vinti.length === 1 && persi.length === 1 && dettaglio(persi[0]) === "PT409/passo_in_esecuzione" && dopo.avviati === prima.avviati + 1 && dopo.token === vinti[0].data, { viste, esiti: esiti.map(dettaglio) });
      const vincitore = esiti[0].error ? s2 : s1;
      await job(vincitore, pipeline, P);
      const k = await concludi(vincitore, id, vinti[0].data, P);
      atteso(`[${String(i + 1).padStart(2)}] ${P}: concluso dal vincitore; il passo dopo è il successivo`, !k.error && prossimoPasso(await passiDb(s1, id)) === (ID_PASSI[i + 1] ?? null), k.error?.message);
    }
    const fine = foto(id, pipeline);
    atteso("B: 13 avvii e 13 job in tutto (nessuna doppia esecuzione)", fine.avviati === 13 && fine.job === 13, fine);
  }

  // ── C. Simultanee su passi DIVERSI (una scheda in ritardo, una in anticipo): vince solo il passo atteso ──
  console.log("--- C. Richieste simultanee di passi diversi ---");
  {
    const { id, pipeline } = nuovaElaborazione();
    for (const [i, P] of ID_PASSI.slice(0, -1).entries()) {
      const avanti = ID_PASSI[i + 1];
      const { esiti, viste } = await conBloccoDellaRiga(id, 2, () => [inizia(s2, id, avanti), inizia(s1, id, P)]);
      const [rAvanti, rP] = esiti;
      atteso(`[${String(i + 1).padStart(2)}] ${P} contro ${avanti}: acquisisce SOLO «${P}», «${avanti}» rifiutato (PT409 non coerente o in esecuzione)`,
        viste >= 2 && !rP.error && !!rAvanti.error && ["PT409/passo_non_coerente", "PT409/passo_in_esecuzione"].includes(dettaglio(rAvanti)), { viste, P: dettaglio(rP), avanti: dettaglio(rAvanti) });
      await concludi(s1, id, rP.data, P);
    }
    atteso("C: passo saltato in avanti mai acquisito (avvii = passi conclusi)", foto(id, pipeline).avviati === 12);
  }

  // ── D. Gettone: scaduto (ripresa legittima), vecchio gettone superato, doppio clic, passi non coerenti ──
  console.log("--- D. Gettone valido, gettone scaduto, gettone superato, passi non coerenti ---");
  {
    const { id, pipeline } = nuovaElaborazione();
    const t1 = await inizia(s1, id, "contesto");
    atteso("doppio clic (stesso passo, gettone valido): PT409 passo_in_esecuzione", dettaglio(await inizia(s2, id, "contesto")) === "PT409/passo_in_esecuzione");
    atteso("passo successivo mentre uno è in esecuzione: PT409 passo_in_esecuzione", dettaglio(await inizia(s2, id, "ricerca")) === "PT409/passo_in_esecuzione");
    await job(s1, pipeline, "contesto"); // il fornitore ha lavorato, poi la sessione 1 si interrompe (nessuna chiusura)
    psql(`update public.seo_elaborazioni set in_esecuzione_fino = now() - interval '1 second' where id = '${id}'`); // gettone SCADUTO
    const t2 = await inizia(s2, id, "contesto");
    atteso("gettone scaduto (sessione interrotta): lo stesso passo si RIACQUISISCE con un gettone nuovo (ripresa legittima)", !t2.error && t2.data !== t1.data, t2.error?.message);
    const vecchio = await concludi(s1, id, t1.data, "contesto");
    atteso("il vecchio gettone non conclude più nulla (PT409; classificato «gettone superato» dall'interfaccia)", vecchio.error?.code === "PT409" && conflittoDaErrore(vecchio.error) === null, dettaglio(vecchio));
    await job(s2, pipeline, "contesto");
    const k2 = await concludi(s2, id, t2.data, "contesto");
    const f = foto(id, pipeline);
    atteso("ripresa: il passo è registrato UNA volta (un solo «completato»)", !k2.error && psql(`select count(*) from public.seo_elaborazioni_eventi where elaborazione_id = '${id}' and azione = 'passo_completato' and passo = 'contesto'`) === "1" && f.passi === "contesto=completato", f);
    atteso("LIMITAZIONE documentata: il lavoro del fornitore fatto prima dell'interruzione resta come job a sé (2 job per «contesto»), non è recuperabile né deduplicato presso il fornitore", f.job === 2, f.job);
    atteso("passo «più avanti» del prossimo: PT409 passo_non_coerente", dettaglio(await inizia(s1, id, "redazione")) === "PT409/passo_non_coerente");
    atteso("passo «più indietro» (già completato): PT409 passo_completato", dettaglio(await inizia(s1, id, "contesto")) === "PT409/passo_completato");
    atteso("passo inesistente: P0001 (passo non valido)", (await inizia(s1, id, "passo_finto")).error?.code === "P0001");
    atteso("passo nullo: P0001", (await inizia(s1, id, null as unknown as string)).error?.code === "P0001");
    const rifiuti = foto(id, pipeline);
    atteso("nessuno dei rifiuti ha creato eventi, job o gettoni", rifiuti.avviati === 2 && rifiuti.job === 2 && rifiuti.token === "-", rifiuti);
    // passo fallito → elaborazione fallita → ripresa umana → lo stesso passo si riacquisisce
    const t3 = await inizia(s1, id, "ricerca");
    await concludi(s1, id, t3.data, "ricerca", { p_esito: "fallito", p_stato: "fallita", p_dati: { errore: "collaudo" } });
    atteso("elaborazione fallita: nessun passo (P0001 stato_non_in_corso)", dettaglio(await inizia(s2, id, "ricerca")) === "P0001/stato_non_in_corso");
    const rev = Number(psql(`select revisione from public.seo_elaborazioni where id = '${id}'`));
    const rp = await s2.rpc("seo_elaborazione_riprendi", { p_id: id, p_revisione: rev });
    const t4 = await inizia(s2, id, "ricerca");
    atteso("dopo la ripresa umana il passo FALLITO si riacquisisce (ripresa legittima, non duplicazione)", !rp.error && !t4.error, rp.error?.message ?? t4.error?.message);
    await concludi(s2, id, t4.data, "ricerca");
  }

  // ── E. Stati che non ammettono passi: annullata, bloccata, sospese, budget ──
  console.log("--- E. Annullata, bloccata dall'interruttore, sospese, spesa non autorizzata ---");
  {
    const a = nuovaElaborazione();
    const ta = await inizia(s1, a.id, "contesto");
    const an = await s2.rpc("seo_elaborazione_annulla", { p_id: a.id, p_motivo: "collaudo concorrenza" });
    atteso("annullata durante un passo: la chiusura del passo in volo resta «annullata»", !an.error && (await concludi(s1, a.id, ta.data, "contesto")).error?.code === "PT409" && foto(a.id, a.pipeline).stato === "annullata");
    atteso("annullata: nessun passo (P0001 stato_non_in_corso)", dettaglio(await inizia(s1, a.id, "contesto")) === "P0001/stato_non_in_corso");

    const b = nuovaElaborazione();
    psql(`delete from public.seo_configurazione where chiave = 'interruttori'`);
    const blocco = await s1.rpc("seo_configurazione_salva", { p_chiave: "interruttori", p_revisione: null, p_valore: { bloccaElaborazioni: true } });
    if (blocco.error) throw new Error(`interruttore: ${blocco.error.message}`);
    const rb = await inizia(s1, b.id, "contesto");
    psql(`delete from public.seo_configurazione where chiave = 'interruttori'`);
    atteso("bloccata dall'interruttore: nessun passo (P0001 interruttore)", rb.error?.code === "P0001" && /interruttore/.test(rb.error.message) && foto(b.id, b.pipeline).avviati === 0, dettaglio(rb));

    for (const stato of ["in_attesa_verifica_fonti", "in_attesa_approvazione_visual", "pronta", "completata"]) {
      const s = nuovaElaborazione();
      psql(`update public.seo_elaborazioni set stato = '${stato}' where id = '${s.id}'`);
      atteso(`«${stato}» (passo non ancora autorizzato da una persona): nessun passo (P0001 stato_non_in_corso)`, dettaglio(await inizia(s2, s.id, "contesto")) === "P0001/stato_non_in_corso" && foto(s.id, s.pipeline).avviati === 0);
      psql(`update public.seo_elaborazioni set stato = 'annullata' where id = '${s.id}'`);
    }
    const c = nuovaElaborazione(0.5);
    const rc = await inizia(s1, c.id, "contesto", 0.6);
    atteso("costo previsto oltre la spesa autorizzata: P0001, nessun avvio", rc.error?.code === "P0001" && /autorizzata insufficiente/.test(rc.error.message) && foto(c.id, c.pipeline).avviati === 0, dettaglio(rc));
    atteso("classificazione dell'interfaccia: i rifiuti NON di concorrenza restano errori (non «stato aggiornato»)", conflittoDaErrore(rc.error!) === null && conflittoDaErrore(rb.error!) === null);
  }

  // pulizia del solo perimetro di questo collaudo (Supabase locale)
  psql(`delete from public.seo_job_agenti where pipeline in (select pipeline from public.seo_elaborazioni where url like '${PREFISSO}%');
        delete from public.seo_elaborazioni where url like '${PREFISSO}%';`);
  atteso("pulizia del perimetro del collaudo", psql(`select count(*) from public.seo_elaborazioni where url like '${PREFISSO}%'`) === "0");
}

main()
  .catch((e) => {
    errori.push(`eccezione: ${e instanceof Error ? e.message : String(e)}`);
    console.log(`ERRORE eccezione: ${e instanceof Error ? e.stack : String(e)}`);
  })
  .finally(() => {
    console.log(`\n${ok} controlli superati · ${errori.length} errori`);
    if (errori.length) process.exit(1);
  });
