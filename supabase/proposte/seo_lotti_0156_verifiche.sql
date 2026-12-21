-- VERIFICHE della migrazione 0156 (EDITORIAL FACTORY). Solo letture: si eseguono nell'editor SQL di Supabase PRIMA e DOPO l'applicazione
-- (staging, poi produzione), oppure dal collaudo locale (scripts/collaudo-0156-pglite.mjs), che usa le sezioni delimitate qui sotto.

-- PRIMA
-- Atteso sulla base attuale (0149 applicata, 0156 no): tabelle dei lotti ASSENTI, colonna lotto_id ASSENTE, seo_job_crea con il margine
-- automatico (nessun «margineAutorizzato»), seo_elaborazioni presente, nessun job a pagamento incerto (zero righe «incerti»).
select 'tabella seo_lotti' as controllo, to_regclass('public.seo_lotti') is not null as presente
union all select 'tabella seo_elaborazioni (0149)', to_regclass('public.seo_elaborazioni') is not null
union all select 'colonna seo_job_agenti.lotto_id', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'seo_job_agenti' and column_name = 'lotto_id')
union all select 'seo_job_crea con margineAutorizzato', coalesce((select pg_get_functiondef(p.oid) ~ 'margineAutorizzato' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'seo_job_crea' limit 1), false)
union all select 'incerti: job a pagamento falliti senza costo', exists (select 1 from public.seo_job_agenti where fornitore not in ('simulato', 'deterministico') and stato = 'fallito' and costo_effettivo_usd is null)
union all select 'seo_job_crea = versione 0149 (impronta del corpo)', (select md5(replace(prosrc, E'\r\n', E'\n')) = '3ce8ca96333d9c4c1ed5077da273de8a' from pg_proc where proname = 'seo_job_crea' and pronamespace = 'public'::regnamespace)
union all select 'seo_piano_collega = versione 0149 (impronta del corpo)', (select md5(replace(prosrc, E'\r\n', E'\n')) = 'ac368c47d9adf5c9eed551c8eb3cd625' from pg_proc where proname = 'seo_piano_collega' and pronamespace = 'public'::regnamespace);
-- DOPO
-- Atteso: ogni riga con ok = true.
select 'tabelle dei lotti' as controllo,
       (to_regclass('public.seo_lotti') is not null and to_regclass('public.seo_lotti_voci') is not null and to_regclass('public.seo_lotti_eventi') is not null
        and to_regclass('public.seo_lotti_passi') is not null and to_regclass('public.seo_pubblicazioni_programmate') is not null) as ok
union all select 'RLS forzata sulle tabelle dei lotti',
       (select bool_and(c.relrowsecurity and c.relforcerowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relname in ('seo_lotti', 'seo_lotti_voci', 'seo_lotti_eventi', 'seo_lotti_passi', 'seo_pubblicazioni_programmate'))
union all select 'policy admin e service su ogni tabella',
       (select count(*) = 10 from pg_policies where schemaname = 'public' and tablename in ('seo_lotti', 'seo_lotti_voci', 'seo_lotti_eventi', 'seo_lotti_passi', 'seo_pubblicazioni_programmate'))
union all select 'GRANT select a authenticated',
       (select bool_and(has_table_privilege('authenticated', 'public.' || t, 'select')) from unnest(array['seo_lotti', 'seo_lotti_voci', 'seo_lotti_eventi', 'seo_lotti_passi', 'seo_pubblicazioni_programmate']) t)
union all select 'nessuna scrittura diretta da authenticated',
       (select not bool_or(has_table_privilege('authenticated', 'public.' || t, 'insert') or has_table_privilege('authenticated', 'public.' || t, 'update') or has_table_privilege('authenticated', 'public.' || t, 'delete'))
          from unnest(array['seo_lotti', 'seo_lotti_voci', 'seo_lotti_eventi', 'seo_lotti_passi', 'seo_pubblicazioni_programmate']) t)
union all select 'anon senza accesso',
       (select not bool_or(has_table_privilege('anon', 'public.' || t, 'select')) from unnest(array['seo_lotti', 'seo_lotti_voci', 'seo_lotti_eventi', 'seo_lotti_passi', 'seo_pubblicazioni_programmate']) t)
union all select 'colonna seo_job_agenti.lotto_id', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'seo_job_agenti' and column_name = 'lotto_id')
union all select 'seo_job_crea: tetto del lotto e margine solo se autorizzato',
       (select pg_get_functiondef(p.oid) ~ 'margineAutorizzato' and pg_get_functiondef(p.oid) ~ 'tetto del lotto' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'seo_job_crea' limit 1)
union all select 'funzioni dei lotti eseguibili da authenticated e service_role',
       (select bool_and(has_function_privilege('authenticated', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'seo_lotto_%' or p.proname like 'seo_pubblicazione_programm%'))
union all select 'vincolo: una pagina in un solo lotto aperto', exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'seo_lotti_voci_url_aperta')
union all select 'chiave di idempotenza dei passi', exists (select 1 from pg_constraint where conrelid = 'public.seo_lotti_passi'::regclass and contype = 'u')
union all select 'seo_piano_collega ammessa anche al servizio', (select pg_get_functiondef(p.oid) ~ 'seo_richiedi_admin' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'seo_piano_collega' limit 1)
union all select 'seo_job_crea = versione 0156 (impronta del corpo)', (select md5(replace(prosrc, E'\r\n', E'\n')) = '149ab83f96a9ef95137b655f9331ba51' from pg_proc where proname = 'seo_job_crea' and pronamespace = 'public'::regnamespace)
union all select 'seo_piano_collega = versione 0156 (impronta del corpo)', (select md5(replace(prosrc, E'\r\n', E'\n')) = '487eafffbddda714aab9d0b28093c938' from pg_proc where proname = 'seo_piano_collega' and pronamespace = 'public'::regnamespace);
-- FINE
