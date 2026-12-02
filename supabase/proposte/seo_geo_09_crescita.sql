-- PROPOSTA SEO & GEO FASE 09 — Organic Growth Engine (M1–M5). NON applicata a database remoti: si collauda solo sul Supabase LOCALE
-- isolato (scripts/collaudo-sql-seo-09.ts). Numero previsto al rilascio: 0149 (primo libero al 02/12: 0148 è dell'offerta dedicata),
-- da riconfermare il giorno del rilascio. Presuppone la 0147 (seo_richiedi_admin, seo_richiedi_umano, seo_attore, seo_ambiente).
--
-- PRINCIPI (gli stessi della 0147, più quelli nati dal collaudo 08 TER)
--  * RLS attivata e FORZATA su ogni tabella; anon senza privilegi; authenticated con la sola SELECT filtrata da is_admin().
--  * OGNI scrittura passa da una funzione security definer con search_path VUOTO, che controlla il chiamante PER PRIMA COSA.
--  * Funzioni d'appoggio senza controllo del chiamante: MAI eseguibili da anon/authenticated (difetto di seo_blocca, FASE 08 TER).
--  * Autore = seo_attore(): per una persona l'email della sessione, mai un valore passato dal chiamante.
--  * Le configurazioni editoriali e strategiche (marchio, concorrenti, domande GEO, budget) le cambia solo una PERSONA amministratrice
--    (seo_richiedi_umano); gli agenti AI scrivono solo i propri risultati, con privilegi separati (sezione AGENTI, M4).
--  * Idempotente: create … if not exists / create or replace / drop policy if exists.

-- ═════════════════════════════ M1 · TERMINI DEL MARCHIO (classificazione delle query) ═════════════════════════════
-- Varianti certe del marchio, termini ambigui (da verificare) ed esclusioni (nomi di altre aziende). I valori di partenza stanno nel
-- codice (classificazione-query.ts): qui solo quelli decisi dalla console, che prevalgono sullo stesso termine.
create table if not exists public.seo_query_marchio (
  id bigint generated always as identity primary key,
  termine text not null check (char_length(termine) between 2 and 80),
  normalizzato text not null unique check (normalizzato ~ '^[a-z0-9]+( [a-z0-9]+)*$' and char_length(normalizzato) <= 80),
  tipo text not null check (tipo in ('variante', 'ambiguo', 'esclusione')),
  nota text check (nota is null or char_length(nota) <= 200),
  attivo boolean not null default true,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_da text,
  aggiornato_il timestamptz
);

-- Inserisce o aggiorna un termine (stesso termine normalizzato = stessa riga). La normalizzazione la fa l'applicazione (stessa funzione
-- del classificatore); qui si controlla solo il formato. Solo una persona amministratrice.
create or replace function public.seo_marchio_salva(p_termine text, p_normalizzato text, p_tipo text, p_nota text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  insert into public.seo_query_marchio (termine, normalizzato, tipo, nota, creato_da)
  values (btrim(p_termine), p_normalizzato, p_tipo, nullif(btrim(coalesce(p_nota, '')), ''), chi)
  on conflict (normalizzato) do update
    set termine = excluded.termine, tipo = excluded.tipo, nota = excluded.nota, attivo = true, aggiornato_da = chi, aggiornato_il = now()
  returning id into v;
  return v;
end $$;

create or replace function public.seo_marchio_disattiva(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  update public.seo_query_marchio set attivo = false, aggiornato_da = public.seo_attore(null), aggiornato_il = now() where id = p_id;
  if not found then raise exception 'seo: termine inesistente' using errcode = 'P0002'; end if;
end $$;

-- ═════════════════════════════ SICUREZZA (comune a tutte le sezioni della FASE 09) ═════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['seo_query_marchio'] loop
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
do $$
declare q text;
begin
  for q in select pg_get_serial_sequence('public.' || t, 'id') from unnest(array['seo_query_marchio']) t loop
    execute format('revoke all on sequence %s from public, anon, authenticated', q);
    execute format('grant usage, select on sequence %s to service_role', q);
  end loop;
end $$;
do $$
declare f text;
begin
  -- funzioni con il controllo del chiamante al proprio interno: eseguibili da authenticated (l'amministratore), mai da anon/PUBLIC
  foreach f in array array['seo_marchio_salva(text,text,text,text)', 'seo_marchio_disattiva(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
