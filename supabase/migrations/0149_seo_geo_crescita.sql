-- 0149 — SEO & GEO FASE 09: Organic Growth Engine (09, 09 BIS, 09 TER). VERSIONE DEFINITIVA PREPARATA PER IL RILASCIO (FASE 09 RELEASE).
-- Preparata il 04/12/2026 con l'autorizzazione AUT-6A del titolare (solo preparazione locale e verifiche) e COMPLETATA lo stesso giorno
-- con AUT-6A BIS (orchestrazione «ELABORA PAGINA COMPLETA»: contesto strategico persistente, elaborazioni a passi con checkpoint,
-- sospensioni umane e spesa autorizzata; sezione «09 RELEASE · ORCHESTRAZIONE»). Sostituisce il candidato 0843ab6 e le sue impronte.
-- AUT-6C BIS (04/12/2026): corretta la sola funzione seo_elaborazione_passo_inizia (passo già completato o non coerente → conflitto
-- PT409 sotto il blocco della riga; difetto del rapporto 62). La versione precedente (SHA-256 fb66db1c…ff8e0) è quella applicata allo
-- staging con AUT-6B; lo staging si riallinea sostituendo la sola funzione (rapporto 63). Questa è la versione candidata alla produzione.
-- Applicazioni:
--   * staging (ryawdldqiumqsskrnyps): applicata con AUT-6B nella versione precedente; la funzione corretta vi si sostituisce a mano (AUT-6C BIS);
--   * produzione (bihfrzspqxsrzlbqqvqa): solo dopo AUT-6D, a mano dal titolare nell'editor SQL, una sola esecuzione.
-- Il corpo (da «-- PRINCIPI» in poi, senza il «commit» finale) è IDENTICO a supabase/proposte/seo_geo_09_crescita.sql, collaudata sul
-- Supabase locale (scripts/collaudo-sql-seo-09.ts e scripts/collaudo-rilascio-seo-09.ts). Presuppone la 0147 DEFINITIVA.
-- Verifiche: supabase/proposte/seo_geo_09_verifica_prima.sql prima, seo_geo_09_verifica_dopo.sql dopo. Ripristino:
-- supabase/proposte/seo_geo_09_rollback.sql (solo DOPO il revert del codice). Una sola transazione: o tutto o niente.
begin;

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
  origine text not null default 'piano' check (origine in ('piano', 'console', 'competitor', 'geo', 'motore', 'report', 'growth')),
  contenuto_id uuid references public.seo_contenuti (id) on delete set null,
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_da text,
  aggiornato_il timestamptz
);
-- M5: origine «growth» (opportunità decisa da una persona). Idempotente anche su una tabella creata prima di M5.
alter table public.seo_piano_voci drop constraint if exists seo_piano_voci_origine_check;
alter table public.seo_piano_voci add constraint seo_piano_voci_origine_check check (origine in ('piano', 'console', 'competitor', 'geo', 'motore', 'report', 'growth'));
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
  if public.seo_interruttore('bloccaPubblicazioni') then raise exception 'seo: pubblicazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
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

