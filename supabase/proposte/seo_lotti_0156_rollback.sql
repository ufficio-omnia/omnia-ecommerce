-- RIPRISTINO della migrazione 0156 (EDITORIAL FACTORY, lotti editoriali). Toglie SOLO gli oggetti della 0156 e rimette le funzioni
-- della 0149 che la 0156 aveva ridefinito (seo_job_crea: margine comune AUTOMATICO come prima; seo_piano_collega: solo PERSONA).
-- ATTENZIONE: elimina anche i DATI dei lotti (lotti, voci, eventi, chiavi dei passi, pubblicazioni programmate). Elaborazioni, job,
-- contenuti e costi restano: i job perdono solo la colonna lotto_id. Prima esportare ciò che serve.
-- Operazione separata: solo con autorizzazione esplicita del titolare e backup. Idempotente.
begin;
drop function if exists public.seo_pubblicazione_programmata_scarta(bigint, text);
drop function if exists public.seo_pubblicazione_programmata_esegui(bigint);
drop function if exists public.seo_pubblicazione_programmata_annulla(bigint);
drop function if exists public.seo_pubblicazione_programma(uuid, integer, text, timestamptz, uuid);
drop function if exists public.seo_lotto_rilascia(uuid, uuid, integer, text, boolean);
drop function if exists public.seo_lotto_voce_conclusa(bigint, uuid);
drop function if exists public.seo_lotto_voce_blocca(bigint, uuid, text);
drop function if exists public.seo_lotto_passo_esito(bigint, text, integer, text);
drop function if exists public.seo_lotto_passo_registra(uuid, uuid, bigint, text, integer);
drop function if exists public.seo_lotto_turno(uuid, integer);
drop function if exists public.seo_lotto_chiudi(uuid, text);
drop function if exists public.seo_lotto_riprendi(uuid, integer);
drop function if exists public.seo_lotto_ferma(uuid, text);
drop function if exists public.seo_lotto_voce_riammetti(bigint);
drop function if exists public.seo_lotto_voce_escludi(bigint, text);
drop function if exists public.seo_lotto_voce_collega_revisione(bigint, uuid, jsonb);
drop function if exists public.seo_lotto_voce_collega(bigint, uuid);
drop function if exists public.seo_lotto_tetto(uuid, integer, numeric);
drop function if exists public.seo_lotto_avvia(uuid, integer, numeric);
drop function if exists public.seo_lotto_crea(text, text, text, integer, numeric, jsonb);
drop function if exists public.seo_lotto_incerti(uuid);
drop function if exists public.seo_lotto_speso(uuid);
drop index if exists public.seo_job_agenti_lotto_idx;
alter table if exists public.seo_job_agenti drop column if exists lotto_id;
drop table if exists public.seo_pubblicazioni_programmate, public.seo_lotti_passi, public.seo_lotti_eventi, public.seo_lotti_voci, public.seo_lotti cascade;

