-- AUT-SERP BIS · PROPOSTA di sanificazione dei token di sessione nella SOLA rilevazione degradata di «omnia ai» del 09/12/2026.
-- NON ESEGUITA. Richiede una conferma separata del titolare. Da lanciare nell'editor SQL di produzione, DOPO la 0152 (indipendente da essa).
-- Cosa fa: negli URL di reindirizzamento di Google (host google.*, percorso /goto o /url) di quella sola rilevazione toglie SOLO i parametri
-- di sessione e tracciamento (elenco chiuso qui sotto). Conserva schema, dominio, percorso, il parametro «url» con la destinazione e ogni altro
-- parametro: il reindirizzamento resta riconoscibile come prova dell'anomalia.
-- Cosa NON tocca: costo, data, keyword, posizioni, domini, titoli, id, stato economico, qualità o invalidazione, altre rilevazioni, altri URL.
-- Non stampa mai URL o token: solo conteggi, nomi dei parametri e impronte.
-- Finisce con ROLLBACK: per applicarla davvero il titolare sostituisce l'ultima riga con COMMIT dopo aver letto i controlli.
begin;

create temporary table tmp_sanifica_param (nome text primary key) on commit drop;
insert into tmp_sanifica_param values ('gsessionid'), ('sxsrf'), ('ved'), ('usg'), ('ei'), ('sa'), ('opi'), ('sca_esv'), ('sstk'), ('aqs'), ('gs_lcrp'), ('rlz'), ('uact'), ('cd'), ('cad'), ('esrc'), ('source');

-- 1. la riga bersaglio: esattamente UNA rilevazione, altrimenti ci si ferma
create temporary table tmp_sanifica_bersaglio on commit drop as
  select r.id from public.seo_rank_rilevazioni r join public.seo_rank_keyword k on k.id = r.keyword_id
  where k.keyword = 'omnia ai' and r.fornitore = 'dataforseo' and r.rilevata_il >= '2026-12-09 14:00+00' and r.rilevata_il < '2026-12-09 16:00+00';
do $$ begin
  if (select count(*) from tmp_sanifica_bersaglio) <> 1 then raise exception 'sanificazione ferma: attesa UNA rilevazione, trovate %', (select count(*) from tmp_sanifica_bersaglio); end if;
end $$;

-- 2. fotografia PRIMA (senza valori)
create temporary table tmp_sanifica_prima on commit drop as select
  (select md5(string_agg(x.tipo || x.posizione || x.dominio || coalesce(x.titolo, ''), ',' order by x.tipo, x.posizione)) from public.seo_rank_risultati x where x.rilevazione_id in (select id from tmp_sanifica_bersaglio)) campi_non_url,
  (select md5(string_agg(r.id::text || r.keyword_id || r.stato || r.costo_usd || r.rilevata_il || coalesce(r.profondita_letta, -1) || coalesce(r.qualita, '') || coalesce(r.invalidata_il::text, ''), ',')) from public.seo_rank_rilevazioni r where r.id in (select id from tmp_sanifica_bersaglio)) rilevazione,
  (select md5(string_agg(r.id::text || x.posizione || x.url, ',' order by r.id, x.tipo, x.posizione)) from public.seo_rank_rilevazioni r join public.seo_rank_risultati x on x.rilevazione_id = r.id where r.id not in (select id from tmp_sanifica_bersaglio)) altre_rilevazioni,
  (select count(*) from public.seo_rank_risultati where rilevazione_id in (select id from tmp_sanifica_bersaglio)) risultati;

