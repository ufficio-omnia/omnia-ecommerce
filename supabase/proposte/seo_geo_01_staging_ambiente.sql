-- RIALLINEAMENTO DELLO STAGING ALLA 0147 DEFINITIVA — PASSO 3 di 3 (FASE 09 RELEASE). SOLO STAGING (ryawdldqiumqsskrnyps).
-- Ordine: (1) supabase/migrations/0147_seo_console_operativa.sql (definitiva, idempotente), (2) supabase/proposte/seo_geo_01_pulizia_collaudo.sql,
-- (3) questo file. Dichiara l'ambiente «staging» nella tabella seo_impostazioni creata dalla 0147 definitiva: i contenuti di collaudo restano
-- ammessi e la pulizia di collaudo resta installabile. MAI in produzione: là l'ambiente è 'produzione' (seo_geo_01_produzione_ambiente.sql)
-- e non si cambia. Idempotente: se l'ambiente è già dichiarato non cambia nulla; se è 'produzione' si ferma con un errore.
do $$
begin
  if public.seo_ambiente() = 'produzione' then
    raise exception 'seo: questo database è dichiarato PRODUZIONE: il file dello staging non si applica qui' using errcode = 'P0001';
  end if;
end $$;
insert into public.seo_impostazioni (chiave, valore) values ('ambiente', 'staging')
on conflict (chiave) do nothing;
select chiave, valore, impostata_il, public.seo_ambiente() as letto_da_seo_ambiente from public.seo_impostazioni;
