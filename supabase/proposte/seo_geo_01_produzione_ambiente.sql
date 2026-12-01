-- PASSO SUCCESSIVO ALLA 0147, SOLO IN PRODUZIONE (FASE 08 RELEASE): dichiara l'ambiente «produzione» per la console SEO & GEO.
-- Da eseguire a mano dal titolare nell'editor SQL del progetto di PRODUZIONE, subito dopo la 0147 e la verifica DOPO.
-- Effetti: contenuti di collaudo rifiutati, eventuali contenuti di collaudo esclusi dal sito, installazione della pulizia di collaudo
-- rifiutata. La riga, una volta 'produzione', NON si cambia né si cancella (trigger). Idempotente: rieseguirlo non cambia nulla.
-- MAI sullo staging né in locale (lo staging resterebbe senza pulizia dei dati di collaudo).
insert into public.seo_impostazioni (chiave, valore) values ('ambiente', 'produzione')
on conflict (chiave) do nothing;
select chiave, valore, impostata_il, public.seo_ambiente() as letto_da_seo_ambiente from public.seo_impostazioni;
