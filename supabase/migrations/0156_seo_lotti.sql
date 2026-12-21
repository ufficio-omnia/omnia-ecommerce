-- ═════════════════════════════ 0156 · EDITORIAL FACTORY: LOTTI EDITORIALI (SEO & GEO) ═════════════════════════════
-- Proposta del 20/12/2026 (report 85). NON applicata: prima lo staging con l'approvazione del titolare, poi la produzione.
-- Riusa l'orchestrazione della 0149 (seo_elaborazioni, passi con gettone, seo_job_crea con prenotazione atomica): nessun motore nuovo.
--
-- Cosa aggiunge:
--  * seo_lotti / seo_lotti_voci / seo_lotti_eventi: un lotto raggruppa fino a 50 pagine; ogni voce punta alla SUA elaborazione 0149.
--  * seo_lotti_passi: chiave di idempotenza dell'esecutore (elaborazione + passo + revisione): lo stesso passo non parte due volte.
--  * seo_job_agenti.lotto_id + seo_job_crea ridefinita: il TETTO DEL LOTTO si controlla sotto lo STESSO lucchetto dei tetti per job,
--    mensile e di categoria (due job concorrenti non superano insieme nessun tetto); un lotto fermo o con un costo INCERTO non spende.
--  * Margine comune: si usa per uno sforamento di categoria SOLO se il titolare lo ha autorizzato (budget.margineAutorizzato = true,
--    conferma scritta in console). Di base NO (brief §11: «Non utilizzare il margine comune per aggirare i limiti delle categorie»).
--  * Esecutore (service_role): turno esclusivo del lotto con scadenza, blocco di una voce, rilascio con arresto per anomalia.
--  * Pubblicazione programmata: la PERSONA programma (contenuto approvato, versione e impronta esatte); il servizio esegue all'ora
--    indicata solo se nulla è cambiato. L'AI non approva e non pubblica: la decisione resta registrata con il nome della persona.
--  * seo_piano_collega: ammessa anche per il servizio (collega una bozza alla voce del piano con lo STESSO URL: nessuna decisione editoriale).
--
-- Regole che NON cambiano: preparazione, avvio, ripresa, annullamento delle elaborazioni, approvazione di fatti, figure e versioni,
-- pubblicazione immediata e archiviazione restano riservati a una PERSONA amministratrice (seo_richiedi_umano).

-- ───── Tabelle ─────
create table if not exists public.seo_lotti (
  id uuid primary key default gen_random_uuid(),
  titolo text not null check (char_length(titolo) between 3 and 160),
  obiettivo text not null default '' check (char_length(obiettivo) <= 1000),
  composizione text not null default 'personalizzato' check (composizione in ('pilota', 'editoriale', 'commerciale', 'personalizzato')),
  stato text not null default 'preparato' check (stato in ('preparato', 'in_corso', 'fermato', 'concluso', 'annullato')),
  stima_usd numeric(10, 4) not null default 0 check (stima_usd >= 0),
  tetto_usd numeric(10, 4) not null default 0 check (tetto_usd >= 0 and tetto_usd <= 200),
  margine_pagina numeric(4, 2) not null default 0.25 check (margine_pagina between 0 and 1),
  concorrenza integer not null default 2 check (concorrenza between 1 and 3),
  errori_consecutivi integer not null default 0 check (errori_consecutivi >= 0),
  motivo_stato text check (motivo_stato is null or char_length(motivo_stato) <= 500),
  esecutore_token uuid,
  esecutore_fino timestamptz,
  ultimo_giro_il timestamptz,
  autorizzato_da text,
  autorizzato_il timestamptz,
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz,
  concluso_il timestamptz
);
create index if not exists seo_lotti_stato_idx on public.seo_lotti (stato, creato_il);

create table if not exists public.seo_lotti_voci (
  id bigint generated always as identity primary key,
  lotto_id uuid not null references public.seo_lotti (id) on delete cascade,
  ordine integer not null check (ordine between 1 and 500),
  genere text not null check (genere in ('nuova_pagina', 'guida', 'magazine', 'glossario', 'aggiornamento_cms', 'revisione_registro')),
  url text not null check (url ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(url) <= 200),
  opportunita_id uuid references public.seo_opportunita (id) on delete set null,
  voce_url text,
  titolo text not null check (char_length(titolo) between 3 and 200),
  keyword text not null default '' check (char_length(keyword) <= 120),
  priorita integer not null default 3 check (priorita between 1 and 5),
  stima_usd numeric(10, 4) not null default 0 check (stima_usd >= 0),
  elaborazione_id uuid references public.seo_elaborazioni (id) on delete set null,
  -- revisione A1 di una pagina del registro (genere «revisione_registro»): pipeline dei job e brief fotografato all'avvio da una PERSONA
  pipeline uuid unique,
  brief jsonb check (brief is null or (jsonb_typeof(brief) = 'object' and pg_column_size(brief) <= 65536)),
  stato text not null default 'in_attesa' check (stato in ('in_attesa', 'avviata', 'bloccata', 'esclusa', 'conclusa')),
  motivo text check (motivo is null or char_length(motivo) <= 500),
  revisione integer not null default 0,
  aggiornato_il timestamptz,
  unique (lotto_id, url),
  unique (lotto_id, ordine)
);
create index if not exists seo_lotti_voci_lotto_idx on public.seo_lotti_voci (lotto_id, ordine);
create index if not exists seo_lotti_voci_elab_idx on public.seo_lotti_voci (elaborazione_id);
alter table public.seo_lotti_voci drop constraint if exists seo_lotti_voci_un_solo_lavoro;
alter table public.seo_lotti_voci add constraint seo_lotti_voci_un_solo_lavoro check (elaborazione_id is null or pipeline is null);
-- una pagina sta in UN solo lotto aperto (niente doppioni tra lotti)
create unique index if not exists seo_lotti_voci_url_aperta on public.seo_lotti_voci (url) where stato in ('in_attesa', 'avviata');

