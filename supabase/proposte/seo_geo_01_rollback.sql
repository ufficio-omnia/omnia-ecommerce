-- RIPRISTINO della migrazione SEO & GEO operativa (0147_seo_console_operativa.sql) — FASE 08 TER.
-- Toglie SOLO gli oggetti creati da quella migrazione (tabelle e funzioni public.seo_*): nessun altro modulo viene toccato.
-- ATTENZIONE: elimina anche i DATI SEO (contenuti, versioni, keyword, cache). Prima esportare ciò che serve conservare.
-- Si esegue solo con un'autorizzazione esplicita. Dopo l'esecuzione va rimossa a mano la riga della versione 0147 da
-- supabase_migrations.schema_migrations, se la migrazione era stata registrata dallo strumento.

begin;
-- funzioni (prima, perché alcune restituiscono il tipo riga delle tabelle)
drop function if exists public.seo_cms_crea(text, text, jsonb, text, text, text, date, boolean);
drop function if exists public.seo_cms_salva(uuid, integer, jsonb, text, text, text);
drop function if exists public.seo_cms_passa(uuid, integer, text, text, text);
drop function if exists public.seo_cms_pubblica(uuid, integer, integer, text, text);
drop function if exists public.seo_cms_ripubblica(uuid, integer, integer, text);
drop function if exists public.seo_cms_ripristina(uuid, integer, integer, text);
drop function if exists public.seo_cms_archivia(uuid, integer, text, text, text);
drop function if exists public.seo_cms_esito_pubblicazione(bigint, text, text, text, text);
drop function if exists public.seo_cms_pubblicato(text);
drop function if exists public.seo_cms_elenco_pubblicati();
drop function if exists public.seo_blocca(uuid, integer);
drop function if exists public.seo_keyword_carica_fonte(jsonb, bytea, text);
drop function if exists public.seo_keyword_decidi_fonte(text, text, text);
drop function if exists public.seo_keyword_crea_versione(text[], text, text, jsonb, jsonb, jsonb, text);
drop function if exists public.seo_keyword_scarta_versione(bigint, text);
drop function if exists public.seo_keyword_attiva(bigint, text);
drop function if exists public.seo_google_consuma(text, integer);
drop function if exists public.seo_google_prenota(text, text, integer);
drop function if exists public.seo_google_scrivi(text, text, jsonb, timestamptz, timestamptz);
drop function if exists public.seo_google_rilascia(text, text);
-- tabelle (CASCADE solo su questi nomi: trigger, indici e politiche delle stesse tabelle)
drop table if exists public.seo_pubblicazioni, public.seo_contenuti_eventi, public.seo_contenuti_versioni, public.seo_contenuti,
  public.seo_keyword_voci, public.seo_keyword_master_versioni, public.seo_keyword_fonti, public.seo_google_cache, public.seo_google_quote,
  public.seo_impostazioni cascade;
drop function if exists public.seo_impostazioni_bloccate();
drop function if exists public.seo_pulizia_collaudo();
drop function if exists public.seo_vieta_modifica();
drop function if exists public.seo_pubblicazioni_solo_esito();
drop function if exists public.seo_pulizia_in_corso(uuid);
drop function if exists public.seo_stato_installazione();
drop function if exists public.seo_attore(text);
drop function if exists public.seo_ambiente();
drop function if exists public.seo_richiedi_umano();
drop function if exists public.seo_richiedi_admin();
commit;
