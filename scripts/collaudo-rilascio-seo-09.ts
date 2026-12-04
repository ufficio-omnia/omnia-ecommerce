// Collaudo LOCALE del RILASCIO SEO & GEO FASE 09 (AUT-6A): prova a vuoto, sul Supabase LOCALE isolato (Docker, nessun dato reale), di
// tutti i passi che il titolare eseguirà a mano sullo staging (AUT-6B) e in produzione (AUT-6D). Non fa parte della batteria (serve Docker).
//
//   npx tsx scripts/collaudo-rilascio-seo-09.ts
//
// Scenari:
//   S1 installazione pulita «come dovrà essere lo staging»: 0147 definitiva + pulizia + ambiente staging → impronte di riferimento;
//   S2 riallineamento dello staging «com'è oggi»: 0147 ORIGINALE (056ac40) + correzione (fe16a0d), con dati → verifica del riallineamento
//      (prima) → 0147 definitiva → pulizia → ambiente staging → verifica (dopo): impronte = S1, dati e altri moduli intatti;
//      poi 0149 PRIMA → 0149 (due volte) → DOPO; ripristino selettivo 09 → PRIMA uguale → 0149 di nuovo;
//   S3 produzione simulata: 0147 definitiva + ambiente produzione → PRIMA → 0149 → DOPO (28/87, nessuna pulizia), file dello staging e
//      pulizia RIFIUTATI.
// Alla fine il DB locale torna nello stato consueto dei collaudi (0147 + pulizia + 0149, ambiente non dichiarato).
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CONTAINER = process.env.SEO_COLLAUDO_CONTAINER ?? "supabase_db_omnia-seo-collaudo";
if (!/^supabase_db_omnia-seo-collaudo$/.test(CONTAINER)) {
  console.error("Collaudo del rilascio: ammesso solo il contenitore locale supabase_db_omnia-seo-collaudo.");
  process.exit(2);
}
const RADICE = path.join(__dirname, "..");
let ok = 0;
const errori: string[] = [];
function atteso(nome: string, cond: boolean, dettaglio?: unknown) {
  if (cond) {
    ok++;
    console.log(`ok     ${nome}`);
  } else {
    errori.push(nome);
    console.log(`ERRORE ${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 600)}`}`);
  }
}
function psql(sql: string): string {
  return execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"], { input: sql, encoding: "utf8" });
}
const leggi = (rel: string) => fs.readFileSync(path.join(RADICE, rel), "utf8");
const applica = (rel: string) => psql(leggi(rel));
const git = (rif: string) => execFileSync("git", ["-c", "core.autocrlf=false", "show", rif], { cwd: RADICE, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const sha = (t: string) => crypto.createHash("sha256").update(t, "utf8").digest("hex");
function rifiuta(sql: string): string {
  try {
    psql(sql);
    return "(accettato)";
  } catch (e) {
    return String((e as { stderr?: string }).stderr ?? e);
  }
}

type Riga = { n: number; controllo: string; valore: string; a: string; b: string };
function righe(rel: string): Map<number, Riga> {
  const m = new Map<number, Riga>();
  for (const l of applica(rel).split("\n").filter((x) => /^\d+\|/.test(x))) {
    const p = l.split("|");
    // i campi testuali non contengono «|»: n | controllo | valore | atteso_prima/atteso | atteso_dopo/esito
    m.set(Number(p[0]), { n: Number(p[0]), controllo: p[1], valore: p[2], a: p[3], b: p[4] });
  }
  return m;
}

function azzera() {
  // SOLO nel DB locale: i contenuti lasciati dai collaudi precedenti fermerebbero (giustamente) il ripristino 09
  psql(`do $$ begin if to_regclass('public.seo_contenuti') is not null then execute 'truncate public.seo_contenuti cascade'; end if; end $$;`);
  applica("supabase/proposte/seo_geo_09_rollback.sql");
  applica("supabase/proposte/seo_geo_01_rollback.sql");
  psql("drop table if exists public.seo_concorrenti_rilevazioni, public.seo_concorrenti, public.seo_geo_osservazioni, public.seo_job_agenti cascade;");
  const resto = psql(`select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname like 'seo\\_%' and relkind = 'r'`).trim()
    + "/" + psql(`select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%'`).trim();
  if (resto !== "0/0") throw new Error(`azzeramento incompleto: ${resto}`);
}

// Verifica PRIMA e DOPO della 0149: tutte le righe «ok/DIVERSO» devono essere «ok»
function verifica09(rel: string, etichetta: string) {
  const r = righe(rel);
  const diversi = [...r.values()].filter((x) => x.b === "DIVERSO").map((x) => `${x.n} ${x.controllo}: ${x.valore} ≠ ${x.a}`);
  atteso(`${etichetta}: ogni riga «ok» (${[...r.values()].filter((x) => x.b === "ok").length} righe)`, diversi.length === 0 && r.size > 0, diversi);
  return r;
}

// Definizione completa di una funzione (per modificarla e poi ripristinarla identica) ed esecuzione di una definizione.
const definizione = (f: string) => psql(`select pg_get_functiondef('public.${f}'::regproc)`).replace(/\n$/, "");
const ridefinisci = (def: string) => psql(`${def};`);
const dopo = () => righe("supabase/proposte/seo_geo_09_verifica_dopo.sql");

/** AUT-6C: riga 23 della DOPO = riga 10 della PRIMA, con prove negative (funzione 0147 modificata, funzione inattesa, a capo CR, 0149 modificata). */
function confrontoFunzioni(prima: Map<number, Riga>, ambiente: string) {
  const rif = prima.get(10)!.valore;
  let d = dopo();
  atteso(`${ambiente}: DOPO riga 23 = PRIMA riga 10 (funzioni della 0147 invariate, nessun falso positivo dalle 59 della 0149)`, d.get(23)?.valore === rif, [d.get(23)?.valore, rif]);
  atteso(`${ambiente}: DOPO riga 30 «ok» (codice delle 59 funzioni della 0149 = file)`, d.get(30)?.b === "ok", d.get(30));
  atteso(`${ambiente}: DOPO riga 31 «ok» (nessuna funzione inattesa)`, d.get(31)?.b === "ok" && d.get(31)?.valore === "", d.get(31));

  // 1) una funzione della 0147 modificata (un solo commento nel corpo) → riga 23 diversa; ripristino identico → di nuovo uguale
  const orig0147 = definizione("seo_richiedi_admin");
  ridefinisci(orig0147.replace("$function$\n", "$function$\n-- modifica di prova del collaudo\n"));
  d = dopo();
  atteso(`${ambiente}: funzione della 0147 modificata → riga 23 DIVERSA dalla PRIMA`, d.get(23)?.valore !== rif, d.get(23)?.valore);
  atteso(`${ambiente}: funzione della 0147 modificata → riga 30 resta «ok» (riguarda solo la 0149)`, d.get(30)?.b === "ok");
  ridefinisci(orig0147);
  atteso(`${ambiente}: funzione della 0147 ripristinata → riga 23 di nuovo = PRIMA`, dopo().get(23)?.valore === rif);

  // 2) una funzione seo_* inattesa → riga 23 diversa, riga 31 la nomina, riga 7 DIVERSO
  psql(`create function public.seo_estranea_di_prova() returns integer language sql set search_path = '' as $$ select 1 $$;`);
  d = dopo();
  atteso(`${ambiente}: funzione inattesa → riga 23 DIVERSA, riga 31 DIVERSO con il nome, riga 7 DIVERSO`,
    d.get(23)?.valore !== rif && d.get(31)?.b === "DIVERSO" && d.get(31)?.valore === "seo_estranea_di_prova" && d.get(7)?.b === "DIVERSO", [d.get(23)?.valore, d.get(31), d.get(7)?.b]);
  psql("drop function public.seo_estranea_di_prova();");
  atteso(`${ambiente}: funzione inattesa tolta → riga 23 = PRIMA, riga 31 «ok»`, (d = dopo()).get(23)?.valore === rif && d.get(31)?.b === "ok");

  // 3) a capo CR in una funzione della 0149 (come la copia dagli appunti di Windows) → riga 30 resta «ok», riga 32 li conta
  const orig0149 = definizione("seo_tipo_da_url");
  ridefinisci(orig0149.replace(/\n/g, "\r\n"));
  d = dopo();
  atteso(`${ambiente}: a capo CR in una funzione della 0149 → riga 30 resta «ok» (CR ignorati), riga 32 = 1, riga 23 = PRIMA`,
    d.get(30)?.b === "ok" && d.get(32)?.valore === "1" && d.get(23)?.valore === rif, [d.get(30), d.get(32)?.valore]);
  // 4) la stessa funzione con una modifica VERA (oltre ai CR) → riga 30 DIVERSO: i CR non nascondono le modifiche sostanziali
  ridefinisci(orig0149.replace("$function$\n", "$function$\n-- modifica di prova del collaudo\n").replace(/\n/g, "\r\n"));
  atteso(`${ambiente}: funzione della 0149 modificata davvero (con CR) → riga 30 DIVERSO`, dopo().get(30)?.b === "DIVERSO");
  ridefinisci(orig0149);
  d = dopo();
  atteso(`${ambiente}: funzione della 0149 ripristinata → riga 30 «ok», riga 32 = 0`, d.get(30)?.b === "ok" && d.get(32)?.valore === "0", [d.get(30), d.get(32)?.valore]);
}

// AUT-6C BIS: lo staging ha la 0149 PRECEDENTE (applicata con AUT-6B, commit c2106fb, SHA-256 fb66db1c…). Si riallinea sostituendo la
// SOLA funzione seo_elaborazione_passo_inizia con i 3 script del titolare; il ripristino della sola funzione è provato a parte.
const BIS = {
  prima: "supabase/proposte/seo_geo_09_bis_staging_1_verifica_prima.sql",
  sostituzione: "supabase/proposte/seo_geo_09_bis_staging_2_sostituzione.sql",
  dopo: "supabase/proposte/seo_geo_09_bis_staging_3_verifica_dopo.sql",
  ripristino: "supabase/proposte/seo_geo_09_bis_staging_ripristino.sql",
};
const ALTRE_FUNZIONI = `select md5(string_agg(proname || '(' || pg_get_function_identity_arguments(oid) || '):' || md5(replace(prosrc, chr(13), '')) || ':' || prosecdef::text || ':' || coalesce(proacl::text, '-'), ',' order by proname, pg_get_function_identity_arguments(oid)))
  from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and proname <> 'seo_elaborazione_passo_inizia'`;
const COLONNE = `select md5(string_agg(table_name || '.' || column_name || ':' || data_type || ':' || coalesce(column_default, '-'), ',' order by table_name, ordinal_position)) from information_schema.columns where table_schema = 'public' and table_name like 'seo\\_%'`;
function riallineamentoBis(p1: Map<number, Riga>) {
  console.log("--- S2 BIS (AUT-6C BIS): staging con la 0149 PRECEDENTE → sostituzione della sola funzione ---");
  const vecchia = git("c2106fb:supabase/migrations/0149_seo_geo_crescita.sql");
  atteso("0149 applicata allo staging con AUT-6B (c2106fb): SHA-256 fb66db1c…", sha(vecchia) === "fb66db1c1f93bc52652baf7b1b6fecb8fbb3c8939d3ec36c9dea326ed12ff8e0", sha(vecchia));
  psql(vecchia);
  const d0 = righe("supabase/proposte/seo_geo_09_verifica_dopo.sql");
  atteso("staging com'è oggi: DOPO riga 30 «DIVERSO» con l'impronta della versione AUT-6B (0089464…)", d0.get(30)?.b === "DIVERSO" && d0.get(30)?.valore === "0089464106ef735a0573e8d985ac949d", d0.get(30));
  verifica09(BIS.prima, "BIS passo 1 (PRIMA) sullo staging com'è oggi");
  const altre = psql(ALTRE_FUNZIONI).trim();
  const colonne = psql(COLONNE).trim();
  const tabelle = psql(`select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%'`).trim();

  // guardie: corpo inatteso, passo in esecuzione
  const def = definizione("seo_elaborazione_passo_inizia");
  ridefinisci(def.replace("begin\n", "begin\n  -- modifica estranea di prova\n"));
  atteso("BIS sostituzione: corpo inatteso → RIFIUTATA, nessuna modifica", /corpo della funzione inatteso/.test(rifiuta(leggi(BIS.sostituzione))) && definizione("seo_elaborazione_passo_inizia").includes("modifica estranea di prova"));
  ridefinisci(def);
  psql(`insert into public.seo_elaborazioni (url, tipo, origine, contesto, impronta_contesto, stato, token, in_esecuzione_fino, creato_da)
        values ('/approfondimenti/collaudo-bis-in-volo', 'approfondimento', 'piano', '{}', repeat('d', 64), 'in_corso', gen_random_uuid(), now() + interval '5 minutes', 'collaudo')`);
  atteso("BIS sostituzione: con un passo in esecuzione → RIFIUTATA", /in esecuzione/.test(rifiuta(leggi(BIS.sostituzione))) && psql(ALTRE_FUNZIONI).trim() === altre && /0089464/.test(righe("supabase/proposte/seo_geo_09_verifica_dopo.sql").get(30)!.valore));
  psql(`delete from public.seo_elaborazioni where url = '/approfondimenti/collaudo-bis-in-volo'`);

  // la sostituzione, incollata con gli a capo CR della copia dagli appunti di Windows, poi rieseguita (idempotente)
  for (const [giro, testo] of [["con a capo CR", leggi(BIS.sostituzione).replace(/\n/g, "\r\n")], ["rieseguita", leggi(BIS.sostituzione)]] as const) {
    let esito = "ok";
    try {
      psql(testo);
    } catch (e) {
      esito = String((e as { stderr?: string }).stderr ?? e).slice(0, 500);
    }
    atteso(`BIS passo 2 (sostituzione ${giro}) senza errori`, esito === "ok", esito);
  }
  verifica09(BIS.dopo, "BIS passo 3 (DOPO)");
  const d1 = verifica09("supabase/proposte/seo_geo_09_verifica_dopo.sql", "BIS: DOPO completo della 0149 (riga 30 = 145fcf5c…)");
  atteso("BIS: DOPO riga 23 = PRIMA riga 10 (funzioni della 0147 invariate)", d1.get(23)?.valore === p1.get(10)?.valore);
  atteso("BIS: le altre 88 funzioni seo_* identiche (corpo, definer, privilegi), tabelle e colonne invariate",
    psql(ALTRE_FUNZIONI).trim() === altre && psql(COLONNE).trim() === colonne && tabelle === "39", [tabelle]);

  // ripristino della sola funzione (solo su autorizzazione): torna la versione AUT-6B, poi di nuovo la corretta
  applica(BIS.ripristino);
  verifica09(BIS.prima, "BIS ripristino: di nuovo la versione AUT-6B (PRIMA tutta «ok»)");
  atteso("BIS ripristino: altre funzioni invariate", psql(ALTRE_FUNZIONI).trim() === altre);
  applica(BIS.sostituzione);
  verifica09(BIS.dopo, "BIS: sostituzione dopo il ripristino");
}

async function main() {
  const orig0147 = git("056ac40:supabase/migrations/0147_seo_console_operativa.sql");
  const corr = git("fe16a0d:supabase/proposte/seo_geo_01_correzione_conflitto.sql");
  atteso("0147 ORIGINALE dello staging (056ac40): SHA-256 8a259136…", sha(orig0147).startsWith("8a259136"), sha(orig0147));
  atteso("correzione applicata allo staging (fe16a0d): SHA-256 dedad409…", sha(corr).startsWith("dedad409"), sha(corr));

  console.log("--- S1: installazione pulita come dovrà essere lo staging (riferimento) ---");
  azzera();
  applica("supabase/migrations/0147_seo_console_operativa.sql");
  applica("supabase/proposte/seo_geo_01_pulizia_collaudo.sql");
  applica("supabase/proposte/seo_geo_01_staging_ambiente.sql");
  const rif = righe("supabase/proposte/seo_geo_01_riallineamento_verifica.sql");
  const improntaFunzioni = rif.get(10)!.valore;
  const improntaColonne = rif.get(11)!.valore;
  console.log(`       impronta funzioni = ${improntaFunzioni} · impronta colonne = ${improntaColonne}`);
  atteso("le impronte attese scritte nella verifica del riallineamento (righe 10 e 11) sono quelle dell'installazione pulita", rif.get(10)!.b === improntaFunzioni && rif.get(11)!.b === improntaColonne, [rif.get(10)!.b, rif.get(11)!.b]);

  console.log("--- S2: riallineamento dello staging com'è oggi ---");
  azzera();
  psql(orig0147);
  psql(corr);
  // dati finti come quelli dello staging: devono restare identici
  psql(`insert into public.seo_google_cache (chiave, api, dati) values ('collaudo-riallineamento-1', 'ga4', '{"x":1}'), ('collaudo-riallineamento-2', 'sitemaps', null);`);
  const prima = righe("supabase/proposte/seo_geo_01_riallineamento_verifica.sql");
  for (const [n, x] of prima) {
    if (x.a !== "registrare") atteso(`riallineamento PRIMA riga ${n} (${x.controllo.slice(0, 60)}) = ${x.a}`, x.valore === x.a, x.valore);
  }
  // l'ambiente staging NON si può dichiarare prima della 0147 definitiva (la tabella non esiste): il passo 3 fallisce, non fa danni
  atteso("passo 3 eseguito per sbaglio prima del passo 1: si ferma con un errore", !/accettato/.test(rifiuta(leggi("supabase/proposte/seo_geo_01_staging_ambiente.sql"))));
  for (const giro of [1, 2]) {
    let esito = "ok";
    try {
      applica("supabase/migrations/0147_seo_console_operativa.sql");
      applica("supabase/proposte/seo_geo_01_pulizia_collaudo.sql");
      applica("supabase/proposte/seo_geo_01_staging_ambiente.sql");
    } catch (e) {
      esito = String((e as { stderr?: string }).stderr ?? e).slice(0, 500);
    }
    atteso(`riallineamento in 3 passi senza errori (giro ${giro}: idempotente)`, esito === "ok", esito);
  }
  const dopo = righe("supabase/proposte/seo_geo_01_riallineamento_verifica.sql");
  for (const [n, x] of dopo) {
    if (n === 10) atteso("riallineamento DOPO riga 10: impronta delle funzioni = installazione pulita", x.valore === improntaFunzioni, x.valore);
    else if (n === 11) atteso("riallineamento DOPO riga 11: impronta delle colonne = installazione pulita", x.valore === improntaColonne, x.valore);
    else if (x.b === "= PRIMA") atteso(`riallineamento DOPO riga ${n} (${x.controllo.slice(0, 50)}) = PRIMA`, x.valore === prima.get(n)!.valore, [x.valore, prima.get(n)!.valore]);
    else atteso(`riallineamento DOPO riga ${n} (${x.controllo.slice(0, 60)}) = ${x.b}`, x.valore === x.b, x.valore);
  }
  atteso("dati di seo_google_cache intatti", psql("select string_agg(chiave || ':' || coalesce(dati::text, '-'), ',' order by chiave) from public.seo_google_cache").trim() === 'collaudo-riallineamento-1:{"x": 1},collaudo-riallineamento-2:-');
  atteso("ambiente staging: la produzione non si dichiara più sopra (riga immutabile? no: 'staging' resta, il file produzione non cambia nulla)",
    (applica("supabase/proposte/seo_geo_01_produzione_ambiente.sql"), psql("select public.seo_ambiente()").trim()) === "staging");

  console.log("--- S2: 0149 sullo staging riallineato ---");
  const p1 = verifica09("supabase/proposte/seo_geo_09_verifica_prima.sql", "0149 PRIMA (staging)");
  atteso("0149 PRIMA: 30 funzioni e 2 di pulizia sullo staging", p1.get(5)?.valore === "30" && p1.get(6)?.valore === "2", [p1.get(5)?.valore, p1.get(6)?.valore]);
  for (const giro of [1, 2]) {
    let esito = "ok";
    try {
      applica("supabase/migrations/0149_seo_geo_crescita.sql");
    } catch (e) {
      esito = String((e as { stderr?: string }).stderr ?? e).slice(0, 500);
    }
    atteso(`0149 senza errori (giro ${giro}: idempotente)`, esito === "ok", esito);
  }
  const d1 = verifica09("supabase/proposte/seo_geo_09_verifica_dopo.sql", "0149 DOPO (staging)");
  atteso("0149 DOPO: 89 funzioni sullo staging (87 + 2 di pulizia)", d1.get(7)?.valore === "89", d1.get(7)?.valore);
  for (const [n, np] of [[21, 8], [22, 9]] as const) atteso(`0149 DOPO riga ${n} = PRIMA riga ${np}`, d1.get(n)?.valore === p1.get(np)?.valore, [d1.get(n)?.valore, p1.get(np)?.valore]);
  // AUT-6C: la riga 23 della DOPO (funzioni della 0147 invariate) si confronta con la riga 10 della PRIMA; le prove negative mostrano che il
  // controllo fallisce davvero quando cambia una funzione preesistente o ne compare una inattesa, e che gli a capo CR non lo ingannano.
  confrontoFunzioni(p1, "staging");
  riallineamentoBis(p1);

  console.log("--- S2: ripristino selettivo della 09 e riapplicazione ---");
  applica("supabase/proposte/seo_geo_09_rollback.sql");
  const p2 = verifica09("supabase/proposte/seo_geo_09_verifica_prima.sql", "dopo il ripristino 09: PRIMA di nuovo");
  for (const n of [8, 9, 10]) atteso(`dopo il ripristino 09: riga ${n} uguale alla prima PRIMA`, p2.get(n)?.valore === p1.get(n)?.valore, [p2.get(n)?.valore, p1.get(n)?.valore]);
  applica("supabase/migrations/0149_seo_geo_crescita.sql");
  verifica09("supabase/proposte/seo_geo_09_verifica_dopo.sql", "0149 riapplicata: DOPO");

  console.log("--- S3: produzione simulata ---");
  azzera();
  applica("supabase/migrations/0147_seo_console_operativa.sql");
  applica("supabase/proposte/seo_geo_01_produzione_ambiente.sql");
  atteso("produzione: il file dello staging è RIFIUTATO", /PRODUZIONE/.test(rifiuta(leggi("supabase/proposte/seo_geo_01_staging_ambiente.sql"))));
  atteso("produzione: la pulizia di collaudo è RIFIUTATA", !/accettato/.test(rifiuta(leggi("supabase/proposte/seo_geo_01_pulizia_collaudo.sql"))));
  const p3 = verifica09("supabase/proposte/seo_geo_09_verifica_prima.sql", "0149 PRIMA (produzione)");
  atteso("0149 PRIMA produzione: 28 funzioni, 0 di pulizia, ambiente produzione", p3.get(5)?.valore === "28" && p3.get(6)?.valore === "0" && p3.get(13)?.valore === "produzione", [p3.get(5)?.valore, p3.get(6)?.valore, p3.get(13)?.valore]);
  atteso("0149 PRIMA produzione: registro delle migrazioni letto senza errori", typeof p3.get(7)?.valore === "string", p3.get(7));
  applica("supabase/migrations/0149_seo_geo_crescita.sql");
  const d3 = verifica09("supabase/proposte/seo_geo_09_verifica_dopo.sql", "0149 DOPO (produzione)");
  atteso("0149 DOPO produzione: 39 tabelle seo_*, 87 funzioni, nessuna pulizia",
    psql(`select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%'`).trim() === "39" && d3.get(7)?.valore === "87" && d3.get(16)?.valore === "0",
    [d3.get(7)?.valore, d3.get(16)?.valore]);
  for (const [n, np] of [[21, 8], [22, 9]] as const) atteso(`produzione: DOPO riga ${n} = PRIMA riga ${np}`, d3.get(n)?.valore === p3.get(np)?.valore);
  confrontoFunzioni(p3, "produzione");
  for (const [nome, f] of Object.entries(BIS).filter(([k]) => k === "sostituzione" || k === "ripristino"))
    atteso(`produzione: lo script BIS di ${nome} dello staging è RIFIUTATO`, /SOLO per lo staging/.test(rifiuta(leggi(f))));
  atteso("produzione: verifica BIS passo 3 — riga 1 «DIVERSO» (ambiente produzione)", righe(BIS.dopo).get(1)?.b === "DIVERSO");

  console.log("--- Ritorno allo stato consueto del DB locale ---");
  azzera();
  applica("supabase/migrations/0147_seo_console_operativa.sql");
  applica("supabase/proposte/seo_geo_01_pulizia_collaudo.sql");
  applica("supabase/migrations/0149_seo_geo_crescita.sql");
  psql("notify pgrst, 'reload schema';");

  console.log("--- Impronte SHA-256 dei file del rilascio ---");
  for (const f of [
    "supabase/proposte/seo_geo_01_riallineamento_verifica.sql",
    "supabase/migrations/0147_seo_console_operativa.sql",
    "supabase/proposte/seo_geo_01_pulizia_collaudo.sql",
    "supabase/proposte/seo_geo_01_staging_ambiente.sql",
    "supabase/proposte/seo_geo_01_produzione_ambiente.sql",
    "supabase/proposte/seo_geo_09_verifica_prima.sql",
    "supabase/migrations/0149_seo_geo_crescita.sql",
    "supabase/proposte/seo_geo_09_verifica_dopo.sql",
    "supabase/proposte/seo_geo_09_rollback.sql",
    "supabase/proposte/seo_geo_01_rollback.sql",
    ...Object.values(BIS),
  ]) console.log(`       ${sha(leggi(f))}  ${f}`);

  console.log(`\n${ok} controlli superati · ${errori.length} errori`);
  for (const e of errori) console.log(`  ✗ ${e}`);
  process.exit(errori.length ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