create table if not exists public.seo_lotti_eventi (
  id bigint generated always as identity primary key,
  lotto_id uuid not null references public.seo_lotti (id) on delete cascade,
  voce_id bigint references public.seo_lotti_voci (id) on delete set null,
  azione text not null check (azione ~ '^[a-z_]{2,40}$'),
  da text not null,
  dettaglio jsonb check (dettaglio is null or (jsonb_typeof(dettaglio) = 'object' and pg_column_size(dettaglio) <= 16384)),
  il timestamptz not null default now()
);
create index if not exists seo_lotti_eventi_idx on public.seo_lotti_eventi (lotto_id, il);

-- Chiave di idempotenza dell'esecutore: un passo di un'elaborazione (o di una revisione A1) a una data revisione si avvia UNA volta sola.
-- La chiave è «<elaborazione o pipeline>:<passo>:<revisione>»: dopo una ripresa di una persona la revisione cambia e il passo può ripartire.
create table if not exists public.seo_lotti_passi (
  id bigint generated always as identity primary key,
  lotto_id uuid not null references public.seo_lotti (id) on delete cascade,
  voce_id bigint not null references public.seo_lotti_voci (id) on delete cascade,
  chiave text not null unique check (char_length(chiave) <= 160),
  passo text not null check (passo ~ '^[a-z_-]{2,40}$'),
  revisione integer not null,
  esito text check (esito is null or char_length(esito) <= 300),
  il timestamptz not null default now()
);
create index if not exists seo_lotti_passi_voce_idx on public.seo_lotti_passi (voce_id, il);

create table if not exists public.seo_pubblicazioni_programmate (
  id bigint generated always as identity primary key,
  contenuto_id uuid not null references public.seo_contenuti (id) on delete cascade,
  lotto_id uuid references public.seo_lotti (id) on delete set null,
  versione integer not null,
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  pubblica_il timestamptz not null,
  stato text not null default 'programmata' check (stato in ('programmata', 'eseguita', 'annullata', 'scartata')),
  motivo text check (motivo is null or char_length(motivo) <= 300),
  pubblicazione_id bigint,
  programmata_da text not null,
  programmata_il timestamptz not null default now(),
  chiusa_il timestamptz
);
create unique index if not exists seo_pubblicazioni_programmate_aperta on public.seo_pubblicazioni_programmate (contenuto_id) where stato = 'programmata';
create index if not exists seo_pubblicazioni_programmate_ora on public.seo_pubblicazioni_programmate (stato, pubblica_il);

alter table public.seo_job_agenti add column if not exists lotto_id uuid references public.seo_lotti (id) on delete set null;
create index if not exists seo_job_agenti_lotto_idx on public.seo_job_agenti (lotto_id) where lotto_id is not null;

-- ───── Permessi: lettura solo agli amministratori, scritture solo dalle funzioni (come 0147/0149) ─────
do $$
declare t text;
begin
  foreach t in array array['seo_lotti', 'seo_lotti_voci', 'seo_lotti_eventi', 'seo_lotti_passi', 'seo_pubblicazioni_programmate'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || '_admin', t);
    execute format('drop policy if exists %I on public.%I', t || '_service', t);
    execute format('create policy %I on public.%I for all to service_role using (true) with check (true)', t || '_service', t);
  end loop;
end $$;

-- ───── Spesa del lotto (somma dei job a pagamento non annullati; stime finché non arriva il costo effettivo) ─────
create or replace function public.seo_lotto_speso(p_lotto uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(coalesce(j.costo_effettivo_usd, j.costo_stimato_usd)), 0)
  from public.seo_job_agenti j
  where j.fornitore not in ('simulato', 'deterministico') and j.stato <> 'annullato'
    and (j.lotto_id = p_lotto or j.pipeline in (select e.pipeline from public.seo_lotti_voci v join public.seo_elaborazioni e on e.id = v.elaborazione_id where v.lotto_id = p_lotto
                       union all select v.pipeline from public.seo_lotti_voci v where v.lotto_id = p_lotto and v.pipeline is not null));
$$;

