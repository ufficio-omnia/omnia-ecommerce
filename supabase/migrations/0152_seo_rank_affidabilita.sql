-- 0152 · SEO & GEO · AUT-SERP BIS: affidabilità del Rank Tracker (PROPOSTA: da applicare A MANO solo dopo autorizzazione del titolare).
-- Non modifica né riscrive la 0149 (tabelle del Rank Tracker) né la 0150 (sospensione account, altro modulo). Solo aggiunte:
--  S2/S3 qualità della risposta: stato «non_attendibile» + qualità e motivi (una SERP degradata non diventa mai «non rilevato»);
--  S4 tracciabilità: meta (task, località, lingua, dispositivo, profondità, pagine, check_url ripulito, data della risposta, ripristinati);
--  invalidazione TRACCIABILE di una rilevazione (chi, quando, perché) senza cancellare lo storico né toccare il costo;
--  S5/S7 operazioni RISERVATE: diritto atomico di chiamare il fornitore (lucchetto transazionale, valido tra schede e istanze), costo
--       massimo riservato sul tetto prima della chiamata, nessun doppione nello stesso ciclo, stato «incerta» su timeout e riconciliazione
--       manuale con il pannello del fornitore. Nessuna garanzia «exactly-once» presso il fornitore: si garantisce che la console non
--       invii DI NUOVO una richiesta finché l'esito precedente non è chiuso o riconciliato.
-- Idempotente. Nessun dato esistente viene modificato: le righe precedenti restano con qualità NULL (la console la ricava dai risultati).

-- ───── rilevazioni: qualità, motivi, tracciabilità, invalidazione ─────
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_stato_check;
alter table public.seo_rank_rilevazioni add constraint seo_rank_rilevazioni_stato_check check (stato in ('completata', 'fallita', 'non_attendibile'));
alter table public.seo_rank_rilevazioni add column if not exists qualita text;
alter table public.seo_rank_rilevazioni add column if not exists motivi text[] not null default '{}';
alter table public.seo_rank_rilevazioni add column if not exists meta jsonb;
alter table public.seo_rank_rilevazioni add column if not exists operazione_id uuid;
alter table public.seo_rank_rilevazioni add column if not exists invalidata_il timestamptz;
alter table public.seo_rank_rilevazioni add column if not exists invalidata_da text;
alter table public.seo_rank_rilevazioni add column if not exists motivo_invalidazione text;
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_qualita_check;
alter table public.seo_rank_rilevazioni add constraint seo_rank_rilevazioni_qualita_check check (
     qualita is null
  or (stato = 'completata' and qualita in ('valida', 'valida_ripristinata'))
  or (stato = 'non_attendibile' and qualita in ('degradata', 'parziale'))
  or (stato = 'fallita' and qualita = 'errore'));
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_motivi_check;
alter table public.seo_rank_rilevazioni add constraint seo_rank_rilevazioni_motivi_check check (cardinality(motivi) <= 10);
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_meta_check;
alter table public.seo_rank_rilevazioni add constraint seo_rank_rilevazioni_meta_check check (meta is null or (jsonb_typeof(meta) = 'object' and pg_column_size(meta) <= 6144));
alter table public.seo_rank_rilevazioni drop constraint if exists seo_rank_rilevazioni_invalidazione_check;
alter table public.seo_rank_rilevazioni add constraint seo_rank_rilevazioni_invalidazione_check check (
     (invalidata_il is null and invalidata_da is null and motivo_invalidazione is null)
  or (invalidata_il is not null and invalidata_da is not null and char_length(motivo_invalidazione) between 10 and 300));

alter table public.seo_rank_risultati add column if not exists ripristinato boolean not null default false;

