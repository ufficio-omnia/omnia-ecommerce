-- AUT-SERP BIS · verifica PRIMA della 0152 (SOLA LETTURA: nessuna scrittura, nessun dato personale, nessun URL stampato).
-- Da eseguire nell'editor SQL di produzione dal titolare, PRIMA di incollare la 0152. Ogni riga «controllo|esito|dettaglio».
-- Tutti gli esiti devono essere «OK». Un «FERMO» blocca il rilascio. Le impronte «IMPRONTA» vanno copiate e confrontate col DOPO.
with c as (
  select 'tabella seo_rank_keyword (0149)' k, to_regclass('public.seo_rank_keyword') is not null ok, '' d
  union all select 'tabella seo_rank_rilevazioni (0149)', to_regclass('public.seo_rank_rilevazioni') is not null, ''
  union all select 'tabella seo_rank_risultati (0149)', to_regclass('public.seo_rank_risultati') is not null, ''
  union all select 'tabella omnia_ai_sospensioni (0150)', to_regclass('public.omnia_ai_sospensioni') is not null, ''
  union all select 'seo_rank_operazioni ANCORA assente (0152 non applicata)', to_regclass('public.seo_rank_operazioni') is null, ''
  union all select 'colonna qualita ANCORA assente', not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'seo_rank_rilevazioni' and column_name = 'qualita'), ''
  union all select 'funzione seo_rank_rilevazione_registra presente (0149)', to_regprocedure('public.seo_rank_rilevazione_registra(bigint,text,text,integer,integer,numeric,text,timestamptz,jsonb)') is not null, ''
  union all select 'funzioni di sicurezza 0147 presenti', to_regprocedure('public.seo_richiedi_umano()') is not null and to_regprocedure('public.seo_richiedi_admin()') is not null and to_regprocedure('public.seo_attore(text)') is not null, ''
  union all select 'Rank Tracker SPENTO', coalesce((select (valore ->> 'attivo')::boolean from public.seo_configurazione where chiave = 'rank_tracker'), false) is false,
                   coalesce((select 'fornitore ' || coalesce(valore ->> 'fornitore', '-') || ', tetto ' || coalesce(valore ->> 'tettoMensileUsd', '-') from public.seo_configurazione where chiave = 'rank_tracker'), 'configurazione assente')
  union all select 'stati esistenti compatibili col nuovo vincolo', not exists (select 1 from public.seo_rank_rilevazioni where stato not in ('completata', 'fallita', 'non_attendibile')), ''
)
select k || '|' || case when ok then 'OK' else 'FERMO' end || '|' || d from c
union all select 'conteggio keyword|INFO|' || count(*) || ' (attive ' || count(*) filter (where attiva) || ')' from public.seo_rank_keyword
union all select 'conteggio rilevazioni|INFO|' || count(*) || ', costo totale ' || coalesce(sum(costo_usd), 0) from public.seo_rank_rilevazioni
union all select 'conteggio risultati|INFO|' || count(*) from public.seo_rank_risultati
union all select 'rilevazione storica «omnia ai» del 09/12|INFO|' || count(*) || ' riga/e, costo ' || coalesce(sum(r.costo_usd), 0) || ', letti ' || coalesce(max(r.profondita_letta), 0)
  from public.seo_rank_rilevazioni r join public.seo_rank_keyword k on k.id = r.keyword_id
  where k.keyword = 'omnia ai' and r.rilevata_il >= '2026-12-09 14:00+00' and r.rilevata_il < '2026-12-09 16:00+00'
union all select 'IMPRONTA dati Rank Tracker|' || md5(coalesce((select string_agg(r.id::text || r.stato || r.costo_usd || r.rilevata_il || coalesce(r.profondita_letta, -1), ',' order by r.id) from public.seo_rank_rilevazioni r), '')
  || coalesce((select string_agg(x.rilevazione_id::text || x.posizione || x.dominio || md5(coalesce(x.url, '')), ',' order by x.rilevazione_id, x.posizione, x.dominio) from public.seo_rank_risultati x), '')
  || coalesce((select string_agg(k.id || k.keyword || k.attiva || k.profondita, ',' order by k.id) from public.seo_rank_keyword k), '')) || '|deve restare IDENTICA dopo la 0152'
union all select 'IMPRONTA funzioni fuori dalla 0152|' || md5(string_agg(pg_get_functiondef(p.oid), '' order by p.proname, pg_get_function_identity_arguments(p.oid))) || '|deve restare IDENTICA'
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
   and p.proname not in ('seo_rank_spesa_mese', 'seo_rank_operazione_riserva', 'seo_rank_operazione_invia', 'seo_rank_operazione_registra', 'seo_rank_operazione_incerta', 'seo_rank_operazione_riconcilia', 'seo_rank_rilevazione_invalida')
union all select 'IMPRONTA tabelle fuori dal Rank Tracker|' || md5(string_agg(table_name || column_name || data_type || coalesce(column_default, '') || is_nullable, ',' order by table_name, ordinal_position)) || '|deve restare IDENTICA'
  from information_schema.columns where table_schema = 'public' and table_name not in ('seo_rank_rilevazioni', 'seo_rank_risultati', 'seo_rank_operazioni')
union all select 'IMPRONTA policy fuori dalla 0152|' || md5(string_agg(tablename || policyname || coalesce(qual, '') || coalesce(with_check, ''), ',' order by tablename, policyname)) || '|deve restare IDENTICA'
  from pg_policies where schemaname = 'public' and tablename <> 'seo_rank_operazioni';