-- 3. riscrittura: per ogni URL di reindirizzamento si ricompone la query senza i parametri dell'elenco, nell'ordine originale
with bersaglio as (
  select x.rilevazione_id, x.tipo, x.posizione, x.url,
         split_part(x.url, '?', 1) base, substr(x.url, strpos(x.url, '?') + 1) query
  from public.seo_rank_risultati x
  where x.rilevazione_id in (select id from tmp_sanifica_bersaglio)
    and x.url ~* '^https?://(www\.)?google\.[a-z.]{2,10}/(goto|url)\?'
), ricomposto as (
  select b.rilevazione_id, b.tipo, b.posizione,
         b.base || coalesce('?' || (select string_agg(p, '&' order by o) from regexp_split_to_table(b.query, '&') with ordinality t(p, o)
                                   where p <> '' and lower(split_part(p, '=', 1)) not in (select nome from tmp_sanifica_param)), '') pulito
  from bersaglio b
)
update public.seo_rank_risultati x set url = r.pulito
from ricomposto r where x.rilevazione_id = r.rilevazione_id and x.tipo = r.tipo and x.posizione = r.posizione and x.url is distinct from r.pulito;

-- 4. controlli DOPO (ognuno deve dire OK; nessun valore stampato)
select controllo || '|' || case when ok then 'OK' else 'FERMO' end from (
  select 'nessun parametro di sessione rimasto' controllo, not exists (
    select 1 from public.seo_rank_risultati x, regexp_split_to_table(substr(x.url, strpos(x.url, '?') + 1), '&') p
    where x.rilevazione_id in (select id from tmp_sanifica_bersaglio) and x.url ~* '^https?://(www\.)?google\.[a-z.]{2,10}/(goto|url)\?'
      and lower(split_part(p, '=', 1)) in (select nome from tmp_sanifica_param)) ok
  union all select 'reindirizzamenti ancora riconoscibili (google.*/goto o /url con parametro url)', (
    select count(*) filter (where x.url ~* '^https?://(www\.)?google\.[a-z.]{2,10}/(goto|url)\?(.*&)?url=') = count(*) filter (where x.dominio ~* '^(www\.)?google\.')
    from public.seo_rank_risultati x where x.rilevazione_id in (select id from tmp_sanifica_bersaglio))
  union all select 'posizioni, domini, titoli e tipi identici', (select md5(string_agg(x.tipo || x.posizione || x.dominio || coalesce(x.titolo, ''), ',' order by x.tipo, x.posizione)) from public.seo_rank_risultati x where x.rilevazione_id in (select id from tmp_sanifica_bersaglio)) = (select campi_non_url from tmp_sanifica_prima)
  union all select 'rilevazione identica (costo, data, keyword, stato, qualità, invalidazione)', (select md5(string_agg(r.id::text || r.keyword_id || r.stato || r.costo_usd || r.rilevata_il || coalesce(r.profondita_letta, -1) || coalesce(r.qualita, '') || coalesce(r.invalidata_il::text, ''), ',')) from public.seo_rank_rilevazioni r where r.id in (select id from tmp_sanifica_bersaglio)) = (select rilevazione from tmp_sanifica_prima)
  union all select 'altre rilevazioni intatte', coalesce((select md5(string_agg(r.id::text || x.posizione || x.url, ',' order by r.id, x.tipo, x.posizione)) from public.seo_rank_rilevazioni r join public.seo_rank_risultati x on x.rilevazione_id = r.id where r.id not in (select id from tmp_sanifica_bersaglio)), '') = coalesce((select altre_rilevazioni from tmp_sanifica_prima), '')
  union all select 'stesso numero di risultati', (select count(*) from public.seo_rank_risultati where rilevazione_id in (select id from tmp_sanifica_bersaglio)) = (select risultati from tmp_sanifica_prima)
) c;
-- nomi dei parametri rimasti negli URL di reindirizzamento (solo NOMI, mai valori), da leggere prima del COMMIT
select 'parametri rimasti|' || coalesce(string_agg(distinct lower(split_part(p, '=', 1)), ', '), '-')
from public.seo_rank_risultati x, regexp_split_to_table(substr(x.url, strpos(x.url, '?') + 1), '&') p
where x.rilevazione_id in (select id from tmp_sanifica_bersaglio) and x.url ~* '^https?://(www\.)?google\.[a-z.]{2,10}/(goto|url)\?';

rollback; -- sostituire con COMMIT solo con la conferma del titolare e tutti i controlli «OK»