-- ───── operazioni riservate (S5, S7) ─────
create table if not exists public.seo_rank_operazioni (
  id uuid primary key,
  ciclo uuid not null,
  keyword_id bigint not null references public.seo_rank_keyword (id) on delete restrict,
  fornitore text not null check (fornitore ~ '^[a-z0-9_-]{2,40}$'),
  profondita integer not null check (profondita in (10, 20, 50, 100)),
  stato text not null check (stato in ('riservata', 'inviata', 'completata', 'incerta', 'annullata', 'riconciliata')),
  costo_riservato numeric(10, 4) not null check (costo_riservato >= 0),
  costo_effettivo numeric(10, 4) check (costo_effettivo is null or costo_effettivo >= 0),
  task_id text check (task_id is null or task_id ~ '^[A-Za-z0-9-]{8,80}$'),
  rilevazione_id uuid references public.seo_rank_rilevazioni (id) on delete set null,
  nota text check (nota is null or char_length(nota) <= 300),
  avviata_da text not null,
  creata_il timestamptz not null default now(),
  inviata_il timestamptz,
  chiusa_il timestamptz,
  chiusa_da text,
  unique (ciclo, keyword_id)
);
-- al massimo UNA operazione aperta (riservata, inviata o incerta) per keyword: vincolo del database, non solo del pulsante
create unique index if not exists seo_rank_operazioni_aperta_idx on public.seo_rank_operazioni (keyword_id) where stato in ('riservata', 'inviata', 'incerta');
create index if not exists seo_rank_operazioni_data_idx on public.seo_rank_operazioni (creata_il desc);

-- Spesa del mese (UTC): costi effettivi delle rilevazioni reali del mese + costo RISERVATO di TUTTE le operazioni aperte o incerte, di
-- qualunque mese (al cambio del mese una riserva non riconciliata resta impegnata: può essere stata addebitata) + costo dichiarato delle
-- operazioni del mese riconciliate come addebitate senza rilevazione. Le operazioni completate sono già nel costo della rilevazione.
create or replace function public.seo_rank_spesa_mese() returns numeric language plpgsql stable security definer set search_path = '' as $$
declare inizio timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc'; a numeric; b numeric;
begin
  perform public.seo_richiedi_admin();
  select coalesce(sum(costo_usd), 0) into a from public.seo_rank_rilevazioni where fornitore <> 'simulato' and rilevata_il >= inizio;
  select coalesce(sum(case when stato in ('riservata', 'inviata', 'incerta') then costo_riservato
                           when stato = 'riconciliata' and rilevazione_id is null then coalesce(costo_effettivo, 0) else 0 end), 0)
    into b from public.seo_rank_operazioni where fornitore <> 'simulato' and (stato in ('riservata', 'inviata', 'incerta') or creata_il >= inizio);
  return a + b;
end $$;

