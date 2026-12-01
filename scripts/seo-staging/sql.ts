// Esecuzione di SQL sullo STAGING per gli strumenti SEO & GEO (FASE 08 TER), tramite il client psql del container Postgres LOCALE
// (Docker): nessun programma in più da installare, la stringa di connessione arriva dalla guardia e non viene mai stampata.
// `lettura()` apre SEMPRE una transazione «read only»: qualunque scrittura fallisce. Le scritture SQL non sono previste qui
// (la migrazione la applica l'utente a mano; i dati passano dalle API con le autorizzazioni registrate).
import { execFileSync } from "node:child_process";
import { caricaStagingSeo, senzaSegreti, type CredenzialiStaging } from "./guardia";

const CONTAINER = process.env.SEO_PSQL_CONTAINER ?? "supabase_db_omnia-seo-collaudo";

export async function lettura(sql: string, c?: CredenzialiStaging): Promise<string> {
  const corpo = `begin transaction read only;\n${sql}\nrollback;`;
  // «--locale»: le stesse query sul database LOCALE del container (per provarle prima dello staging), mai in rete
  if (process.argv.includes("--locale")) return execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A", "-F", "|"], { input: corpo, encoding: "utf8", timeout: 120_000 });
  const cred = c ?? (await caricaStagingSeo());
  try {
    return execFileSync("docker", ["exec", "-i", CONTAINER, "psql", cred.dbUrl, "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A", "-F", "|"], { input: corpo, encoding: "utf8", timeout: 120_000 });
  } catch (e) {
    throw new Error(senzaSegreti(String((e as { stderr?: string }).stderr ?? (e as Error).message), cred));
  }
}

if (process.argv[1]?.endsWith("sql.ts") && process.argv[2] === "prima") void (async () => {
  // Controlli PRIMA della 0147 (sola lettura): nessun oggetto seo_*, prerequisiti presenti, proprietario e attributi del ruolo postgres.
  const r = await lettura(`
select 'tabelle_seo', count(*) from pg_class where relnamespace = 'public'::regnamespace and relname like 'seo\\_%';
select 'funzioni_seo', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%';
select 'users_role', count(*) from information_schema.columns where table_schema = 'public' and table_name = 'users' and column_name = 'role';
select 'is_admin', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'is_admin';
select 'auth_role', count(*) from pg_proc where pronamespace = 'auth'::regnamespace and proname = 'role';
select 'pgcrypto_o_gen_random_uuid', count(*) from pg_proc where proname = 'gen_random_uuid';
select 'postgres_bypassrls', rolbypassrls::text || '/' || rolsuper::text from pg_roles where rolname = 'postgres';
select 'utente_connessione', current_user;
select 'oggetti_public_non_seo', count(*) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\\_%';
select 'impronta_public_non_seo', md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\\_%';
select 'ultime_versioni_registrate', string_agg(version, ',' order by version) from (select version from supabase_migrations.schema_migrations order by version desc limit 3) v;
select 'tabelle_0144', count(*) from information_schema.columns where table_schema = 'public' and table_name = 'radar_fonti_stato';
`);
  console.log(r.trim());
})().catch((e) => {
  console.error(String((e as Error).message));
  process.exit(1);
});

if (process.argv[1]?.endsWith("sql.ts") && process.argv[2] === "dopo") void (async () => {
  // Controlli DOPO la 0147 (sola lettura). Valori attesi: quelli del collaudo locale (scripts/collaudo-sql-seo.ts).
  const r = await lettura(`
select 'tabelle_seo', count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%';
select 'tabelle_seo_senza_rls_o_force', count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%' and not (relrowsecurity and relforcerowsecurity);
select 'tabelle_seo_proprietario_non_postgres', count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\\_%' and pg_get_userbyid(relowner) <> 'postgres';
select 'tabelle_seo_privilegi_anon', count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'seo\\_%' and grantee in ('anon', 'PUBLIC');
select 'tabelle_seo_scritture_authenticated', count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'seo\\_%' and grantee = 'authenticated' and privilege_type <> 'SELECT';
select 'politiche_seo', count(*) from pg_policies where schemaname = 'public' and tablename like 'seo\\_%';
select 'funzioni_seo', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%';
select 'funzioni_seo_search_path_non_vuoto', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and not coalesce(proconfig, '{}') @> array['search_path=""'];
select 'funzioni_seo_proprietario_non_postgres', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and pg_get_userbyid(proowner) <> 'postgres';
select 'funzioni_seo_eseguibili_da_public', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and has_function_privilege('public', oid, 'execute') and exists (select 1 from aclexplode(coalesce(proacl, acldefault('f', proowner))) a where a.grantee = 0);
select 'funzioni_seo_eseguibili_da_anon', string_agg(proname, ',' order by proname) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and has_function_privilege('anon', oid, 'execute');
select 'definer_senza_controllo_eseguibili_da_authenticated', coalesce(string_agg(proname, ',' order by proname), '') from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and prosecdef and has_function_privilege('authenticated', oid, 'execute') and not (prosrc ~ 'seo_richiedi_(admin|umano)\\(\\)' or prosrc ~ 'service_role');
select 'funzioni_security_definer', count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and prosecdef;
select 'sequenze_seo_privilegi_utenti', count(*) from information_schema.role_usage_grants where object_schema = 'public' and object_name like 'seo\\_%' and grantee in ('anon', 'authenticated', 'PUBLIC');
select 'indici_seo', count(*) from pg_indexes where schemaname = 'public' and tablename like 'seo\\_%';
select 'vincoli_seo', count(*) from pg_constraint where conrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace and relname like 'seo\\_%');
select 'trigger_seo', string_agg(tgname, ',' order by tgname) from pg_trigger where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace and relname like 'seo\\_%');
select 'tabelle_moduli_futuri', count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('seo_concorrenti', 'seo_concorrenti_rilevazioni', 'seo_geo_osservazioni', 'seo_job_agenti');
select 'righe_seo_contenuti', count(*) from public.seo_contenuti;
select 'righe_seo_keyword_master_versioni', count(*) from public.seo_keyword_master_versioni;
select 'oggetti_public_non_seo', count(*) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\\_%';
select 'impronta_public_non_seo', md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\\_%';
select 'ultime_versioni_registrate', string_agg(version, ',' order by version) from (select version from supabase_migrations.schema_migrations order by version desc limit 3) v;
`);
  console.log(r.trim());
})().catch((e) => {
  console.error(String((e as Error).message));
  process.exit(1);
});
