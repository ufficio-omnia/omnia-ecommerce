-- RIPRISTINO della proposta SEO & GEO FASE 09 (seo_geo_09_crescita.sql). Toglie SOLO gli oggetti della FASE 09: la 0147 (CMS, keyword,
-- Google) e tutti gli altri moduli restano intatti. ATTENZIONE: elimina anche i DATI della FASE 09 (termini del marchio, piano editoriale,
-- e — nelle sezioni successive — concorrenti, domande e osservazioni GEO, job, raccomandazioni). Prima esportare ciò che serve.
-- Operazione distruttiva separata: solo con autorizzazione esplicita e backup.
begin;
drop function if exists public.seo_marchio_salva(text, text, text, text);
drop function if exists public.seo_marchio_disattiva(bigint);
drop function if exists public.seo_piano_salva(text, integer, text, text, text, text, text[], text, date, text[], text, text, text);
drop function if exists public.seo_piano_collega(text, uuid);
drop table if exists public.seo_piano_voci, public.seo_query_marchio cascade;
commit;