-- Acquisisce ATOMICAMENTE il diritto di chiamare il fornitore per una keyword e riserva il costo massimo sul tetto. Serializzata da un
-- lucchetto transazionale: due schede o due istanze Vercel non possono superare insieme il tetto né riservare la stessa keyword.
create or replace function public.seo_rank_operazione_riserva(p_id uuid, p_ciclo uuid, p_keyword_id bigint, p_fornitore text, p_costo numeric)
returns numeric language plpgsql security definer set search_path = '' as $$
declare cfg jsonb; k public.seo_rank_keyword; costo numeric; tetto numeric; spesa numeric;
begin
  perform public.seo_richiedi_umano();
  perform pg_advisory_xact_lock(hashtext('seo_rank_operazioni')::bigint);
  -- una riserva mai inviata da oltre 10 minuti non ha prodotto chiamate: si annulla (le «inviate» restano da riconciliare a mano)
  update public.seo_rank_operazioni set stato = 'annullata', costo_effettivo = 0, nota = 'riserva scaduta: richiesta mai inviata', chiusa_il = now(), chiusa_da = 'sistema'
   where stato = 'riservata' and creata_il < now() - interval '10 minutes';
  select valore into cfg from public.seo_configurazione where chiave = 'rank_tracker';
  if cfg is null or cfg ->> 'fornitore' is distinct from p_fornitore then raise exception 'seo: fornitore non configurato' using errcode = 'P0001'; end if;
  if p_fornitore <> 'simulato' then
    if coalesce((cfg ->> 'attivo')::boolean, false) is not true then raise exception 'seo: monitoraggio non attivato dal titolare' using errcode = 'P0001'; end if;
    tetto := coalesce((cfg ->> 'tettoMensileUsd')::numeric, 0);
    if tetto <= 0 then raise exception 'seo: tetto mensile di spesa a zero' using errcode = 'P0001'; end if;
  end if;
  select * into k from public.seo_rank_keyword where id = p_keyword_id;
  if not found then raise exception 'seo: keyword inesistente' using errcode = 'P0002'; end if;
  if not k.attiva then raise exception 'seo: keyword sospesa' using errcode = 'P0001'; end if;
  if exists (select 1 from public.seo_rank_operazioni where keyword_id = p_keyword_id and stato in ('riservata', 'inviata', 'incerta')) then
    raise exception 'seo: operazione già aperta o in stato incerto per questa keyword: riconciliarla prima di ripetere' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.seo_rank_operazioni where ciclo = p_ciclo and keyword_id = p_keyword_id) then
    raise exception 'seo: keyword già elaborata in questo ciclo di rilevazione' using errcode = 'P0001';
  end if;
  -- nessun doppione: una rilevazione reale non invalidata delle ultime 20 ore (valida, degradata o parziale) blocca la ripetizione;
  -- per ripetere intenzionalmente la si invalida prima, con un motivo (gli errori tecnici, a costo zero, non bloccano)
  if exists (select 1 from public.seo_rank_rilevazioni where keyword_id = p_keyword_id and fornitore <> 'simulato' and invalidata_il is null
             and stato in ('completata', 'non_attendibile') and rilevata_il > now() - interval '20 hours') then
    raise exception 'seo: keyword già rilevata nelle ultime 20 ore: per ripeterla invalidare prima la rilevazione' using errcode = 'P0001';
  end if;
  -- costo riservato: mai meno del massimo ordinario del listino (DataForSEO Live + resolve_poisoned_results)
  costo := coalesce(p_costo, 0);
  if p_fornitore = 'dataforseo' then costo := greatest(costo, (ceil(k.profondita / 10.0) + 1) * 0.002); end if;
  if costo < 0 or costo > 1 then raise exception 'seo: costo riservato non valido' using errcode = 'P0001'; end if;
  if p_fornitore <> 'simulato' then
    spesa := public.seo_rank_spesa_mese();
    if spesa + costo > tetto then raise exception 'seo: tetto mensile raggiunto (spesa e riserve %, tetto %)', round(spesa, 4), tetto using errcode = 'P0001'; end if;
  end if;
  insert into public.seo_rank_operazioni (id, ciclo, keyword_id, fornitore, profondita, stato, costo_riservato, avviata_da)
  values (p_id, p_ciclo, p_keyword_id, p_fornitore, k.profondita, 'riservata', costo, public.seo_attore(null));
  return costo;
end $$;

