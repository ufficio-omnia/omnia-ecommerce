-- VERIFICA DEL RIALLINEAMENTO DELLO STAGING ALLA 0147 DEFINITIVA — SOLA LETTURA (solo SELECT), FASE 09 RELEASE.
-- Da incollare nell'editor SQL dello STAGING (ryawdldqiumqsskrnyps) due volte: PRIMA del riallineamento e DOPO i tre passi
-- (0147 definitiva → seo_geo_01_pulizia_collaudo.sql → seo_geo_01_staging_ambiente.sql). Funziona in entrambi i momenti: non fallisce
-- se gli oggetti nuovi mancano ancora. Confrontare ogni riga con le colonne «atteso_prima» e «atteso_dopo»; le righe «registrare» vanno
-- copiate e devono restare UGUALI tra prima e dopo (dati e altri moduli intatti).
-- Le impronte attese DOPO sono quelle calcolate sul Supabase locale con l'installazione pulita della 0147 definitiva + pulizia + ambiente
-- «staging» (scripts/collaudo-rilascio-seo-09.ts): se coincidono, lo staging ha esattamente lo schema voluto.
with amb as (
  select case when to_regclass('public.seo_impostazioni') is null then '(tabella assente)'
              else coalesce((xpath('//valore/text()', query_to_xml('select valore from public.seo_impostazioni where chiave = ''ambiente''', false, false, '')))[1]::text, '(non dichiarato)') end as valore
), f as (
  select p.oid, p.proname, p.prosrc, p.prosecdef, p.proconfig, pg_get_function_identity_arguments(p.oid) as args
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'seo\_%'
), v as (
  select 1 as n, 'ambiente dichiarato (seo_impostazioni)' as controllo, (select valore from amb) as valore, '(tabella assente)' as atteso_prima, 'staging' as atteso_dopo
  union all select 2, 'tabelle seo_*', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\_%'), '9', '10'
  union all select 3, 'funzioni seo_*', (select count(*)::text from f), '26', '30'
  union all select 4, 'funzioni nuove della 0147 definitiva presenti (seo_attore, seo_ambiente, seo_impostazioni_bloccate, seo_stato_installazione)', (select count(*)::text from f where proname in ('seo_attore', 'seo_ambiente', 'seo_impostazioni_bloccate', 'seo_stato_installazione')), '0', '4'
  union all select 5, 'conflitto con PT409 in seo_blocca (correzione dello staging)', (select coalesce(bool_or(prosrc like '%PT409%'), false)::text from f where proname = 'seo_blocca'), 'true', 'true'
  union all select 6, 'funzioni di pulizia presenti (solo staging e locale)', (select count(*)::text from f where proname in ('seo_pulizia_collaudo', 'seo_pulizia_in_corso')), '2', '2'
  union all select 7, 'funzioni d''appoggio eseguibili da anon o authenticated', (select coalesce(string_agg(proname, ',' order by proname), '') from f where proname in ('seo_blocca', 'seo_attore', 'seo_ambiente', 'seo_richiedi_admin', 'seo_richiedi_umano') and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute'))), '', ''
  union all select 8, 'funzioni con search_path non vuoto', (select count(*)::text from f where not coalesce(proconfig, '{}') @> array['search_path=""']), '0', '0'
  union all select 9, 'tabelle seo_* senza RLS o senza FORCE', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\_%' and not (relrowsecurity and relforcerowsecurity)), '0', '0'
  union all select 10, 'impronta del codice delle funzioni seo_* (nome, argomenti, corpo, definer)', (select md5(string_agg(proname || '(' || args || '):' || md5(prosrc) || ':' || prosecdef::text, ',' order by proname, args)) from f), 'registrare', '18a74cdd16d4602dd389a6ba9a460375'
  union all select 11, 'impronta delle colonne delle tabelle seo_*', (select md5(string_agg(table_name || '.' || column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, ''), ',' order by table_name, column_name)) from information_schema.columns where table_schema = 'public' and table_name like 'seo\_%'), 'registrare', '6a5ba818b07c7b9d7f33a63ee58df4d7'
  union all select 12, 'righe nelle tabelle seo_* della 0147 (dati: devono restare uguali)', (select string_agg(c.relname || '=' || coalesce((xpath('//n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, false, '')))[1]::text, '?'), ',' order by c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'seo\_%' and c.relname <> 'seo_impostazioni'), 'registrare', '= PRIMA'
  union all select 13, 'oggetti public NON seo (numero)', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\_%'), 'registrare', '= PRIMA'
  union all select 14, 'oggetti public NON seo (impronta)', (select md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\_%'), 'registrare', '= PRIMA'
  union all select 15, 'tabelle della 0149 già presenti (devono mancare)', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in ('seo_trasferimenti', 'seo_configurazione', 'seo_job_agenti', 'seo_opportunita', 'seo_visual_asset')), '0', '0'
)
select n, controllo, valore, atteso_prima, atteso_dopo from v order by n;
