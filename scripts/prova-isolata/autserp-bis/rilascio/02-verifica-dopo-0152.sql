-- AUT-SERP BIS · verifica DOPO la 0152 (SOLA LETTURA). Tutti gli esiti «OK»; le quattro IMPRONTE identiche a quelle del PRIMA.
with c as (
  select 'tabella seo_rank_operazioni' k, to_regclass('public.seo_rank_operazioni') is not null ok
  union all select 'RLS e FORCE RLS su seo_rank_operazioni', (select relrowsecurity and relforcerowsecurity from pg_class where oid = to_regclass('public.seo_rank_operazioni'))
  union all select 'indice: una sola operazione aperta per keyword', to_regclass('public.seo_rank_operazioni_aperta_idx') is not null
  union all select 'colonne nuove: 7 sulle rilevazioni, 1 sui risultati', (select count(*) = 7 from information_schema.columns where table_schema = 'public' and table_name = 'seo_rank_rilevazioni' and column_name in ('qualita', 'motivi', 'meta', 'operazione_id', 'invalidata_il', 'invalidata_da', 'motivo_invalidazione'))
       and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'seo_rank_risultati' and column_name = 'ripristinato')
  union all select 'vincolo stato con «non_attendibile»', exists (select 1 from pg_constraint where conname = 'seo_rank_rilevazioni_stato_check' and pg_get_constraintdef(oid) like '%non_attendibile%')
  union all select '7 funzioni nuove presenti', (select count(*) = 7 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('seo_rank_spesa_mese', 'seo_rank_operazione_riserva', 'seo_rank_operazione_invia', 'seo_rank_operazione_registra', 'seo_rank_operazione_incerta', 'seo_rank_operazione_riconcilia', 'seo_rank_rilevazione_invalida'))
  union all select 'funzioni nuove: security definer e search_path vuoto', not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('seo_rank_spesa_mese', 'seo_rank_operazione_riserva', 'seo_rank_operazione_invia', 'seo_rank_operazione_registra', 'seo_rank_operazione_incerta', 'seo_rank_operazione_riconcilia', 'seo_rank_rilevazione_invalida') and (not prosecdef or proconfig is distinct from array['search_path=""']))
  union all select 'nessuna funzione seo_rank_* eseguibile da PUBLIC o anon', not exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.pronamespace = 'public'::regnamespace and p.proname like 'seo_rank_%' and (a.grantee = 0 or a.grantee = 'anon'::regrole) and a.privilege_type = 'EXECUTE')
  union all select 'vecchia registrazione diretta non eseguibile da authenticated né service_role', not has_function_privilege('authenticated', 'public.seo_rank_rilevazione_registra(bigint,text,text,integer,integer,numeric,text,timestamptz,jsonb)', 'execute')
       and not has_function_privilege('service_role', 'public.seo_rank_rilevazione_registra(bigint,text,text,integer,integer,numeric,text,timestamptz,jsonb)', 'execute')
  union all select 'authenticated: sola lettura su seo_rank_operazioni', has_table_privilege('authenticated', 'public.seo_rank_operazioni', 'select') and not has_table_privilege('authenticated', 'public.seo_rank_operazioni', 'insert') and not has_table_privilege('authenticated', 'public.seo_rank_operazioni', 'update') and not has_table_privilege('authenticated', 'public.seo_rank_operazioni', 'delete')
  union all select 'anon: nessun accesso a seo_rank_operazioni', not has_table_privilege('anon', 'public.seo_rank_operazioni', 'select')
  union all select 'nessuna operazione creata dalla migrazione', (select count(*) = 0 from public.seo_rank_operazioni)
  union all select 'righe esistenti NON riscritte (qualità e invalidazione vuote)', not exists (select 1 from public.seo_rank_rilevazioni where qualita is not null or invalidata_il is not null or operazione_id is not null)
  union all select 'Rank Tracker ancora SPENTO', coalesce((select (valore ->> 'attivo')::boolean from public.seo_configurazione where chiave = 'rank_tracker'), false) is false
)
select k || '|' || case when ok then 'OK' else 'FERMO' end || '|' from c
union all select 'conteggio keyword|INFO|' || count(*) || ' (attive ' || count(*) filter (where attiva) || ')' from public.seo_rank_keyword
union all select 'conteggio rilevazioni|INFO|' || count(*) || ', costo totale ' || coalesce(sum(costo_usd), 0) from public.seo_rank_rilevazioni
union all select 'conteggio risultati|INFO|' || count(*) from public.seo_rank_risultati
union all select 'IMPRONTA dati Rank Tracker|' || md5(coalesce((select string_agg(r.id::text || r.stato || r.costo_usd || r.rilevata_il || coalesce(r.profondita_letta, -1), ',' order by r.id) from public.seo_rank_rilevazioni r), '')
  || coalesce((select string_agg(x.rilevazione_id::text || x.posizione || x.dominio || md5(coalesce(x.url, '')), ',' order by x.rilevazione_id, x.posizione, x.dominio) from public.seo_rank_risultati x), '')
  || coalesce((select string_agg(k.id || k.keyword || k.attiva || k.profondita, ',' order by k.id) from public.seo_rank_keyword k), '')) || '|deve essere IDENTICA al PRIMA'
union all select 'IMPRONTA funzioni fuori dalla 0152|' || md5(string_agg(pg_get_functiondef(p.oid), '' order by p.proname, pg_get_function_identity_arguments(p.oid))) || '|deve essere IDENTICA al PRIMA'
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
   and p.proname not in ('seo_rank_spesa_mese', 'seo_rank_operazione_riserva', 'seo_rank_operazione_invia', 'seo_rank_operazione_registra', 'seo_rank_operazione_incerta', 'seo_rank_operazione_riconcilia', 'seo_rank_rilevazione_invalida')
union all select 'IMPRONTA tabelle fuori dal Rank Tracker|' || md5(string_agg(table_name || column_name || data_type || coalesce(column_default, '') || is_nullable, ',' order by table_name, ordinal_position)) || '|deve essere IDENTICA al PRIMA'
  from information_schema.columns where table_schema = 'public' and table_name not in ('seo_rank_rilevazioni', 'seo_rank_risultati', 'seo_rank_operazioni')
union all select 'IMPRONTA policy fuori dalla 0152|' || md5(string_agg(tablename || policyname || coalesce(qual, '') || coalesce(with_check, ''), ',' order by tablename, policyname)) || '|deve essere IDENTICA al PRIMA'
  from pg_policies where schemaname = 'public' and tablename <> 'seo_rank_operazioni';
