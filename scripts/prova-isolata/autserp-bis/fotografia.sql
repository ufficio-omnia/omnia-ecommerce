-- Fotografia dello schema (oggetti, colonne, vincoli, indici, funzioni con definizione, policy, privilegi) per confronto prima/dopo.
-- Una riga per oggetto: "categoria|nome|impronta". Si confronta con diff: deve cambiare SOLO ciò che appartiene al Rank Tracker.
\pset tuples_only on
\pset format unaligned
select 'colonna|' || table_schema || '.' || table_name || '.' || column_name || '|' || md5(concat_ws(',', data_type, is_nullable, column_default))
  from information_schema.columns where table_schema in ('public', 'auth', 'storage')
union all
select 'vincolo|' || conrelid::regclass || '.' || conname || '|' || md5(pg_get_constraintdef(oid)) from pg_constraint where connamespace = 'public'::regnamespace
union all
select 'indice|' || schemaname || '.' || indexname || '|' || md5(indexdef) from pg_indexes where schemaname = 'public'
union all
select 'funzione|' || p.oid::regprocedure || '|' || md5(pg_get_functiondef(p.oid) || coalesce(array_to_string(p.proacl, ','), '') || coalesce(array_to_string(p.proconfig, ','), ''))
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
union all
select 'policy|' || schemaname || '.' || tablename || '.' || policyname || '|' || md5(concat_ws(',', cmd, roles::text, qual, with_check)) from pg_policies where schemaname in ('public', 'storage')
union all
select 'tabella|' || c.oid::regclass || '|' || md5(concat_ws(',', c.relrowsecurity, c.relforcerowsecurity, coalesce(array_to_string(c.relacl, ','), '')))
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
union all
select 'trigger|' || tgrelid::regclass || '.' || tgname || '|' || md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'pg_%'
order by 1;
