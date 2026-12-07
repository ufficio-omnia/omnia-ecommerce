-- OMNIA AI · SEO & GEO · AUT-6C BIS · STAGING (ryawdldqiumqsskrnyps) · PASSO 2 di 3 — SOSTITUZIONE DELLA FUNZIONE
-- Da incollare nell'editor SQL del progetto di STAGING, un passaggio alla volta. MAI in produzione: lo script lo rifiuta da solo
-- (ambiente dichiarato in seo_impostazioni diverso da «staging»).
-- Ambito: la SOLA funzione public.seo_elaborazione_passo_inizia(uuid, text, numeric). Nessun'altra tabella o funzione.
-- Una sola transazione: guardie (ambiente staging, una sola funzione, corpo = versione AUT-6B o già corretta, nessun passo in esecuzione),
-- CREATE OR REPLACE (conserva proprietario e privilegi), verifica finale. Se una guardia o la verifica falliscono, nulla cambia.
-- Il corpo è IDENTICO a quello della 0149 candidata alla produzione. Rieseguirlo non cambia nulla (idempotente).
begin;

do $$
declare amb text; n integer; impronta text;
begin
  select valore into amb from public.seo_impostazioni where chiave = 'ambiente';
  if amb is distinct from 'staging' then raise exception 'AUT-6C BIS: ambiente «%»: questo script è SOLO per lo staging', coalesce(amb, 'non dichiarato'); end if;
  select count(*), max(md5(replace(prosrc, chr(13), ''))) into n, impronta from pg_proc where pronamespace = 'public'::regnamespace and proname = 'seo_elaborazione_passo_inizia';
  if n <> 1 then raise exception 'AUT-6C BIS: attesa UNA funzione seo_elaborazione_passo_inizia, trovate %', n; end if;
  if impronta not in ('0610b9d0d8d36143bfb08d0ace4799bd', 'feb73d43fb828d8e475ec1990dab4981') then raise exception 'AUT-6C BIS: corpo della funzione inatteso (impronta %): sostituzione annullata, nessuna modifica', impronta; end if;
  if exists (select 1 from public.seo_elaborazioni where token is not null and in_esecuzione_fino > now()) then
    raise exception 'AUT-6C BIS: un passo di elaborazione è in esecuzione: riprovare quando è concluso';
  end if;
end $$;

create or replace function public.seo_elaborazione_passo_inizia(p_id uuid, p_passo text, p_costo numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; speso numeric; t uuid; atteso text;
  ordine constant text[] := array['contesto', 'ricerca', 'verifica_fonti', 'pianificazione', 'redazione', 'geo', 'collegamenti', 'seo', 'qa',
    'bozza_cms', 'visual', 'impaginazione', 'anteprima'];
begin
  perform public.seo_richiedi_admin();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  if p_passo is null or not (p_passo = any (ordine)) then raise exception 'seo: passo non valido' using errcode = 'P0001'; end if;
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if coalesce(e.passi -> p_passo ->> 'esito', '') = 'completato' then
    raise exception 'seo: il passo «%» è già stato completato (stato aggiornato da un''altra sessione)', p_passo using errcode = 'PT409', detail = 'passo_completato';
  end if;
  if e.stato <> 'in_corso' then raise exception 'seo: elaborazione non in corso (%)', e.stato using errcode = 'P0001', detail = 'stato_non_in_corso'; end if;
  if e.token is not null and e.in_esecuzione_fino > now() then
    raise exception 'seo: un passo è già in esecuzione («%»)', coalesce(e.passo, '?') using errcode = 'PT409', detail = 'passo_in_esecuzione';
  end if;
  select x.p into atteso from unnest(ordine) with ordinality as x(p, n) where coalesce(e.passi -> x.p ->> 'esito', '') <> 'completato' order by x.n limit 1;
  if atteso is distinct from p_passo then
    raise exception 'seo: il passo «%» non è il prossimo: il prossimo è «%»', p_passo, coalesce(atteso, 'nessuno') using errcode = 'PT409', detail = 'passo_non_coerente';
  end if;
  select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) into speso from public.seo_job_agenti
   where pipeline = e.pipeline and fornitore not in ('simulato', 'deterministico') and stato <> 'annullato';
  if speso + greatest(coalesce(p_costo, 0), 0) > e.autorizzato_usd then
    raise exception 'seo: spesa autorizzata insufficiente (già spesi % USD, previsti % USD, autorizzati % USD)', round(speso, 4), round(coalesce(p_costo, 0), 4), e.autorizzato_usd using errcode = 'P0001';
  end if;
  t := gen_random_uuid();
  update public.seo_elaborazioni set token = t, in_esecuzione_fino = now() + interval '15 minutes', passo = p_passo, aggiornato_il = now() where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, passo, da, dettaglio) values (p_id, 'passo_avviato', p_passo, public.seo_attore(null), jsonb_build_object('costo_previsto', p_costo));
  return t;
end $$;

do $$
declare f record; acl text; tot integer;
begin
  select p.* into f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'seo_elaborazione_passo_inizia';
  select string_agg(x, ',' order by x) into acl from (select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end || ':' || a.privilege_type as x
    from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a) g;
  select count(*) into tot from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\_%';
  if md5(replace(f.prosrc, chr(13), '')) <> 'feb73d43fb828d8e475ec1990dab4981' or not f.prosecdef or f.proconfig is distinct from array['search_path=""'] or pg_get_userbyid(f.proowner) <> 'postgres'
     or acl is distinct from 'authenticated:EXECUTE,postgres:EXECUTE,service_role:EXECUTE' or tot <> 89 then
    raise exception 'AUT-6C BIS: verifica dopo la sostituzione NON superata (impronta %, definer %, search_path %, proprietario %, privilegi %, funzioni %): annullata, nessuna modifica',
      md5(replace(f.prosrc, chr(13), '')), f.prosecdef, f.proconfig, pg_get_userbyid(f.proowner), acl, tot;
  end if;
end $$;

commit;

select 'sostituzione completata' as esito, md5(replace(prosrc, chr(13), '')) as impronta_corpo from pg_proc
 where pronamespace = 'public'::regnamespace and proname = 'seo_elaborazione_passo_inizia';
