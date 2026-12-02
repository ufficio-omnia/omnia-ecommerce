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

-- ═════════════════════════════ M1 · PIANO EDITORIALE OPERATIVO ═════════════════════════════
-- Pianificazione modificabile dalla console per URL: priorità, data, tipologia, dipendenze, note, collegamento al contenuto del CMS.
-- Il piano di partenza resta nel codice (piano-contenuti.ts); una riga qui lo sovrascrive per quell'URL o aggiunge una voce nuova.
-- Lo STATO non si salva qui: si ricava sempre da registro / CMS / «pianificata» (nessuno stato contraddittorio con Gestione contenuti).
-- Se la voce è collegata a un contenuto del CMS, priorità e data si aggiornano NELLA STESSA transazione anche sul contenuto.
create table if not exists public.seo_piano_voci (
  url text primary key check (url ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(url) <= 200),
  tipo text not null check (char_length(tipo) between 2 and 40),
  cluster text check (cluster is null or char_length(cluster) <= 80),
  intento text check (intento is null or char_length(intento) <= 40),
  keyword_principale text check (keyword_principale is null or char_length(keyword_principale) <= 200),
  keyword_secondarie text[] not null default '{}' check (cardinality(keyword_secondarie) <= 30),
  priorita text not null default 'P2' check (priorita in ('P1', 'P2', 'P3')),
  data_prevista date,
  dipendenze text[] not null default '{}' check (cardinality(dipendenze) <= 30),
  note text check (note is null or char_length(note) <= 2000),
  motivazione text check (motivazione is null or char_length(motivazione) <= 2000),
  origine text not null default 'piano' check (origine in ('piano', 'console', 'competitor', 'geo', 'motore', 'report')),
  contenuto_id uuid references public.seo_contenuti (id) on delete set null,
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_da text,
  aggiornato_il timestamptz
);
create unique index if not exists seo_piano_voci_contenuto_idx on public.seo_piano_voci (contenuto_id) where contenuto_id is not null;

-- Salva la pianificazione di un URL. p_revisione NULL = voce nuova (se esiste già: conflitto); altrimenti concorrenza ottimistica.
create or replace function public.seo_piano_salva(p_url text, p_revisione integer, p_tipo text, p_cluster text, p_intento text,
  p_keyword text, p_keyword_secondarie text[], p_priorita text, p_data date, p_dipendenze text[], p_note text, p_motivazione text,
  p_origine text default 'console')
returns integer language plpgsql security definer set search_path = '' as $$
declare v public.seo_piano_voci; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into v from public.seo_piano_voci where url = p_url for update;
  if found then
    if p_revisione is null or v.revisione <> p_revisione then
      raise exception 'seo: conflitto (la voce è stata modificata da un''altra operazione: ricarica)' using errcode = 'PT409';
    end if;
    update public.seo_piano_voci set tipo = p_tipo, cluster = p_cluster, intento = p_intento, keyword_principale = p_keyword,
           keyword_secondarie = coalesce(p_keyword_secondarie, '{}'), priorita = p_priorita, data_prevista = p_data,
           dipendenze = coalesce(p_dipendenze, '{}'), note = nullif(btrim(coalesce(p_note, '')), ''),
           motivazione = nullif(btrim(coalesce(p_motivazione, '')), ''), revisione = revisione + 1, aggiornato_da = chi, aggiornato_il = now()
     where url = p_url returning * into v;
  else
    if p_revisione is not null then
      raise exception 'seo: conflitto (la voce non esiste più: ricarica)' using errcode = 'PT409';
    end if;
    insert into public.seo_piano_voci (url, tipo, cluster, intento, keyword_principale, keyword_secondarie, priorita, data_prevista,
           dipendenze, note, motivazione, origine, creato_da)
    values (p_url, p_tipo, p_cluster, p_intento, p_keyword, coalesce(p_keyword_secondarie, '{}'), p_priorita, p_data,
            coalesce(p_dipendenze, '{}'), nullif(btrim(coalesce(p_note, '')), ''), nullif(btrim(coalesce(p_motivazione, '')), ''),
            coalesce(p_origine, 'console'), chi)
    returning * into v;
  end if;
  if v.contenuto_id is not null then
    update public.seo_contenuti set priorita = v.priorita, data_prevista = v.data_prevista, aggiornato_il = now() where id = v.contenuto_id;
  end if;
  return v.revisione;
end $$;

-- Collega una voce a un contenuto del CMS con lo STESSO URL (mai un collegamento incrociato) e allinea priorità e data.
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