-- Passaggio a «inviata» subito prima della chiamata. Ricontrolla l'autorizzazione: se nel frattempo il monitoraggio è stato spento (o il
-- fornitore cambiato) la riserva viene ANNULLATA e nessuna chiamata parte. Una riserva annullata non torna mai «inviata».
create or replace function public.seo_rank_operazione_invia(p_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare o public.seo_rank_operazioni; cfg jsonb;
begin
  perform public.seo_richiedi_umano();
  select * into o from public.seo_rank_operazioni where id = p_id for update;
  if not found or o.stato <> 'riservata' then raise exception 'seo: operazione non riservata' using errcode = 'P0001'; end if;
  select valore into cfg from public.seo_configurazione where chiave = 'rank_tracker';
  if o.fornitore <> 'simulato' and (cfg is null or cfg ->> 'fornitore' is distinct from o.fornitore or coalesce((cfg ->> 'attivo')::boolean, false) is not true) then
    update public.seo_rank_operazioni set stato = 'annullata', costo_effettivo = 0, nota = 'monitoraggio spento o fornitore cambiato prima dell''invio', chiusa_il = now(), chiusa_da = 'sistema' where id = p_id;
    return 'annullata'; -- nessun errore: il chiamante NON chiama il fornitore
  end if;
  update public.seo_rank_operazioni set stato = 'inviata', inviata_il = now() where id = p_id;
  return 'inviata';
end $$;

-- Chiude l'operazione registrando la rilevazione (testata, qualità, meta, risultati) in UNA transazione. Keyword, fornitore e profondità
-- richiesta vengono dall'operazione, non dal chiamante. Le posizioni organiche non superano la profondità letta.
create or replace function public.seo_rank_operazione_registra(p_id uuid, p_stato text, p_qualita text, p_motivi text[], p_meta jsonb,
  p_profondita_letta integer, p_costo numeric, p_errore text, p_rilevata_il timestamptz, p_risultati jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.seo_rank_operazioni; r uuid; x jsonb; t text;
begin
  perform public.seo_richiedi_umano();
  select * into o from public.seo_rank_operazioni where id = p_id for update;
  if not found or o.stato not in ('riservata', 'inviata') then raise exception 'seo: operazione non aperta' using errcode = 'P0001'; end if;
  if jsonb_typeof(coalesce(p_risultati, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_risultati, '[]'::jsonb)) > 220 then
    raise exception 'seo: risultati non validi' using errcode = 'P0001';
  end if;
  if p_profondita_letta > o.profondita then raise exception 'seo: profondità letta oltre quella richiesta' using errcode = 'P0001'; end if;
  t := nullif(p_meta ->> 'taskId', '');
  if t is not null and t !~ '^[A-Za-z0-9-]{8,80}$' then t := null; end if;
  insert into public.seo_rank_rilevazioni (keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, errore, rilevata_il, avviata_da,
    qualita, motivi, meta, operazione_id)
  values (o.keyword_id, o.fornitore, p_stato, o.profondita, p_profondita_letta, coalesce(p_costo, 0), left(p_errore, 300), p_rilevata_il, public.seo_attore(null),
    p_qualita, coalesce(p_motivi[1:10], '{}'), p_meta, o.id)
  returning id into r;
  for x in select * from jsonb_array_elements(coalesce(p_risultati, '[]'::jsonb)) loop
    if x ->> 'tipo' = 'organico' and (x ->> 'posizione')::integer > p_profondita_letta then
      raise exception 'seo: posizione organica oltre la profondità letta' using errcode = 'P0001';
    end if;
    insert into public.seo_rank_risultati (rilevazione_id, tipo, posizione, dominio, url, titolo, ripristinato)
    values (r, x ->> 'tipo', (x ->> 'posizione')::integer, x ->> 'dominio', x ->> 'url', left(x ->> 'titolo', 300), coalesce((x ->> 'ripristinato')::boolean, false));
  end loop;
  -- il costo effettivo si registra sempre com'è; se supera il riservato l'anomalia resta annotata sull'operazione
  update public.seo_rank_operazioni set stato = 'completata', costo_effettivo = coalesce(p_costo, 0), task_id = t, rilevazione_id = r,
         nota = case when coalesce(p_costo, 0) > o.costo_riservato then 'ANOMALIA: costo effettivo oltre il riservato' else nota end,
         chiusa_il = now(), chiusa_da = public.seo_attore(null) where id = p_id;
  return r;
end $$;

-- Timeout o errore di rete DOPO l'invio: esito sconosciuto, il costo riservato resta impegnato finché una persona non riconcilia.
create or replace function public.seo_rank_operazione_incerta(p_id uuid, p_nota text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  update public.seo_rank_operazioni set stato = 'incerta', nota = left(p_nota, 300) where id = p_id and stato in ('riservata', 'inviata');
  if not found then raise exception 'seo: operazione non aperta' using errcode = 'P0001'; end if;
end $$;

-- Riconciliazione MANUALE con il pannello del fornitore (Usage → task): addebitata (costo e task) o non addebitata. Nessuna nuova chiamata.
create or replace function public.seo_rank_operazione_riconcilia(p_id uuid, p_addebitata boolean, p_costo numeric, p_task_id text, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.seo_rank_operazioni;
begin
  perform public.seo_richiedi_umano();
  select * into o from public.seo_rank_operazioni where id = p_id for update;
  if not found then raise exception 'seo: operazione inesistente' using errcode = 'P0002'; end if;
  if not (o.stato = 'incerta' or (o.stato = 'inviata' and o.inviata_il < now() - interval '10 minutes')) then
    raise exception 'seo: si riconciliano solo le operazioni incerte o inviate da oltre 10 minuti' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_nota, ''))) < 10 then raise exception 'seo: indicare come è stata verificata (almeno 10 caratteri)' using errcode = 'P0001'; end if;
  if p_addebitata and (p_costo is null or p_costo <= 0 or p_costo > 1) then raise exception 'seo: costo addebitato non valido' using errcode = 'P0001'; end if;
  if p_task_id is not null and p_task_id !~ '^[A-Za-z0-9-]{8,80}$' then raise exception 'seo: identificativo del task non valido' using errcode = 'P0001'; end if;
  update public.seo_rank_operazioni set stato = 'riconciliata', costo_effettivo = case when p_addebitata then p_costo else 0 end,
         task_id = coalesce(p_task_id, task_id), nota = left(btrim(p_nota), 300), chiusa_il = now(), chiusa_da = public.seo_attore(null) where id = p_id;
end $$;

-- Invalidazione tracciabile: la rilevazione resta nello storico (risultati, costo, data, task) ma esce da posizioni, variazioni, avvisi,
-- metriche, baseline e Growth Engine. Non si annulla (una seconda invalidazione è rifiutata) e non cambia il costo.
create or replace function public.seo_rank_rilevazione_invalida(p_id uuid, p_motivo text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  if char_length(btrim(coalesce(p_motivo, ''))) not between 10 and 300 then raise exception 'seo: motivo dell''invalidazione da 10 a 300 caratteri' using errcode = 'P0001'; end if;
  update public.seo_rank_rilevazioni set invalidata_il = now(), invalidata_da = public.seo_attore(null), motivo_invalidazione = btrim(p_motivo)
   where id = p_id and invalidata_il is null;
  if not found then raise exception 'seo: rilevazione inesistente o già invalidata' using errcode = 'P0001'; end if;
end $$;

-- ───── sicurezza ─────
alter table public.seo_rank_operazioni enable row level security;
alter table public.seo_rank_operazioni force row level security;
revoke all on public.seo_rank_operazioni from public, anon, authenticated;
grant select on public.seo_rank_operazioni to authenticated;
grant all on public.seo_rank_operazioni to service_role;
drop policy if exists seo_rank_operazioni_admin on public.seo_rank_operazioni;
create policy seo_rank_operazioni_admin on public.seo_rank_operazioni for select to authenticated using (public.is_admin());
drop policy if exists seo_rank_operazioni_service on public.seo_rank_operazioni;
create policy seo_rank_operazioni_service on public.seo_rank_operazioni for all to service_role using (true) with check (true);

do $$
declare f text;
begin
  foreach f in array array['seo_rank_spesa_mese()', 'seo_rank_operazione_riserva(uuid,uuid,bigint,text,numeric)', 'seo_rank_operazione_invia(uuid)',
    'seo_rank_operazione_registra(uuid,text,text,text[],jsonb,integer,numeric,text,timestamptz,jsonb)', 'seo_rank_operazione_incerta(uuid,text)',
    'seo_rank_operazione_riconcilia(uuid,boolean,numeric,text,text)', 'seo_rank_rilevazione_invalida(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
-- la registrazione diretta della 0149 non passa dalla riserva: dopo la 0152 non è più eseguibile né dalle sessioni della console né dalla
-- service_role (nessun codice dell'applicazione la usa). La service_role resta comunque un ruolo di servizio fidato per costruzione.
revoke execute on function public.seo_rank_rilevazione_registra(bigint, text, text, integer, integer, numeric, text, timestamptz, jsonb) from public, anon, authenticated, service_role;