-- ═════════════════════════════ M2 · COMPETITOR INTELLIGENCE ═════════════════════════════
-- Registro dei concorrenti gestito dalla console (persona amministratrice): aggiunta, modifica, sospensione. Più domini dello stesso
-- concorrente stanno nella stessa riga (ecosistema), con la verifica documentata (ecosistema_verificato + note).
-- Le ANALISI sono affermazioni con livello esplicito: «osservato» (verificabile sulla pagina pubblica), «dichiarato» (lo afferma il
-- concorrente), «non_disponibile». Mai traffico, fatturato, clienti o posizionamenti stimati.
create table if not exists public.seo_concorrenti (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 60),
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  domini text[] not null check (cardinality(domini) between 1 and 10
    and array_to_string(domini, ' ') ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+( [a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+)*$'),
  url_principale text not null check (url_principale ~ '^https://' and char_length(url_principale) <= 300),
  priorita text not null check (priorita in ('P1', 'P2', 'P3')),
  stato text not null default 'attivo' check (stato in ('attivo', 'sospeso')),
  origine text not null check (origine in ('iniziale', 'console', 'scoperta')),
  ecosistema_verificato boolean not null default false,
  note text check (note is null or char_length(note) <= 1000),
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_da text,
  aggiornato_il timestamptz
);
create unique index if not exists seo_concorrenti_dominio_idx on public.seo_concorrenti ((domini[1]));

create table if not exists public.seo_concorrenti_analisi (
  id bigint generated always as identity primary key,
  concorrente_id text not null references public.seo_concorrenti (id) on delete cascade,
  area text not null check (char_length(area) between 2 and 80),
  livello text not null check (livello in ('osservato', 'dichiarato', 'non_disponibile')),
  testo text not null check (char_length(btrim(testo)) between 3 and 800),
  fonte_url text check (fonte_url is null or (fonte_url ~ '^https://' and char_length(fonte_url) <= 400)),
  metodo text not null check (metodo in ('pagina pubblica', 'sitemap pubblica', 'robots.txt', 'manuale')),
  rilevato_il date not null,
  lotto uuid not null,
  attiva boolean not null default true,
  importato_da text not null,
  importato_il timestamptz not null default now(),
  constraint seo_concorrenti_analisi_fonte check (livello = 'non_disponibile' or fonte_url is not null)
);
create index if not exists seo_concorrenti_analisi_idx on public.seo_concorrenti_analisi (concorrente_id, area) where attiva;

-- Rilevazioni pubbliche avviate dalla console (robots.txt, sitemap, pagina principale): l'esito si salva così com'è, con data.
create table if not exists public.seo_concorrenti_rilevazioni (
  id bigint generated always as identity primary key,
  concorrente_id text not null references public.seo_concorrenti (id) on delete cascade,
  url text not null check (url ~ '^https://' and char_length(url) <= 400),
  tipo text not null check (tipo in ('robots', 'sitemap', 'pagina')),
  esito text not null check (esito in ('ok', 'vietato_robots', 'non_trovato', 'errore', 'limite')),
  dati jsonb not null default '{}'::jsonb check (jsonb_typeof(dati) = 'object' and pg_column_size(dati) <= 65536),
  rilevato_il timestamptz not null default now(),
  avviata_da text not null
);
create index if not exists seo_concorrenti_rilevazioni_idx on public.seo_concorrenti_rilevazioni (concorrente_id, rilevato_il desc);

-- Scoperta ASSISTITA: domini candidati con le evidenze (domini che compaiono nelle SERP rilevate, citati nelle risposte GEO, segnalati
-- a mano). Un candidato entra nel registro solo se una persona lo accetta.
create table if not exists public.seo_concorrenti_candidati (
  dominio text primary key check (dominio ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' and char_length(dominio) <= 120),
  fonte text not null check (fonte in ('serp', 'geo', 'menzione', 'manuale')),
  evidenze jsonb not null default '[]'::jsonb check (jsonb_typeof(evidenze) = 'array' and pg_column_size(evidenze) <= 32768),
  stato text not null default 'proposto' check (stato in ('proposto', 'accettato', 'scartato')),
  proposto_il timestamptz not null default now(),
  deciso_da text,
  deciso_il timestamptz,
  motivo text check (motivo is null or char_length(motivo) <= 300)
);

create or replace function public.seo_concorrente_salva(p_id text, p_revisione integer, p_nome text, p_domini text[], p_url text,
  p_priorita text, p_origine text, p_ecosistema_verificato boolean, p_note text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v public.seo_concorrenti; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into v from public.seo_concorrenti where id = p_id for update;
  if found then
    if v.revisione <> coalesce(p_revisione, -1) then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
    update public.seo_concorrenti set nome = btrim(p_nome), domini = p_domini, url_principale = p_url, priorita = p_priorita,
           ecosistema_verificato = coalesce(p_ecosistema_verificato, false), note = nullif(btrim(coalesce(p_note, '')), ''),
           revisione = revisione + 1, aggiornato_da = chi, aggiornato_il = now() where id = p_id;
    return v.revisione + 1;
  end if;
  if p_revisione is not null then raise exception 'seo: concorrente inesistente' using errcode = 'P0002'; end if;
  if exists (select 1 from public.seo_concorrenti c where c.domini && p_domini) then
    raise exception 'seo: un dominio indicato appartiene già a un altro concorrente' using errcode = 'P0001';
  end if;
  insert into public.seo_concorrenti (id, nome, domini, url_principale, priorita, origine, ecosistema_verificato, note, creato_da)
  values (p_id, btrim(p_nome), p_domini, p_url, p_priorita, coalesce(p_origine, 'console'), coalesce(p_ecosistema_verificato, false),
          nullif(btrim(coalesce(p_note, '')), ''), chi);
  return 0;
end $$;

create or replace function public.seo_concorrente_stato(p_id text, p_revisione integer, p_stato text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v public.seo_concorrenti;
begin
  perform public.seo_richiedi_umano();
  select * into v from public.seo_concorrenti where id = p_id for update;
  if not found then raise exception 'seo: concorrente inesistente' using errcode = 'P0002'; end if;
  if v.revisione <> p_revisione then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
  if p_stato not in ('attivo', 'sospeso') then raise exception 'seo: stato non ammesso' using errcode = 'P0001'; end if;
  update public.seo_concorrenti set stato = p_stato, revisione = revisione + 1, aggiornato_da = public.seo_attore(null), aggiornato_il = now() where id = p_id;
  return v.revisione + 1;
end $$;

-- Importa un LOTTO di analisi: le analisi attive delle stesse aree del concorrente vengono disattivate (lo storico resta).
create or replace function public.seo_concorrente_analisi_importa(p_id text, p_righe jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l uuid := gen_random_uuid(); chi text; r jsonb;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if not exists (select 1 from public.seo_concorrenti where id = p_id) then raise exception 'seo: concorrente inesistente' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) not between 1 and 400 then
    raise exception 'seo: da 1 a 400 righe per lotto' using errcode = 'P0001';
  end if;
  update public.seo_concorrenti_analisi set attiva = false
   where concorrente_id = p_id and attiva and area in (select x ->> 'area' from jsonb_array_elements(p_righe) x);
  for r in select * from jsonb_array_elements(p_righe) loop
    insert into public.seo_concorrenti_analisi (concorrente_id, area, livello, testo, fonte_url, metodo, rilevato_il, lotto, importato_da)
    values (p_id, r ->> 'area', r ->> 'livello', r ->> 'testo', nullif(r ->> 'fonte', ''), coalesce(r ->> 'metodo', 'pagina pubblica'),
            (r ->> 'rilevatoIl')::date, l, chi);
  end loop;
  return l;
end $$;

create or replace function public.seo_concorrente_rilevazione_registra(p_id text, p_url text, p_tipo text, p_esito text, p_dati jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  perform public.seo_richiedi_umano();
  if not exists (select 1 from public.seo_concorrenti where id = p_id and stato = 'attivo') then
    raise exception 'seo: concorrente inesistente o sospeso' using errcode = 'P0001';
  end if;
  insert into public.seo_concorrenti_rilevazioni (concorrente_id, url, tipo, esito, dati, avviata_da)
  values (p_id, p_url, p_tipo, p_esito, coalesce(p_dati, '{}'::jsonb), public.seo_attore(null)) returning id into v;
  return v;
end $$;

-- Proposta di candidati: anche il servizio (rilevazioni SERP programmate, quando autorizzate) può proporre; decide sempre una persona.
create or replace function public.seo_concorrente_candidato_proponi(p_dominio text, p_fonte text, p_evidenza jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  if exists (select 1 from public.seo_concorrenti c where p_dominio = any (c.domini)) then return; end if;
  insert into public.seo_concorrenti_candidati (dominio, fonte, evidenze) values (p_dominio, p_fonte, jsonb_build_array(p_evidenza))
  on conflict (dominio) do update set evidenze = case when jsonb_array_length(seo_concorrenti_candidati.evidenze) >= 50
      then seo_concorrenti_candidati.evidenze else seo_concorrenti_candidati.evidenze || jsonb_build_array(p_evidenza) end
    where seo_concorrenti_candidati.stato = 'proposto';
end $$;

create or replace function public.seo_concorrente_candidato_decidi(p_dominio text, p_stato text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  if p_stato not in ('accettato', 'scartato') then raise exception 'seo: decisione non ammessa' using errcode = 'P0001'; end if;
  update public.seo_concorrenti_candidati set stato = p_stato, deciso_da = public.seo_attore(null), deciso_il = now(),
         motivo = nullif(btrim(coalesce(p_motivo, '')), '') where dominio = p_dominio and stato = 'proposto';
  if not found then raise exception 'seo: candidato inesistente o già deciso' using errcode = 'P0002'; end if;
end $$;

-- ═════════════════════════════ M2 · CONFIGURAZIONI STRATEGICHE ═════════════════════════════
-- Fornitori, tetti di spesa, monitoraggio: li cambia solo una persona. «attivo» da solo non basta: il codice richiede anche la chiave del
-- fornitore nell'ambiente e un tetto > 0. Nessun servizio a pagamento parte da questa tabella senza un'autorizzazione esplicita.
create table if not exists public.seo_configurazione (
  chiave text primary key check (chiave in ('rank_tracker', 'autorevolezza', 'motore', 'geo_api', 'ricerca', 'visual', 'interruttori', 'budget', 'esplorazione')),
  valore jsonb not null check (jsonb_typeof(valore) = 'object' and pg_column_size(valore) <= 8192),
  revisione integer not null default 0,
  aggiornato_da text not null,
  aggiornato_il timestamptz not null default now()
);

create or replace function public.seo_configurazione_salva(p_chiave text, p_revisione integer, p_valore jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v public.seo_configurazione;
begin
  perform public.seo_richiedi_umano();
  select * into v from public.seo_configurazione where chiave = p_chiave for update;
  if found then
    if v.revisione <> coalesce(p_revisione, -1) then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
    update public.seo_configurazione set valore = p_valore, revisione = revisione + 1, aggiornato_da = public.seo_attore(null), aggiornato_il = now() where chiave = p_chiave;
    return v.revisione + 1;
  end if;
  insert into public.seo_configurazione (chiave, valore, aggiornato_da) values (p_chiave, p_valore, public.seo_attore(null));
  return 0;
end $$;

-- ═════════════════════════════ M2 · SEO RANK TRACKER ═════════════════════════════
-- Posizione PUNTUALE osservata da una fonte SERP autorizzata (≠ posizione media di Search Console). Un dominio assente dai risultati
-- letti NON riceve una posizione inventata (mai «101»): l'assenza si ricava dalla profondità effettivamente letta.
create table if not exists public.seo_rank_keyword (
  id bigint generated always as identity primary key,
  keyword text not null check (keyword = lower(btrim(keyword)) and char_length(keyword) between 2 and 120 and keyword !~ '[<>"]'),
  paese text not null default 'IT' check (paese ~ '^[A-Z]{2}$'),
  lingua text not null default 'it' check (lingua ~ '^[a-z]{2}$'),
  dispositivo text not null check (dispositivo in ('desktop', 'mobile')),
  localita text check (localita is null or char_length(localita) between 2 and 80),
  profondita integer not null default 100 check (profondita in (10, 20, 50, 100)),
  priorita text not null check (priorita in ('P1', 'P2', 'P3')),
  origine text not null check (origine in ('manuale', 'keyword_master', 'commerciali')),
  frequenza text not null default 'manuale' check (frequenza in ('manuale', 'settimanale', 'giornaliera')),
  attiva boolean not null default true,
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_da text,
  aggiornato_il timestamptz
);
create unique index if not exists seo_rank_keyword_unica_idx on public.seo_rank_keyword (keyword, paese, lingua, dispositivo, coalesce(localita, ''));

create table if not exists public.seo_rank_rilevazioni (
  id uuid primary key default gen_random_uuid(),
  keyword_id bigint not null references public.seo_rank_keyword (id) on delete cascade,
  fornitore text not null check (fornitore ~ '^[a-z0-9_-]{2,40}$'),
  stato text not null check (stato in ('completata', 'fallita')),
  profondita_richiesta integer not null check (profondita_richiesta between 10 and 100),
  profondita_letta integer not null check (profondita_letta between 0 and 100),
  costo_usd numeric(10, 4) not null default 0 check (costo_usd >= 0),
  errore text check (errore is null or char_length(errore) <= 300),
  rilevata_il timestamptz not null,
  avviata_da text not null,
  registrata_il timestamptz not null default now()
);
create index if not exists seo_rank_rilevazioni_idx on public.seo_rank_rilevazioni (keyword_id, rilevata_il desc);

create table if not exists public.seo_rank_risultati (
  rilevazione_id uuid not null references public.seo_rank_rilevazioni (id) on delete cascade,
  tipo text not null check (tipo in ('organico', 'annuncio')),
  posizione integer not null check (posizione between 1 and 100),
  dominio text not null check (char_length(dominio) between 3 and 120),
  url text not null check (url ~ '^https?://' and char_length(url) <= 600),
  titolo text check (titolo is null or char_length(titolo) <= 300),
  primary key (rilevazione_id, tipo, posizione)
);
create index if not exists seo_rank_risultati_dominio_idx on public.seo_rank_risultati (dominio);

create or replace function public.seo_rank_keyword_salva(p_id bigint, p_revisione integer, p_keyword text, p_dispositivo text,
  p_localita text, p_profondita integer, p_priorita text, p_origine text, p_frequenza text, p_attiva boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v public.seo_rank_keyword; nuovo bigint; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if p_id is null then
    insert into public.seo_rank_keyword (keyword, dispositivo, localita, profondita, priorita, origine, frequenza, attiva, creato_da)
    values (p_keyword, p_dispositivo, nullif(btrim(coalesce(p_localita, '')), ''), p_profondita, p_priorita, p_origine, coalesce(p_frequenza, 'manuale'),
            coalesce(p_attiva, true), chi)
    on conflict do nothing returning id into nuovo;
    if nuovo is null then raise exception 'seo: keyword già monitorata con lo stesso paese, lingua, dispositivo e località' using errcode = 'P0001'; end if;
    return nuovo;
  end if;
  select * into v from public.seo_rank_keyword where id = p_id for update;
  if not found then raise exception 'seo: keyword inesistente' using errcode = 'P0002'; end if;
  if v.revisione <> p_revisione then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
  update public.seo_rank_keyword set profondita = p_profondita, priorita = p_priorita, frequenza = coalesce(p_frequenza, frequenza),
         attiva = coalesce(p_attiva, attiva), localita = nullif(btrim(coalesce(p_localita, '')), ''),
         revisione = revisione + 1, aggiornato_da = chi, aggiornato_il = now() where id = p_id;
  return p_id;
end $$;

-- Registra una rilevazione COMPLETA (testata + risultati) in una transazione, dopo la risposta del fornitore. I risultati arrivano già
-- separati organico/annuncio, con la posizione ORGANICA contata solo tra gli organici (lo fa l'adattatore del fornitore).
create or replace function public.seo_rank_rilevazione_registra(p_keyword_id bigint, p_fornitore text, p_stato text, p_profondita_richiesta integer,
  p_profondita_letta integer, p_costo numeric, p_errore text, p_rilevata_il timestamptz, p_risultati jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid; x jsonb;
begin
  perform public.seo_richiedi_admin();
  if not exists (select 1 from public.seo_rank_keyword where id = p_keyword_id) then raise exception 'seo: keyword inesistente' using errcode = 'P0002'; end if;
  if jsonb_typeof(coalesce(p_risultati, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_risultati, '[]'::jsonb)) > 220 then
    raise exception 'seo: risultati non validi' using errcode = 'P0001';
  end if;
  if p_profondita_letta > p_profondita_richiesta then raise exception 'seo: profondità letta oltre quella richiesta' using errcode = 'P0001'; end if;
  insert into public.seo_rank_rilevazioni (keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, errore, rilevata_il, avviata_da)
  values (p_keyword_id, p_fornitore, p_stato, p_profondita_richiesta, p_profondita_letta, coalesce(p_costo, 0), p_errore, p_rilevata_il, public.seo_attore(null))
  returning id into r;
  for x in select * from jsonb_array_elements(coalesce(p_risultati, '[]'::jsonb)) loop
    if x ->> 'tipo' = 'organico' and (x ->> 'posizione')::integer > p_profondita_letta then
      raise exception 'seo: posizione organica oltre la profondità letta' using errcode = 'P0001';
    end if;
    insert into public.seo_rank_risultati (rilevazione_id, tipo, posizione, dominio, url, titolo)
    values (r, x ->> 'tipo', (x ->> 'posizione')::integer, x ->> 'dominio', x ->> 'url', left(x ->> 'titolo', 300));
  end loop;
  return r;
end $$;

-- ═════════════════════════════ M2 · AUTOREVOLEZZA ESTERNA ═════════════════════════════
-- Osservazioni su link, menzioni e presenze esterne, con FONTE esplicita (esportazione Search Console, Bing, fornitore autorizzato,
-- osservazione manuale). Nessuna metrica proprietaria presentata come dato Google; nessun acquisto di link.
create table if not exists public.seo_autorevolezza (
  id bigint generated always as identity primary key,
  soggetto text not null check (soggetto ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  tipo text not null check (tipo in ('dominio_referente', 'backlink', 'menzione', 'citazione', 'portale', 'directory', 'partnership')),
  dominio_sorgente text not null check (dominio_sorgente ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  url_sorgente text check (url_sorgente is null or (url_sorgente ~ '^https?://' and char_length(url_sorgente) <= 600)),
  url_destinazione text check (url_destinazione is null or (url_destinazione ~ '^https?://' and char_length(url_destinazione) <= 600)),
  fonte text not null check (fonte ~ '^(gsc_esportazione|bing|manuale|fornitore:[a-z0-9_-]{2,30})$'),
  stato text not null default 'osservato' check (stato in ('osservato', 'da_verificare', 'opportunita', 'contattato', 'ottenuto', 'scartato')),
  note text check (note is null or char_length(note) <= 600),
  rilevato_il date not null,
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_da text,
  aggiornato_il timestamptz
);
create unique index if not exists seo_autorevolezza_unica_idx on public.seo_autorevolezza (soggetto, tipo, dominio_sorgente, coalesce(url_sorgente, ''));

create or replace function public.seo_autorevolezza_salva(p_righe jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; chi text; c integer;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) not between 1 and 2000 then
    raise exception 'seo: da 1 a 2000 righe' using errcode = 'P0001';
  end if;
  for r in select * from jsonb_array_elements(p_righe) loop
    insert into public.seo_autorevolezza (soggetto, tipo, dominio_sorgente, url_sorgente, url_destinazione, fonte, stato, note, rilevato_il, creato_da)
    values (r ->> 'soggetto', r ->> 'tipo', r ->> 'dominioSorgente', nullif(r ->> 'urlSorgente', ''), nullif(r ->> 'urlDestinazione', ''),
            r ->> 'fonte', coalesce(r ->> 'stato', 'osservato'), nullif(r ->> 'note', ''), (r ->> 'rilevatoIl')::date, chi)
    on conflict (soggetto, tipo, dominio_sorgente, coalesce(url_sorgente, '')) do nothing;
    get diagnostics c = row_count;
    n := n + c;
  end loop;
  return n;
end $$;

create or replace function public.seo_autorevolezza_stato(p_id bigint, p_revisione integer, p_stato text, p_note text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v public.seo_autorevolezza;
begin
  perform public.seo_richiedi_umano();
  select * into v from public.seo_autorevolezza where id = p_id for update;
  if not found then raise exception 'seo: osservazione inesistente' using errcode = 'P0002'; end if;
  if v.revisione <> p_revisione then raise exception 'seo: conflitto (ricarica)' using errcode = 'PT409'; end if;
  update public.seo_autorevolezza set stato = p_stato, note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), note), revisione = revisione + 1,
         aggiornato_da = public.seo_attore(null), aggiornato_il = now() where id = p_id;
  return v.revisione + 1;
end $$;

-- ═════════════════════════════ M3 · GEO INTELLIGENCE ═════════════════════════════
-- Domande da osservare e osservazioni con CANALE esplicito: «api_modello» (chiamata documentata a un modello, solo con budget
-- autorizzato) o «app_manuale» (osservazione manuale di un'applicazione pubblica, con data). I dati ufficiali di Google stanno a parte.
create table if not exists public.seo_geo_domande (
  id bigint generated always as identity primary key,
  domanda text not null unique check (char_length(btrim(domanda)) between 5 and 300),
  cluster text check (cluster is null or char_length(cluster) <= 80),
  priorita text not null check (priorita in ('P1', 'P2', 'P3')),
  attiva boolean not null default true,
  creato_da text not null,
  creato_il timestamptz not null default now()
);
create table if not exists public.seo_geo_osservazioni (
  id uuid primary key default gen_random_uuid(),
  domanda_id bigint references public.seo_geo_domande (id) on delete set null,
  domanda text not null check (char_length(domanda) between 5 and 300),
  canale text not null check (canale in ('api_modello', 'app_manuale')),
  motore text not null check (char_length(motore) between 2 and 60),
  modello text check (modello is null or char_length(modello) <= 80),
  osservata_il timestamptz not null,
  testo_risposta text not null check (char_length(testo_risposta) between 1 and 20000),
  cita_omnia boolean not null,
  url_citati text[] not null default '{}',
  concorrenti_citati text[] not null default '{}',
  contesto text check (contesto is null or char_length(contesto) <= 300),
  registrata_da text not null,
  registrata_il timestamptz not null default now()
);
create index if not exists seo_geo_osservazioni_idx on public.seo_geo_osservazioni (domanda_id, osservata_il desc);

create or replace function public.seo_geo_domanda_salva(p_domanda text, p_cluster text, p_priorita text, p_attiva boolean) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  perform public.seo_richiedi_umano();
  insert into public.seo_geo_domande (domanda, cluster, priorita, attiva, creato_da)
  values (btrim(p_domanda), nullif(btrim(coalesce(p_cluster, '')), ''), p_priorita, coalesce(p_attiva, true), public.seo_attore(null))
  on conflict (domanda) do update set cluster = excluded.cluster, priorita = excluded.priorita, attiva = excluded.attiva
  returning id into v;
  return v;
end $$;

-- Osservazione: quella manuale la registra solo una persona; quella da API anche il servizio (quando il budget GEO sarà autorizzato).
create or replace function public.seo_geo_osservazione_registra(p_domanda_id bigint, p_domanda text, p_canale text, p_motore text, p_modello text,
  p_osservata_il timestamptz, p_testo text, p_cita_omnia boolean, p_url_citati text[], p_concorrenti text[], p_contesto text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_canale = 'app_manuale' then perform public.seo_richiedi_umano(); else perform public.seo_richiedi_admin(); end if;
  if p_osservata_il > now() + interval '5 minutes' then raise exception 'seo: data dell''osservazione nel futuro' using errcode = 'P0001'; end if;
  insert into public.seo_geo_osservazioni (domanda_id, domanda, canale, motore, modello, osservata_il, testo_risposta, cita_omnia, url_citati,
         concorrenti_citati, contesto, registrata_da)
  values (p_domanda_id, p_domanda, p_canale, p_motore, nullif(btrim(coalesce(p_modello, '')), ''), p_osservata_il, p_testo, p_cita_omnia,
          coalesce(p_url_citati, '{}'), coalesce(p_concorrenti, '{}'), nullif(btrim(coalesce(p_contesto, '')), ''), public.seo_attore(null))
  returning id into v;
  return v;
end $$;

-- ═════════════════════════════ M3 · GOOGLE GENERATIVE AI PERFORMANCE (esportazioni ufficiali) ═════════════════════════════
-- Search Console mostra «Funzionalità di AI generativa (beta)» nel rapporto Rendimento. Finché non c'è un'API ufficiale documentata,
-- i dati entrano SOLO dall'esportazione ufficiale caricata da una persona: impronta del file (deduplicazione), periodo, ambito (intera
-- proprietà o filtro di pagina), versione (una nuova esportazione dello STESSO periodo e ambito sostituisce la precedente, che resta
-- nello storico), provenienza e data di acquisizione. Sono un SOTTOINSIEME del Rendimento: mai sommati ai totali di Search Console.
create table if not exists public.seo_gsc_ai_importazioni (
  id uuid primary key default gen_random_uuid(),
  impronta text not null unique check (impronta ~ '^[0-9a-f]{64}$'),
  nome_file text not null check (char_length(nome_file) between 1 and 200),
  proprieta text not null check (char_length(proprieta) between 3 and 200),
  periodo_da date not null,
  periodo_a date not null,
  ambito text not null check (char_length(ambito) between 1 and 300),
  filtri jsonb not null default '[]'::jsonb check (jsonb_typeof(filtri) = 'array'),
  totali jsonb not null check (jsonb_typeof(totali) = 'object'),
  avvisi text[] not null default '{}',
  versione integer not null check (versione >= 1),
  sostituita_da uuid references public.seo_gsc_ai_importazioni (id) on delete set null,
  provenienza text not null default 'esportazione ufficiale Search Console (interfaccia)' check (char_length(provenienza) <= 120),
  acquisita_da text not null,
  acquisita_il timestamptz not null default now(),
  constraint seo_gsc_ai_periodo check (periodo_a >= periodo_da and periodo_a - periodo_da <= 500)
);
create index if not exists seo_gsc_ai_importazioni_idx on public.seo_gsc_ai_importazioni (proprieta, ambito, periodo_da, periodo_a);

create table if not exists public.seo_gsc_ai_righe (
  importazione_id uuid not null references public.seo_gsc_ai_importazioni (id) on delete cascade,
  dimensione text not null check (dimensione in ('data', 'pagina', 'paese', 'dispositivo')),
  chiave text not null check (char_length(chiave) between 1 and 600),
  clic integer not null check (clic >= 0),
  impressioni integer not null check (impressioni >= 0),
  ctr numeric(7, 4) check (ctr is null or (ctr >= 0 and ctr <= 1)),
  posizione numeric(7, 2) check (posizione is null or posizione >= 1),
  primary key (importazione_id, dimensione, chiave),
  constraint seo_gsc_ai_righe_coerenza check (clic <= impressioni)
);

create or replace function public.seo_gsc_ai_importa(p_meta jsonb, p_righe jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; prec public.seo_gsc_ai_importazioni; ver integer := 1; x jsonb;
begin
  perform public.seo_richiedi_umano();
  if exists (select 1 from public.seo_gsc_ai_importazioni where impronta = p_meta ->> 'impronta') then
    raise exception 'seo: questo file è già stato importato' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) not between 1 and 20000 then
    raise exception 'seo: righe non valide' using errcode = 'P0001';
  end if;
  select * into prec from public.seo_gsc_ai_importazioni
   where proprieta = p_meta ->> 'proprieta' and ambito = p_meta ->> 'ambito' and periodo_da = (p_meta ->> 'periodoDa')::date
     and periodo_a = (p_meta ->> 'periodoA')::date and sostituita_da is null
   order by versione desc limit 1 for update;
  if found then ver := prec.versione + 1; end if;
  insert into public.seo_gsc_ai_importazioni (impronta, nome_file, proprieta, periodo_da, periodo_a, ambito, filtri, totali, avvisi, versione, acquisita_da)
  values (p_meta ->> 'impronta', p_meta ->> 'nomeFile', p_meta ->> 'proprieta', (p_meta ->> 'periodoDa')::date, (p_meta ->> 'periodoA')::date,
          p_meta ->> 'ambito', coalesce(p_meta -> 'filtri', '[]'::jsonb), p_meta -> 'totali',
          coalesce((select array_agg(a) from jsonb_array_elements_text(coalesce(p_meta -> 'avvisi', '[]'::jsonb)) a), '{}'), ver, public.seo_attore(null))
  returning id into v;
  if prec.id is not null then update public.seo_gsc_ai_importazioni set sostituita_da = v where id = prec.id; end if;
  for x in select * from jsonb_array_elements(p_righe) loop
    insert into public.seo_gsc_ai_righe (importazione_id, dimensione, chiave, clic, impressioni, ctr, posizione)
    values (v, x ->> 'dimensione', x ->> 'chiave', (x ->> 'clic')::integer, (x ->> 'impressioni')::integer,
            (x ->> 'ctr')::numeric, (x ->> 'posizione')::numeric);
  end loop;
  return v;
end $$;

-- ═════════════════════════════ M4 · MOTORE MULTIAGENTE ═════════════════════════════
-- Job degli agenti: li crea una persona (o il servizio programmato, quando autorizzato), con costo stimato e versione dell'agente.
-- Un job che supererebbe il tetto per job o il tetto mensile (seo_configurazione 'motore') viene RIFIUTATO dal database; il fornitore
-- «simulato» (prove locali) e gli agenti «deterministico» (regole, nessun modello) hanno costo zero e non consumano budget. Gli agenti scrivono nel CMS solo stati di lavorazione (regole 0147).
create table if not exists public.seo_job_agenti (
  id uuid primary key default gen_random_uuid(),
  pipeline uuid not null,
  agente text not null check (agente ~ '^[a-z-]{2,40}$'),
  opportunita_id uuid,
  contenuto_id uuid references public.seo_contenuti (id) on delete set null,
  ingresso jsonb not null check (jsonb_typeof(ingresso) = 'object' and pg_column_size(ingresso) <= 262144),
  uscita jsonb check (uscita is null or (jsonb_typeof(uscita) = 'object' and pg_column_size(uscita) <= 524288)),
  stato text not null check (stato in ('in_coda', 'in_esecuzione', 'completato', 'fallito', 'annullato', 'in_attesa_di_revisione')),
  tentativi integer not null default 0 check (tentativi between 0 and 5),
  errore text check (errore is null or char_length(errore) <= 500),
  fornitore text not null check (fornitore ~ '^[a-z0-9_-]{2,40}$'),
  costo_stimato_usd numeric(10, 4) not null check (costo_stimato_usd >= 0),
  costo_effettivo_usd numeric(10, 4) check (costo_effettivo_usd is null or costo_effettivo_usd >= 0),
  versione_agente text not null check (char_length(versione_agente) between 1 and 40),
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz
);
create index if not exists seo_job_agenti_coda_idx on public.seo_job_agenti (stato, creato_il);
create index if not exists seo_job_agenti_pipeline_idx on public.seo_job_agenti (pipeline);

create or replace function public.seo_job_crea(p_pipeline uuid, p_agente text, p_opportunita uuid, p_contenuto uuid, p_ingresso jsonb,
  p_fornitore text, p_costo_stimato numeric, p_versione text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cfg jsonb; per_job numeric; mensile numeric; speso numeric; v uuid;
begin
  perform public.seo_richiedi_admin();
  select valore into cfg from public.seo_configurazione where chiave = 'motore';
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
  elsif coalesce(p_costo_stimato, 0) <> 0 then
    raise exception 'seo: il fornitore simulato o deterministico ha costo zero' using errcode = 'P0001';
  end if;
  insert into public.seo_job_agenti (pipeline, agente, opportunita_id, contenuto_id, ingresso, stato, fornitore, costo_stimato_usd, versione_agente, creato_da)
  values (p_pipeline, p_agente, p_opportunita, p_contenuto, p_ingresso, 'in_coda', p_fornitore, coalesce(p_costo_stimato, 0), p_versione, public.seo_attore(null))
  returning id into v;
  return v;
end $$;

create or replace function public.seo_job_esito(p_id uuid, p_stato text, p_uscita jsonb, p_errore text, p_costo numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.seo_job_agenti;
begin
  perform public.seo_richiedi_admin();
  select * into j from public.seo_job_agenti where id = p_id for update;
  if not found then raise exception 'seo: job inesistente' using errcode = 'P0002'; end if;
  if j.stato in ('completato', 'annullato', 'in_attesa_di_revisione') then raise exception 'seo: job già chiuso' using errcode = 'P0001'; end if;
  if p_stato not in ('in_esecuzione', 'completato', 'fallito', 'in_attesa_di_revisione') then raise exception 'seo: stato non ammesso' using errcode = 'P0001'; end if;
  if j.fornitore in ('simulato', 'deterministico') and coalesce(p_costo, 0) <> 0 then raise exception 'seo: il fornitore simulato o deterministico ha costo zero' using errcode = 'P0001'; end if;
  update public.seo_job_agenti set stato = p_stato, uscita = coalesce(p_uscita, uscita), errore = p_errore,
         costo_effettivo_usd = coalesce(p_costo, costo_effettivo_usd), tentativi = least(5, tentativi + case when p_stato = 'fallito' then 1 else 0 end),
         aggiornato_il = now() where id = p_id;
end $$;

create or replace function public.seo_job_annulla(p_pipeline uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform public.seo_richiedi_umano();
  update public.seo_job_agenti set stato = 'annullato', aggiornato_il = now() where pipeline = p_pipeline and stato in ('in_coda', 'in_esecuzione', 'fallito');
  get diagnostics n = row_count;
  return n;
end $$;

-- ═════════════════════════════ M5 · ORGANIC GROWTH ENGINE: OPPORTUNITÀ ═════════════════════════════
-- Opportunità individuate da regole DETERMINISTICHE sui dati reali (Search Console, Rank Tracker, Competitor, GEO, Google AI, Keyword
-- Master, autorevolezza, contenuti esistenti) o proposte dal motore. Chiave = deduplicazione. Una persona decide: «pianificata» (la
-- voce entra nel piano editoriale con origine «growth»), «scartata» con il motivo.
create table if not exists public.seo_opportunita (
  id uuid primary key default gen_random_uuid(),
  chiave text not null unique check (chiave ~ '^[a-z0-9:/_.-]{3,200}$'),
  origine text not null check (origine in ('search_console', 'rank_tracker', 'concorrenti', 'geo', 'google_ai', 'keyword_master', 'autorevolezza', 'contenuti', 'magazine', 'motore')),
  tipo text not null check (tipo in ('nuovo_contenuto', 'aggiornamento', 'ottimizzazione', 'collegamenti', 'autorevolezza', 'magazine')),
  titolo text not null check (char_length(btrim(titolo)) between 5 and 200),
  url_proposto text check (url_proposto is null or (url_proposto ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(url_proposto) <= 200)),
  keyword text check (keyword is null or char_length(keyword) <= 120),
  evidenze jsonb not null check (jsonb_typeof(evidenze) = 'array' and jsonb_array_length(evidenze) >= 1 and pg_column_size(evidenze) <= 32768),
  priorita text not null check (priorita in ('P1', 'P2', 'P3')),
  stato text not null default 'nuova' check (stato in ('nuova', 'pianificata', 'scartata')),
  rilevata_il timestamptz not null default now(),
  aggiornata_il timestamptz,
  decisa_da text,
  decisa_il timestamptz,
  motivo text check (motivo is null or char_length(motivo) <= 300)
);
create index if not exists seo_opportunita_stato_idx on public.seo_opportunita (stato, priorita, rilevata_il desc);

-- Registrazione (persona o servizio): aggiorna le evidenze di un'opportunità ancora «nuova»; non riapre quelle già decise.
create or replace function public.seo_opportunita_registra(p_righe jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; c integer;
begin
  perform public.seo_richiedi_admin();
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) > 500 then raise exception 'seo: al massimo 500 opportunità' using errcode = 'P0001'; end if;
  for r in select * from jsonb_array_elements(p_righe) loop
    insert into public.seo_opportunita (chiave, origine, tipo, titolo, url_proposto, keyword, evidenze, priorita)
    values (r ->> 'chiave', r ->> 'origine', r ->> 'tipo', r ->> 'titolo', nullif(r ->> 'urlProposto', ''), nullif(r ->> 'keyword', ''), r -> 'evidenze', r ->> 'priorita')
    on conflict (chiave) do update set evidenze = excluded.evidenze, titolo = excluded.titolo, priorita = excluded.priorita, aggiornata_il = now()
      where seo_opportunita.stato = 'nuova';
    get diagnostics c = row_count;
    n := n + c;
  end loop;
  return n;
end $$;

create or replace function public.seo_opportunita_decidi(p_id uuid, p_stato text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.seo_opportunita; chi text;
begin
  perform public.seo_richiedi_umano();
  if p_stato not in ('pianificata', 'scartata') then raise exception 'seo: decisione non ammessa' using errcode = 'P0001'; end if;
  if p_stato = 'scartata' and char_length(btrim(coalesce(p_motivo, ''))) < 3 then raise exception 'seo: indicare il motivo dello scarto' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  update public.seo_opportunita set stato = p_stato, decisa_da = chi, decisa_il = now(), motivo = nullif(btrim(coalesce(p_motivo, '')), '')
   where id = p_id and stato = 'nuova' returning * into o;
  if not found then raise exception 'seo: opportunità inesistente o già decisa' using errcode = 'P0002'; end if;
  -- «pianificata» con un URL nuovo: la voce entra nel piano editoriale nella STESSA transazione (origine «growth»). Un URL già nel piano
  -- non viene toccato (la persona lo trova lì); gli aggiornamenti di pagine esistenti restano decisioni senza nuova voce.
  if p_stato = 'pianificata' and o.url_proposto is not null and o.tipo in ('nuovo_contenuto', 'magazine') then
    insert into public.seo_piano_voci (url, tipo, cluster, intento, keyword_principale, priorita, motivazione, origine, creato_da)
    values (o.url_proposto,
            case split_part(o.url_proposto, '/', 2) when 'guide' then 'guida' when 'glossario' then 'glossario' when 'magazine' then 'magazine'
              when 'settori' then 'settore' when 'articoli' then 'articolo' else 'pagina' end,
            'vari', null, o.keyword, o.priorita, left('Growth Engine: ' || o.titolo, 2000), 'growth', chi)
    on conflict (url) do nothing;
  end if;
end $$;

-- ═════════════════════════════ M5 · OMNIA AI MAGAZINE (tipologia del CMS) ═════════════════════════════
-- Articoli del Magazine: prefisso /magazine/, categoria nella versione (dati), firma editoriale unica «A cura di OMNIA AI» applicata
-- dal sito. Stesso workflow del CMS (una persona approva e pubblica); distinto dalla Newsletter (nessuna tabella condivisa).
alter table public.seo_contenuti drop constraint if exists seo_contenuti_tipo_ammesso;
alter table public.seo_contenuti add constraint seo_contenuti_tipo_ammesso
  check (tipo in ('guida', 'glossario', 'articolo', 'settore', 'landing', 'comparativa', 'approfondimento', 'faq', 'caso_studio', 'magazine', 'pagina_registro'));
alter table public.seo_contenuti drop constraint if exists seo_contenuti_url_tipo;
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
  or (tipo = 'magazine' and url ~ '^/magazine/[a-z0-9]+(-[a-z0-9]+)*$')
  or (tipo = 'pagina_registro'));

-- ═════════════════════════════ SICUREZZA (sezioni M2–M5) ═════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['seo_concorrenti', 'seo_concorrenti_analisi', 'seo_concorrenti_rilevazioni', 'seo_concorrenti_candidati',
    'seo_configurazione', 'seo_rank_keyword', 'seo_rank_rilevazioni', 'seo_rank_risultati', 'seo_autorevolezza', 'seo_geo_domande',
    'seo_geo_osservazioni', 'seo_gsc_ai_importazioni', 'seo_gsc_ai_righe', 'seo_job_agenti', 'seo_opportunita'] loop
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
  for q in select pg_get_serial_sequence('public.' || t, 'id') from unnest(array['seo_concorrenti_analisi', 'seo_concorrenti_rilevazioni',
    'seo_rank_keyword', 'seo_autorevolezza', 'seo_geo_domande']) t loop
    execute format('revoke all on sequence %s from public, anon, authenticated', q);
    execute format('grant usage, select on sequence %s to service_role', q);
  end loop;
end $$;
do $$
declare f text;
begin
  foreach f in array array[
    'seo_concorrente_salva(text,integer,text,text[],text,text,text,boolean,text)', 'seo_concorrente_stato(text,integer,text)',
    'seo_concorrente_analisi_importa(text,jsonb)', 'seo_concorrente_rilevazione_registra(text,text,text,text,jsonb)',
    'seo_concorrente_candidato_proponi(text,text,jsonb)', 'seo_concorrente_candidato_decidi(text,text,text)',
    'seo_configurazione_salva(text,integer,jsonb)',
    'seo_rank_keyword_salva(bigint,integer,text,text,text,integer,text,text,text,boolean)',
    'seo_rank_rilevazione_registra(bigint,text,text,integer,integer,numeric,text,timestamptz,jsonb)',
    'seo_autorevolezza_salva(jsonb)', 'seo_autorevolezza_stato(bigint,integer,text,text)',
    'seo_geo_domanda_salva(text,text,text,boolean)',
    'seo_geo_osservazione_registra(bigint,text,text,text,text,timestamptz,text,boolean,text[],text[],text)',
    'seo_gsc_ai_importa(jsonb,jsonb)',
    'seo_job_crea(uuid,text,uuid,uuid,jsonb,text,numeric,text)', 'seo_job_esito(uuid,text,jsonb,text,numeric)', 'seo_job_annulla(uuid)',
    'seo_opportunita_registra(jsonb)', 'seo_opportunita_decidi(uuid,text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- Registro iniziale dei concorrenti (indicati dal titolare il 03/12/2026). Idempotente: non tocca righe già modificate dalla console.
insert into public.seo_concorrenti (id, nome, domini, url_principale, priorita, origine, ecosistema_verificato, note, creato_da) values
  ('cato', 'CATO', array['get-cato.com'], 'https://www.get-cato.com', 'P1', 'iniziale', false, 'concorrente strategico (FASE 03 BIS)', 'migrazione'),
  ('fareappalti', 'FareAppalti', array['fareappalti.it', 'fareappalti.ai'], 'https://www.fareappalti.it', 'P1', 'iniziale', false, 'due domini indicati come stesso ecosistema: verifica in corso (FASE 09 M2)', 'migrazione'),
  ('edicta', 'Edicta', array['edicta.io'], 'https://www.edicta.io/', 'P1', 'iniziale', false, null, 'migrazione'),
  ('easygara', 'Easy Gara', array['easygara.it'], 'https://easygara.it/', 'P1', 'iniziale', false, null, 'migrazione'),
  ('appaltia', 'Progetto AppaltIA', array['progettoappaltia.it'], 'https://progettoappaltia.it', 'P1', 'iniziale', false, null, 'migrazione'),
  ('bluenext', 'Bluenext Gare AI', array['bluenext.it'], 'https://www.bluenext.it/it/software/bluenext-gare-ai/', 'P2', 'iniziale', false, 'sito con molti prodotti: analisi limitata alla sezione Gare AI', 'migrazione')
on conflict (id) do nothing;

-- ═════════════════════════════ 09 BIS · GROWTH ENGINE A DUE LIVELLI (locale, 03/12/2026) ═════════════════════════════
-- Livello 1 (regole deterministiche) e livello 2 (analisi strategica AI, solo con evidenze verificabili) scrivono nella stessa tabella,
-- distinti da «livello». Le decisioni restano umane e storicizzate:
--   - «rinviata» fino a una data: torna «da_rivalutare» alla prima rilevazione dopo quella data;
--   - «scartata» o «rinviata»: torna «da_rivalutare» se una nuova rilevazione porta un'IMPRONTA SOSTANZIALE diversa da quella vista alla
--     decisione (l'impronta la calcola il codice: tipo, priorità, insieme delle fonti; mai i singoli numeri, per non riaprire a ogni oscillazione);
--   - «pianificata» non si riapre da sola; una persona può sempre chiedere «rivaluta».
-- Le keyword SCOPERTE (fuori dal Keyword Master) si conservano con provenienza, data e stato di validazione; il database rifiuta qualunque
-- misura che non sia un dato REALE di Search Console (nessun volume attribuito a keyword non misurate).
alter table public.seo_opportunita add column if not exists livello text not null default 'deterministico';
alter table public.seo_opportunita add column if not exists impronta text;
alter table public.seo_opportunita add column if not exists impronta_decisione text;
alter table public.seo_opportunita add column if not exists rinviata_al date;
alter table public.seo_opportunita add column if not exists motivazione text;
alter table public.seo_opportunita drop constraint if exists seo_opportunita_livello_check;
alter table public.seo_opportunita add constraint seo_opportunita_livello_check check (livello in ('deterministico', 'ai'));
alter table public.seo_opportunita drop constraint if exists seo_opportunita_impronta_check;
alter table public.seo_opportunita add constraint seo_opportunita_impronta_check check ((impronta is null or char_length(impronta) <= 300) and (impronta_decisione is null or char_length(impronta_decisione) <= 300));
alter table public.seo_opportunita drop constraint if exists seo_opportunita_motivazione_check;
alter table public.seo_opportunita add constraint seo_opportunita_motivazione_check check (motivazione is null or char_length(motivazione) <= 2000);
alter table public.seo_opportunita drop constraint if exists seo_opportunita_stato_check;
alter table public.seo_opportunita add constraint seo_opportunita_stato_check check (stato in ('nuova', 'da_rivalutare', 'pianificata', 'scartata', 'rinviata'));
alter table public.seo_opportunita drop constraint if exists seo_opportunita_rinvio_check;
alter table public.seo_opportunita add constraint seo_opportunita_rinvio_check check ((stato = 'rinviata') = (rinviata_al is not null));
alter table public.seo_opportunita drop constraint if exists seo_opportunita_tipo_check;
alter table public.seo_opportunita add constraint seo_opportunita_tipo_check
  check (tipo in ('nuovo_contenuto', 'aggiornamento', 'ottimizzazione', 'collegamenti', 'autorevolezza', 'magazine', 'cannibalizzazione', 'anomalia', 'commerciale'));
alter table public.seo_opportunita drop constraint if exists seo_opportunita_origine_check;
alter table public.seo_opportunita add constraint seo_opportunita_origine_check
  check (origine in ('search_console', 'ga4', 'rank_tracker', 'concorrenti', 'geo', 'google_ai', 'keyword_master', 'autorevolezza', 'contenuti', 'magazine', 'piano', 'funzionalita', 'motore', 'strategia_ai'));
-- il livello 2 si riconosce dalla chiave: «ai:…» solo con livello «ai» e origine «strategia_ai»
alter table public.seo_opportunita drop constraint if exists seo_opportunita_livello_chiave;
alter table public.seo_opportunita add constraint seo_opportunita_livello_chiave check ((livello = 'ai') = (chiave like 'ai:%') and (livello = 'ai') = (origine = 'strategia_ai'));

-- Storico delle decisioni e delle riaperture (nessuna funzione lo modifica o lo cancella).
create table if not exists public.seo_opportunita_eventi (
  id bigint generated always as identity primary key,
  opportunita_id uuid not null references public.seo_opportunita (id) on delete cascade,
  azione text not null check (azione in ('rilevata', 'pianificata', 'scartata', 'rinviata', 'rivalutata', 'riaperta_evidenze', 'riaperta_scadenza', 'evidenze_aggiornate')),
  da text not null,
  il timestamptz not null default now(),
  stato_prima text,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  impronta text check (impronta is null or char_length(impronta) <= 300)
);
create index if not exists seo_opportunita_eventi_idx on public.seo_opportunita_eventi (opportunita_id, il desc);

-- Registrazione (persona o servizio). Ritorna il numero di righe inserite, aggiornate o riaperte.
create or replace function public.seo_opportunita_registra(p_righe jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; o public.seo_opportunita; chi text; nuova_id uuid; imp text;
begin
  perform public.seo_richiedi_admin();
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) > 500 then raise exception 'seo: al massimo 500 opportunità' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  for r in select * from jsonb_array_elements(p_righe) loop
    imp := nullif(r ->> 'impronta', '');
    select * into o from public.seo_opportunita where chiave = r ->> 'chiave' for update;
    if not found then
      insert into public.seo_opportunita (chiave, origine, tipo, titolo, url_proposto, keyword, evidenze, priorita, livello, impronta, motivazione)
      values (r ->> 'chiave', r ->> 'origine', r ->> 'tipo', r ->> 'titolo', nullif(r ->> 'urlProposto', ''), nullif(r ->> 'keyword', ''), r -> 'evidenze',
              r ->> 'priorita', coalesce(nullif(r ->> 'livello', ''), 'deterministico'), imp, nullif(r ->> 'motivazione', ''))
      returning id into nuova_id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, impronta) values (nuova_id, 'rilevata', chi, imp);
      n := n + 1;
    elsif o.stato in ('nuova', 'da_rivalutare') then
      update public.seo_opportunita set evidenze = r -> 'evidenze', titolo = r ->> 'titolo', priorita = r ->> 'priorita', impronta = imp,
        motivazione = coalesce(nullif(r ->> 'motivazione', ''), motivazione), aggiornata_il = now() where id = o.id;
      n := n + 1;
    elsif o.stato = 'rinviata' and o.rinviata_al <= current_date then
      update public.seo_opportunita set stato = 'da_rivalutare', rinviata_al = null, evidenze = r -> 'evidenze', titolo = r ->> 'titolo', priorita = r ->> 'priorita',
        impronta = imp, aggiornata_il = now() where id = o.id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, impronta) values (o.id, 'riaperta_scadenza', chi, o.stato, imp);
      n := n + 1;
    elsif o.stato in ('scartata', 'rinviata') and imp is not null and imp is distinct from o.impronta_decisione then
      -- evidenze SOSTANZIALMENTE nuove: la decisione resta nello storico, l'opportunità torna da rivalutare
      update public.seo_opportunita set stato = 'da_rivalutare', rinviata_al = null, evidenze = r -> 'evidenze', titolo = r ->> 'titolo', priorita = r ->> 'priorita',
        impronta = imp, aggiornata_il = now() where id = o.id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, impronta) values (o.id, 'riaperta_evidenze', chi, o.stato, imp);
      n := n + 1;
    elsif o.stato = 'pianificata' and imp is not null and imp is distinct from o.impronta then
      -- 09 TER: una pianificata NON si riapre, ma le evidenze sostanzialmente nuove si conservano e restano nello storico
      update public.seo_opportunita set evidenze = r -> 'evidenze', impronta = imp, aggiornata_il = now() where id = o.id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, impronta) values (o.id, 'evidenze_aggiornate', chi, o.stato, imp);
      n := n + 1;
    end if;
    -- «pianificata» con la stessa impronta, o decisa con la stessa impronta: nessuna modifica (niente doppioni, niente riaperture)
  end loop;
  return n;
end $$;

-- Decisione di una persona su un'opportunità «nuova» o «da_rivalutare». Stessa firma della M5 (il ripristino non cambia).
create or replace function public.seo_opportunita_decidi(p_id uuid, p_stato text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.seo_opportunita; chi text; prima text;
begin
  perform public.seo_richiedi_umano();
  if p_stato not in ('pianificata', 'scartata') then raise exception 'seo: decisione non ammessa' using errcode = 'P0001'; end if;
  if p_stato = 'scartata' and char_length(btrim(coalesce(p_motivo, ''))) < 3 then raise exception 'seo: indicare il motivo dello scarto' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  select stato into prima from public.seo_opportunita where id = p_id for update;
  update public.seo_opportunita set stato = p_stato, decisa_da = chi, decisa_il = now(), motivo = nullif(btrim(coalesce(p_motivo, '')), ''), impronta_decisione = impronta
   where id = p_id and stato in ('nuova', 'da_rivalutare') returning * into o;
  if not found then raise exception 'seo: opportunità inesistente o già decisa' using errcode = 'P0002'; end if;
  insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, motivo, impronta) values (o.id, p_stato, chi, prima, o.motivo, o.impronta);
  -- «pianificata» con un URL nuovo: la voce entra nel piano editoriale nella STESSA transazione (origine «growth»). Un URL già nel piano
  -- non viene toccato. Gli interventi su pagine esistenti si avviano dal motore («Migliora la pagina»), senza nuova voce.
  if p_stato = 'pianificata' and o.url_proposto is not null and o.tipo in ('nuovo_contenuto', 'magazine', 'commerciale') then
    insert into public.seo_piano_voci (url, tipo, cluster, intento, keyword_principale, priorita, motivazione, origine, creato_da)
    values (o.url_proposto,
            case split_part(o.url_proposto, '/', 2) when 'guide' then 'guida' when 'glossario' then 'glossario' when 'magazine' then 'magazine'
              when 'settori' then 'settore' when 'articoli' then 'articolo' else 'pagina' end,
            'vari', null, o.keyword, o.priorita, left('Growth Engine: ' || o.titolo, 2000), 'growth', chi)
    on conflict (url) do nothing;
  end if;
end $$;

-- Rinvio a una data (persona): l'opportunità torna da rivalutare alla prima rilevazione dopo la data.
create or replace function public.seo_opportunita_rinvia(p_id uuid, p_al date, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.seo_opportunita; chi text; prima text;
begin
  perform public.seo_richiedi_umano();
  if p_al is null or p_al <= current_date or p_al > current_date + 366 then raise exception 'seo: data di rinvio tra domani e un anno' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  select stato into prima from public.seo_opportunita where id = p_id for update;
  update public.seo_opportunita set stato = 'rinviata', rinviata_al = p_al, decisa_da = chi, decisa_il = now(), motivo = nullif(btrim(coalesce(p_motivo, '')), ''), impronta_decisione = impronta
   where id = p_id and stato in ('nuova', 'da_rivalutare') returning * into o;
  if not found then raise exception 'seo: opportunità inesistente o già decisa' using errcode = 'P0002'; end if;
  insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, motivo, impronta)
  values (o.id, 'rinviata', chi, prima, left('fino al ' || p_al::text || coalesce(': ' || o.motivo, ''), 300), o.impronta);
end $$;

-- Rivalutazione chiesta da una persona (anche su una «pianificata»): torna «da_rivalutare», la decisione precedente resta nello storico.
create or replace function public.seo_opportunita_rivaluta(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.seo_opportunita; chi text; prima text;
begin
  perform public.seo_richiedi_umano();
  if char_length(btrim(coalesce(p_motivo, ''))) < 3 then raise exception 'seo: indicare il motivo della rivalutazione' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  select stato into prima from public.seo_opportunita where id = p_id for update;
  update public.seo_opportunita set stato = 'da_rivalutare', rinviata_al = null, aggiornata_il = now()
   where id = p_id and stato in ('pianificata', 'scartata', 'rinviata') returning * into o;
  if not found then raise exception 'seo: opportunità inesistente o non ancora decisa' using errcode = 'P0002'; end if;
  insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, motivo, impronta) values (o.id, 'rivalutata', chi, prima, left(btrim(p_motivo), 300), o.impronta);
end $$;

-- Keyword SCOPERTE fuori dal Keyword Master. «misura» ammessa SOLO come dato reale di Search Console (impressioni del periodo, mai un
-- volume di ricerca); per le altre provenienze resta nulla. L'ingresso nel Master passa dal flusso esistente: approvazione → misura con
-- Keyword Planner → caricamento dell'esportazione → nuova versione del Master; poi «integrata».
create table if not exists public.seo_keyword_scoperte (
  id bigint generated always as identity primary key,
  keyword text not null check (char_length(btrim(keyword)) between 3 and 120),
  normalizzata text not null unique check (normalizzata ~ '^[a-z0-9 ]{3,120}$'),
  provenienza text not null check (provenienza in ('search_console', 'geo', 'concorrenti', 'ai_strategica', 'manuale')),
  dettaglio text check (dettaglio is null or char_length(dettaglio) <= 300),
  misura jsonb check (misura is null or (jsonb_typeof(misura) = 'object' and misura ->> 'tipo' = 'impressioni_gsc' and (misura ->> 'valore') ~ '^[0-9]{1,9}$'
    and (misura ->> 'periodo') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9]{4}-[0-9]{2}-[0-9]{2}$')),
  evidenze jsonb not null check (jsonb_typeof(evidenze) = 'array' and jsonb_array_length(evidenze) >= 1 and pg_column_size(evidenze) <= 16384),
  stato text not null default 'da_validare' check (stato in ('da_validare', 'approvata', 'rifiutata', 'integrata')),
  scoperta_il timestamptz not null default now(),
  aggiornata_il timestamptz,
  decisa_da text,
  decisa_il timestamptz,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  constraint seo_keyword_scoperte_misura_reale check (misura is null or provenienza = 'search_console')
);
create index if not exists seo_keyword_scoperte_stato_idx on public.seo_keyword_scoperte (stato, scoperta_il desc);

create or replace function public.seo_keyword_scoperte_registra(p_righe jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; c integer;
begin
  perform public.seo_richiedi_admin();
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) > 500 then raise exception 'seo: al massimo 500 keyword' using errcode = 'P0001'; end if;
  for r in select * from jsonb_array_elements(p_righe) loop
    insert into public.seo_keyword_scoperte (keyword, normalizzata, provenienza, dettaglio, misura, evidenze)
    values (btrim(r ->> 'keyword'), r ->> 'normalizzata', r ->> 'provenienza', nullif(r ->> 'dettaglio', ''), case when jsonb_typeof(r -> 'misura') = 'object' then r -> 'misura' end, r -> 'evidenze')
    on conflict (normalizzata) do update set misura = coalesce(excluded.misura, seo_keyword_scoperte.misura), evidenze = excluded.evidenze, aggiornata_il = now()
      where seo_keyword_scoperte.stato = 'da_validare' and seo_keyword_scoperte.provenienza = excluded.provenienza;
    get diagnostics c = row_count;
    n := n + c;
  end loop;
  return n;
end $$;

create or replace function public.seo_keyword_scoperta_decidi(p_id bigint, p_stato text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  if p_stato not in ('approvata', 'rifiutata') then raise exception 'seo: decisione non ammessa' using errcode = 'P0001'; end if;
  if p_stato = 'rifiutata' and char_length(btrim(coalesce(p_motivo, ''))) < 3 then raise exception 'seo: indicare il motivo del rifiuto' using errcode = 'P0001'; end if;
  update public.seo_keyword_scoperte set stato = p_stato, decisa_da = public.seo_attore(null), decisa_il = now(), motivo = nullif(btrim(coalesce(p_motivo, '')), '')
   where id = p_id and stato = 'da_validare';
  if not found then raise exception 'seo: keyword inesistente o già decisa' using errcode = 'P0002'; end if;
end $$;

-- «integrata»: solo keyword APPROVATE che la versione attiva del Master ora contiene (il confronto lo fa il codice sul Master).
create or replace function public.seo_keyword_scoperte_integrate(p_normalizzate text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform public.seo_richiedi_admin();
  if coalesce(array_length(p_normalizzate, 1), 0) > 2000 then raise exception 'seo: troppe keyword' using errcode = 'P0001'; end if;
  update public.seo_keyword_scoperte set stato = 'integrata', aggiornata_il = now() where stato = 'approvata' and normalizzata = any (p_normalizzate);
  get diagnostics n = row_count;
  return n;
end $$;

-- Registro di ogni rilevazione: fonti usate, fonti indisponibili (con il motivo: non configurata / nessun dato / errore) e conteggi.
create table if not exists public.seo_crescita_rilevazioni (
  id bigint generated always as identity primary key,
  eseguita_il timestamptz not null default now(),
  eseguita_da text not null,
  livello text not null check (livello in ('deterministico', 'ai')),
  fonti jsonb not null check (jsonb_typeof(fonti) = 'array' and pg_column_size(fonti) <= 32768),
  conteggi jsonb not null check (jsonb_typeof(conteggi) = 'object' and pg_column_size(conteggi) <= 4096)
);
create or replace function public.seo_crescita_rilevazione_registra(p_livello text, p_fonti jsonb, p_conteggi jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare i bigint;
begin
  perform public.seo_richiedi_admin();
  insert into public.seo_crescita_rilevazioni (eseguita_da, livello, fonti, conteggi) values (public.seo_attore(null), p_livello, p_fonti, p_conteggi) returning id into i;
  return i;
end $$;

do $$
declare t text;
begin
  foreach t in array array['seo_opportunita_eventi', 'seo_keyword_scoperte', 'seo_crescita_rilevazioni'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || '_admin', t);
    execute format('drop policy if exists %I on public.%I', t || '_service', t);
    execute format('create policy %I on public.%I for all to service_role using (true) with check (true)', t || '_service', t);
    execute format('revoke all on sequence %s from public, anon, authenticated', pg_get_serial_sequence('public.' || t, 'id'));
    execute format('grant usage, select on sequence %s to service_role', pg_get_serial_sequence('public.' || t, 'id'));
  end loop;
end $$;
do $$
declare f text;
begin
  foreach f in array array['seo_opportunita_registra(jsonb)', 'seo_opportunita_decidi(uuid,text,text)', 'seo_opportunita_rinvia(uuid,date,text)',
    'seo_opportunita_rivaluta(uuid,text)', 'seo_keyword_scoperte_registra(jsonb)', 'seo_keyword_scoperta_decidi(bigint,text,text)',
    'seo_keyword_scoperte_integrate(text[])', 'seo_crescita_rilevazione_registra(text,jsonb,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- ═════════════════════════════ 09 TER · AUTONOMIA STRATEGICA, RICERCA E VISUAL DESIGN (locale, 03/12/2026) ═════════════════════════════
-- Nuove responsabilità con lo stesso schema di sicurezza della FASE 09 (RLS FORCE, sola lettura per gli amministratori, scritture solo
-- da funzioni security definer, sequenze revocate, nessuna funzione per anon tranne le due letture pubbliche in fondo):
--   - esplorazione AUTONOMA e incrementale dei concorrenti, con punto di ripresa (seo_concorrenti_esplorazioni, seo_concorrenti_pagine);
--   - ricerca specialistica su fonti ufficiali con verifica deterministica dei fatti (seo_ricerche, seo_ricerca_fatti);
--   - Visual Design con asset PRIVATI nel database, varianti ottimizzate e versioni (seo_visual_asset, seo_visual_file);
--   - budget per CATEGORIA (strategia, contenuti, ricerca, immagini, geo, margine) controllato sotto lo stesso lucchetto dei tetti;
--   - interruttori amministrativi persistenti con effetto IMMEDIATO (nessun deploy): elaborazioni, pubblicazioni, programmazione, CMS pubblico.
-- Nessuna funzione della 0147 viene ridefinita: il blocco delle pubblicazioni è un trigger sullo storico seo_pubblicazioni.

alter table public.seo_configurazione drop constraint if exists seo_configurazione_chiave_check;
alter table public.seo_configurazione add constraint seo_configurazione_chiave_check
  check (chiave in ('rank_tracker', 'autorevolezza', 'motore', 'geo_api', 'ricerca', 'visual', 'interruttori', 'budget', 'esplorazione'));

-- ───── Interruttori ─────
-- Valore: {"bloccaElaborazioni": bool, "bloccaPubblicazioni": bool, "sospendiProgrammazione": bool, "disabilitaCmsPubblico": bool}.
-- Assente = tutto permesso (comportamento di oggi). Si cambiano con seo_configurazione_salva (solo una persona), effetto immediato.
create or replace function public.seo_interruttore(p_nome text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (valore ->> p_nome)::boolean from public.seo_configurazione where chiave = 'interruttori'), false);
$$;

-- Lettura PUBBLICA minima (anon): solo se il CMS pubblico è disabilitato dall'interruttore. Nessun altro dato della configurazione.
create or replace function public.seo_cms_disabilitato() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.seo_interruttore('disabilitaCmsPubblico');
$$;

-- Nessuna NUOVA pubblicazione con l'interruttore acceso. Ripubblicazione di una versione già online (rollback) e archiviazione restano
-- sempre possibili: sono le leve di sicurezza.
create or replace function public.seo_pubblicazioni_interruttore() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.operazione = 'pubblicazione' and public.seo_interruttore('bloccaPubblicazioni') then
    raise exception 'seo: pubblicazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists seo_pubblicazioni_interruttore on public.seo_pubblicazioni;
create trigger seo_pubblicazioni_interruttore before insert on public.seo_pubblicazioni
  for each row execute function public.seo_pubblicazioni_interruttore();

-- ───── Budget per categoria ─────
alter table public.seo_job_agenti add column if not exists categoria text;
alter table public.seo_job_agenti drop constraint if exists seo_job_agenti_categoria_check;
alter table public.seo_job_agenti add constraint seo_job_agenti_categoria_check
  check (categoria is null or categoria in ('strategia', 'contenuti', 'ricerca', 'immagini', 'geo'));

create or replace function public.seo_categoria_agente(p_agente text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_agente in ('strategia', 'concorrenti', 'scoperta-concorrenti') then 'strategia'
    when p_agente in ('ricerca', 'ricerca-notizie') then 'ricerca'
    when p_agente in ('visual', 'immagini') then 'immagini'
    when p_agente in ('geo-api') then 'geo'
    else 'contenuti' end;
$$;

-- Creazione di un job: interruttore «bloccaElaborazioni» (vale anche per il simulato), poi — per i fornitori a pagamento — motore attivo,
-- tetto per job, tetto mensile e tetto della CATEGORIA del mese (con l'eventuale margine comune), tutto sotto lo stesso lucchetto: due job
-- concorrenti non possono superare insieme un tetto (prenotazione atomica: il costo stimato conta finché non arriva quello effettivo).
create or replace function public.seo_job_crea(p_pipeline uuid, p_agente text, p_opportunita uuid, p_contenuto uuid, p_ingresso jsonb,
  p_fornitore text, p_costo_stimato numeric, p_versione text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cfg jsonb; bud jsonb; per_job numeric; mensile numeric; speso numeric; v uuid; cat text; tetto_cat numeric; speso_cat numeric;
  margine numeric; sforato numeric; totale numeric;
begin
  perform public.seo_richiedi_admin();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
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
        -- oltre la categoria: si usa il margine comune, se resta (somma degli sforamenti di tutte le categorie ≤ margine)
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

-- ───── Esplorazione autonoma dei concorrenti ─────
create table if not exists public.seo_concorrenti_esplorazioni (
  id uuid primary key default gen_random_uuid(),
  concorrente_id text not null references public.seo_concorrenti (id) on delete cascade,
  stato text not null check (stato in ('in_corso', 'completata', 'annullata')),
  fase text not null check (fase in ('robots', 'sitemap', 'pagine', 'completata')),
  checkpoint jsonb not null check (jsonb_typeof(checkpoint) = 'object' and pg_column_size(checkpoint) <= 3000000),
  limiti jsonb not null check (jsonb_typeof(limiti) = 'object' and pg_column_size(limiti) <= 2048),
  riepilogo jsonb check (riepilogo is null or (jsonb_typeof(riepilogo) = 'object' and pg_column_size(riepilogo) <= 262144)),
  eventi jsonb not null default '[]'::jsonb check (jsonb_typeof(eventi) = 'array' and pg_column_size(eventi) <= 262144),
  richieste integer not null default 0 check (richieste between 0 and 100000),
  versione text not null check (char_length(versione) between 1 and 40),
  avviata_da text not null,
  avviata_il timestamptz not null default now(),
  aggiornata_il timestamptz,
  completata_il timestamptz
);
create unique index if not exists seo_concorrenti_esplorazioni_una_idx on public.seo_concorrenti_esplorazioni (concorrente_id) where stato = 'in_corso';
create index if not exists seo_concorrenti_esplorazioni_idx on public.seo_concorrenti_esplorazioni (concorrente_id, avviata_il desc);

-- Cache delle pagine: ogni URL elencato (sitemap) con lastmod, prima e ultima osservazione, rimozione; i dati estratti solo per le pagine lette.
create table if not exists public.seo_concorrenti_pagine (
  concorrente_id text not null references public.seo_concorrenti (id) on delete cascade,
  url text not null check (url ~ '^https://' and char_length(url) <= 600),
  famiglia text not null check (char_length(famiglia) <= 200),
  lastmod date,
  dati jsonb check (dati is null or (jsonb_typeof(dati) = 'object' and pg_column_size(dati) <= 16384)),
  iniezione text[] not null default '{}',
  impronta text check (impronta is null or impronta ~ '^[0-9a-f]{64}$'),
  prima_vista_il timestamptz not null default now(),
  ultima_vista_il timestamptz not null default now(),
  letta_il timestamptz,
  rimossa_il timestamptz,
  attiva boolean not null default true,
  primary key (concorrente_id, url)
);
create index if not exists seo_concorrenti_pagine_attive_idx on public.seo_concorrenti_pagine (concorrente_id, famiglia) where attiva;

create or replace function public.seo_esplorazione_avvia(p_concorrente text, p_limiti jsonb, p_checkpoint jsonb, p_versione text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform public.seo_richiedi_umano();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.seo_concorrenti where id = p_concorrente and stato = 'attivo') then
    raise exception 'seo: concorrente inesistente o sospeso' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.seo_concorrenti_esplorazioni where concorrente_id = p_concorrente and stato = 'in_corso') then
    raise exception 'seo: esiste già un''esplorazione in corso: continuala o annullala' using errcode = 'P0001';
  end if;
  insert into public.seo_concorrenti_esplorazioni (concorrente_id, stato, fase, checkpoint, limiti, versione, avviata_da)
  values (p_concorrente, 'in_corso', 'robots', p_checkpoint, p_limiti, p_versione, public.seo_attore(null)) returning id into v;
  return v;
end $$;

-- Un turno: nuovo punto di ripresa + pagine lette (upsert nella cache). Rifiuta un checkpoint «indietro» (revisione per turni).
create or replace function public.seo_esplorazione_turno(p_id uuid, p_turno integer, p_fase text, p_checkpoint jsonb, p_richieste integer,
  p_pagine jsonb, p_eventi jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.seo_concorrenti_esplorazioni; r jsonb;
begin
  perform public.seo_richiedi_umano();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  select * into e from public.seo_concorrenti_esplorazioni where id = p_id for update;
  if not found then raise exception 'seo: esplorazione inesistente' using errcode = 'P0002'; end if;
  if e.stato <> 'in_corso' then raise exception 'seo: esplorazione già chiusa' using errcode = 'P0001'; end if;
  if coalesce((e.checkpoint ->> 'turni')::integer, 0) + 1 <> p_turno then raise exception 'seo: conflitto (turno già registrato: ricarica)' using errcode = 'PT409'; end if;
  if jsonb_typeof(p_pagine) <> 'array' or jsonb_array_length(p_pagine) > 60 then raise exception 'seo: troppe pagine in un turno' using errcode = 'P0001'; end if;
  for r in select * from jsonb_array_elements(p_pagine) loop
    insert into public.seo_concorrenti_pagine (concorrente_id, url, famiglia, lastmod, dati, iniezione, impronta, letta_il)
    values (e.concorrente_id, r ->> 'url', r ->> 'famiglia', nullif(r ->> 'lastmod', '')::date, r - 'url' - 'famiglia' - 'lastmod' - 'iniezione' - 'impronta' - 'lettaIl',
            coalesce((select array_agg(x) from jsonb_array_elements_text(r -> 'iniezione') x), '{}'), r ->> 'impronta', now())
    on conflict (concorrente_id, url) do update set dati = excluded.dati, iniezione = excluded.iniezione, impronta = excluded.impronta,
      lastmod = coalesce(excluded.lastmod, seo_concorrenti_pagine.lastmod), letta_il = now(), ultima_vista_il = now(), attiva = true, rimossa_il = null;
  end loop;
  update public.seo_concorrenti_esplorazioni set fase = p_fase, checkpoint = p_checkpoint, richieste = p_richieste, aggiornata_il = now(),
    eventi = case when jsonb_array_length(eventi) > 400 then eventi else eventi || coalesce(p_eventi, '[]'::jsonb) end
   where id = p_id;
end $$;

-- Chiusura: tutti gli URL elencati entrano/restano nella cache; quelli spariti si marcano rimossi SOLO se la lettura è completa.
create or replace function public.seo_esplorazione_completa(p_id uuid, p_urls jsonb, p_rimozioni_affidabili boolean, p_riepilogo jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare e public.seo_concorrenti_esplorazioni; n integer := 0;
begin
  perform public.seo_richiedi_umano();
  select * into e from public.seo_concorrenti_esplorazioni where id = p_id for update;
  if not found then raise exception 'seo: esplorazione inesistente' using errcode = 'P0002'; end if;
  if e.stato <> 'in_corso' then raise exception 'seo: esplorazione già chiusa' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_urls) <> 'array' or jsonb_array_length(p_urls) > 50000 then raise exception 'seo: elenco degli URL non valido' using errcode = 'P0001'; end if;
  insert into public.seo_concorrenti_pagine (concorrente_id, url, famiglia, lastmod)
  select e.concorrente_id, x ->> 'url', left(coalesce(x ->> 'famiglia', '?'), 200), nullif(x ->> 'lastmod', '')::date
    from jsonb_array_elements(p_urls) x
   where (x ->> 'url') ~ '^https://' and char_length(x ->> 'url') <= 600
  on conflict (concorrente_id, url) do update set lastmod = coalesce(excluded.lastmod, seo_concorrenti_pagine.lastmod), ultima_vista_il = now(),
    attiva = true, rimossa_il = null;
  if p_rimozioni_affidabili then
    update public.seo_concorrenti_pagine set attiva = false, rimossa_il = now()
     where concorrente_id = e.concorrente_id and attiva and ultima_vista_il < e.avviata_il;
    get diagnostics n = row_count;
  end if;
  update public.seo_concorrenti_esplorazioni set stato = 'completata', fase = 'completata', riepilogo = p_riepilogo, completata_il = now(), aggiornata_il = now()
   where id = p_id;
  return n;
end $$;

create or replace function public.seo_esplorazione_annulla(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  update public.seo_concorrenti_esplorazioni set stato = 'annullata', aggiornata_il = now() where id = p_id and stato = 'in_corso';
  if not found then raise exception 'seo: esplorazione inesistente o già chiusa' using errcode = 'P0002'; end if;
end $$;

-- ───── Ricerca specialistica ─────
create table if not exists public.seo_ricerche (
  id uuid primary key default gen_random_uuid(),
  modalita text not null check (modalita in ('contenuto', 'notizie')),
  domanda text not null check (char_length(btrim(domanda)) between 5 and 500),
  fornitore text not null check (fornitore ~ '^[a-z0-9_-]{2,40}$'),
  job_id uuid references public.seo_job_agenti (id) on delete set null,
  fonti_consultate jsonb not null default '[]'::jsonb check (jsonb_typeof(fonti_consultate) = 'array' and pg_column_size(fonti_consultate) <= 65536),
  proposte jsonb not null default '[]'::jsonb check (jsonb_typeof(proposte) = 'array' and pg_column_size(proposte) <= 65536),
  ricerche_web integer not null default 0 check (ricerche_web between 0 and 1000),
  letture_web integer not null default 0 check (letture_web between 0 and 1000),
  costo_usd numeric(10, 4) not null default 0 check (costo_usd >= 0),
  simulata boolean not null,
  creata_da text not null,
  creata_il timestamptz not null default now()
);
create table if not exists public.seo_ricerca_fatti (
  id bigint generated always as identity primary key,
  ricerca_id uuid not null references public.seo_ricerche (id) on delete cascade,
  testo text not null check (char_length(btrim(testo)) between 5 and 600),
  citazione text not null check (char_length(btrim(citazione)) between 5 and 1200),
  url text not null check (url ~ '^https://' and char_length(url) <= 600),
  titolo_fonte text check (titolo_fonte is null or char_length(titolo_fonte) <= 300),
  data_fonte date,
  riferimenti text[] not null default '{}',
  verifica text not null default 'da_verificare' check (verifica in ('da_verificare', 'verificato', 'non_corrispondente', 'non_raggiungibile', 'fonte_non_ammessa')),
  dettaglio_verifica text check (dettaglio_verifica is null or char_length(dettaglio_verifica) <= 600),
  verificato_il timestamptz,
  revisione text not null default 'da_rivedere' check (revisione in ('da_rivedere', 'approvato', 'respinto')),
  rivisto_da text,
  rivisto_il timestamptz,
  constraint seo_ricerca_fatti_approvazione check (revisione <> 'approvato' or verifica = 'verificato')
);
create index if not exists seo_ricerca_fatti_idx on public.seo_ricerca_fatti (ricerca_id);

create or replace function public.seo_ricerca_registra(p_modalita text, p_domanda text, p_fornitore text, p_job uuid, p_fonti jsonb, p_proposte jsonb,
  p_ricerche integer, p_letture integer, p_costo numeric, p_simulata boolean, p_fatti jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; r jsonb;
begin
  perform public.seo_richiedi_admin();
  if p_simulata and coalesce(p_costo, 0) <> 0 then raise exception 'seo: una ricerca simulata ha costo zero' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_fatti) <> 'array' or jsonb_array_length(p_fatti) > 80 then raise exception 'seo: al massimo 80 fatti per ricerca' using errcode = 'P0001'; end if;
  insert into public.seo_ricerche (modalita, domanda, fornitore, job_id, fonti_consultate, proposte, ricerche_web, letture_web, costo_usd, simulata, creata_da)
  values (p_modalita, btrim(p_domanda), p_fornitore, p_job, coalesce(p_fonti, '[]'::jsonb), coalesce(p_proposte, '[]'::jsonb), coalesce(p_ricerche, 0),
          coalesce(p_letture, 0), coalesce(p_costo, 0), p_simulata, public.seo_attore(null)) returning id into v;
  for r in select * from jsonb_array_elements(p_fatti) loop
    insert into public.seo_ricerca_fatti (ricerca_id, testo, citazione, url, titolo_fonte, data_fonte, riferimenti)
    values (v, btrim(r ->> 'testo'), btrim(r ->> 'citazione'), r ->> 'url', nullif(r ->> 'titoloFonte', ''), nullif(r ->> 'dataFonte', '')::date,
            coalesce((select array_agg(x) from jsonb_array_elements_text(r -> 'riferimenti') x), '{}'));
  end loop;
  return v;
end $$;

-- Esito della verifica DETERMINISTICA (il codice rilegge la fonte e cerca la citazione e i riferimenti): mai una decisione di un modello.
create or replace function public.seo_ricerca_verifica(p_fatto bigint, p_esito text, p_dettaglio text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  if p_esito not in ('verificato', 'non_corrispondente', 'non_raggiungibile', 'fonte_non_ammessa') then raise exception 'seo: esito non ammesso' using errcode = 'P0001'; end if;
  update public.seo_ricerca_fatti set verifica = p_esito, dettaglio_verifica = left(p_dettaglio, 600), verificato_il = now(),
    revisione = case when p_esito = 'verificato' then revisione else 'da_rivedere' end
   where id = p_fatto;
  if not found then raise exception 'seo: fatto inesistente' using errcode = 'P0002'; end if;
end $$;

-- Revisione UMANA obbligatoria: solo un fatto verificato può essere approvato (vincolo della tabella); approvato = usabile dagli agenti.
create or replace function public.seo_ricerca_fatto_rivedi(p_fatto bigint, p_esito text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  if p_esito not in ('approvato', 'respinto') then raise exception 'seo: esito non ammesso' using errcode = 'P0001'; end if;
  update public.seo_ricerca_fatti set revisione = p_esito, rivisto_da = public.seo_attore(null), rivisto_il = now() where id = p_fatto;
  if not found then raise exception 'seo: fatto inesistente' using errcode = 'P0002'; end if;
end $$;

-- ───── Visual Design: asset PRIVATI nel database (nessun bucket) ─────
create table if not exists public.seo_visual_asset (
  id uuid primary key default gen_random_uuid(),
  gruppo uuid not null,
  versione integer not null check (versione between 1 and 500),
  contenuto_id uuid references public.seo_contenuti (id) on delete set null,
  tipo text not null check (tipo in ('immagine', 'hero', 'illustrazione', 'infografica', 'diagramma', 'schema', 'tabella', 'confronto', 'checklist')),
  generatore text not null check (generatore in ('deterministico', 'openai', 'simulato')),
  stato text not null default 'bozza' check (stato in ('bozza', 'approvato', 'ritirato')),
  testo_alternativo text not null check (char_length(btrim(testo_alternativo)) between 5 and 300),
  didascalia text check (didascalia is null or char_length(didascalia) <= 300),
  provenienza text not null check (char_length(provenienza) between 3 and 300),
  diritti text not null check (diritti in ('proprieta', 'licenza', 'pubblico_dominio')),
  posizione text check (posizione is null or char_length(posizione) <= 80),
  rapporto text not null check (rapporto in ('16:9', '4:3', '1:1', '3:2', '21:9')),
  descrizione text check (descrizione is null or char_length(descrizione) <= 4000),
  specifica jsonb check (specifica is null or (jsonb_typeof(specifica) = 'object' and pg_column_size(specifica) <= 32768)),
  larghezza integer check (larghezza is null or larghezza between 16 and 4096),
  altezza integer check (altezza is null or altezza between 16 and 4096),
  logo boolean not null default false,
  costo_usd numeric(10, 4) not null default 0 check (costo_usd >= 0),
  job_id uuid references public.seo_job_agenti (id) on delete set null,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  approvato_da text,
  approvato_il timestamptz,
  unique (gruppo, versione),
  constraint seo_visual_asset_simulato check (generatore <> 'simulato' or costo_usd = 0)
);
create index if not exists seo_visual_asset_contenuto_idx on public.seo_visual_asset (contenuto_id, gruppo, versione desc);
create table if not exists public.seo_visual_file (
  asset_id uuid not null references public.seo_visual_asset (id) on delete cascade,
  larghezza integer not null check (larghezza between 16 and 4096),
  mime text not null check (mime in ('image/webp', 'image/png', 'image/svg+xml')),
  dati bytea not null check (octet_length(dati) between 1 and 2500000),
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  primary key (asset_id, larghezza, mime)
);

-- Nuova versione di un elemento (rigenerazione = nuova versione dello stesso gruppo; le precedenti restano). File in base64.
create or replace function public.seo_visual_crea(p_gruppo uuid, p_meta jsonb, p_file jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; ver integer; r jsonb; b bytea;
begin
  perform public.seo_richiedi_admin();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_file) <> 'array' or jsonb_array_length(p_file) not between 1 and 6 then raise exception 'seo: da 1 a 6 varianti' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('seo_visual:' || p_gruppo::text));
  select coalesce(max(versione), 0) + 1 into ver from public.seo_visual_asset where gruppo = p_gruppo;
  insert into public.seo_visual_asset (gruppo, versione, contenuto_id, tipo, generatore, testo_alternativo, didascalia, provenienza, diritti, posizione,
    rapporto, descrizione, specifica, larghezza, altezza, logo, costo_usd, job_id, creato_da)
  values (p_gruppo, ver, nullif(p_meta ->> 'contenutoId', '')::uuid, p_meta ->> 'tipo', p_meta ->> 'generatore', btrim(p_meta ->> 'testoAlternativo'),
          nullif(btrim(coalesce(p_meta ->> 'didascalia', '')), ''), p_meta ->> 'provenienza', p_meta ->> 'diritti', nullif(p_meta ->> 'posizione', ''),
          p_meta ->> 'rapporto', nullif(p_meta ->> 'descrizione', ''), case when jsonb_typeof(p_meta -> 'specifica') = 'object' then p_meta -> 'specifica' end,
          nullif(p_meta ->> 'larghezza', '')::integer, nullif(p_meta ->> 'altezza', '')::integer, coalesce((p_meta ->> 'logo')::boolean, false),
          coalesce((p_meta ->> 'costoUsd')::numeric, 0), nullif(p_meta ->> 'jobId', '')::uuid, public.seo_attore(null))
  returning id into v;
  for r in select * from jsonb_array_elements(p_file) loop
    b := decode(r ->> 'base64', 'base64');
    if encode(sha256(b), 'hex') <> r ->> 'impronta' then raise exception 'seo: impronta del file non corrispondente' using errcode = 'P0001'; end if;
    insert into public.seo_visual_file (asset_id, larghezza, mime, dati, impronta) values (v, (r ->> 'larghezza')::integer, r ->> 'mime', b, r ->> 'impronta');
  end loop;
  return v;
end $$;

-- Approvazione o ritiro: solo una persona. Un asset in bozza o ritirato non è MAI servito al pubblico.
create or replace function public.seo_visual_stato(p_id uuid, p_stato text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_umano();
  if p_stato not in ('approvato', 'ritirato', 'bozza') then raise exception 'seo: stato non ammesso' using errcode = 'P0001'; end if;
  update public.seo_visual_asset set stato = p_stato, approvato_da = case when p_stato = 'approvato' then public.seo_attore(null) end,
    approvato_il = case when p_stato = 'approvato' then now() end where id = p_id;
  if not found then raise exception 'seo: elemento inesistente' using errcode = 'P0002'; end if;
end $$;

-- Lettura PUBBLICA (anon) di UNA variante: solo asset APPROVATO, referenziato nella versione PUBBLICATA di un contenuto online (non
-- archiviato, non di collaudo in produzione) e con il CMS pubblico non disabilitato. Tutto il resto → nessuna riga (404).
create or replace function public.seo_visual_pubblico(p_id uuid, p_larghezza integer) returns table (mime text, dati bytea, impronta text)
language sql stable security definer set search_path = '' as $$
  select f.mime, f.dati, f.impronta
  from public.seo_visual_asset a
  join public.seo_visual_file f on f.asset_id = a.id and f.larghezza = p_larghezza
  where a.id = p_id and a.stato = 'approvato' and not public.seo_interruttore('disabilitaCmsPubblico')
    and exists (select 1 from public.seo_contenuti c
                join public.seo_contenuti_versioni v on v.contenuto_id = c.id and v.numero = c.versione_pubblicata
                where c.versione_pubblicata is not null and c.archiviato_il is null
                  and not (c.collaudo and public.seo_ambiente() = 'produzione')
                  and v.dati -> 'immagini' @> jsonb_build_array(jsonb_build_object('id', p_id::text)))
  limit 1;
$$;

-- ───── Permessi 09 TER ─────
do $$
declare t text;
begin
  foreach t in array array['seo_concorrenti_esplorazioni', 'seo_concorrenti_pagine', 'seo_ricerche', 'seo_ricerca_fatti', 'seo_visual_asset', 'seo_visual_file'] loop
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
  execute format('revoke all on sequence %s from public, anon, authenticated', pg_get_serial_sequence('public.seo_ricerca_fatti', 'id'));
  execute format('grant usage, select on sequence %s to service_role', pg_get_serial_sequence('public.seo_ricerca_fatti', 'id'));
end $$;
do $$
declare f text;
begin
  -- funzioni d'appoggio: usate solo dentro le funzioni SECURITY DEFINER (nessuna chiamata diretta dai client)
  foreach f in array array['seo_interruttore(text)', 'seo_categoria_agente(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['seo_job_crea(uuid,text,uuid,uuid,jsonb,text,numeric,text)',
    'seo_esplorazione_avvia(text,jsonb,jsonb,text)', 'seo_esplorazione_turno(uuid,integer,text,jsonb,integer,jsonb,jsonb)',
    'seo_esplorazione_completa(uuid,jsonb,boolean,jsonb)', 'seo_esplorazione_annulla(uuid)',
    'seo_ricerca_registra(text,text,text,uuid,jsonb,jsonb,integer,integer,numeric,boolean,jsonb)', 'seo_ricerca_verifica(bigint,text,text)',
    'seo_ricerca_fatto_rivedi(bigint,text)', 'seo_visual_crea(uuid,jsonb,jsonb)', 'seo_visual_stato(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  -- le due sole letture pubbliche nuove: interruttore del CMS e immagini approvate di contenuti pubblicati
  foreach f in array array['seo_cms_disabilitato()', 'seo_visual_pubblico(uuid,integer)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
  execute 'revoke all on function public.seo_pubblicazioni_interruttore() from public, anon, authenticated';
end $$;

-- ═════════════════════════════ 09 RELEASE · ORCHESTRAZIONE (AUT-6A BIS, locale, 04/12/2026) ═════════════════════════════
-- Dall'opportunità approvata alla pagina completa nel CMS con un processo PERSISTENTE a passi («elaborazione»), senza ricopiare dati:
--   - il CONTESTO STRATEGICO (opportunità, rilevazione, concorrente, evidenze, argomento, keyword, intento, cluster, pubblico…) resta
--     sull'opportunità e sulla voce del piano; l'elaborazione ne conserva la fotografia usata (con impronta) e gli identificativi;
--   - ogni passo si avvia e si chiude nel database (gettone, scadenza, interruttore, spesa AUTORIZZATA dell'elaborazione): doppio clic,
--     concorrenza e ripresa dopo un errore non ripetono e non sovrappongono il lavoro; il blocco delle elaborazioni ferma i passi nuovi;
--   - sospensioni esplicite «in attesa di verifica delle fonti» e «in attesa di approvazione degli elementi visivi»: decide una persona;
--   - il motore riceve SOLO i fatti approvati delle ricerche collegate (seo_elaborazione_fatti) e i fatti usati vengono ricontrollati;
--   - nessun agente approva opportunità, fatti, immagini o versioni, né pubblica: restano le funzioni «umane» della 0147 e della FASE 09.
-- Le funzioni ridefinite qui (registra, decidi, job_crea) mantengono la firma: il ripristino selettivo resta quello della 0149.

-- ───── Contesto strategico sull'opportunità e sulla voce del piano ─────
alter table public.seo_opportunita add column if not exists cluster text;
alter table public.seo_opportunita add column if not exists intento text;
alter table public.seo_opportunita add column if not exists keyword_secondarie text[] not null default '{}';
alter table public.seo_opportunita add column if not exists pubblico text;
alter table public.seo_opportunita add column if not exists concorrente_id text references public.seo_concorrenti (id) on delete set null;
alter table public.seo_opportunita add column if not exists rilevazione text;
alter table public.seo_opportunita drop constraint if exists seo_opportunita_contesto_check;
alter table public.seo_opportunita add constraint seo_opportunita_contesto_check check (
  (cluster is null or char_length(cluster) <= 80)
  and (intento is null or intento in ('informativo', 'commerciale', 'comparativo', 'transazionale', 'navigazionale'))
  and cardinality(keyword_secondarie) <= 30
  and (pubblico is null or char_length(pubblico) <= 200)
  and (rilevazione is null or rilevazione ~ '^(crescita|strategia|esplorazione|analisi|ricerca|geo|console):[A-Za-z0-9-]{1,80}$'));

alter table public.seo_piano_voci add column if not exists opportunita_id uuid references public.seo_opportunita (id) on delete set null;
alter table public.seo_piano_voci add column if not exists argomento text;
alter table public.seo_piano_voci add column if not exists pubblico text;
alter table public.seo_piano_voci drop constraint if exists seo_piano_voci_contesto_check;
alter table public.seo_piano_voci add constraint seo_piano_voci_contesto_check check ((argomento is null or char_length(argomento) <= 200) and (pubblico is null or char_length(pubblico) <= 200));

alter table public.seo_ricerche add column if not exists opportunita_id uuid references public.seo_opportunita (id) on delete set null;

-- Tipologia del CMS dal prefisso dell'URL: TUTTE le tipologie editoriali (stessi prefissi di TIPI_CMS e dei vincoli di seo_contenuti).
create or replace function public.seo_tipo_da_url(p_url text) returns text
language sql immutable set search_path = '' as $$
  select case split_part(coalesce(p_url, ''), '/', 2)
    when 'guide' then 'guida' when 'glossario' then 'glossario' when 'articoli' then 'articolo' when 'settori' then 'settore'
    when 'soluzioni' then 'landing' when 'confronti' then 'comparativa' when 'approfondimenti' then 'approfondimento'
    when 'domande-frequenti' then 'faq' when 'casi-studio' then 'caso_studio' when 'magazine' then 'magazine' else 'pagina' end;
$$;

-- Registrazione delle opportunità (persona o servizio): come nella 09 BIS, più il contesto strategico quando la regola lo conosce.
create or replace function public.seo_opportunita_registra(p_righe jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; o public.seo_opportunita; chi text; nuova_id uuid; imp text; sec text[]; conc text;
begin
  perform public.seo_richiedi_admin();
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) > 500 then raise exception 'seo: al massimo 500 opportunità' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  for r in select * from jsonb_array_elements(p_righe) loop
    imp := nullif(r ->> 'impronta', '');
    sec := coalesce((select array_agg(left(btrim(x), 120)) from jsonb_array_elements_text(case when jsonb_typeof(r -> 'keywordSecondarie') = 'array' then r -> 'keywordSecondarie' else '[]'::jsonb end) x where btrim(x) <> ''), '{}');
    conc := nullif(r ->> 'concorrente', '');
    if conc is not null and not exists (select 1 from public.seo_concorrenti where id = conc) then conc := null; end if;
    select * into o from public.seo_opportunita where chiave = r ->> 'chiave' for update;
    if not found then
      insert into public.seo_opportunita (chiave, origine, tipo, titolo, url_proposto, keyword, evidenze, priorita, livello, impronta, motivazione,
        cluster, intento, keyword_secondarie, pubblico, concorrente_id, rilevazione)
      values (r ->> 'chiave', r ->> 'origine', r ->> 'tipo', r ->> 'titolo', nullif(r ->> 'urlProposto', ''), nullif(r ->> 'keyword', ''), r -> 'evidenze',
              r ->> 'priorita', coalesce(nullif(r ->> 'livello', ''), 'deterministico'), imp, nullif(r ->> 'motivazione', ''),
              nullif(r ->> 'cluster', ''), nullif(r ->> 'intento', ''), sec, nullif(r ->> 'pubblico', ''), conc, nullif(r ->> 'rilevazione', ''))
      returning id into nuova_id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, impronta) values (nuova_id, 'rilevata', chi, imp);
      n := n + 1;
    elsif o.stato in ('nuova', 'da_rivalutare') then
      update public.seo_opportunita set evidenze = r -> 'evidenze', titolo = r ->> 'titolo', priorita = r ->> 'priorita', impronta = imp,
        motivazione = coalesce(nullif(r ->> 'motivazione', ''), motivazione), cluster = coalesce(nullif(r ->> 'cluster', ''), cluster),
        intento = coalesce(nullif(r ->> 'intento', ''), intento), keyword_secondarie = case when cardinality(sec) > 0 then sec else keyword_secondarie end,
        pubblico = coalesce(nullif(r ->> 'pubblico', ''), pubblico), concorrente_id = coalesce(conc, concorrente_id),
        rilevazione = coalesce(nullif(r ->> 'rilevazione', ''), rilevazione), aggiornata_il = now() where id = o.id;
      n := n + 1;
    elsif o.stato = 'rinviata' and o.rinviata_al <= current_date then
      update public.seo_opportunita set stato = 'da_rivalutare', rinviata_al = null, evidenze = r -> 'evidenze', titolo = r ->> 'titolo', priorita = r ->> 'priorita',
        impronta = imp, rilevazione = coalesce(nullif(r ->> 'rilevazione', ''), rilevazione), aggiornata_il = now() where id = o.id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, impronta) values (o.id, 'riaperta_scadenza', chi, o.stato, imp);
      n := n + 1;
    elsif o.stato in ('scartata', 'rinviata') and imp is not null and imp is distinct from o.impronta_decisione then
      update public.seo_opportunita set stato = 'da_rivalutare', rinviata_al = null, evidenze = r -> 'evidenze', titolo = r ->> 'titolo', priorita = r ->> 'priorita',
        impronta = imp, rilevazione = coalesce(nullif(r ->> 'rilevazione', ''), rilevazione), aggiornata_il = now() where id = o.id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, impronta) values (o.id, 'riaperta_evidenze', chi, o.stato, imp);
      n := n + 1;
    elsif o.stato = 'pianificata' and imp is not null and imp is distinct from o.impronta then
      -- una pianificata NON si riapre: le evidenze nuove si conservano (lo storico e le elaborazioni ne tengono l'impronta usata)
      update public.seo_opportunita set evidenze = r -> 'evidenze', impronta = imp, aggiornata_il = now() where id = o.id;
      insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, impronta) values (o.id, 'evidenze_aggiornate', chi, o.stato, imp);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- Decisione di una persona. «pianificata» con un URL nuovo: la voce del piano nasce con TUTTO il contesto (tipologia da ogni prefisso,
-- cluster dell'opportunità — «vari» solo se manca —, intento, keyword secondarie, argomento, pubblico, collegamento all'opportunità).
-- Un URL già nel piano non viene sovrascritto: riceve solo il collegamento all'opportunità e i campi che gli mancano.
create or replace function public.seo_opportunita_decidi(p_id uuid, p_stato text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.seo_opportunita; chi text; prima text; tipo_voce text;
begin
  perform public.seo_richiedi_umano();
  if p_stato not in ('pianificata', 'scartata') then raise exception 'seo: decisione non ammessa' using errcode = 'P0001'; end if;
  if p_stato = 'scartata' and char_length(btrim(coalesce(p_motivo, ''))) < 3 then raise exception 'seo: indicare il motivo dello scarto' using errcode = 'P0001'; end if;
  chi := public.seo_attore(null);
  select stato into prima from public.seo_opportunita where id = p_id for update;
  update public.seo_opportunita set stato = p_stato, decisa_da = chi, decisa_il = now(), motivo = nullif(btrim(coalesce(p_motivo, '')), ''), impronta_decisione = impronta
   where id = p_id and stato in ('nuova', 'da_rivalutare') returning * into o;
  if not found then raise exception 'seo: opportunità inesistente o già decisa' using errcode = 'P0002'; end if;
  insert into public.seo_opportunita_eventi (opportunita_id, azione, da, stato_prima, motivo, impronta) values (o.id, p_stato, chi, prima, o.motivo, o.impronta);
  if p_stato = 'pianificata' and o.url_proposto is not null and o.tipo in ('nuovo_contenuto', 'magazine', 'commerciale') then
    tipo_voce := public.seo_tipo_da_url(o.url_proposto);
    insert into public.seo_piano_voci (url, tipo, cluster, intento, keyword_principale, keyword_secondarie, priorita, motivazione, origine, creato_da,
      opportunita_id, argomento, pubblico)
    values (o.url_proposto, tipo_voce, coalesce(nullif(btrim(coalesce(o.cluster, '')), ''), 'vari'),
            coalesce(o.intento, case tipo_voce when 'comparativa' then 'comparativo' when 'landing' then 'commerciale' else 'informativo' end),
            o.keyword, o.keyword_secondarie, o.priorita,
            left('Growth Engine: ' || o.titolo || coalesce(' — ' || nullif(btrim(coalesce(o.motivazione, '')), ''), ''), 2000), 'growth', chi,
            o.id, left(o.titolo, 200), o.pubblico)
    on conflict (url) do update set opportunita_id = excluded.opportunita_id, argomento = coalesce(public.seo_piano_voci.argomento, excluded.argomento),
      pubblico = coalesce(public.seo_piano_voci.pubblico, excluded.pubblico), revisione = public.seo_piano_voci.revisione + 1,
      aggiornato_da = chi, aggiornato_il = now()
     where public.seo_piano_voci.opportunita_id is null;
  end if;
end $$;

-- ───── Elaborazioni orchestrate («ELABORA PAGINA COMPLETA») ─────
create table if not exists public.seo_elaborazioni (
  id uuid primary key default gen_random_uuid(),
  pipeline uuid not null unique default gen_random_uuid(),
  url text not null check (url ~ '^/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$' and char_length(url) <= 200),
  tipo text not null check (tipo in ('guida', 'glossario', 'articolo', 'settore', 'landing', 'comparativa', 'approfondimento', 'faq', 'caso_studio', 'magazine')),
  origine text not null check (origine in ('opportunita', 'piano', 'miglioramento')),
  opportunita_id uuid references public.seo_opportunita (id) on delete set null,
  voce_url text references public.seo_piano_voci (url) on delete set null,
  contenuto_id uuid references public.seo_contenuti (id) on delete set null,
  concorrente_id text references public.seo_concorrenti (id) on delete set null,
  rilevazione text check (rilevazione is null or rilevazione ~ '^(crescita|strategia|esplorazione|analisi|ricerca|geo|console):[A-Za-z0-9-]{1,80}$'),
  contesto jsonb not null check (jsonb_typeof(contesto) = 'object' and pg_column_size(contesto) <= 65536),
  impronta_contesto text not null check (impronta_contesto ~ '^[0-9a-f]{64}$'),
  ricerca_necessaria boolean not null default true,
  stato text not null default 'pronta' check (stato in ('pronta', 'in_corso', 'in_attesa_verifica_fonti', 'in_attesa_approvazione_visual', 'completata', 'annullata', 'fallita')),
  passo text check (passo is null or passo ~ '^[a-z_]{2,40}$'),
  passi jsonb not null default '{}'::jsonb check (jsonb_typeof(passi) = 'object' and pg_column_size(passi) <= 131072),
  checkpoint jsonb not null default '{}'::jsonb check (jsonb_typeof(checkpoint) = 'object' and pg_column_size(checkpoint) <= 524288),
  ricerche uuid[] not null default '{}' check (cardinality(ricerche) <= 20),
  fatti_usati jsonb not null default '[]'::jsonb check (jsonb_typeof(fatti_usati) = 'array' and pg_column_size(fatti_usati) <= 65536),
  stima_usd numeric(10, 4) not null default 0 check (stima_usd >= 0),
  autorizzato_usd numeric(10, 4) not null default 0 check (autorizzato_usd >= 0 and autorizzato_usd <= 100),
  autorizzata_da text,
  autorizzata_il timestamptz,
  token uuid,
  in_esecuzione_fino timestamptz,
  errore text check (errore is null or char_length(errore) <= 500),
  revisione integer not null default 0,
  creato_da text not null,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz,
  conclusa_il timestamptz
);
-- una sola elaborazione aperta per URL (doppio avvio = la stessa elaborazione)
create unique index if not exists seo_elaborazioni_url_aperta on public.seo_elaborazioni (url)
  where stato in ('pronta', 'in_corso', 'in_attesa_verifica_fonti', 'in_attesa_approvazione_visual', 'fallita');
create index if not exists seo_elaborazioni_opportunita_idx on public.seo_elaborazioni (opportunita_id);
create table if not exists public.seo_elaborazioni_eventi (
  id bigint generated always as identity primary key,
  elaborazione_id uuid not null references public.seo_elaborazioni (id) on delete cascade,
  azione text not null check (azione ~ '^[a-z_]{2,40}$'),
  passo text check (passo is null or passo ~ '^[a-z_]{2,40}$'),
  da text not null,
  dettaglio jsonb check (dettaglio is null or (jsonb_typeof(dettaglio) = 'object' and pg_column_size(dettaglio) <= 16384)),
  il timestamptz not null default now()
);
create index if not exists seo_elaborazioni_eventi_idx on public.seo_elaborazioni_eventi (elaborazione_id, il);
alter table public.seo_ricerche add column if not exists elaborazione_id uuid references public.seo_elaborazioni (id) on delete set null;

-- Preparazione (PERSONA): nessuna spesa. Opportunità solo se APPROVATA («pianificata»). Doppio clic: restituisce l'elaborazione aperta.
create or replace function public.seo_elaborazione_prepara(p_origine text, p_url text, p_tipo text, p_opportunita uuid, p_voce text, p_contenuto uuid,
  p_concorrente text, p_rilevazione text, p_contesto jsonb, p_impronta text, p_ricerca boolean, p_stima numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; chi text; v uuid;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if p_opportunita is not null and not exists (select 1 from public.seo_opportunita where id = p_opportunita and stato = 'pianificata') then
    raise exception 'seo: l''opportunità non è approvata («pianificata»): nessuna elaborazione' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('seo_elaborazione:' || p_url));
  select * into e from public.seo_elaborazioni where url = p_url and stato in ('pronta', 'in_corso', 'in_attesa_verifica_fonti', 'in_attesa_approvazione_visual', 'fallita');
  if found then
    if e.opportunita_id is not distinct from p_opportunita then return e.id; end if;
    raise exception 'seo: per questo URL è già aperta un''altra elaborazione: concludila o annullala' using errcode = 'PT409';
  end if;
  insert into public.seo_elaborazioni (url, tipo, origine, opportunita_id, voce_url, contenuto_id, concorrente_id, rilevazione, contesto, impronta_contesto,
    ricerca_necessaria, stima_usd, creato_da)
  values (p_url, p_tipo, p_origine, p_opportunita, p_voce, p_contenuto,
          case when p_concorrente is not null and exists (select 1 from public.seo_concorrenti where id = p_concorrente) then p_concorrente end,
          p_rilevazione, p_contesto, p_impronta, coalesce(p_ricerca, true), greatest(coalesce(p_stima, 0), 0), chi)
  returning id into v;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, da, dettaglio) values (v, 'preparata', chi, jsonb_build_object('impronta', p_impronta, 'stima', p_stima));
  return v;
end $$;

-- Correzione del contesto (PERSONA) prima dell'avvio: concorrenza ottimistica.
create or replace function public.seo_elaborazione_contesto(p_id uuid, p_revisione integer, p_contesto jsonb, p_impronta text, p_ricerca boolean, p_stima numeric)
returns integer language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.revisione <> p_revisione then raise exception 'seo: conflitto (elaborazione modificata nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if e.stato <> 'pronta' then raise exception 'seo: il contesto si corregge solo prima dell''avvio' using errcode = 'P0001'; end if;
  update public.seo_elaborazioni set contesto = p_contesto, impronta_contesto = p_impronta, ricerca_necessaria = coalesce(p_ricerca, ricerca_necessaria),
    stima_usd = greatest(coalesce(p_stima, 0), 0), revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, da, dettaglio) values (p_id, 'contesto_corretto', chi, jsonb_build_object('impronta', p_impronta));
  return e.revisione + 1;
end $$;

-- Avvio e autorizzazione della spesa (PERSONA): l'importo autorizzato non può essere inferiore alla stima mostrata. Tetto assoluto 100 USD.
create or replace function public.seo_elaborazione_avvia(p_id uuid, p_revisione integer, p_autorizzato numeric) returns integer
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.revisione <> p_revisione then raise exception 'seo: conflitto (elaborazione modificata nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if e.stato <> 'pronta' then raise exception 'seo: elaborazione già avviata' using errcode = 'PT409'; end if;
  if coalesce(p_autorizzato, -1) < e.stima_usd or p_autorizzato > 100 then raise exception 'seo: spesa autorizzata inferiore alla stima o oltre 100 USD' using errcode = 'P0001'; end if;
  if e.opportunita_id is not null and not exists (select 1 from public.seo_opportunita where id = e.opportunita_id and stato = 'pianificata') then
    raise exception 'seo: l''opportunità non è più approvata' using errcode = 'P0001';
  end if;
  update public.seo_elaborazioni set stato = 'in_corso', autorizzato_usd = p_autorizzato, autorizzata_da = chi, autorizzata_il = now(),
    revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, da, dettaglio) values (p_id, 'avviata', chi, jsonb_build_object('autorizzato', p_autorizzato, 'stima', e.stima_usd));
  return e.revisione + 1;
end $$;

-- Nuova autorizzazione di spesa (PERSONA) su un'elaborazione aperta: per esempio dopo «spesa autorizzata insufficiente».
create or replace function public.seo_elaborazione_autorizza(p_id uuid, p_revisione integer, p_autorizzato numeric) returns integer
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.revisione <> p_revisione then raise exception 'seo: conflitto (elaborazione modificata nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if e.stato not in ('in_corso', 'in_attesa_verifica_fonti', 'in_attesa_approvazione_visual', 'fallita') then raise exception 'seo: elaborazione non aperta' using errcode = 'P0001'; end if;
  if coalesce(p_autorizzato, -1) < 0 or p_autorizzato > 100 then raise exception 'seo: importo non valido (0–100 USD)' using errcode = 'P0001'; end if;
  update public.seo_elaborazioni set autorizzato_usd = p_autorizzato, autorizzata_da = chi, autorizzata_il = now(), revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, da, dettaglio) values (p_id, 'autorizzazione', chi, jsonb_build_object('autorizzato', p_autorizzato, 'prima', e.autorizzato_usd));
  return e.revisione + 1;
end $$;

-- Inizio di UN passo. Tutti i controlli avvengono SOTTO il blocco della riga dell'elaborazione (FOR UPDATE), quindi due richieste
-- concorrenti si serializzano e la seconda vede l'esito della prima. In quest'ordine: interruttore, passo noto, passo NON già
-- completato, elaborazione «in corso», nessun altro passo in esecuzione (gettone con scadenza), passo = il PRIMO non completato
-- nell'ordine fisso dei 13 passi (lo stesso di ID_PASSI in src/lib/seo-console/elaborazione/contesto.ts), spesa già registrata sui
-- job + costo previsto entro l'importo AUTORIZZATO. Il motivo di ogni rifiuto sta nel DETAIL dell'errore (passo_completato,
-- passo_in_esecuzione, passo_non_coerente: PT409; stato_non_in_corso: P0001): una richiesta obsoleta (seconda scheda, doppio clic)
-- non riesegue un passo e non crea job, consumi o eventi. Ripresa legittima: un passo interrotto (gettone SCADUTO) o «fallito» dopo
-- una ripresa resta il prossimo e si riacquisisce con un gettone nuovo; il vecchio gettone non conclude più nulla (PT409 in _concludi).
-- AUT-6C BIS (04/12/2026): aggiunti i controlli «già completato» e «passo coerente» (difetto del rapporto 62: passo ripetuto con due
-- schede aperte).
create or replace function public.seo_elaborazione_passo_inizia(p_id uuid, p_passo text, p_costo numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; speso numeric; t uuid; atteso text;
  ordine constant text[] := array['contesto', 'ricerca', 'verifica_fonti', 'pianificazione', 'redazione', 'geo', 'collegamenti', 'seo', 'qa',
    'bozza_cms', 'visual', 'impaginazione', 'anteprima'];
begin
  perform public.seo_richiedi_admin();
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  if p_passo is null or not (p_passo = any (ordine)) then raise exception 'seo: passo non valido' using errcode = 'P0001'; end if;
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if coalesce(e.passi -> p_passo ->> 'esito', '') = 'completato' then
    raise exception 'seo: il passo «%» è già stato completato (stato aggiornato da un''altra sessione)', p_passo using errcode = 'PT409', detail = 'passo_completato';
  end if;
  if e.stato <> 'in_corso' then raise exception 'seo: elaborazione non in corso (%)', e.stato using errcode = 'P0001', detail = 'stato_non_in_corso'; end if;
  if e.token is not null and e.in_esecuzione_fino > now() then
    raise exception 'seo: un passo è già in esecuzione («%»)', coalesce(e.passo, '?') using errcode = 'PT409', detail = 'passo_in_esecuzione';
  end if;
  select x.p into atteso from unnest(ordine) with ordinality as x(p, n) where coalesce(e.passi -> x.p ->> 'esito', '') <> 'completato' order by x.n limit 1;
  if atteso is distinct from p_passo then
    raise exception 'seo: il passo «%» non è il prossimo: il prossimo è «%»', p_passo, coalesce(atteso, 'nessuno') using errcode = 'PT409', detail = 'passo_non_coerente';
  end if;
  select coalesce(sum(coalesce(costo_effettivo_usd, costo_stimato_usd)), 0) into speso from public.seo_job_agenti
   where pipeline = e.pipeline and fornitore not in ('simulato', 'deterministico') and stato <> 'annullato';
  if speso + greatest(coalesce(p_costo, 0), 0) > e.autorizzato_usd then
    raise exception 'seo: spesa autorizzata insufficiente (già spesi % USD, previsti % USD, autorizzati % USD)', round(speso, 4), round(coalesce(p_costo, 0), 4), e.autorizzato_usd using errcode = 'P0001';
  end if;
  t := gen_random_uuid();
  update public.seo_elaborazioni set token = t, in_esecuzione_fino = now() + interval '15 minutes', passo = p_passo, aggiornato_il = now() where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, passo, da, dettaglio) values (p_id, 'passo_avviato', p_passo, public.seo_attore(null), jsonb_build_object('costo_previsto', p_costo));
  return t;
end $$;

-- Fine di UN passo (con il gettone del suo inizio). Registra l'esito, il checkpoint, il contenuto, la ricerca e i fatti usati (SOLO fatti
-- approvati delle ricerche collegate), e lo stato successivo. Se nel frattempo una persona ha annullato, l'annullamento resta.
create or replace function public.seo_elaborazione_passo_concludi(p_id uuid, p_token uuid, p_esito text, p_dati jsonb, p_checkpoint jsonb,
  p_stato text, p_contenuto uuid, p_ricerca uuid, p_fatti jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; nuovo text; chi text;
begin
  perform public.seo_richiedi_admin();
  chi := public.seo_attore(null);
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.token is distinct from p_token then raise exception 'seo: passo non più valido (ripreso o annullato altrove)' using errcode = 'PT409'; end if;
  if p_esito not in ('completato', 'fallito') then raise exception 'seo: esito non ammesso' using errcode = 'P0001'; end if;
  if p_stato not in ('in_corso', 'in_attesa_verifica_fonti', 'in_attesa_approvazione_visual', 'completata', 'fallita') then raise exception 'seo: stato non ammesso' using errcode = 'P0001'; end if;
  if p_ricerca is not null then
    update public.seo_ricerche set elaborazione_id = coalesce(elaborazione_id, p_id), opportunita_id = coalesce(opportunita_id, e.opportunita_id) where id = p_ricerca;
    if not found then raise exception 'seo: ricerca inesistente' using errcode = 'P0002'; end if;
  end if;
  if p_fatti is not null then
    if jsonb_typeof(p_fatti) <> 'array' then raise exception 'seo: fatti non validi' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(p_fatti) x
               where not exists (select 1 from public.seo_ricerca_fatti f join public.seo_ricerche r on r.id = f.ricerca_id
                                 where f.id = (x ->> 'id')::bigint and f.revisione = 'approvato' and f.verifica = 'verificato'
                                   and (r.elaborazione_id = p_id or r.id = p_ricerca or (e.opportunita_id is not null and r.opportunita_id = e.opportunita_id)))) then
      raise exception 'seo: il motore può usare solo fatti verificati e APPROVATI delle ricerche collegate' using errcode = 'P0001';
    end if;
  end if;
  if p_stato = 'completata' and coalesce(p_contenuto, e.contenuto_id) is null then raise exception 'seo: completata senza contenuto nel CMS' using errcode = 'P0001'; end if;
  nuovo := case when e.stato = 'annullata' then 'annullata' else p_stato end;
  update public.seo_elaborazioni set
    token = null, in_esecuzione_fino = null, stato = nuovo,
    passi = passi || jsonb_build_object(e.passo, coalesce(p_dati, '{}'::jsonb) || jsonb_build_object('esito', p_esito, 'il', now())),
    checkpoint = checkpoint || coalesce(p_checkpoint, '{}'::jsonb),
    contenuto_id = coalesce(p_contenuto, contenuto_id),
    ricerche = case when p_ricerca is null or p_ricerca = any (ricerche) then ricerche else ricerche || p_ricerca end,
    fatti_usati = coalesce(p_fatti, fatti_usati),
    errore = case when nuovo = 'fallita' then left(coalesce(p_dati ->> 'errore', 'passo non riuscito'), 500) else null end,
    conclusa_il = case when nuovo = 'completata' then now() else conclusa_il end,
    revisione = revisione + 1, aggiornato_il = now()
  where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, passo, da, dettaglio)
  values (p_id, case when nuovo = 'annullata' then 'passo_dopo_annullamento' else 'passo_' || p_esito end, e.passo, chi, jsonb_build_object('stato', nuovo));
  return nuovo;
end $$;

-- Ripresa (PERSONA) dopo una sospensione o un errore, dal checkpoint. Le fonti: nessun fatto verificato ancora da rivedere.
create or replace function public.seo_elaborazione_riprendi(p_id uuid, p_revisione integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  if public.seo_interruttore('bloccaElaborazioni') then raise exception 'seo: elaborazioni bloccate dall''interruttore amministrativo' using errcode = 'P0001'; end if;
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.revisione <> p_revisione then raise exception 'seo: conflitto (elaborazione modificata nel frattempo: ricarica)' using errcode = 'PT409'; end if;
  if e.stato not in ('in_attesa_verifica_fonti', 'in_attesa_approvazione_visual', 'fallita') then raise exception 'seo: niente da riprendere (%)', e.stato using errcode = 'P0001'; end if;
  if e.stato = 'in_attesa_verifica_fonti' and exists (select 1 from public.seo_ricerca_fatti f join public.seo_ricerche r on r.id = f.ricerca_id
       where r.elaborazione_id = p_id and f.verifica = 'verificato' and f.revisione = 'da_rivedere') then
    raise exception 'seo: restano fatti verificati da approvare o respingere' using errcode = 'P0001';
  end if;
  update public.seo_elaborazioni set stato = 'in_corso', token = null, in_esecuzione_fino = null, errore = null, revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, passo, da, dettaglio) values (p_id, 'ripresa', e.passo, chi, jsonb_build_object('da_stato', e.stato));
  return e.revisione + 1;
end $$;

-- Annullamento (PERSONA): i job in coda o in esecuzione si annullano; i costi già registrati restano.
create or replace function public.seo_elaborazione_annulla(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.seo_elaborazioni; chi text;
begin
  perform public.seo_richiedi_umano();
  chi := public.seo_attore(null);
  select * into e from public.seo_elaborazioni where id = p_id for update;
  if not found then raise exception 'seo: elaborazione inesistente' using errcode = 'P0002'; end if;
  if e.stato in ('completata', 'annullata') then raise exception 'seo: elaborazione già chiusa' using errcode = 'P0001'; end if;
  update public.seo_elaborazioni set stato = 'annullata', token = null, in_esecuzione_fino = null, revisione = revisione + 1, aggiornato_il = now(), conclusa_il = now() where id = p_id;
  update public.seo_job_agenti set stato = 'annullato', aggiornato_il = now() where pipeline = e.pipeline and stato in ('in_coda', 'in_esecuzione');
  insert into public.seo_elaborazioni_eventi (elaborazione_id, azione, passo, da, dettaglio) values (p_id, 'annullata', e.passo, chi, jsonb_build_object('motivo', left(coalesce(p_motivo, ''), 300)));
end $$;

-- Fatti AMMESSI per il motore: verificati dal codice e APPROVATI da una persona, delle ricerche dell'elaborazione o della sua opportunità.
create or replace function public.seo_elaborazione_fatti(p_id uuid) returns table (id bigint, testo text, citazione text, url text, titolo_fonte text, data_fonte date, ricerca_id uuid, rivisto_il timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.testo, f.citazione, f.url, f.titolo_fonte, f.data_fonte, f.ricerca_id, f.rivisto_il
  from public.seo_elaborazioni e
  join public.seo_ricerche r on r.elaborazione_id = e.id or (e.opportunita_id is not null and r.opportunita_id = e.opportunita_id)
  join public.seo_ricerca_fatti f on f.ricerca_id = r.id
  where e.id = p_id and f.verifica = 'verificato' and f.revisione = 'approvato'
    and (coalesce(auth.role(), '') = 'service_role' or public.is_admin())
  order by f.id
  limit 60;
$$;

-- Collegamento di una ricerca avviata dalla pagina Ricerca a un'opportunità (mai sovrascritto).
create or replace function public.seo_ricerca_collega(p_ricerca uuid, p_opportunita uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  if not exists (select 1 from public.seo_opportunita where id = p_opportunita) then raise exception 'seo: opportunità inesistente' using errcode = 'P0002'; end if;
  update public.seo_ricerche set opportunita_id = coalesce(opportunita_id, p_opportunita) where id = p_ricerca;
  if not found then raise exception 'seo: ricerca inesistente' using errcode = 'P0002'; end if;
end $$;

-- Creazione dei job (come nella 09 TER) più due regole dell'orchestrazione: un job legato a un'opportunità richiede che sia APPROVATA
-- («Genera nuovo contenuto» anche lato database) e un job della pipeline di un'elaborazione richiede l'elaborazione «in corso».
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

-- ───── Permessi dell'orchestrazione ─────
do $$
declare t text;
begin
  foreach t in array array['seo_elaborazioni', 'seo_elaborazioni_eventi'] loop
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
  execute format('revoke all on sequence %s from public, anon, authenticated', pg_get_serial_sequence('public.seo_elaborazioni_eventi', 'id'));
  execute format('grant usage, select on sequence %s to service_role', pg_get_serial_sequence('public.seo_elaborazioni_eventi', 'id'));
end $$;
do $$
declare f text;
begin
  execute 'revoke all on function public.seo_tipo_da_url(text) from public, anon, authenticated';
  execute 'grant execute on function public.seo_tipo_da_url(text) to service_role';
  foreach f in array array['seo_opportunita_registra(jsonb)', 'seo_opportunita_decidi(uuid,text,text)',
    'seo_job_crea(uuid,text,uuid,uuid,jsonb,text,numeric,text)',
    'seo_elaborazione_prepara(text,text,text,uuid,text,uuid,text,text,jsonb,text,boolean,numeric)',
    'seo_elaborazione_contesto(uuid,integer,jsonb,text,boolean,numeric)', 'seo_elaborazione_avvia(uuid,integer,numeric)',
    'seo_elaborazione_autorizza(uuid,integer,numeric)', 'seo_elaborazione_passo_inizia(uuid,text,numeric)',
    'seo_elaborazione_passo_concludi(uuid,uuid,text,jsonb,jsonb,text,uuid,uuid,jsonb)', 'seo_elaborazione_riprendi(uuid,integer)',
    'seo_elaborazione_annulla(uuid,text)', 'seo_elaborazione_fatti(uuid)', 'seo_ricerca_collega(uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

commit;