-- ═════════════════════════════ M1 · NUOVE TIPOLOGIE DEL CMS ═════════════════════════════
-- Ogni tipologia nuova ha un PREFISSO proprio (nessuna collisione con rotte applicative, legali o amministrative, che restano nel codice):
--   guida /guide/…, glossario /glossario/…, articolo /articoli/…, settore /settori/…, landing /soluzioni/…, comparativa /confronti/…,
--   approfondimento /approfondimenti/…, faq /domande-frequenti/…, caso_studio /casi-studio/…
-- pagina_registro = pagina del Master Registry TRASFERITA al CMS: conserva il proprio URL; nasce SOLO dalla procedura di trasferimento
-- (trigger) e il sito la serve SOLO con un trasferimento attivo.
alter table public.seo_contenuti drop constraint if exists seo_contenuti_tipo_check;
alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_formato;
alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_riservati;
alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_tipo;
alter table public.seo_contenuti drop constraint if exists seo_contenuti_tipo_ammesso;
alter table public.seo_contenuti add constraint seo_contenuti_tipo_ammesso
  check (tipo in ('guida', 'glossario', 'articolo', 'settore', 'landing', 'comparativa', 'approfondimento', 'faq', 'caso_studio', 'pagina_registro'));
alter table public.seo_contenuti add constraint seo_contenuti_url_formato
  check (url ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(url) <= 200);
alter table public.seo_contenuti add constraint seo_contenuti_url_riservati
  check (url !~ '^/[a-z0-9-]+/(pagina|categoria)(/|$)');