-- Costo INCERTO nel lotto: job a pagamento «fallito» senza costo effettivo (il caso «in esecuzione» lo valuta l'esecutore col gettone).
create or replace function public.seo_lotto_incerti(p_lotto uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.seo_job_agenti j
  where j.fornitore not in ('simulato', 'deterministico') and j.stato = 'fallito' and j.costo_effettivo_usd is null
    and (j.lotto_id = p_lotto or j.pipeline in (select e.pipeline from public.seo_lotti_voci v join public.seo_elaborazioni e on e.id = v.elaborazione_id where v.lotto_id = p_lotto
                       union all select v.pipeline from public.seo_lotti_voci v where v.lotto_id = p_lotto and v.pipeline is not null));
$$;

-- ───── Funzioni della PERSONA ─────
-- Creazione: fino a 50 voci distinte, nessun URL già in un altro lotto aperto, nessuna pagina di singola gara (vincolo V1).
create or replace function public.seo_lotto_crea(p_titolo text, p_obiettivo text, p_composizione text, p_concorrenza integer, p_margine numeric, p_voci jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare chi text; v uuid; x jsonb; n integer := 0; stima numeric := 0; g text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if jsonb_typeof(p_voci) <> 'array' or jsonb_array_length(p_voci) < 1 or jsonb_array_length(p_voci) > 50 then
    raise exception 'seo: un lotto contiene da 1 a 50 pagine' using errcode = 'P0001';
  end if;
  insert into public.seo_lotti (titolo, obiettivo, composizione, concorrenza, margine_pagina, creato_da)
  values (btrim(p_titolo), left(coalesce(p_obiettivo, ''), 1000), coalesce(p_composizione, 'personalizzato'), coalesce(p_concorrenza, 2), coalesce(p_margine, 0.25), chi)
  returning id into v;
  for x in select * from jsonb_array_elements(p_voci) loop
    n := n + 1;
    g := x ->> 'genere';
    -- V1: nessuna pagina pubblica dedicata alle singole gare d'appalto, nessun archivio di bandi
    if (x ->> 'url') ~ '^/(gare|bandi|bando|gara|appalti|avvisi)(/|$)' then
      raise exception 'seo: vincolo V1: nessuna pagina dedicata alle singole gare (%).', x ->> 'url' using errcode = 'P0001';
    end if;
    if (x ->> 'opportunita') is not null and not exists (select 1 from public.seo_opportunita where id = (x ->> 'opportunita')::uuid and stato = 'pianificata') then
      raise exception 'seo: opportunità non approvata («pianificata») per %', x ->> 'url' using errcode = 'P0001';
    end if;
    insert into public.seo_lotti_voci (lotto_id, ordine, genere, url, opportunita_id, voce_url, titolo, keyword, priorita, stima_usd)
    values (v, n, g, x ->> 'url', (x ->> 'opportunita')::uuid, nullif(x ->> 'voce', ''), left(coalesce(x ->> 'titolo', x ->> 'url'), 200),
            left(coalesce(x ->> 'keyword', ''), 120), coalesce((x ->> 'priorita')::integer, 3), greatest(coalesce((x ->> 'stima')::numeric, 0), 0));
    stima := stima + greatest(coalesce((x ->> 'stima')::numeric, 0), 0);
  end loop;
  update public.seo_lotti set stima_usd = stima where id = v;
  insert into public.seo_lotti_eventi (lotto_id, azione, da, dettaglio) values (v, 'creato', chi, jsonb_build_object('voci', n, 'stima', stima));
  return v;
exception when unique_violation then
  raise exception 'seo: una delle pagine è già in un altro lotto aperto (o ripetuta nel lotto)' using errcode = 'PT409';
end $$;

-- Autorizzazione della SPESA del lotto (non approva fatti, pagine né pubblicazioni). Tetto ≥ stima, ≤ 200 USD.
create or replace function public.seo_lotto_avvia(p_id uuid, p_revisione integer, p_tetto numeric) returns integer
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.revisione <> p_revisione then raise exception 'seo: conflitto (lotto modificato nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if l.stato <> 'preparato' then raise exception 'seo: lotto già avviato' using errcode = 'PT409'; end if;
  if coalesce(p_tetto, -1) < l.stima_usd or p_tetto > 200 then raise exception 'seo: tetto del lotto inferiore alla stima o oltre 200 USD' using errcode = 'P0001'; end if;
  update public.seo_lotti set stato = 'in_corso', tetto_usd = p_tetto, autorizzato_da = chi, autorizzato_il = now(), motivo_stato = null,
    revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_lotti_eventi (lotto_id, azione, da, dettaglio) values (p_id, 'avviato', chi, jsonb_build_object('tetto', p_tetto, 'stima', l.stima_usd));
  return l.revisione + 1;
end $$;

-- Nuovo tetto (PERSONA), per esempio dopo «tetto del lotto raggiunto». Mai sotto la spesa già registrata.
create or replace function public.seo_lotto_tetto(p_id uuid, p_revisione integer, p_tetto numeric) returns integer
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.revisione <> p_revisione then raise exception 'seo: conflitto (lotto modificato nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if l.stato not in ('in_corso', 'fermato') then raise exception 'seo: lotto non aperto' using errcode = 'P0001'; end if;
  if coalesce(p_tetto, -1) < public.seo_lotto_speso(p_id) or p_tetto > 200 then raise exception 'seo: tetto sotto la spesa già registrata o oltre 200 USD' using errcode = 'P0001'; end if;
  update public.seo_lotti set tetto_usd = p_tetto, revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_lotti_eventi (lotto_id, azione, da, dettaglio) values (p_id, 'tetto', chi, jsonb_build_object('tetto', p_tetto, 'prima', l.tetto_usd));
  return l.revisione + 1;
end $$;

-- Collegamento voce → elaborazione (PERSONA, durante l'avvio): stesso URL, elaborazione aperta, autorizzato entro stima × (1 + margine).
create or replace function public.seo_lotto_voce_collega(p_voce bigint, p_elaborazione uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_lotti_voci; e public.seo_elaborazioni; l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into v from public.seo_lotti_voci where id = p_voce for update;
  if not found then raise exception 'seo: voce inesistente' using errcode = 'P0002'; end if;
  if v.genere = 'revisione_registro' then raise exception 'seo: una pagina del registro segue la revisione A1, non l''elaborazione del CMS' using errcode = 'P0001'; end if;
  select * into l from public.seo_lotti where id = v.lotto_id;
  if l.stato <> 'in_corso' then raise exception 'seo: lotto non in corso' using errcode = 'P0001'; end if;
  select * into e from public.seo_elaborazioni where id = p_elaborazione;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.url <> v.url then raise exception 'seo: l''elaborazione riguarda un altro URL' using errcode = 'P0001'; end if;
  if v.elaborazione_id is not null and v.elaborazione_id <> p_elaborazione then raise exception 'seo: voce già collegata a un''altra elaborazione' using errcode = 'PT409'; end if;
  if exists (select 1 from public.seo_lotti_voci x where x.elaborazione_id = p_elaborazione and x.id <> p_voce) then
    raise exception 'seo: elaborazione già in un altro lotto' using errcode = 'PT409';
  end if;
  if e.autorizzato_usd > round(v.stima_usd * (1 + l.margine_pagina), 4) + 0.0001 then
    raise exception 'seo: spesa autorizzata della pagina oltre la stima del lotto più il margine per pagina' using errcode = 'P0001';
  end if;
  update public.seo_lotti_voci set elaborazione_id = p_elaborazione, stato = 'avviata', motivo = null, revisione = revisione + 1, aggiornato_il = now() where id = p_voce;
  insert into public.seo_lotti_eventi (lotto_id, voce_id, azione, da, dettaglio) values (v.lotto_id, p_voce, 'voce_avviata', chi, jsonb_build_object('elaborazione', p_elaborazione));
end $$;

-- Revisione A1 di una pagina del registro (PERSONA, durante l'avvio): nuova pipeline e brief fotografato (pagina attuale + opportunità
-- approvate). Nessuna scrittura nel CMS né nel repository: il risultato resta una PROPOSTA privata (stesso percorso A1).
create or replace function public.seo_lotto_voce_collega_revisione(p_voce bigint, p_pipeline uuid, p_brief jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_lotti_voci; l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into v from public.seo_lotti_voci where id = p_voce for update;
  if not found then raise exception 'seo: voce inesistente' using errcode = 'P0002'; end if;
  if v.genere <> 'revisione_registro' then raise exception 'seo: solo le revisioni delle pagine del registro' using errcode = 'P0001'; end if;
  select * into l from public.seo_lotti where id = v.lotto_id;
  if l.stato <> 'in_corso' then raise exception 'seo: lotto non in corso' using errcode = 'P0001'; end if;
  if v.pipeline is not null and v.pipeline <> p_pipeline then raise exception 'seo: voce già collegata a un''altra revisione' using errcode = 'PT409'; end if;
  if p_brief is null or jsonb_typeof(p_brief -> 'revisione') <> 'object' or (p_brief -> 'revisione' -> 'attuale' ->> 'url') is distinct from v.url then
    raise exception 'seo: brief di revisione non valido per %', v.url using errcode = 'P0001';
  end if;
  if exists (select 1 from public.seo_job_agenti where pipeline = p_pipeline) then raise exception 'seo: pipeline già usata' using errcode = 'PT409'; end if;
  update public.seo_lotti_voci set pipeline = p_pipeline, brief = p_brief, stato = 'avviata', motivo = null, revisione = revisione + 1, aggiornato_il = now() where id = p_voce;
  insert into public.seo_lotti_eventi (lotto_id, voce_id, azione, da, dettaglio) values (v.lotto_id, p_voce, 'voce_avviata', chi, jsonb_build_object('pipeline', p_pipeline));
end $$;

-- Esclusione di una voce (PERSONA): non si elabora più; ciò che è già stato prodotto resta (bozza, costi, storico).
create or replace function public.seo_lotto_voce_escludi(p_voce bigint, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_lotti_voci; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into v from public.seo_lotti_voci where id = p_voce for update;
  if not found then raise exception 'seo: voce inesistente' using errcode = 'P0002'; end if;
  if v.stato in ('esclusa', 'conclusa') then return; end if;
  update public.seo_lotti_voci set stato = 'esclusa', motivo = left(coalesce(nullif(btrim(p_motivo), ''), 'esclusa da una persona'), 500), revisione = revisione + 1, aggiornato_il = now() where id = p_voce;
  insert into public.seo_lotti_eventi (lotto_id, voce_id, azione, da, dettaglio) values (v.lotto_id, p_voce, 'voce_esclusa', chi, jsonb_build_object('motivo', left(coalesce(p_motivo, ''), 300)));
end $$;

-- Riammissione di una voce bloccata (PERSONA), dopo aver risolto il motivo.
create or replace function public.seo_lotto_voce_riammetti(p_voce bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_lotti_voci; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into v from public.seo_lotti_voci where id = p_voce for update;
  if not found then raise exception 'seo: voce inesistente' using errcode = 'P0002'; end if;
  if v.stato <> 'bloccata' then raise exception 'seo: si riammette solo una voce bloccata' using errcode = 'P0001'; end if;
  update public.seo_lotti_voci set stato = case when elaborazione_id is null and pipeline is null then 'in_attesa' else 'avviata' end, motivo = null, revisione = revisione + 1, aggiornato_il = now() where id = p_voce;
  insert into public.seo_lotti_eventi (lotto_id, voce_id, azione, da) values (v.lotto_id, p_voce, 'voce_riammessa', chi);
end $$;

-- Arresto volontario (PERSONA): nessun passo nuovo parte; i passi già in corso finiscono e registrano il costo.
create or replace function public.seo_lotto_ferma(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.stato not in ('in_corso', 'preparato') then raise exception 'seo: lotto non in corso' using errcode = 'P0001'; end if;
  update public.seo_lotti set stato = 'fermato', motivo_stato = left(coalesce(nullif(btrim(p_motivo), ''), 'fermato da una persona'), 500), revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_lotti_eventi (lotto_id, azione, da, dettaglio) values (p_id, 'fermato', chi, jsonb_build_object('motivo', left(coalesce(p_motivo, ''), 300)));
end $$;

-- Ripresa (PERSONA). Mai con un costo incerto aperto nel lotto: prima la riconciliazione.
create or replace function public.seo_lotto_riprendi(p_id uuid, p_revisione integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.revisione <> p_revisione then raise exception 'seo: conflitto (lotto modificato nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if l.stato <> 'fermato' then raise exception 'seo: si riprende solo un lotto fermo' using errcode = 'P0001'; end if;
  if l.autorizzato_il is null then raise exception 'seo: lotto mai autorizzato: usa «Avvia»' using errcode = 'P0001'; end if;
  if public.seo_lotto_incerti(p_id) > 0 then raise exception 'seo: nel lotto c''è un costo INCERTO: riconcilialo prima di riprendere' using errcode = 'P0001'; end if;
  update public.seo_lotti set stato = 'in_corso', errori_consecutivi = 0, motivo_stato = null, esecutore_token = null, esecutore_fino = null,
    revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_lotti_eventi (lotto_id, azione, da) values (p_id, 'ripreso', chi);
  return l.revisione + 1;
end $$;

-- Chiusura (PERSONA): il lotto non avanza più; contenuti, costi e storico restano.
create or replace function public.seo_lotto_chiudi(p_id uuid, p_esito text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.stato in ('concluso', 'annullato') then return; end if;
  update public.seo_lotti set stato = case when p_esito = 'annullato' then 'annullato' else 'concluso' end, esecutore_token = null, esecutore_fino = null,
    concluso_il = now(), revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_lotti_eventi (lotto_id, azione, da) values (p_id, case when p_esito = 'annullato' then 'annullato' else 'concluso' end, chi);
end $$;

-- ───── Funzioni dell'ESECUTORE (service_role o amministratore) ─────
-- Turno esclusivo del lotto con scadenza: due invocazioni del cron non lavorano insieme sullo stesso lotto. null = turno occupato.
create or replace function public.seo_lotto_turno(p_id uuid, p_secondi integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; t uuid;
begin
  perform public.seo_richiedi_admin();
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.stato <> 'in_corso' or public.seo_interruttore('bloccaElaborazioni') then return null; end if;
  if l.esecutore_token is not null and l.esecutore_fino > now() then return null; end if;
  t := gen_random_uuid();
  update public.seo_lotti set esecutore_token = t, esecutore_fino = now() + make_interval(secs => least(greatest(coalesce(p_secondi, 60), 30), 900)), ultimo_giro_il = now() where id = p_id;
  return t;
end $$;

-- Chiave di idempotenza: true se il passo (elaborazione, passo, revisione) è registrato ADESSO; false se era già partito.
create or replace function public.seo_lotto_passo_registra(p_lotto uuid, p_token uuid, p_voce bigint, p_passo text, p_revisione integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; v public.seo_lotti_voci; k text;
begin
  perform public.seo_richiedi_admin();
  select * into l from public.seo_lotti where id = p_lotto for share; -- attende un «Ferma» in corso e rilegge lo stato aggiornato
  if not found or l.esecutore_token is distinct from p_token or l.stato <> 'in_corso' or l.esecutore_fino <= now() then return false; end if;
  select * into v from public.seo_lotti_voci where id = p_voce and lotto_id = p_lotto;
  if not found or v.stato <> 'avviata' or coalesce(v.elaborazione_id::text, v.pipeline::text) is null then return false; end if;
  k := coalesce(v.elaborazione_id::text, v.pipeline::text) || ':' || p_passo || ':' || p_revisione;
  insert into public.seo_lotti_passi (lotto_id, voce_id, chiave, passo, revisione) values (p_lotto, p_voce, k, p_passo, p_revisione) on conflict (chiave) do nothing;
  return found;
end $$;

create or replace function public.seo_lotto_passo_esito(p_voce bigint, p_passo text, p_revisione integer, p_esito text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  update public.seo_lotti_passi set esito = left(p_esito, 300) where voce_id = p_voce and passo = p_passo and revisione = p_revisione;
end $$;

-- Una voce si blocca (motivo leggibile) senza fermare le altre. Idempotente.
create or replace function public.seo_lotto_voce_blocca(p_voce bigint, p_token uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_lotti_voci; l public.seo_lotti;
begin
  perform public.seo_richiedi_admin();
  select * into v from public.seo_lotti_voci where id = p_voce for update;
  if not found then raise exception 'seo: voce inesistente' using errcode = 'P0002'; end if;
  select * into l from public.seo_lotti where id = v.lotto_id;
  if coalesce(auth.role(), '') = 'service_role' and l.esecutore_token is distinct from p_token then raise exception 'seo: turno dell''esecutore non valido' using errcode = 'PT409'; end if;
  if v.stato in ('bloccata', 'esclusa', 'conclusa') then return; end if;
  update public.seo_lotti_voci set stato = 'bloccata', motivo = left(coalesce(p_motivo, 'bloccata'), 500), revisione = revisione + 1, aggiornato_il = now() where id = p_voce;
  insert into public.seo_lotti_eventi (lotto_id, voce_id, azione, da, dettaglio) values (v.lotto_id, p_voce, 'voce_bloccata', public.seo_attore('agente editorial-factory'), jsonb_build_object('motivo', left(coalesce(p_motivo, ''), 300)));
end $$;

-- Voce conclusa (l'elaborazione è arrivata all'anteprima): il resto è revisione umana.
create or replace function public.seo_lotto_voce_conclusa(p_voce bigint, p_token uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_lotti_voci; l public.seo_lotti; e public.seo_elaborazioni;
begin
  perform public.seo_richiedi_admin();
  select * into v from public.seo_lotti_voci where id = p_voce for update;
  if not found then raise exception 'seo: voce inesistente' using errcode = 'P0002'; end if;
  select * into l from public.seo_lotti where id = v.lotto_id;
  if coalesce(auth.role(), '') = 'service_role' and l.esecutore_token is distinct from p_token then raise exception 'seo: turno dell''esecutore non valido' using errcode = 'PT409'; end if;
  if v.pipeline is not null then
    if not exists (select 1 from public.seo_job_agenti where pipeline = v.pipeline and agente = 'qa' and stato = 'in_attesa_di_revisione') then
      raise exception 'seo: proposta di revisione non pronta' using errcode = 'P0001';
    end if;
  else
    select * into e from public.seo_elaborazioni where id = v.elaborazione_id;
    if not found or e.stato <> 'completata' then raise exception 'seo: elaborazione non completata' using errcode = 'P0001'; end if;
  end if;
  if v.stato <> 'avviata' then return; end if;
  update public.seo_lotti_voci set stato = 'conclusa', motivo = null, revisione = revisione + 1, aggiornato_il = now() where id = p_voce;
  insert into public.seo_lotti_eventi (lotto_id, voce_id, azione, da) values (v.lotto_id, p_voce, 'voce_conclusa', public.seo_attore('agente editorial-factory'));
end $$;

-- Fine del giro: rilascia il turno, aggiorna gli errori consecutivi del fornitore; con p_ferma il lotto si FERMA da solo (anomalia
-- sistemica o economica) e riprende solo con un clic di una persona; con p_concluso si chiude (tutte le voci in uno stato finale).
create or replace function public.seo_lotto_rilascia(p_id uuid, p_token uuid, p_errori integer, p_ferma text, p_concluso boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.seo_lotti; nuovo text;
begin
  perform public.seo_richiedi_admin();
  select * into l from public.seo_lotti where id = p_id for update;
  if not found then raise exception 'seo: lotto inesistente' using errcode = 'P0002'; end if;
  if l.esecutore_token is distinct from p_token then return l.stato; end if;
  nuovo := case when l.stato <> 'in_corso' then l.stato when nullif(btrim(coalesce(p_ferma, '')), '') is not null then 'fermato' when p_concluso then 'concluso' else 'in_corso' end;
  update public.seo_lotti set esecutore_token = null, esecutore_fino = null, errori_consecutivi = greatest(coalesce(p_errori, 0), 0), stato = nuovo,
    motivo_stato = case when nuovo = 'fermato' and l.stato = 'in_corso' then left(p_ferma, 500) else motivo_stato end,
    concluso_il = case when nuovo = 'concluso' then now() else concluso_il end, aggiornato_il = now()
  where id = p_id;
  if nuovo <> l.stato then
    insert into public.seo_lotti_eventi (lotto_id, azione, da, dettaglio)
    values (p_id, case when nuovo = 'fermato' then 'fermato_da_esecutore' else 'concluso' end, public.seo_attore('agente editorial-factory'), jsonb_build_object('motivo', left(coalesce(p_ferma, ''), 300)));
  end if;
  return nuovo;
end $$;

-- ───── seo_piano_collega: anche il servizio (stesso URL, nessuna decisione editoriale) ─────
create or replace function public.seo_piano_collega(p_url text, p_contenuto uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_piano_voci; c public.seo_contenuti;
begin
  perform public.seo_richiedi_admin();
  select * into v from public.seo_piano_voci where url = p_url for update;
  if not found then raise exception 'seo: voce del piano inesistente' using errcode = 'P0002'; end if;
  select * into c from public.seo_contenuti where id = p_contenuto;
  if not found then raise exception 'seo: contenuto inesistente' using errcode = 'P0002'; end if;
  if c.url <> v.url then raise exception 'seo: il contenuto ha un URL diverso dalla voce del piano' using errcode = 'P0001'; end if;
  if v.contenuto_id = p_contenuto then return; end if;
  update public.seo_piano_voci set contenuto_id = p_contenuto, revisione = revisione + 1, aggiornato_da = public.seo_attore(null), aggiornato_il = now() where url = p_url;
  update public.seo_contenuti set priorita = v.priorita, data_prevista = v.data_prevista, aggiornato_il = now() where id = p_contenuto;
end $$;

-- ───── seo_job_crea: tetto del lotto e margine comune solo se autorizzato ─────
-- Come nella 0149 (interruttore, opportunità approvata, elaborazione in corso, motore attivo, tetto per job, mensile, complessivo e di
-- categoria, tutto sotto il lucchetto «seo_job_budget»), più:
--  * il job di un'elaborazione che appartiene a un lotto porta il lotto (lotto_id) e rispetta il TETTO DEL LOTTO sotto lo stesso lucchetto;
--  * un lotto non «in corso» (fermato, concluso, annullato) non avvia nuove spese;
--  * un lotto con un costo INCERTO non avvia nuove spese (niente nuovi tentativi alla cieca);
--  * il MARGINE comune copre lo sforamento di una categoria solo con budget.margineAutorizzato = true (di base NO).
create or replace function public.seo_job_crea(p_pipeline uuid, p_agente text, p_opportunita uuid, p_contenuto uuid, p_ingresso jsonb,
  p_fornitore text, p_costo_stimato numeric, p_versione text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cfg jsonb; bud jsonb; per_job numeric; mensile numeric; speso numeric; v uuid; cat text; tetto_cat numeric; speso_cat numeric;
  margine numeric; sforato numeric; totale numeric; lot public.seo_lotti; speso_lotto numeric;
begin
  perform public.seo_richiedi_admin();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  if p_opportunita is not null and not exists (select 1 from public.seo_opportunita where id = p_opportunita and stato = 'pianificata') then
    raise exception 'seo: opportunità non approvata («pianificata»): nessun job' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.seo_elaborazioni where pipeline = p_pipeline and stato <> 'in_corso') then
    raise exception 'seo: elaborazione non in corso: nessun job' using errcode = 'P0001';
  end if;
  select l.* into lot from public.seo_lotti_voci x join public.seo_lotti l on l.id = x.lotto_id
   where x.pipeline = p_pipeline or x.elaborazione_id = (select e.id from public.seo_elaborazioni e where e.pipeline = p_pipeline) limit 1;
  cat := public.seo_categoria_agente(p_agente);
  select valore into cfg from public.seo_configurazione where chiave = 'motore';
  select valore into bud from public.seo_configurazione where chiave = 'budget';
  per_job := coalesce((cfg ->> 'tettoPerJobUsd')::numeric, 0);
  mensile := coalesce((cfg ->> 'tettoMensileUsd')::numeric, 0);
  if p_fornitore not in ('simulato', 'deterministico') then
    if coalesce((cfg ->> 'attivo')::boolean, false) is not true then raise exception 'seo: motore spento (nessuna spesa autorizzata)' using errcode = 'P0001'; end if;
    perform pg_advisory_xact_lock(hashtext('seo_job_budget'));
    if lot.id is not null then
      if lot.stato <> 'in_corso' then raise exception 'seo: lotto «%» non in corso (%): nessuna nuova spesa', lot.titolo, lot.stato using errcode = 'P0001'; end if;
      if public.seo_lotto_incerti(lot.id) > 0 then raise exception 'seo: costo INCERTO nel lotto «%»: nessuna nuova spesa fino alla riconciliazione', lot.titolo using errcode = 'P0001'; end if;
    end if;
    select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) into speso from public.seo_job_agenti
     where fornitore not in ('simulato', 'deterministico') and stato <> 'annullato' and creato_il >= date_trunc('month', now());
    if coalesce(p_costo_stimato, 0) <= 0 then raise exception 'seo: costo stimato obbligatorio' using errcode = 'P0001'; end if;
    if p_costo_stimato > per_job then raise exception 'seo: costo stimato oltre il tetto per job' using errcode = 'P0001'; end if;
    if speso + p_costo_stimato > mensile then raise exception 'seo: tetto mensile raggiunto' using errcode = 'P0001'; end if;
    if lot.id is not null then
      speso_lotto := public.seo_lotto_speso(lot.id);
      if speso_lotto + p_costo_stimato > lot.tetto_usd then
        raise exception 'seo: tetto del lotto «%» raggiunto (spesi % USD, previsti % USD, tetto % USD)', lot.titolo, round(speso_lotto, 4), round(p_costo_stimato, 4), lot.tetto_usd using errcode = 'P0001';
      end if;
    end if;
    if bud is not null then
      totale := coalesce((bud ->> 'totaleUsd')::numeric, 0);
      tetto_cat := coalesce((bud -> 'categorie' ->> cat)::numeric, 0);
      margine := coalesce((bud -> 'categorie' ->> 'margine')::numeric, 0);
      if speso + p_costo_stimato > totale then raise exception 'seo: budget complessivo raggiunto' using errcode = 'P0001'; end if;
      select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) into speso_cat from public.seo_job_agenti
       where fornitore not in ('simulato', 'deterministico') and stato <> 'annullato' and creato_il >= date_trunc('month', now())
         and coalesce(categoria, public.seo_categoria_agente(agente)) = cat;
      if speso_cat + p_costo_stimato > tetto_cat then
        if coalesce((bud ->> 'margineAutorizzato')::boolean, false) is not true then
          raise exception 'seo: budget della categoria % raggiunto (il margine comune non è autorizzato)', cat using errcode = 'P0001';
        end if;
        select coalesce(sum(greatest(0, s - coalesce((bud -> 'categorie' ->> c)::numeric, 0))), 0) into sforato
          from (select coalesce(categoria, public.seo_categoria_agente(agente)) c, sum(coalesce(costo_effettivo_usd, costo_stimato_usd)) s
                  from public.seo_job_agenti where fornitore not in ('simulato', 'deterministico') and stato <> 'annullato'
                   and creato_il >= date_trunc('month', now()) group by 1) x;
        if sforato - greatest(0, speso_cat - tetto_cat) + (speso_cat + p_costo_stimato - tetto_cat) > margine then
          raise exception 'seo: budget della categoria % raggiunto (margine esaurito)', cat using errcode = 'P0001';
        end if;
      end if;
    end if;
  elsif coalesce(p_costo_stimato, 0) <> 0 then
    raise exception 'seo: il fornitore simulato o deterministico ha costo zero' using errcode = 'P0001';
  end if;
  insert into public.seo_job_agenti (pipeline, agente, opportunita_id, contenuto_id, ingresso, stato, fornitore, costo_stimato_usd, versione_agente, creato_da, categoria, lotto_id)
  values (p_pipeline, p_agente, p_opportunita, p_contenuto, p_ingresso, 'in_coda', p_fornitore, coalesce(p_costo_stimato, 0), p_versione, public.seo_attore(null), cat, lot.id)
  returning id into v;
  return v;
end $$;

-- ───── Pubblicazione programmata ─────
-- La PERSONA programma: contenuto «approvato», versione e impronta ESATTE dell'approvazione, ora futura (max 60 giorni).
create or replace function public.seo_pubblicazione_programma(p_contenuto uuid, p_versione integer, p_impronta text, p_il timestamptz, p_lotto uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; chi text; v bigint;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into c from public.seo_contenuti where id = p_contenuto;
  if not found then raise exception 'seo: contenuto inesistente' using errcode = 'P0002'; end if;
  if c.stato <> 'approvato' or c.versione_approvata is distinct from p_versione or c.impronta_approvata is distinct from p_impronta then
    raise exception 'seo: si programma solo la versione APPROVATA, con la sua impronta' using errcode = 'P0001';
  end if;
  if c.collaudo and public.seo_ambiente() = 'produzione' then raise exception 'seo: un contenuto di collaudo non si pubblica in produzione' using errcode = 'P0001'; end if;
  if p_il is null or p_il < now() + interval '5 minutes' or p_il > now() + interval '60 days' then
    raise exception 'seo: ora di pubblicazione tra 5 minuti e 60 giorni da adesso' using errcode = 'P0001';
  end if;
  insert into public.seo_pubblicazioni_programmate (contenuto_id, lotto_id, versione, impronta, pubblica_il, programmata_da)
  values (p_contenuto, p_lotto, p_versione, p_impronta, p_il, chi) returning id into v;
  -- traccia: la riga di programmazione (chi, quando, quale versione); l'evento del contenuto si scrive all'esecuzione («pubblicazione»)
  if p_lotto is not null then
    insert into public.seo_lotti_eventi (lotto_id, azione, da, dettaglio) values (p_lotto, 'programmata', chi, jsonb_build_object('contenuto', p_contenuto, 'versione', p_versione, 'il', p_il));
  end if;
  return v;
exception when unique_violation then
  raise exception 'seo: per questo contenuto c''è già una pubblicazione programmata' using errcode = 'PT409';
end $$;

create or replace function public.seo_pubblicazione_programmata_annulla(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  update public.seo_pubblicazioni_programmate set stato = 'annullata', motivo = 'annullata da ' || chi, chiusa_il = now() where id = p_id and stato = 'programmata';
end $$;

-- Esecuzione (servizio) all'ora indicata: SOLO se il contenuto è ancora approvato con la STESSA versione e impronta programmate.
-- Altrimenti la programmazione si scarta (motivo), senza pubblicare. Stesse scritture di seo_cms_pubblica (0147).
create or replace function public.seo_pubblicazione_programmata_esegui(p_id bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare p public.seo_pubblicazioni_programmate; c public.seo_contenuti; pid bigint; chi text;
begin
  perform public.seo_richiedi_admin();
  select * into p from public.seo_pubblicazioni_programmate where id = p_id for update;
  if not found then raise exception 'seo: programmazione inesistente' using errcode = 'P0002'; end if;
  if p.stato <> 'programmata' then return null; end if;
  if p.pubblica_il > now() then return null; end if;
  if public.seo_interruttore('bloccaElaborazioni') then return null; end if;
  select * into c from public.seo_contenuti where id = p.contenuto_id for update;
  if not found or c.stato <> 'approvato' or c.versione_approvata is distinct from p.versione or c.impronta_approvata is distinct from p.impronta
     or (c.collaudo and public.seo_ambiente() = 'produzione') then
    update public.seo_pubblicazioni_programmate set stato = 'scartata', motivo = 'il contenuto non è più approvato con la versione programmata', chiusa_il = now() where id = p_id;
    return null;
  end if;
  chi := 'programmazione di ' || p.programmata_da;
  update public.seo_contenuti set stato = 'pubblicato', versione_pubblicata = p.versione, versione_approvata = null, impronta_approvata = null,
         pubblicato_il = coalesce(pubblicato_il, now()), archiviato_il = null, esito_archiviazione = null, redirect_a = null,
         revisione = revisione + 1, aggiornato_il = now() where id = p.contenuto_id;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, da_stato, a_stato) values (p.contenuto_id, chi, 'pubblicazione', p.versione, 'approvato', 'pubblicato');
  insert into public.seo_pubblicazioni (contenuto_id, operazione, versione, url, da) values (p.contenuto_id, 'pubblicazione', p.versione, c.url, chi) returning id into pid;
  update public.seo_pubblicazioni_programmate set stato = 'eseguita', pubblicazione_id = pid, chiusa_il = now() where id = p_id;
  return pid;
end $$;

-- Scarto (servizio o persona) quando all'ora indicata i controlli del contenuto non passano (per esempio un collegamento a una pagina
-- non ancora online): niente pubblicazione, motivo registrato, la persona decide.
create or replace function public.seo_pubblicazione_programmata_scarta(p_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  update public.seo_pubblicazioni_programmate set stato = 'scartata', motivo = left(coalesce(nullif(btrim(p_motivo), ''), 'scartata'), 300), chiusa_il = now()
   where id = p_id and stato = 'programmata';
end $$;

-- ───── Permessi delle funzioni ─────
do $$
declare f text;
begin
  foreach f in array array[
    'seo_lotto_speso(uuid)', 'seo_lotto_incerti(uuid)',
    'seo_lotto_crea(text,text,text,integer,numeric,jsonb)', 'seo_lotto_avvia(uuid,integer,numeric)', 'seo_lotto_tetto(uuid,integer,numeric)',
    'seo_lotto_voce_collega(bigint,uuid)', 'seo_lotto_voce_escludi(bigint,text)', 'seo_lotto_voce_riammetti(bigint)',
    'seo_lotto_ferma(uuid,text)', 'seo_lotto_riprendi(uuid,integer)', 'seo_lotto_chiudi(uuid,text)',
    'seo_lotto_turno(uuid,integer)', 'seo_lotto_passo_registra(uuid,uuid,bigint,text,integer)', 'seo_lotto_passo_esito(bigint,text,integer,text)',
    'seo_lotto_voce_collega_revisione(bigint,uuid,jsonb)', 'seo_pubblicazione_programmata_scarta(bigint,text)',
    'seo_lotto_voce_blocca(bigint,uuid,text)', 'seo_lotto_voce_conclusa(bigint,uuid)', 'seo_lotto_rilascia(uuid,uuid,integer,text,boolean)',
    'seo_piano_collega(text,uuid)', 'seo_job_crea(uuid,text,uuid,uuid,jsonb,text,numeric,text)',
    'seo_pubblicazione_programma(uuid,integer,text,timestamptz,uuid)', 'seo_pubblicazione_programmata_annulla(bigint)', 'seo_pubblicazione_programmata_esegui(bigint)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
