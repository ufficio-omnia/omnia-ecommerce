// Collaudo REALE della proposta SQL SEO & GEO FASE 09 (supabase/proposte/seo_geo_09_crescita.sql) sul Supabase LOCALE isolato (Docker,
// nessun dato reale). Non fa parte della batteria (serve Docker acceso).
//
//   SEO_COLLAUDO_SUPABASE_URL=http://127.0.0.1:54321 SEO_COLLAUDO_ANON_KEY=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/collaudo-sql-seo-09.ts
//
// GUARDIA: solo indirizzi locali. Installa la 0147 definitiva + la pulizia di collaudo + la FASE 09 (due volte: idempotenza) e prova, con
// sessioni VERE (anon, cliente, amministratore, service_role): RLS/FORCE, privilegi, funzioni d'appoggio, autore dalla sessione, solo
// persone per le configurazioni, concorrenza, collegamenti piano↔CMS, sicurezza generale delle funzioni (search_path, PUBLIC).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_DB = process.env.SEO_COLLAUDO_SUPABASE_URL ?? "";
const ANON = process.env.SEO_COLLAUDO_ANON_KEY ?? "";
const SERVICE = process.env.SEO_COLLAUDO_SERVICE_KEY ?? "";
const CONTAINER = process.env.SEO_COLLAUDO_CONTAINER ?? "supabase_db_omnia-seo-collaudo";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_DB) || !ANON || !SERVICE) {
  console.error("Collaudo SQL FASE 09: serve il Supabase LOCALE (http://127.0.0.1:porta) e le sue chiavi. Nessun altro indirizzo è ammesso.");
  process.exit(2);
}

