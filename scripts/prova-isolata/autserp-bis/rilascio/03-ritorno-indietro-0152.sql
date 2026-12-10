-- AUT-SERP BIS · RITORNO INDIETRO SELETTIVO della 0152 (DA NON ESEGUIRE senza decisione del titolare).
-- Ordine: 1) revert del codice (deploy precedente) · 2) questo script. Con il codice della 0152 ancora online le funzioni nuove sparirebbero.
-- Toglie SOLO gli oggetti aggiunti dalla 0152 e restituisce la registrazione diretta della 0149. Non tocca keyword, configurazione, 0149 né 0150.
-- ATTENZIONE: le colonne nuove delle rilevazioni (qualità, motivi, meta, invalidazione) e la tabella delle operazioni contengono dati
-- prodotti dopo il rilascio. Lo script si FERMA se esistono operazioni o rilevazioni «non_attendibile»/invalidate: prima esportarle.
begin;
do $$
begin
  if exists (select 1 from public.seo_rank_operazioni) or exists (select 1 from public.seo_rank_rilevazioni where stato = 'non_attendibile' or invalidata_il is not null or qualita is not null) then
    raise exception 'ritorno indietro fermo: ci sono dati prodotti dopo la 0152 (operazioni, qualità o invalidazioni). Esportarli e decidere prima.';
  end if;
end $$;
drop function if exists public.seo_rank_operazione_riserva(uuid, uuid, bigint, text, numeric);
drop function if exists public.seo_rank_operazione_invia(uuid);
drop function if exists public.seo_rank_operazione_registra(uuid, text, text, text[], jsonb, integer, numeric, text, timestamptz, jsonb);
drop function if exists public.seo_rank_operazione_incerta(uuid, text);
drop function if exists public.seo_rank_operazione_riconcilia(uuid, boolean, numeric, text, text);
drop function if exists public.seo_rank_rilevazione_invalida(uuid, text);
drop function if exists public.seo_rank_spesa_mese();
drop table if exists public.seo_rank_operazioni;
alter table public.seo_rank_risultati drop column if exists ripristinato;
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_invalidazione_check;
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_meta_check;
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_motivi_check;
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_qualita_check;
alter table public.seo_rank_rilevazioni drop column if exists motivo_invalidazione, drop column if exists invalidata_da, drop column if exists invalidata_il,
  drop column if exists operazione_id, drop column if exists meta, drop column if exists motivi, drop column if exists qualita;
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_stato_check;
alter table public.seo_rank_rilevazioni add constraint seo_rank_rilevazioni_stato_check check (stato in ('completata', 'fallita'));
-- i privilegi della 0149 sulla registrazione diretta (come prima della 0152)
grant execute on function public.seo_rank_rilevazione_registra(bigint, text, text, integer, integer, numeric, text, timestamptz, jsonb) to authenticated, service_role;
commit;
-- Dopo: rieseguire 01-verifica-prima-0152.sql; le quattro IMPRONTE devono tornare quelle del PRIMA.
