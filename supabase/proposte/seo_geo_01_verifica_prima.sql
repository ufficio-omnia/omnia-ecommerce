-- VERIFICA PRIMA della 0147 — SOLA LETTURA (nessuna scrittura: solo SELECT). Da incollare nell'editor SQL del progetto indicato
-- nelle istruzioni, PRIMA di applicare la 0147. Restituisce UNA tabella (controllo, valore) da copiare e rimandare.
-- Valori attesi: tabelle_seo 0, funzioni_seo 0, prerequisiti 1, migrazioni del sito fino alla 0144/0145 come indicato dal coordinamento.
select * from (
  select 1 as n, 'progetto (url di supabase, se esposto)' as controllo, coalesce(current_setting('app.settings.supabase_url', true), '(non esposto)') as valore
  union all select 2, 'database corrente', current_database()
  union all select 3, 'tabelle_seo', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relname like 'seo\_%')
  union all select 4, 'funzioni_seo', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\_%')
  union all select 5, 'prerequisito public.users.role', (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'users' and column_name = 'role')
  union all select 6, 'prerequisito public.is_admin()', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'is_admin')
  union all select 7, 'prerequisito auth.role()', (select count(*)::text from pg_proc where pronamespace = 'auth'::regnamespace and proname = 'role')
  union all select 8, 'prerequisito gen_random_uuid()', (select (count(*) > 0)::text from pg_proc where proname = 'gen_random_uuid')
  union all select 9, 'ruolo postgres (bypassrls/superuser)', (select rolbypassrls::text || '/' || rolsuper::text from pg_roles where rolname = 'postgres')
  union all select 10, 'impostazione app.seo_ambiente', coalesce(nullif(current_setting('app.seo_ambiente', true), ''), '(non impostata)')
  union all select 11, 'oggetti public NON seo (numero)', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\_%')
  union all select 12, 'oggetti public NON seo (impronta)', (select md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\_%')
  union all select 13, 'registro delle migrazioni della CLI (supabase_migrations.schema_migrations)', case when to_regclass('supabase_migrations.schema_migrations') is null then 'assente: migrazioni applicate a mano' else 'presente' end
  union all select 14, 'fonte 0145 presente (tuttogare_anteprima)', (select count(*)::text from pg_constraint where pg_get_constraintdef(oid) like '%tuttogare_anteprima%')
) t order by n;
