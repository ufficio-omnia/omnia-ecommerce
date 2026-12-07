-- RIPRISTINO della proposta SEO & GEO FASE 09 (seo_geo_09_crescita.sql). Toglie SOLO gli oggetti della FASE 09: la 0147 (CMS, keyword,
-- Google) e tutti gli altri moduli restano intatti. ATTENZIONE: elimina anche i DATI della FASE 09 (termini del marchio, piano editoriale,
-- trasferimenti e — nelle sezioni successive — concorrenti, domande e osservazioni GEO, job, raccomandazioni). Prima esportare ciò che serve.
-- Operazione distruttiva separata: solo con autorizzazione esplicita e backup. Idempotente.
begin;
-- 09 RELEASE · orchestrazione (AUT-6A BIS): elaborazioni e funzioni d'appoggio (prima di tutto: dipendono da opportunità, piano e ricerche)
drop function if exists public.seo_elaborazione_prepara(text, text, text, uuid, text, uuid, text, text, jsonb, text, boolean, numeric);
drop function if exists public.seo_elaborazione_contesto(uuid, integer, jsonb, text, boolean, numeric);
drop function if exists public.seo_elaborazione_avvia(uuid, integer, numeric);
drop function if exists public.seo_elaborazione_autorizza(uuid, integer, numeric);
drop function if exists public.seo_elaborazione_passo_inizia(uuid, text, numeric);
drop function if exists public.seo_elaborazione_passo_concludi(uuid, uuid, text, jsonb, jsonb, text, uuid, uuid, jsonb);
drop function if exists public.seo_elaborazione_riprendi(uuid, integer);
drop function if exists public.seo_elaborazione_annulla(uuid, text);
drop function if exists public.seo_elaborazione_fatti(uuid);
drop function if exists public.seo_ricerca_collega(uuid, uuid);
drop function if exists public.seo_tipo_da_url(text);
drop table if exists public.seo_elaborazioni_eventi, public.seo_elaborazioni cascade;
-- 09 TER: interruttori, esplorazioni, ricerca, Visual Design (prima di tutto il resto: dipendono dalle tabelle della FASE 09)
do $$ begin if to_regclass('public.seo_pubblicazioni') is not null then drop trigger if exists seo_pubblicazioni_interruttore on public.seo_pubblicazioni; end if; end $$;
drop function if exists public.seo_pubblicazioni_interruttore();
drop function if exists public.seo_visual_pubblico(uuid, integer);
drop function if exists public.seo_visual_stato(uuid, text);
drop function if exists public.seo_visual_crea(uuid, jsonb, jsonb);
drop function if exists public.seo_ricerca_fatto_rivedi(bigint, text);
drop function if exists public.seo_ricerca_verifica(bigint, text, text);
drop function if exists public.seo_ricerca_registra(text, text, text, uuid, jsonb, jsonb, integer, integer, numeric, boolean, jsonb);
drop function if exists public.seo_esplorazione_annulla(uuid);
drop function if exists public.seo_esplorazione_completa(uuid, jsonb, boolean, jsonb);
drop function if exists public.seo_esplorazione_turno(uuid, integer, text, jsonb, integer, jsonb, jsonb);
drop function if exists public.seo_esplorazione_avvia(text, jsonb, jsonb, text);
drop function if exists public.seo_cms_disabilitato();
drop table if exists public.seo_visual_file, public.seo_visual_asset, public.seo_ricerca_fatti, public.seo_ricerche,
  public.seo_concorrenti_pagine, public.seo_concorrenti_esplorazioni cascade;
drop function if exists public.seo_marchio_salva(text, text, text, text);
drop function if exists public.seo_marchio_disattiva(bigint);
drop function if exists public.seo_piano_salva(text, integer, text, text, text, text, text[], text, date, text[], text, text, text);
drop function if exists public.seo_piano_collega(text, uuid);
drop function if exists public.seo_trasferimento_prepara(text, text, jsonb, text, jsonb, text);
drop function if exists public.seo_trasferimento_attiva(text, integer);
drop function if exists public.seo_trasferimento_annulla(text, integer);
drop function if exists public.seo_trasferimenti_attivi();
drop function if exists public.seo_concorrente_salva(text, integer, text, text[], text, text, text, boolean, text);
drop function if exists public.seo_concorrente_stato(text, integer, text);
drop function if exists public.seo_concorrente_analisi_importa(text, jsonb);
drop function if exists public.seo_concorrente_rilevazione_registra(text, text, text, text, jsonb);
drop function if exists public.seo_concorrente_candidato_proponi(text, text, jsonb);
drop function if exists public.seo_concorrente_candidato_decidi(text, text, text);
drop function if exists public.seo_configurazione_salva(text, integer, jsonb);
drop function if exists public.seo_rank_keyword_salva(bigint, integer, text, text, text, integer, text, text, text, boolean);
drop function if exists public.seo_rank_rilevazione_registra(bigint, text, text, integer, integer, numeric, text, timestamptz, jsonb);
drop function if exists public.seo_autorevolezza_salva(jsonb);
drop function if exists public.seo_autorevolezza_stato(bigint, integer, text, text);
drop function if exists public.seo_geo_domanda_salva(text, text, text, boolean);
drop function if exists public.seo_geo_osservazione_registra(bigint, text, text, text, text, timestamptz, text, boolean, text[], text[], text);
drop function if exists public.seo_gsc_ai_importa(jsonb, jsonb);
drop function if exists public.seo_job_crea(uuid, text, uuid, uuid, jsonb, text, numeric, text);
drop function if exists public.seo_job_esito(uuid, text, jsonb, text, numeric);
drop function if exists public.seo_job_annulla(uuid);
drop function if exists public.seo_opportunita_registra(jsonb);
drop function if exists public.seo_opportunita_rinvia(uuid, date, text);
drop function if exists public.seo_opportunita_rivaluta(uuid, text);
drop function if exists public.seo_keyword_scoperte_registra(jsonb);
drop function if exists public.seo_keyword_scoperta_decidi(bigint, text, text);
drop function if exists public.seo_keyword_scoperte_integrate(text[]);
drop function if exists public.seo_crescita_rilevazione_registra(text, jsonb, jsonb);
drop function if exists public.seo_opportunita_decidi(uuid, text, text);
drop table if exists public.seo_crescita_rilevazioni, public.seo_keyword_scoperte, public.seo_opportunita_eventi, public.seo_opportunita, public.seo_job_agenti, public.seo_gsc_ai_righe, public.seo_gsc_ai_importazioni, public.seo_geo_osservazioni,
  public.seo_geo_domande, public.seo_autorevolezza, public.seo_rank_risultati, public.seo_rank_rilevazioni, public.seo_rank_keyword,
  public.seo_configurazione, public.seo_concorrenti_candidati, public.seo_concorrenti_rilevazioni, public.seo_concorrenti_analisi, public.seo_concorrenti cascade;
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
drop function if exists public.seo_categoria_agente(text);
drop function if exists public.seo_interruttore(text);
commit;
