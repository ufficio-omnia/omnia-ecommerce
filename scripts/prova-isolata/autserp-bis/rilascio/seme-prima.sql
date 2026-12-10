-- Dati SINTETICI che imitano lo stato di produzione prima della 0152: Rank Tracker spento, una keyword, la rilevazione degradata del 09/12.
insert into public.seo_configurazione (chiave, valore, aggiornato_da)
values ('rank_tracker', '{"fornitore":"dataforseo","attivo":false,"tettoMensileUsd":2,"sogliaAvviso":1}', 'collaudo')
on conflict (chiave) do update set valore = excluded.valore;
insert into public.seo_rank_keyword (keyword, dispositivo, priorita, origine, creato_da) values ('omnia ai', 'desktop', 'P1', 'commerciali', 'collaudo'), ('ai per gare d''appalto', 'desktop', 'P1', 'commerciali', 'collaudo');
insert into public.seo_rank_rilevazioni (id, keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, rilevata_il, avviata_da)
select '00000000-0000-4000-8000-000000000071', id, 'dataforseo', 'completata', 100, 84, 0.018, '2026-12-09 14:57:49+00', 'collaudo' from public.seo_rank_keyword where keyword = 'omnia ai';
insert into public.seo_rank_risultati (rilevazione_id, tipo, posizione, dominio, url, titolo) values
 ('00000000-0000-4000-8000-000000000071', 'organico', 1, 'google.it', 'https://google.it/goto?url=https://www.esempio.it/pagina&gsessionid=FINTO123&sxsrf=FINTO456', 'x'),
 ('00000000-0000-4000-8000-000000000071', 'organico', 2, 'play.google.com', 'https://play.google.com/store/apps/details?id=com.esempio&hl=vi', 'y');
