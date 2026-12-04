-- OMNIA AI · SEO & GEO · AUT-6C BIS · STAGING (ryawdldqiumqsskrnyps) · PASSO 3 di 3 — VERIFICA DOPO (sola lettura)
-- Da incollare nell'editor SQL del progetto di STAGING, un passaggio alla volta. MAI in produzione: lo script lo rifiuta da solo
-- (ambiente dichiarato in seo_impostazioni diverso da «staging»).
-- Ambito: la SOLA funzione public.seo_elaborazione_passo_inizia(uuid, text, numeric). Nessun'altra tabella o funzione.
-- Tutte le righe devono essere «ok». Poi eseguire anche supabase/proposte/seo_geo_09_verifica_dopo.sql: la riga 30 deve dare «ok» (145fcf5c…).
with f as (
  select p.* from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'seo_elaborazione_passo_inizia'
), v as (
  select 1 as n, 'ambiente dichiarato in seo_impostazioni' as controllo, (select valore from public.seo_impostazioni where chiave = 'ambiente') as valore, 'staging' as atteso
  union all select 2, 'funzioni con questo nome', (select count(*)::text from f), '1'
  union all select 3, 'firma', (select pg_get_function_identity_arguments(oid) from f), 'p_id uuid, p_passo text, p_costo numeric'
  union all select 4, 'tipo restituito', (select pg_get_function_result(oid) from f), 'uuid'
  union all select 5, 'linguaggio', (select l.lanname from f join pg_language l on l.oid = f.prolang), 'plpgsql'
  union all select 6, 'proprietario', (select pg_get_userbyid(proowner) from f), 'postgres'
  union all select 7, 'SECURITY DEFINER', (select prosecdef::text from f), 'true'
  union all select 8, 'search_path', (select array_to_string(proconfig, ';') from f), 'search_path=""'
  union all select 9, 'privilegi EXECUTE', (select string_agg(x, ',' order by x) from (select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end || ':' || a.privilege_type as x
                                            from f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a) g), 'authenticated:EXECUTE,postgres:EXECUTE,service_role:EXECUTE'
  union all select 10, 'impronta del corpo (a capo CR ignorati) — versione corretta AUT-6C BIS', (select md5(replace(prosrc, chr(13), '')) from f), 'feb73d43fb828d8e475ec1990dab4981'
  union all select 11, 'funzioni seo_* in tutto (staging: 87 + 2 di pulizia)', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\_%'), '89'
  union all select 12, 'tabelle seo_*', (select count(*)::text from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'seo\_%'), '39'
  union all select 13, 'passi in esecuzione adesso (gettone valido)', (select count(*)::text from public.seo_elaborazioni where token is not null and in_esecuzione_fino > now()), '0'
)
select n, controllo, valore, atteso, case when valore is not distinct from atteso then 'ok' else 'DIVERSO' end as esito from v order by n;
