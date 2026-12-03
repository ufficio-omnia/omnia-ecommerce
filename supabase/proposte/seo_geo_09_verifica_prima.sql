-- VERIFICA PRIMA della 0149 (FASE 09 + 09 BIS) — SOLA LETTURA (solo SELECT). Da incollare nell'editor SQL dello STESSO progetto,
-- PRIMA della 0149. Restituisce UNA tabella (controllo, valore, atteso, esito). Le righe «registrare» vanno copiate nel registro SEO
-- (autorizzazioni/registro-produzione.jsonl): la VERIFICA DOPO le confronta. Se una riga «ok/DIVERSO» è DIVERSO: fermarsi.
with v as (
  select 1 as n, '0147 definitiva presente (seo_blocca con PT409)' as controllo, (select coalesce(bool_or(prosrc like '%PT409%'), false)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'seo_blocca') as valore, 'true' as atteso
  union all select 2, 'tabelle della 0149 già presenti (devono mancare)', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in ('seo_trasferimenti', 'seo_query_marchio', 'seo_piano_voci', 'seo_concorrenti', 'seo_concorrenti_analisi', 'seo_concorrenti_candidati', 'seo_concorrenti_rilevazioni', 'seo_configurazione', 'seo_rank_keyword', 'seo_rank_rilevazioni', 'seo_rank_risultati', 'seo_autorevolezza', 'seo_geo_domande', 'seo_geo_osservazioni', 'seo_gsc_ai_importazioni', 'seo_gsc_ai_righe', 'seo_job_agenti', 'seo_opportunita', 'seo_opportunita_eventi', 'seo_keyword_scoperte', 'seo_crescita_rilevazioni')), '0'
  union all select 3, 'funzioni della 0149 già presenti (devono mancare)', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('seo_trasferimento_prepara', 'seo_marchio_salva', 'seo_piano_salva', 'seo_concorrente_salva', 'seo_job_crea', 'seo_opportunita_registra', 'seo_opportunita_rinvia', 'seo_keyword_scoperte_registra', 'seo_crescita_rilevazione_registra')), '0'
  union all select 4, 'tabelle seo_* (solo 0147)', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\_%'), '10'
  union all select 5, 'funzioni seo_* (solo 0147)', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\_%'), '28'
  union all select 6, 'FUNZIONE DI PULIZIA installata (deve mancare)', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname in ('seo_pulizia_collaudo', 'seo_pulizia_in_corso')), '0'
)
select n, controllo, valore, atteso, case when valore = atteso then 'ok' else 'DIVERSO' end as esito from v
union all select 7, 'ultima migrazione registrata', (select coalesce(max(version), '(nessuna)') from supabase_migrations.schema_migrations), 'registrare', 'registrare'
union all select 8, 'oggetti public NON seo (numero)', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\_%'), 'registrare', 'registrare'
union all select 9, 'oggetti public NON seo (impronta)', (select md5(string_agg(relname::text || ':' || relkind::text, ',' order by relname)) from pg_class where relnamespace = 'public'::regnamespace and relname not like 'seo\_%'), 'registrare', 'registrare'
union all select 10, 'funzioni seo_* della 0147 (impronta del codice)', (select md5(string_agg(proname || ':' || md5(prosrc), ',' order by proname, md5(prosrc))) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\_%'), 'registrare', 'registrare'
union all select 11, 'contenuti del CMS per tipo (i vincoli nuovi devono accettarli)', (select coalesce(string_agg(tipo || ':' || n::text, ',' order by tipo), '(nessuno)') from (select tipo, count(*) as n from public.seo_contenuti group by tipo) t), 'registrare', 'registrare'
union all select 12, 'voci di seo_contenuti_eventi (immutabili: il numero non deve calare)', (select count(*)::text from public.seo_contenuti_eventi), 'registrare', 'registrare'
order by n;
