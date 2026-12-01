// Esecuzione di SQL sullo STAGING per gli strumenti SEO & GEO (FASE 08 TER), tramite il client psql del container Postgres LOCALE
// (Docker): nessun programma in più da installare, la stringa di connessione arriva dalla guardia e non viene mai stampata.
// `lettura()` apre SEMPRE una transazione «read only»: qualunque scrittura fallisce. Le scritture SQL non sono previste qui
// (la migrazione la applica l'utente a mano; i dati passano dalle API con le autorizzazioni registrate).
import { execFileSync } from "node:child_process";
import { caricaStagingSeo, senzaSegreti, type CredenzialiStaging } from "./guardia";

const CONTAINER = process.env.SEO_PSQL_CONTAINER ?? "supabase_db_omnia-seo-collaudo";

export async function lettura(sql: string, c?: CredenzialiStaging): Promise<string> {
  const cred = c ?? (await caricaStagingSeo());
  const corpo = `begin transaction read only;\n${sql}\nrollback;`;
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