-- ── funzioni della 0149 rimesse come erano (testo identico alla 0149) ──
create or replace function public.seo_piano_collega(p_url text, p_contenuto uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.seo_piano_voci; c public.seo_contenuti;
begin
  perform public.seo_richiedi_umano();
  select * into v from public.seo_piano_voci where url = p_url for update;
  if not found then raise exception 'seo: voce del piano inesistente' using errcode = 'P0002'; end if;
  select * into c from public.seo_contenuti where id = p_contenuto;
  if not found then raise exception 'seo: contenuto inesistente' using errcode = 'P0002'; end if;
  if c.url <> v.url then raise exception 'seo: il contenuto ha un URL diverso dalla voce del piano' using errcode = 'P0001'; end if;
  if v.contenuto_id = p_contenuto then return; end if;
  update public.seo_piano_voci set contenuto_id = p_contenuto, revisione = revisione + 1, aggiornato_da = public.seo_attore(null), aggiornato_il = now() where url = p_url;
  update public.seo_contenuti set priorita = v.priorita, data_prevista = v.data_prevista, aggiornato_il = now() where id = p_contenuto;
end $$;

create or replace function public.seo_job_crea(p_pipeline uuid, p_agente text, p_opportunita uuid, p_contenuto uuid, p_ingresso jsonb,
  p_fornitore text, p_costo_stimato numeric, p_versione text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cfg jsonb; bud jsonb; per_job numeric; mensile numeric; speso numeric; v uuid; cat text; tetto_cat numeric; speso_cat numeric;
  margine numeric; sforato numeric; totale numeric;
begin
  perform public.seo_richiedi_admin();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  if p_opportunita is not null and not exists (select 1 from public.seo_opportunita where id = p_opportunita and stato = 'pianificata') then
    raise exception 'seo: opportunità non approvata («pianificata»): nessun job' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.seo_elaborazioni where pipeline = p_pipeline and stato <> 'in_corso') then
    raise exception 'seo: elaborazione non in corso: nessun job' using errcode = 'P0001';
  end if;
  cat := public.seo_categoria_agente(p_agente);
  select valore into cfg from public.seo_configurazione where chiave = 'motore';
  select valore into bud from public.seo_configurazione where chiave = 'budget';
  per_job := coalesce((cfg ->> 'tettoPerJobUsd')::numeric, 0);
  mensile := coalesce((cfg ->> 'tettoMensileUsd')::numeric, 0);
  if p_fornitore not in ('simulato', 'deterministico') then
    if coalesce((cfg ->> 'attivo')::boolean, false) is not true then raise exception 'seo: motore spento (nessuna spesa autorizzata)' using errcode = 'P0001'; end if;
    perform pg_advisory_xact_lock(hashtext('seo_job_budget'));
    select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) into speso from public.seo_job_agenti
     where fornitore not in ('simulato', 'deterministico') and stato <> 'annullato' and creato_il >= date_trunc('month', now());
    if coalesce(p_costo_stimato, 0) <= 0 then raise exception 'seo: costo stimato obbligatorio' using errcode = 'P0001'; end if;
    if p_costo_stimato > per_job then raise exception 'seo: costo stimato oltre il tetto per job' using errcode = 'P0001'; end if;
    if speso + p_costo_stimato > mensile then raise exception 'seo: tetto mensile raggiunto' using errcode = 'P0001'; end if;
    if bud is not null then
      totale := coalesce((bud ->> 'totaleUsd')::numeric, 0);
      tetto_cat := coalesce((bud -> 'categorie' ->> cat)::numeric, 0);
      margine := coalesce((bud -> 'categorie' ->> 'margine')::numeric, 0);
      if speso + p_costo_stimato > totale then raise exception 'seo: budget complessivo raggiunto' using errcode = 'P0001'; end if;
      select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) into speso_cat from public.seo_job_agenti
       where fornitore not in ('simulato', 'deterministico') and stato <> 'annullato' and creato_il >= date_trunc('month', now())
         and coalesce(categoria, public.seo_categoria_agente(agente)) = cat;
      if speso_cat + p_costo_stimato > tetto_cat then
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
  insert into public.seo_job_agenti (pipeline, agente, opportunita_id, contenuto_id, ingresso, stato, fornitore, costo_stimato_usd, versione_agente, creato_da, categoria)
  values (p_pipeline, p_agente, p_opportunita, p_contenuto, p_ingresso, 'in_coda', p_fornitore, coalesce(p_costo_stimato, 0), p_versione, public.seo_attore(null), cat)
  returning id into v;
  return v;
end $$;

revoke all on function public.seo_job_crea(uuid, text, uuid, uuid, jsonb, text, numeric, text) from public, anon;
grant execute on function public.seo_job_crea(uuid, text, uuid, uuid, jsonb, text, numeric, text) to authenticated, service_role;
revoke all on function public.seo_piano_collega(text, uuid) from public, anon;
grant execute on function public.seo_piano_collega(text, uuid) to authenticated, service_role;
commit;