alter table public.seo_contenuti add constraint seo_contenuti_url_tipo check (
     (tipo = 'guida' and url ~ '^/guide/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'glossario' and url ~ '^/glossario/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'articolo' and url ~ '^/articoli/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'settore' and url ~ '^/settori/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'landing' and url ~ '^/soluzioni/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'comparativa' and url ~ '^/confronti/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'approfondimento' and url ~ '^/approfondimenti/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'faq' and url ~ '^/domande-frequenti/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'caso_studio' and url ~ '^/casi-studio/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'pagina_registro'));

create or replace function public.seo_solo_trasferimento() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tipo = 'pagina_registro' and coalesce(current_setting('app.seo_trasferimento', true), '') <> 'on' then
    raise exception 'seo: una pagina del registro entra nel CMS solo con il trasferimento controllato' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists seo_contenuti_solo_trasferimento on public.seo_contenuti;
create trigger seo_contenuti_solo_trasferimento before insert or update of tipo on public.seo_contenuti
  for each row execute function public.seo_solo_trasferimento();

-- ═════════════════════════════ M1 · TRASFERIMENTO CONTROLLATO DAL REGISTRO AL CMS ═════════════════════════════
-- Una pagina del Master Registry passa al CMS UNA ALLA VOLTA, su decisione di una persona amministratrice, senza cambiare URL:
--  preparato → il CMS ha una copia fedele (prima versione = contenuto del registro), il sito serve ancora il REGISTRO;
--  attivo    → il sito serve la versione PUBBLICATA del CMS (solo con il CMS pubblico acceso), altrimenti resta il registro;
--  annullato → rollback: il sito torna al registro (il contenuto CMS resta, archiviabile).
-- In ogni momento un URL ha UNA sola fonte servita. L'istantanea conserva ciò che il CMS non ha: date originali, responsabilità,
-- revisioni e controlli, genitore (briciole), versione del registro, impronta del contenuto copiato.
create table if not exists public.seo_trasferimenti (
  url text primary key check (url ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(url) <= 200),
  id_registro text not null check (char_length(id_registro) between 1 and 120),
  contenuto_id uuid references public.seo_contenuti (id) on delete set null,
  stato text not null check (stato in ('preparato', 'attivo', 'annullato')),
  istantanea jsonb not null check (jsonb_typeof(istantanea) = 'object'),
  impronta_registro text not null check (impronta_registro ~ '^[0-9a-f]{64}$'),
  revisione integer not null default 0,
  preparato_da text not null,
  preparato_il timestamptz not null default now(),
  attivato_da text, attivato_il timestamptz,
  annullato_da text, annullato_il timestamptz
);
create unique index if not exists seo_trasferimenti_contenuto_idx on public.seo_trasferimenti (contenuto_id) where contenuto_id is not null;

-- Prepara: crea la copia nel CMS (stato «pianificato», prima versione = dati del registro) e la riga «preparato». Se il trasferimento era
-- stato annullato, si riprepara (nuova copia: la vecchia resta nello storico del CMS). Mai due trasferimenti vivi per lo stesso URL.
create or replace function public.seo_trasferimento_prepara(p_url text, p_id_registro text, p_dati jsonb, p_impronta_dati text,
  p_istantanea jsonb, p_impronta_registro text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.seo_trasferimenti; c public.seo_contenuti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into t from public.seo_trasferimenti where url = p_url for update;
  if found and t.stato <> 'annullato' then
    raise exception 'seo: trasferimento già in corso per questo URL (stato %)', t.stato using errcode = 'P0001';
  end if;
  -- dopo un annullamento si RIPRENDE la stessa copia del CMS (l'URL è unico anche tra gli archiviati): stesso contenuto, storico intatto
  if found and t.contenuto_id is not null then
    update public.seo_trasferimenti set stato = 'preparato', revisione = revisione + 1, preparato_da = chi, preparato_il = now(),
           attivato_da = null, attivato_il = null, annullato_da = null, annullato_il = null where url = p_url;
    return t.contenuto_id;
  end if;
  if exists (select 1 from public.seo_contenuti x where x.url = p_url) then
    raise exception 'seo: esiste già un contenuto del CMS con questo URL' using errcode = 'P0001';
  end if;
  perform set_config('app.seo_trasferimento', 'on', true);
  insert into public.seo_contenuti (url, tipo, priorita, collaudo, creato_da) values (p_url, 'pagina_registro', 'P2', false, chi) returning * into c;
  perform set_config('app.seo_trasferimento', 'off', true);
  insert into public.seo_contenuti_versioni (contenuto_id, numero, dati, impronta, creata_da, motivo) values (c.id, 1, p_dati, p_impronta_dati, chi, 'trasferimento dal registro');
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, a_stato, nota) values (c.id, chi, 'creazione', 1, 'pianificato', left('copia fedele del Master Registry ' || p_id_registro, 300));
  insert into public.seo_trasferimenti (url, id_registro, contenuto_id, stato, istantanea, impronta_registro, preparato_da)
  values (p_url, p_id_registro, c.id, 'preparato', p_istantanea, p_impronta_registro, chi)
  on conflict (url) do update set id_registro = excluded.id_registro, contenuto_id = excluded.contenuto_id, stato = 'preparato',
         istantanea = excluded.istantanea, impronta_registro = excluded.impronta_registro, revisione = seo_trasferimenti.revisione + 1,
         preparato_da = excluded.preparato_da, preparato_il = now(), attivato_da = null, attivato_il = null, annullato_da = null, annullato_il = null;
  return c.id;
end $$;

-- Attiva: il sito potrà servire la versione PUBBLICATA del CMS. Si attiva solo con un contenuto approvato o pubblicato (mai una bozza).
create or replace function public.seo_trasferimento_attiva(p_url text, p_revisione integer) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.seo_trasferimenti; c public.seo_contenuti;
begin
  perform public.seo_richiedi_umano();
  select * into t from public.seo_trasferimenti where url = p_url for update;
  if not found then raise exception 'seo: trasferimento inesistente' using errcode = 'P0002'; end if;
  if t.revisione <> p_revisione then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
  if t.stato <> 'preparato' then raise exception 'seo: si attiva solo un trasferimento preparato (stato %)', t.stato using errcode = 'P0001'; end if;
  select * into c from public.seo_contenuti where id = t.contenuto_id;
  if not found or (c.versione_approvata is null and c.versione_pubblicata is null) then
    raise exception 'seo: serve una versione approvata o pubblicata nel CMS prima di attivare' using errcode = 'P0001';
  end if;
  update public.seo_trasferimenti set stato = 'attivo', revisione = revisione + 1, attivato_da = public.seo_attore(null), attivato_il = now() where url = p_url;
end $$;

-- Annulla (rollback): il sito torna al registro, subito.
create or replace function public.seo_trasferimento_annulla(p_url text, p_revisione integer) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.seo_trasferimenti;
begin
  perform public.seo_richiedi_umano();
  select * into t from public.seo_trasferimenti where url = p_url for update;
  if not found then raise exception 'seo: trasferimento inesistente' using errcode = 'P0002'; end if;
  if t.revisione <> p_revisione then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
  if t.stato = 'annullato' then return; end if;
  update public.seo_trasferimenti set stato = 'annullato', revisione = revisione + 1, annullato_da = public.seo_attore(null), annullato_il = now() where url = p_url;
end $$;

-- Lettura PUBBLICA minima per il sito: SOLO gli URL trasferiti e attivi con una versione pubblicata, e i dati pubblicabili
-- dell'istantanea (date originali, genitore per le briciole). Mai bozze, mai autori, mai revisioni interne.
create or replace function public.seo_trasferimenti_attivi() returns table (url text, contenuto_id uuid, pubblicata_il text, aggiornata_il text, genitore text)
language sql stable security definer set search_path = '' as $$
  select t.url, t.contenuto_id, t.istantanea ->> 'pubblicataIl', t.istantanea ->> 'aggiornataIl', t.istantanea ->> 'genitore'
  from public.seo_trasferimenti t join public.seo_contenuti c on c.id = t.contenuto_id
  where t.stato = 'attivo' and c.versione_pubblicata is not null and c.archiviato_il is null
    and not (c.collaudo and public.seo_ambiente() = 'produzione')
  limit 1000;
$$;

-- ═════════════════════════════ SICUREZZA (comune a tutte le sezioni della FASE 09) ═════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['seo_query_marchio', 'seo_piano_voci', 'seo_trasferimenti'] loop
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
  foreach f in array array['seo_marchio_salva(text,text,text,text)', 'seo_marchio_disattiva(bigint)',
    'seo_piano_salva(text,integer,text,text,text,text,text[],text,date,text[],text,text,text)', 'seo_piano_collega(text,uuid)',
    'seo_trasferimento_prepara(text,text,jsonb,text,jsonb,text)', 'seo_trasferimento_attiva(text,integer)', 'seo_trasferimento_annulla(text,integer)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
revoke all on function public.seo_solo_trasferimento() from public, anon, authenticated;
-- lettura pubblica del sito (come seo_cms_elenco_pubblicati): anon e authenticated, mai PUBLIC
revoke all on function public.seo_trasferimenti_attivi() from public;
grant execute on function public.seo_trasferimenti_attivi() to anon, authenticated, service_role;
