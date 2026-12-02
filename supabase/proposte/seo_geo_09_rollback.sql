-- RIPRISTINO della proposta SEO & GEO FASE 09 (seo_geo_09_crescita.sql). Toglie SOLO gli oggetti della FASE 09: la 0147 (CMS, keyword,
-- Google) e tutti gli altri moduli restano intatti. ATTENZIONE: elimina anche i DATI della FASE 09 (termini del marchio, piano editoriale,
-- trasferimenti e — nelle sezioni successive — concorrenti, domande e osservazioni GEO, job, raccomandazioni). Prima esportare ciò che serve.
-- Operazione distruttiva separata: solo con autorizzazione esplicita e backup. Idempotente.
begin;
drop function if exists public.seo_marchio_salva(text, text, text, text);
drop function if exists public.seo_marchio_disattiva(bigint);
drop function if exists public.seo_piano_salva(text, integer, text, text, text, text, text[], text, date, text[], text, text, text);
drop function if exists public.seo_piano_collega(text, uuid);
drop function if exists public.seo_trasferimento_prepara(text, text, jsonb, text, jsonb, text);
drop function if exists public.seo_trasferimento_attiva(text, integer);
drop function if exists public.seo_trasferimento_annulla(text, integer);
drop function if exists public.seo_trasferimenti_attivi();
drop table if exists public.seo_trasferimenti, public.seo_piano_voci, public.seo_query_marchio cascade;
-- tipologie del CMS: si torna ai vincoli della 0147. Si ferma (errore) se esistono contenuti delle tipologie nuove o pagine trasferite:
-- vanno prima esportati e rimossi con un'autorizzazione separata. Se le tabelle della 0147 non ci sono, non c'è nulla da ripristinare.
do $$
begin
  if to_regclass('public.seo_contenuti') is null then return; end if;
  if exists (select 1 from public.seo_contenuti where tipo not in ('guida', 'glossario')) then
    raise exception 'seo: esistono contenuti delle tipologie della FASE 09: esportarli e rimuoverli prima del ripristino' using errcode = 'P0001';
  end if;
  execute 'drop trigger if exists seo_contenuti_solo_trasferimento on public.seo_contenuti';
  execute 'alter table public.seo_contenuti drop constraint if exists seo_contenuti_tipo_ammesso';
  execute 'alter table public.seo_contenuti drop constraint if exists seo_contenuti_tipo_check';
  execute 'alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_formato';
  execute 'alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_riservati';
  execute 'alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_tipo';
  execute $q$alter table public.seo_contenuti add constraint seo_contenuti_tipo_check check (tipo in ('guida', 'glossario'))$q$;
  execute $q$alter table public.seo_contenuti add constraint seo_contenuti_url_formato check (url ~ '^/(guide|glossario)/[a-z0-9]+(-[a-z0-9]+)*$' and char_length(url) <= 120)$q$;
  execute $q$alter table public.seo_contenuti add constraint seo_contenuti_url_riservati check (url !~ '^/(guide|glossario)/(pagina|categoria)$')$q$;
  execute $q$alter table public.seo_contenuti add constraint seo_contenuti_url_tipo check ((tipo = 'guida' and url like '/guide/%') or (tipo = 'glossario' and url like '/glossario/%'))$q$;
end $$;
drop function if exists public.seo_solo_trasferimento();
commit;
