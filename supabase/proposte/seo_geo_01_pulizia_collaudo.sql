-- PULIZIA DEI DATI DI COLLAUDO SEO & GEO — SOLO STAGING E SUPABASE LOCALE. MAI IN PRODUZIONE (FASE 08 RELEASE).
-- Separata dalla 0147 definitiva per decisione del titolare: in produzione la funzione di cancellazione NON esiste (nessun EXECUTE da
-- revocare, nessuna impostazione da cui dipendere). Questo file, applicato DOPO la 0147, aggiunge:
--  * seo_pulizia_in_corso(uuid) e l'unica eccezione ai trigger di immutabilità (DELETE di dati con collaudo = true, solo durante la pulizia);
--  * seo_pulizia_collaudo(): solo service_role, vietata dove app.seo_ambiente = 'produzione'.
-- Barriere: (1) il file non fa parte delle migrazioni e non è nelle istruzioni per la produzione; (2) l'installazione si rifiuta se
-- app.seo_ambiente = 'produzione'; (3) la verifica DOPO della produzione controlla che seo_pulizia_collaudo NON esista
-- (seo_stato_installazione().pulizia_collaudo_installata = false). Lo staging ha già questi oggetti dalla 0147 della FASE 08 TER:
-- riapplicarlo è idempotente.
do $$
begin
  if coalesce(current_setting('app.seo_ambiente', true), '') = 'produzione' then
    raise exception 'seo: la pulizia di collaudo NON si installa in produzione' using errcode = 'P0001';
  end if;
end $$;

-- UNICA eccezione: la cancellazione dei dati DICHIARATI di collaudo (contenuto con collaudo = true) dentro seo_pulizia_collaudo(), che
-- imposta app.seo_pulizia_collaudo = 'on' solo per la propria transazione ed è vietata dove app.seo_ambiente = 'produzione'.
create or replace function public.seo_pulizia_in_corso(p_contenuto uuid) returns boolean language sql stable set search_path = '' as $$
  select coalesce(current_setting('app.seo_pulizia_collaudo', true), '') = 'on'
     and exists (select 1 from public.seo_contenuti c where c.id = p_contenuto and c.collaudo);
$$;
create or replace function public.seo_vieta_modifica() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and public.seo_pulizia_in_corso(old.contenuto_id) then return old; end if;
  raise exception 'seo: % non modificabile (append-only)', tg_table_name using errcode = 'P0001';
end $$;
drop trigger if exists seo_versioni_immutabili on public.seo_contenuti_versioni;
create trigger seo_versioni_immutabili before update or delete on public.seo_contenuti_versioni
  for each row execute function public.seo_vieta_modifica();
drop trigger if exists seo_eventi_immutabili on public.seo_contenuti_eventi;
create trigger seo_eventi_immutabili before update or delete on public.seo_contenuti_eventi
  for each row execute function public.seo_vieta_modifica();

create or replace function public.seo_pubblicazioni_solo_esito() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and public.seo_pulizia_in_corso(old.contenuto_id) then return old; end if;
  if tg_op = 'DELETE' or (new.contenuto_id, new.operazione, new.versione, new.url, new.il, new.da)
     is distinct from (old.contenuto_id, old.operazione, old.versione, old.url, old.il, old.da) then
    raise exception 'seo: storico delle pubblicazioni non modificabile' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists seo_pubblicazioni_storico on public.seo_pubblicazioni;
create trigger seo_pubblicazioni_storico before update or delete on public.seo_pubblicazioni
  for each row execute function public.seo_pubblicazioni_solo_esito();

-- ═════════════════════════════ PULIZIA DEI DATI DI COLLAUDO (staging) ═════════════════════════════
-- Toglie SOLO ciò che è dichiarato di collaudo: contenuti con collaudo = true (e le loro versioni, eventi, pubblicazioni); versioni del
-- Master NON attive generate da utenti @collaudo.invalid (con le loro voci); fonti keyword caricate da utenti @collaudo.invalid e non
-- usate da nessuna versione rimasta; cache Google con chiave «…collaudo…». Mai la versione attiva del Master, mai dati di altri moduli.
-- Solo service_role (script di pulizia con autorizzazione registrata); vietata dove app.seo_ambiente = 'produzione'. Restituisce i conteggi.
create or replace function public.seo_pulizia_collaudo() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb := '{}'::jsonb; n integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'seo: pulizia riservata alla service_role' using errcode = '42501'; end if;
  if coalesce(current_setting('app.seo_ambiente', true), '') = 'produzione' then raise exception 'seo: pulizia vietata in produzione' using errcode = 'P0001'; end if;
  perform set_config('app.seo_pulizia_collaudo', 'on', true);
  delete from public.seo_pubblicazioni p using public.seo_contenuti c where c.id = p.contenuto_id and c.collaudo; get diagnostics n = row_count; r := r || jsonb_build_object('pubblicazioni', n);
  delete from public.seo_contenuti_eventi e using public.seo_contenuti c where c.id = e.contenuto_id and c.collaudo; get diagnostics n = row_count; r := r || jsonb_build_object('eventi', n);
  delete from public.seo_contenuti_versioni v using public.seo_contenuti c where c.id = v.contenuto_id and c.collaudo; get diagnostics n = row_count; r := r || jsonb_build_object('versioni', n);
  delete from public.seo_contenuti c where c.collaudo; get diagnostics n = row_count; r := r || jsonb_build_object('contenuti', n);
  delete from public.seo_keyword_master_versioni v where v.stato <> 'attiva' and v.generata_da like '%@collaudo.invalid%'; get diagnostics n = row_count; r := r || jsonb_build_object('versioni_master', n);
  delete from public.seo_keyword_fonti f where f.caricata_da like '%@collaudo.invalid%'
     and not exists (select 1 from public.seo_keyword_master_versioni v where f.id = any (v.fonti)); get diagnostics n = row_count; r := r || jsonb_build_object('fonti_keyword', n);
  delete from public.seo_google_cache g where g.chiave like '%collaudo%'; get diagnostics n = row_count; r := r || jsonb_build_object('cache_google', n);
  perform set_config('app.seo_pulizia_collaudo', 'off', true);
  return r;
end $$;

revoke all on function public.seo_pulizia_collaudo() from public, anon, authenticated;
grant execute on function public.seo_pulizia_collaudo() to service_role;
revoke all on function public.seo_pulizia_in_corso(uuid) from public, anon, authenticated;
revoke all on function public.seo_vieta_modifica() from public, anon, authenticated;
revoke all on function public.seo_pubblicazioni_solo_esito() from public, anon, authenticated;