let ok = 0;
const errori: string[] = [];
export function atteso(nome: string, cond: boolean, dettaglio?: unknown) {
  if (cond) {
    ok++;
    console.log(`ok     ${nome}`);
  } else {
    errori.push(nome);
    console.log(`ERRORE ${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 300)}`}`);
  }
}
const RADICE = path.join(__dirname, "..");
export function psql(sql: string): string {
  return execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"], { input: sql, encoding: "utf8" });
}
const applica = (rel: string) => psql(fs.readFileSync(path.join(RADICE, rel), "utf8"));
const client = (chiave: string, token?: string) =>
  createClient(URL_DB, chiave, { auth: { persistSession: false, autoRefreshToken: false }, global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined });

async function utente(service: SupabaseClient, email: string, password: string, admin: boolean): Promise<string> {
  const esistente = (await service.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email);
  const id = esistente?.id ?? (await service.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
  await service.from("users").update({ role: admin ? "admin" : "cliente" }).eq("id", id);
  const s = await client(ANON).auth.signInWithPassword({ email, password });
  if (!s.data.session) throw new Error(`accesso di collaudo non riuscito per ${email}`);
  return s.data.session.access_token;
}

export type Contesto = { service: SupabaseClient; admin: SupabaseClient; cliente: SupabaseClient; anon: SupabaseClient };

async function main() {
  console.log("--- Installazione: 0147 definitiva + pulizia di collaudo + FASE 09 (due volte: idempotenza) ---");
  applica("supabase/proposte/seo_geo_01_rollback.sql");
  psql("drop table if exists public.seo_concorrenti_rilevazioni, public.seo_concorrenti, public.seo_geo_osservazioni, public.seo_job_agenti cascade;");
  psql(fs.readFileSync(path.join(RADICE, "supabase/proposte/seo_geo_09_rollback.sql"), "utf8"));
  for (const giro of [1, 2]) {
    let esito = "ok";
    try {
      applica("supabase/migrations/0147_seo_console_operativa.sql");
      applica("supabase/proposte/seo_geo_01_pulizia_collaudo.sql");
      applica("supabase/proposte/seo_geo_09_crescita.sql");
    } catch (e) {
      esito = String((e as { stderr?: string }).stderr ?? e).slice(0, 400);
    }
    atteso(`installazione senza errori (giro ${giro})`, esito === "ok", esito);
  }
  psql("notify pgrst, 'reload schema';");
  await new Promise((r) => setTimeout(r, 1500));
  const service = client(SERVICE);
  const tAdmin = await utente(service, "admin-seo@collaudo.invalid", "collaudo-Admin-2026!", true);
  const tCliente = await utente(service, "cliente-seo@collaudo.invalid", "collaudo-Cliente-2026!", false);
  const c: Contesto = { service, admin: client(ANON, tAdmin), cliente: client(ANON, tCliente), anon: client(ANON) };

  console.log("--- Sicurezza generale delle tabelle e delle funzioni seo_* (0147 + FASE 09) ---");
  const tabelle = psql(`select string_agg(relname, ',' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%'`).trim().split(",");
  const senzaForce = psql(`select coalesce(string_agg(relname, ','), '') from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%' and not (relrowsecurity and relforcerowsecurity)`).trim();
  atteso(`RLS attivata e forzata su tutte le ${tabelle.length} tabelle seo_*`, senzaForce === "", senzaForce);
  atteso("anon e PUBLIC: nessun privilegio su nessuna tabella seo_*", psql(`select count(*) from information_schema.role_table_grants where table_name like 'seo\\_%' and grantee in ('anon','PUBLIC')`).trim() === "0");
  atteso("authenticated: solo SELECT sulle tabelle seo_*", psql(`select count(*) from information_schema.role_table_grants where table_name like 'seo\\_%' and grantee = 'authenticated' and privilege_type <> 'SELECT'`).trim() === "0");
  atteso("funzioni seo_*: search_path vuoto ovunque", psql(`select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and not coalesce(proconfig, '{}') @> array['search_path=""']`).trim() === "0");
  atteso("funzioni seo_*: nessun EXECUTE al ruolo PUBLIC", psql(`select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and exists (select 1 from aclexplode(coalesce(proacl, acldefault('f', proowner))) a where a.grantee = 0)`).trim() === "0");
  const scoperte = psql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and prosecdef and has_function_privilege('authenticated', oid, 'execute') and not (prosrc ~ 'seo_richiedi_(admin|umano)\\(\\)' or prosrc ~ 'service_role')`).trim();
  // le funzioni di LETTURA PUBBLICA del sito sono 3 (FASE 09: + seo_trasferimenti_attivi, senza bozze, autori né revisioni)
  const PUBBLICHE = "seo_cms_disabilitato,seo_cms_elenco_pubblicati,seo_cms_pubblicato,seo_trasferimenti_attivi,seo_visual_pubblico";
  atteso("authenticated non esegue funzioni definer SENZA controllo del chiamante (salvo le 5 di lettura pubblica) — il difetto della 08 TER non si ripete", scoperte === PUBBLICHE, scoperte);
  const anonEsegue = psql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and has_function_privilege('anon', oid, 'execute')`).trim();
  atteso("anon esegue SOLO le 5 funzioni di lettura pubblica", anonEsegue === PUBBLICHE, anonEsegue);
  const sequenze = psql(`select count(*) from information_schema.role_usage_grants where object_name like 'seo\\_%' and grantee in ('anon','authenticated','PUBLIC')`).trim();
  atteso("sequenze seo_*: nessun privilegio per anon/authenticated", sequenze === "0", sequenze);

  const moduli = await import("./collaudo-sql-seo-09-moduli");
  await moduli.provaMarchio(c, atteso, psql);
  await moduli.provaPiano(c, atteso, psql);
  await moduli.provaTipologie(c, atteso, psql);
  await moduli.provaTrasferimento(c, atteso, psql);
  await moduli.provaConcorrenti(c, atteso, psql);
  await moduli.provaRankTracker(c, atteso, psql);
  await moduli.provaAutorevolezzaGeo(c, atteso, psql);
  await moduli.provaMotoreCrescita(c, atteso, psql);
  await moduli.provaCrescita09Bis(c, atteso, psql);
  await moduli.provaTer09(c, atteso, psql);
  await moduli.provaOrchestrazione(c, atteso, psql);

  console.log("--- Ripristino della FASE 09: toglie SOLO i suoi oggetti ---");
  let fermato = false;
  try {
    applica("supabase/proposte/seo_geo_09_rollback.sql");
  } catch (e) {
    fermato = /tipologie della FASE 09/.test(String((e as { stderr?: string }).stderr ?? e));
  }
  atteso("ripristino FERMATO finché esistono contenuti delle tipologie nuove (nessuna perdita silenziosa)", fermato);
  // pulizia dei soli dati di collaudo (anche la copia trasferita, marcata di collaudo qui), poi il ripristino vero
  psql("update public.seo_contenuti set collaudo = true where url like '/collaudo-%';");
  await c.service.rpc("seo_pulizia_collaudo");
  // oggetti della FASE 09 = quelli che il ripristino deve togliere (tabelle, indici, sequenze con questi prefissi)
  const fase09 = `relname like 'seo\_query\_marchio%' or relname like 'seo\_piano\_voci%'${moduli.PREFISSI_FASE09.map((p) => ` or relname like '${p}%'`).join("")}`;
  const prima = psql(`select md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and not (${fase09})`).trim();
  applica("supabase/proposte/seo_geo_09_rollback.sql");
  const dopo = psql(`select md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace`).trim();
  atteso("ripristino: tutti gli altri oggetti (0147 compresa) identici", prima === dopo, { prima, dopo });
  applica("supabase/proposte/seo_geo_09_crescita.sql");
  psql("notify pgrst, 'reload schema';");
  atteso("riapplicazione dopo il ripristino riuscita", psql(`select count(*) from pg_class where relname = 'seo_piano_voci'`).trim() === "1");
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
