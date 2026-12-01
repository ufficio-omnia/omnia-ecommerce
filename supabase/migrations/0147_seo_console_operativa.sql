-- 0147 — SEO & GEO: console SEO (CMS, Keyword Master, cache e quote Google). VERSIONE DEFINITIVA PER LA PRODUZIONE (FASE 08 RELEASE).
-- Approvazione dell'utente (01/12/2026, FASE 08 RELEASE): «AUTORIZZO LA PREPARAZIONE E IL RILASCIO CONTROLLATO IN PRODUZIONE DELLA CONSOLE
-- SEO & GEO, subordinatamente al superamento delle verifiche e alle autorizzazioni operative del coordinatore. La migrazione SQL di
-- produzione sarà applicata manualmente dal titolare.» NON comprende seo_geo_02_futuro.sql. NON comprende la funzione di pulizia.
-- Origine: supabase/proposte/seo_geo_01_operativa.sql (identica dal blocco «PRINCIPI» in poi). Ripristino: supabase/proposte/seo_geo_01_rollback.sql.
--
-- DIFFERENZA RISPETTO ALLO STAGING (documentata, nessuna riscrittura della cronologia dello staging):
--  * sullo staging è stata applicata a mano la 0147 della FASE 08 TER (SHA 8a259136…) e poi, separatamente, la correzione
--    supabase/proposte/seo_geo_01_correzione_conflitto.sql (SHA dedad409…): conflitto PT409, seo_blocca/seo_richiedi_* revocate;
--  * questa versione CONSOLIDA quella correzione e in più: autore ricavato dalla sessione (seo_attore, che sostituisce p_da),
--    tabella seo_impostazioni + seo_ambiente() (l'ambiente si dichiara lì: su Supabase alter database … set app.* non è permesso),
--    contenuti di collaudo vietati dove l'ambiente è 'produzione', seo_stato_installazione() per la console, e NON installa
--    seo_pulizia_collaudo / seo_pulizia_in_corso (i trigger di immutabilità non hanno eccezioni). La pulizia vive in
--    supabase/proposte/seo_geo_01_pulizia_collaudo.sql, solo per lo staging e il locale.
--  * per allineare lo staging allo schema di produzione basta applicarvi QUESTO file (idempotente, create or replace) e poi
--    seo_geo_01_pulizia_collaudo.sql se lo staging deve restare pulibile.
-- Collaudata sul Supabase locale isolato (scripts/collaudo-sql-seo.ts).
--
-- PRINCIPI
--  * Accesso a privilegi minimi: la console lavora con la SESSIONE DELL'AMMINISTRATORE (ruolo authenticated + public.is_admin()),
--    non con la service role. Sulle tabelle l'amministratore ha SOLO la lettura (RLS is_admin): OGNI scrittura passa da una funzione
--    security definer che ricontrolla l'amministratore e applica le regole (workflow, approvazione, immutabilità). Così nemmeno una
--    sessione admin può aggirare le regole scrivendo a mano via API. Un utente autenticato non amministratore non legge nulla e non
--    esegue nulla; anon non ha privilegi sulle tabelle. service_role resta per il caricamento iniziale delle keyword (script).
--  * Il sito pubblico legge SOLO le versioni pubblicate, attraverso due funzioni (seo_cms_pubblicato, seo_cms_elenco_pubblicati)
--    che non restituiscono mai bozze: nessuna tabella è esposta ad anon.
--  * Ogni operazione editoriale è UNA funzione = UNA transazione, con controllo di concorrenza ottimistico (revisione attesa).
--  * Versioni immutabili (trigger), registro delle operazioni append-only, nessuna FK sulle colonne di audit (regola di progetto),
--    nessun trigger costoso, nessun cron.
--  * Idempotente: create ... if not exists / create or replace / drop policy if exists.
--  * search_path VUOTO in tutte le funzioni (anche i trigger): ogni oggetto è qualificato (public.…, auth.…); le funzioni di sistema
--    vengono da pg_catalog, sempre cercato per primo. Nessun oggetto creato da altri nello schema public può sostituirsi a quelli usati qui.
--  * AUTORE delle operazioni ricavato dal DATABASE (seo_attore): per una persona è l'email della sessione autenticata (auth.uid() →
--    public.users), MAI il valore passato dal chiamante; per un servizio (service_role) è «agente …»/«servizio …», senza indirizzi email.
--  * Funzioni d'APPOGGIO senza controllo del chiamante (seo_blocca, seo_richiedi_*, seo_attore) NON eseguibili da anon/authenticated:
--    le usano solo le funzioni del CMS, come proprietario.
--  * AMBIENTE dichiarato nella tabella seo_impostazioni (immutabile una volta 'produzione'), letto da seo_ambiente().
--  * NESSUNA funzione di cancellazione dei dati di collaudo in questa migrazione: la pulizia dello staging/locale sta in un file separato
--    (supabase/proposte/seo_geo_01_pulizia_collaudo.sql) che non si installa in produzione. Qui i trigger di immutabilità non hanno eccezioni.

create extension if not exists pgcrypto;

-- ═════════════════════════════ AMBIENTE ═════════════════════════════
-- Su Supabase il ruolo postgres NON può fissare parametri personalizzati a livello di database o di ruolo (alter database/role … set
-- app.seo_ambiente → «permission denied», verificato su Postgres 17). L'ambiente si dichiara quindi in una TABELLA: una sola riga
-- chiave = 'ambiente'. Una volta impostata a 'produzione' non si cambia né si cancella (trigger, vale anche per postgres e service_role).
-- seo_ambiente() legge prima il parametro di sessione app.seo_ambiente (usato dai collaudi) e poi la tabella.
create table if not exists public.seo_impostazioni (
  chiave text primary key check (chiave in ('ambiente')),
  valore text not null check (valore in ('produzione', 'staging', 'locale')),
  impostata_il timestamptz not null default now()
);
create or replace function public.seo_impostazioni_bloccate() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.chiave = 'ambiente' and old.valore = 'produzione' then
    raise exception 'seo: l''ambiente di produzione non si cambia né si cancella' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists seo_impostazioni_bloccate on public.seo_impostazioni;
create trigger seo_impostazioni_bloccate before update or delete on public.seo_impostazioni
  for each row execute function public.seo_impostazioni_bloccate();
create or replace function public.seo_ambiente() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(current_setting('app.seo_ambiente', true), ''),
                  (select i.valore from public.seo_impostazioni i where i.chiave = 'ambiente'), '');
$$;

-- ═════════════════════════════ CMS ═════════════════════════════
-- Stato = stato della LAVORAZIONE. La versione online è indipendente (versione_pubblicata): una pagina pubblicata con una nuova bozza
-- in corso continua a mostrare la versione pubblicata finché la nuova non è approvata e pubblicata.
create table if not exists public.seo_contenuti (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  tipo text not null check (tipo in ('guida', 'glossario')),
  stato text not null default 'pianificato'
    check (stato in ('pianificato', 'bozza', 'verifica', 'in_approvazione', 'approvato', 'pubblicato', 'da_aggiornare', 'archiviato')),
  versione_lavoro integer not null default 1,           -- ultima versione (quella su cui si lavora)
  versione_approvata integer,                           -- versione approvata in attesa di pubblicazione (null se nessuna)
  impronta_approvata text,                              -- sha256 della versione approvata: la pubblicazione deve coincidere
  versione_pubblicata integer,                          -- versione online (null = mai pubblicata)
  pubblicato_il timestamptz,
  archiviato_il timestamptz,
  esito_archiviazione text check (esito_archiviazione in ('404', 'redirect')),
  redirect_a text check (redirect_a is null or redirect_a ~ '^/[a-z0-9/-]*$'),
  revisione integer not null default 0,                 -- concorrenza ottimistica: ogni scrittura la incrementa
  priorita text not null default 'P2' check (priorita in ('P1', 'P2', 'P3')),
  data_prevista date,
  collaudo boolean not null default false,              -- dato di collaudo dichiarato: mai pubblicabile in produzione
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now(),
  creato_da text not null,
  constraint seo_contenuti_url_formato check (url ~ '^/(guide|glossario)/[a-z0-9]+(-[a-z0-9]+)*$' and char_length(url) <= 120),
  constraint seo_contenuti_url_riservati check (url !~ '^/(guide|glossario)/(pagina|categoria)$'),
  constraint seo_contenuti_url_tipo check ((tipo = 'guida' and url like '/guide/%') or (tipo = 'glossario' and url like '/glossario/%')),
  constraint seo_contenuti_redirect check ((esito_archiviazione = 'redirect') = (redirect_a is not null)),
  constraint seo_contenuti_approvazione check ((versione_approvata is null) = (impronta_approvata is null))
);
create unique index if not exists seo_contenuti_url_uq on public.seo_contenuti (url);
create index if not exists seo_contenuti_stato_idx on public.seo_contenuti (stato, aggiornato_il desc);
create index if not exists seo_contenuti_online_idx on public.seo_contenuti (tipo, pubblicato_il desc)
  where versione_pubblicata is not null and archiviato_il is null;

create table if not exists public.seo_contenuti_versioni (
  contenuto_id uuid not null references public.seo_contenuti (id) on delete restrict,
  numero integer not null check (numero > 0),
  dati jsonb not null check (jsonb_typeof(dati) = 'object' and pg_column_size(dati) < 400000
                            and coalesce(jsonb_typeof(dati -> 'contenuto' -> 'blocchi'), '') = 'array' and coalesce(dati ->> 'h1', '') <> ''),
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  creata_il timestamptz not null default now(),
  creata_da text not null,                              -- «amministratore <email>» / «agente <id>»: testo di audit, senza FK
  motivo text not null,
  derivata_da integer,                                  -- ripristino: numero della versione copiata
  primary key (contenuto_id, numero)
);

create table if not exists public.seo_contenuti_eventi (
  id bigint generated always as identity primary key,
  contenuto_id uuid not null references public.seo_contenuti (id) on delete restrict,
  il timestamptz not null default now(),
  da text not null,
  azione text not null check (azione in ('creazione', 'modifica', 'passaggio', 'approvazione', 'pubblicazione', 'ripubblicazione',
                                          'ripristino', 'archiviazione', 'cache', 'verifica_url')),
  versione integer,
  da_stato text,
  a_stato text,
  nota text
);
create index if not exists seo_contenuti_eventi_idx on public.seo_contenuti_eventi (contenuto_id, il desc);

-- Pubblicazioni, ripubblicazioni e archiviazioni: una riga per operazione sul sito, con lo stato del lavoro DOPO la transazione
-- (invalidazione della cache e verifica dell'URL pubblico). Un errore lì resta visibile e si può ritentare dalla console.
create table if not exists public.seo_pubblicazioni (
  id bigint generated always as identity primary key,
  contenuto_id uuid not null references public.seo_contenuti (id) on delete restrict,
  operazione text not null check (operazione in ('pubblicazione', 'ripubblicazione', 'archiviazione')),
  versione integer,
  url text not null,
  il timestamptz not null default now(),
  da text not null,
  cache text not null default 'da_invalidare' check (cache in ('da_invalidare', 'invalidata', 'errore')),
  verifica text not null default 'da_verificare' check (verifica in ('da_verificare', 'ok', 'errore')),
  dettaglio text,
  completata_il timestamptz
);
create index if not exists seo_pubblicazioni_aperte_idx on public.seo_pubblicazioni (il desc) where cache <> 'invalidata' or verifica <> 'ok';
create index if not exists seo_pubblicazioni_contenuto_idx on public.seo_pubblicazioni (contenuto_id, il desc);

-- Immutabilità: le versioni, gli eventi e lo storico delle pubblicazioni non si riscrivono (solo le colonne di esito delle
-- pubblicazioni si aggiornano, una volta). Vale per tutti i ruoli, service_role compresa. NESSUNA eccezione in questa migrazione.
create or replace function public.seo_vieta_modifica() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'seo: % non modificabile (append-only)', tg_table_name using errcode = 'P0001';
end $$;
drop trigger if exists seo_versioni_immutabili on public.seo_contenuti_versioni;
create trigger seo_versioni_immutabili before update or delete on public.seo_contenuti_versioni
  for each row execute function public.seo_vieta_modifica();
drop trigger if exists seo_eventi_immutabili on public.seo_contenuti_eventi;
create trigger seo_eventi_immutabili before update or delete on public.seo_contenuti_eventi
  for each row execute function public.seo_vieta_modifica();

create or replace function public.seo_pubblicazioni_solo_esito() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or (new.contenuto_id, new.operazione, new.versione, new.url, new.il, new.da)
     is distinct from (old.contenuto_id, old.operazione, old.versione, old.url, old.il, old.da) then
    raise exception 'seo: storico delle pubblicazioni non modificabile' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists seo_pubblicazioni_storico on public.seo_pubblicazioni;
create trigger seo_pubblicazioni_storico before update or delete on public.seo_pubblicazioni
  for each row execute function public.seo_pubblicazioni_solo_esito();

-- ───── Funzioni editoriali (una transazione ciascuna) ─────
-- Chi chiama: amministratore (sessione authenticated con is_admin()) o service_role. Ogni funzione lo ricontrolla: la RLS da sola
-- non basterebbe per le funzioni, e un utente non amministratore riceve «non autorizzato».
create or replace function public.seo_richiedi_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    raise exception 'seo: non autorizzato' using errcode = '42501';
  end if;
end $$;

-- Solo una PERSONA amministratrice (sessione authenticated con is_admin): né la service_role né, in futuro, un agente che la usi.
-- Vale per approvazione, pubblicazione, ripubblicazione, ripristino e archiviazione: l'AI non approva e non pubblica, nemmeno nel database.
create or replace function public.seo_richiedi_umano() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' or not public.is_admin() then
    raise exception 'seo: serve un amministratore (persona), non un servizio' using errcode = '42501';
  end if;
end $$;

-- AUTORE dell'operazione, ricavato dal database (registro, versioni, pubblicazioni, keyword):
--  * persona (authenticated): «amministratore <email della sessione>», da auth.uid() → public.users; p_da viene IGNORATO;
--  * servizio (service_role): «agente <nome>» se p_da lo dichiara così, altrimenti «servizio <descrizione>»; un indirizzo email non è
--    mai accettato da un servizio (nessun servizio può presentarsi come una persona).
create or replace function public.seo_attore(p_da text) returns text language plpgsql stable security definer set search_path = '' as $$
declare e text; d text := btrim(coalesce(p_da, ''));
begin
  if coalesce(auth.role(), '') = 'service_role' then
    if d ~ '@' then raise exception 'seo: un servizio non può dichiararsi persona' using errcode = '42501'; end if;
    if d = '' then return 'servizio'; end if;
    if d ~ '^agente [a-z0-9_-]{1,40}$' then return d; end if;
    return 'servizio ' || left(d, 80);
  end if;
  select u.email into e from public.users u where u.id = auth.uid();
  if e is null then raise exception 'seo: sessione non valida' using errcode = '42501'; end if;
  return 'amministratore ' || lower(e);
end $$;

-- Blocca la riga e controlla la revisione attesa (concorrenza ottimistica): chi ha letto una revisione vecchia riceve «conflitto».
create or replace function public.seo_blocca(p_id uuid, p_revisione integer) returns public.seo_contenuti language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti;
begin
  select * into c from public.seo_contenuti where id = p_id for update;
  if not found then raise exception 'seo: contenuto inesistente' using errcode = 'P0002'; end if;
  if c.revisione <> p_revisione then
    -- PT409 = HTTP 409 Conflict in PostgREST: arriva intatto anche attraverso il gateway (40001 = HTTP 500 perdeva il codice)
    raise exception 'seo: conflitto (il contenuto è stato modificato da un''altra operazione: ricarica)' using errcode = 'PT409';
  end if;
  return c;
end $$;

create or replace function public.seo_cms_crea(p_url text, p_tipo text, p_dati jsonb, p_impronta text, p_da text,
                                               p_priorita text default 'P2', p_data date default null, p_collaudo boolean default false)
returns public.seo_contenuti language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti;
begin
  perform public.seo_richiedi_admin();
  insert into public.seo_contenuti (url, tipo, priorita, data_prevista, collaudo, creato_da)
  values (p_url, p_tipo, p_priorita, p_data, p_collaudo, public.seo_attore(p_da)) returning * into c;
  if p_collaudo and public.seo_ambiente() = 'produzione' then
    raise exception 'seo: contenuti di collaudo vietati in produzione' using errcode = 'P0001';
  end if;
  insert into public.seo_contenuti_versioni (contenuto_id, numero, dati, impronta, creata_da, motivo)
  values (c.id, 1, p_dati, p_impronta, public.seo_attore(p_da), 'creazione');
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, a_stato) values (c.id, public.seo_attore(p_da), 'creazione', 1, 'pianificato');
  return c;
end $$;

-- Salvataggio: SOLO in pianificato, bozza o da_aggiornare; crea una nuova versione e riporta la lavorazione in bozza.
-- Un contenuto in verifica, in approvazione o approvato non si modifica: va prima riportato in bozza (e l'approvazione decade).
create or replace function public.seo_cms_salva(p_id uuid, p_revisione integer, p_dati jsonb, p_impronta text, p_da text, p_url text default null)
returns public.seo_contenuti language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; n integer;
begin
  perform public.seo_richiedi_admin();
  c := public.seo_blocca(p_id, p_revisione);
  if c.stato not in ('pianificato', 'bozza', 'da_aggiornare') then
    raise exception 'seo: un contenuto «%» non si modifica: riportalo in bozza', c.stato using errcode = 'P0001';
  end if;
  if p_url is not null and p_url <> c.url and c.versione_pubblicata is not null then
    raise exception 'seo: l''URL di un contenuto già pubblicato non cambia' using errcode = 'P0001';
  end if;
  n := c.versione_lavoro + 1;
  insert into public.seo_contenuti_versioni (contenuto_id, numero, dati, impronta, creata_da, motivo) values (p_id, n, p_dati, p_impronta, public.seo_attore(p_da), 'modifica');
  update public.seo_contenuti set versione_lavoro = n, stato = 'bozza', url = coalesce(p_url, url), revisione = revisione + 1, aggiornato_il = now()
   where id = p_id returning * into c;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, a_stato) values (p_id, public.seo_attore(p_da), 'modifica', n, 'bozza');
  return c;
end $$;

-- Passaggi di stato del workflow (senza pubblicazione e archiviazione, che hanno funzioni proprie). L'approvazione lega
-- versione e impronta: la pubblicazione accetterà SOLO quella versione con quell'impronta.
create or replace function public.seo_cms_passa(p_id uuid, p_revisione integer, p_a text, p_da text, p_impronta text default null)
returns public.seo_contenuti language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; v public.seo_contenuti_versioni; ammessi text[];
begin
  perform public.seo_richiedi_admin();
  c := public.seo_blocca(p_id, p_revisione);
  ammessi := case c.stato
    when 'pianificato' then array['bozza']
    when 'bozza' then array['verifica']
    when 'verifica' then array['bozza', 'in_approvazione']
    when 'in_approvazione' then array['bozza', 'approvato']
    when 'approvato' then array['bozza']
    when 'pubblicato' then array['da_aggiornare']
    when 'da_aggiornare' then array['bozza']
    else array[]::text[] end;
  if not (p_a = any (ammessi)) then
    raise exception 'seo: passaggio % → % non ammesso', c.stato, p_a using errcode = 'P0001';
  end if;
  -- passaggi consentiti anche a un servizio/agente: solo questi tre (gli stessi di REGOLE in workflow.ts)
  if not ((c.stato in ('pianificato', 'da_aggiornare') and p_a = 'bozza') or (c.stato = 'bozza' and p_a = 'verifica')
          or (c.stato = 'pubblicato' and p_a = 'da_aggiornare')) then
    perform public.seo_richiedi_umano();
  end if;
  if p_a = 'approvato' then
    select * into v from public.seo_contenuti_versioni where contenuto_id = p_id and numero = c.versione_lavoro;
    if p_impronta is null or v.impronta <> p_impronta then
      raise exception 'seo: la versione da approvare non coincide con quella esaminata (impronta diversa)' using errcode = 'P0001';
    end if;
    update public.seo_contenuti set stato = 'approvato', versione_approvata = v.numero, impronta_approvata = v.impronta,
           revisione = revisione + 1, aggiornato_il = now() where id = p_id returning * into c;
    insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, da_stato, a_stato)
    values (p_id, public.seo_attore(p_da), 'approvazione', v.numero, 'in_approvazione', 'approvato');
    return c;
  end if;
  -- ogni altro passaggio fa decadere un'eventuale approvazione non ancora pubblicata
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, da_stato, a_stato)
  values (p_id, public.seo_attore(p_da), 'passaggio', c.versione_lavoro, c.stato, p_a);
  update public.seo_contenuti set stato = p_a, versione_approvata = null, impronta_approvata = null,
         revisione = revisione + 1, aggiornato_il = now() where id = p_id returning * into c;
  return c;
end $$;

-- Pubblicazione: atomica nel database. Verifica stato «approvato», versione e impronta ESATTE dell'approvazione; aggiorna la versione
-- online; registra l'evento e apre la riga di pubblicazione (cache «da_invalidare», verifica «da_verificare»): l'invalidazione e
-- il controllo dell'URL avvengono dopo, nel server, e il loro esito si scrive con seo_cms_esito_pubblicazione.
create or replace function public.seo_cms_pubblica(p_id uuid, p_revisione integer, p_versione integer, p_impronta text, p_da text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; pid bigint;
begin
  perform public.seo_richiedi_umano();
  c := public.seo_blocca(p_id, p_revisione);
  if c.stato <> 'approvato' then raise exception 'seo: si pubblica solo un contenuto approvato' using errcode = 'P0001'; end if;
  if c.versione_approvata is distinct from p_versione or c.impronta_approvata is distinct from p_impronta then
    raise exception 'seo: la versione da pubblicare non è quella approvata' using errcode = 'P0001';
  end if;
  if c.collaudo and public.seo_ambiente() = 'produzione' then
    raise exception 'seo: un contenuto di collaudo non si pubblica in produzione' using errcode = 'P0001';
  end if;
  update public.seo_contenuti set stato = 'pubblicato', versione_pubblicata = p_versione, versione_approvata = null, impronta_approvata = null,
         pubblicato_il = coalesce(pubblicato_il, now()), archiviato_il = null, esito_archiviazione = null, redirect_a = null,
         revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, da_stato, a_stato) values (p_id, public.seo_attore(p_da), 'pubblicazione', p_versione, 'approvato', 'pubblicato');
  insert into public.seo_pubblicazioni (contenuto_id, operazione, versione, url, da) values (p_id, 'pubblicazione', p_versione, c.url, public.seo_attore(p_da)) returning id into pid;
  return pid;
end $$;

-- Ripubblicazione controllata (rollback immediato del sito): rimette online una versione GIÀ PUBBLICATA in passato. Non tocca la
-- lavorazione in corso (una bozza resta bozza).
create or replace function public.seo_cms_ripubblica(p_id uuid, p_revisione integer, p_versione integer, p_da text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; pid bigint;
begin
  perform public.seo_richiedi_umano();
  c := public.seo_blocca(p_id, p_revisione);
  if not exists (select 1 from public.seo_pubblicazioni where contenuto_id = p_id and versione = p_versione and operazione in ('pubblicazione', 'ripubblicazione')) then
    raise exception 'seo: si ripubblica solo una versione già pubblicata in passato' using errcode = 'P0001';
  end if;
  update public.seo_contenuti set versione_pubblicata = p_versione, archiviato_il = null, esito_archiviazione = null, redirect_a = null,
         stato = case when stato = 'archiviato' then 'pubblicato' else stato end,
         revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, nota) values (p_id, public.seo_attore(p_da), 'ripubblicazione', p_versione, 'rollback del sito');
  insert into public.seo_pubblicazioni (contenuto_id, operazione, versione, url, da) values (p_id, 'ripubblicazione', p_versione, c.url, public.seo_attore(p_da)) returning id into pid;
  return pid;
end $$;

-- Ripristino: copia una versione precedente in una NUOVA versione di lavoro (la cronologia non si riscrive), stato bozza.
-- Non cambia la versione online.
create or replace function public.seo_cms_ripristina(p_id uuid, p_revisione integer, p_numero integer, p_da text)
returns public.seo_contenuti language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; v public.seo_contenuti_versioni; n integer;
begin
  perform public.seo_richiedi_umano();
  c := public.seo_blocca(p_id, p_revisione);
  if c.stato = 'archiviato' then raise exception 'seo: un contenuto archiviato si ripubblica, non si ripristina' using errcode = 'P0001'; end if;
  select * into v from public.seo_contenuti_versioni where contenuto_id = p_id and numero = p_numero;
  if not found then raise exception 'seo: versione inesistente' using errcode = 'P0002'; end if;
  n := c.versione_lavoro + 1;
  insert into public.seo_contenuti_versioni (contenuto_id, numero, dati, impronta, creata_da, motivo, derivata_da)
  values (p_id, n, v.dati, v.impronta, public.seo_attore(p_da), 'ripristino', p_numero);
  update public.seo_contenuti set versione_lavoro = n, stato = 'bozza', versione_approvata = null, impronta_approvata = null,
         revisione = revisione + 1, aggiornato_il = now() where id = p_id returning * into c;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, a_stato, nota) values (p_id, public.seo_attore(p_da), 'ripristino', n, 'bozza', 'copia della versione ' || p_numero);
  return c;
end $$;

-- Archiviazione: il contenuto esce dal sito (404, oppure 308 verso una pagina PERTINENTE scelta a mano: mai la home in automatico).
create or replace function public.seo_cms_archivia(p_id uuid, p_revisione integer, p_esito text, p_redirect text, p_da text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti; pid bigint;
begin
  perform public.seo_richiedi_umano();
  c := public.seo_blocca(p_id, p_revisione);
  if p_esito = 'redirect' and (p_redirect is null or p_redirect in ('/', '')) then
    raise exception 'seo: il reindirizzamento richiede una pagina di destinazione pertinente (non la home)' using errcode = 'P0001';
  end if;
  update public.seo_contenuti set stato = 'archiviato', archiviato_il = now(), esito_archiviazione = p_esito,
         redirect_a = case when p_esito = 'redirect' then p_redirect end, versione_approvata = null, impronta_approvata = null,
         revisione = revisione + 1, aggiornato_il = now() where id = p_id;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, da_stato, a_stato, nota)
  values (p_id, public.seo_attore(p_da), 'archiviazione', c.versione_pubblicata, c.stato, 'archiviato', p_esito || coalesce(' → ' || p_redirect, ''));
  -- una riga di pubblicazione solo se era online (la pagina va tolta da cache, HUB e sitemap)
  if c.versione_pubblicata is not null then
    insert into public.seo_pubblicazioni (contenuto_id, operazione, versione, url, da) values (p_id, 'archiviazione', c.versione_pubblicata, c.url, public.seo_attore(p_da)) returning id into pid;
  end if;
  return pid;
end $$;

-- Esito del lavoro dopo la transazione (cache, verifica dell'URL): una riga di evento per ciascun esito, ritentabile.
create or replace function public.seo_cms_esito_pubblicazione(p_pubblicazione bigint, p_cache text, p_verifica text, p_dettaglio text, p_da text)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.seo_pubblicazioni;
begin
  perform public.seo_richiedi_admin();
  update public.seo_pubblicazioni set cache = coalesce(p_cache, cache), verifica = coalesce(p_verifica, verifica), dettaglio = p_dettaglio,
         completata_il = case when coalesce(p_cache, cache) = 'invalidata' and coalesce(p_verifica, verifica) = 'ok' then now() end
   where id = p_pubblicazione returning * into p;
  if not found then raise exception 'seo: pubblicazione inesistente' using errcode = 'P0002'; end if;
  insert into public.seo_contenuti_eventi (contenuto_id, da, azione, versione, nota)
  values (p.contenuto_id, public.seo_attore(p_da), case when p_verifica is not null then 'verifica_url' else 'cache' end, p.versione,
          coalesce(p_cache, '') || ' ' || coalesce(p_verifica, '') || coalesce(' · ' || left(p_dettaglio, 300), ''));
end $$;

-- ───── Lettura pubblica: SOLO versioni pubblicate, mai bozze ─────
-- security definer con search_path fissato: anon non ha privilegi sulle tabelle, ma può chiedere UNA pagina pubblicata per URL
-- e l'elenco minimo per HUB e sitemap. Un contenuto di collaudo non è mai restituito dove l'ambiente (seo_ambiente()) è 'produzione'.
create or replace function public.seo_cms_pubblicato(p_url text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when c.id is null then null
    when c.archiviato_il is not null then jsonb_build_object('stato', 'archiviato', 'esito', c.esito_archiviazione, 'redirect', c.redirect_a)
    when c.versione_pubblicata is null then jsonb_build_object('stato', 'non_pubblicato')
    else jsonb_build_object('stato', 'pubblicato', 'id', c.id, 'tipo', c.tipo, 'url', c.url, 'versione', c.versione_pubblicata,
                            'pubblicato_il', c.pubblicato_il, 'aggiornato_il', v.creata_il, 'dati', v.dati)
  end
  from (select 1) uno
  left join public.seo_contenuti c on c.url = p_url
       and not (c.collaudo and public.seo_ambiente() = 'produzione')
  left join public.seo_contenuti_versioni v on v.contenuto_id = c.id and v.numero = c.versione_pubblicata;
$$;

drop function if exists public.seo_cms_elenco_pubblicati();
-- Indice pubblico per HUB, correlati, sitemap e instradamento: i contenuti ONLINE con i metadati della versione pubblicata (SENZA testo,
-- fonti e immagini) e gli ARCHIVIATI che erano online (solo URL ed esito: 404 o reindirizzamento). Nessuna bozza.
create or replace function public.seo_cms_elenco_pubblicati() returns table (id uuid, tipo text, url text, versione integer, pubblicato_il timestamptz,
  aggiornato_il timestamptz, meta jsonb, stato text, esito text, redirect_a text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.tipo, c.url, c.versione_pubblicata, c.pubblicato_il, v.creata_il, v.dati - 'contenuto' - 'fonti' - 'immagini', 'pubblicato', null, null
  from public.seo_contenuti c
  join public.seo_contenuti_versioni v on v.contenuto_id = c.id and v.numero = c.versione_pubblicata
  where c.versione_pubblicata is not null and c.archiviato_il is null
    and not (c.collaudo and public.seo_ambiente() = 'produzione')
  union all
  select c.id, c.tipo, c.url, null, c.pubblicato_il, c.archiviato_il, null, 'archiviato', c.esito_archiviazione, c.redirect_a
  from public.seo_contenuti c
  where c.versione_pubblicata is not null and c.archiviato_il is not null
    and not (c.collaudo and public.seo_ambiente() = 'produzione')
  limit 10000;
$$;

-- ═════════════════════════════ KEYWORD ═════════════════════════════
-- Fonti: ogni esportazione originale di Keyword Planner, con il FILE conservato nel database (privato, RLS, ≤ 1 MB): 7 file da
-- ~110 KB oggi, nessun bucket da creare. Alternativa documentata: Supabase Storage privato (decisione del titolare).
create table if not exists public.seo_keyword_fonti (
  id text primary key check (id ~ '^kp-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{2}$'),
  nome_file text not null check (char_length(nome_file) <= 200),
  checksum_sha256 text not null check (checksum_sha256 ~ '^[0-9a-f]{64}$'),
  provenienza text not null,
  gruppo_ricerca text not null,
  acquisita_il date not null,
  periodo_da text, periodo_a text,
  righe integer not null check (righe >= 0),
  codifica text, separatore text,
  anomalie text[] not null default '{}',
  stato text not null check (stato in ('in_attesa', 'approvata', 'scartata')),
  caricata_da text not null,
  caricata_il timestamptz not null default now(),
  deciso_da text, deciso_il timestamptz,
  meta jsonb not null default '{}',                     -- scheda completa della fonte (associazione al gruppo, località, lingua, rete…)
  contenuto bytea not null check (octet_length(contenuto) <= 1048576)
);
create unique index if not exists seo_keyword_fonti_checksum_uq on public.seo_keyword_fonti (checksum_sha256) where stato <> 'scartata';

-- Versioni del Master: ogni rigenerazione crea una versione CANDIDATA con il confronto rispetto all'attiva; l'attivazione è
-- esplicita (una sola attiva, indice unico parziale) e reversibile (si riattiva la precedente).
create table if not exists public.seo_keyword_master_versioni (
  id bigint generated always as identity primary key,
  generata_il timestamptz not null default now(),
  generata_da text not null,
  fonti text[] not null,
  strategiche_impronta text not null,                   -- sha256 della lista strategica usata: mai una rigenerazione senza
  versione_motore text not null,
  conteggi jsonb not null,                              -- righe, distinte, gruppi, voci, varianti, strategiche…
  confronto jsonb,                                      -- aggiunte, rimosse, volumi, priorità, conflitti (rispetto all'attiva)
  stato text not null default 'candidata' check (stato in ('candidata', 'attiva', 'superata', 'scartata')),
  attivata_il timestamptz, attivata_da text
);
create unique index if not exists seo_keyword_master_una_attiva on public.seo_keyword_master_versioni ((true)) where stato = 'attiva';

create table if not exists public.seo_keyword_voci (
  versione_id bigint not null references public.seo_keyword_master_versioni (id) on delete cascade,
  id text not null,
  keyword text not null check (char_length(keyword) <= 300),
  priorita text not null,
  cluster text not null,
  intento text not null,
  pagina text,
  punteggio integer not null,
  volume integer,                                       -- null = non disponibile (mai 0 inventato)
  strategica boolean not null default false,
  variazione numeric,                                   -- variazione annua % (ordinamento)
  validazione text,                                     -- stato di validazione del motore (filtro)
  ricerca text not null default '',                     -- keyword + varianti in minuscolo (ricerca testuale)
  dati jsonb not null,                                  -- scheda completa del motore (varianti con volumi propri, MAI sommati)
  primary key (versione_id, id)
);
create index if not exists seo_keyword_voci_ordine_idx on public.seo_keyword_voci (versione_id, punteggio desc, id);
create index if not exists seo_keyword_voci_filtri_idx on public.seo_keyword_voci (versione_id, priorita, cluster, intento);

-- Attivazione atomica di una versione candidata (o riattivazione di una superata = rollback del Master).
create or replace function public.seo_keyword_attiva(p_versione bigint, p_da text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.seo_keyword_master_versioni;
begin
  perform public.seo_richiedi_admin();
  select * into v from public.seo_keyword_master_versioni where id = p_versione for update;
  if not found then raise exception 'seo: versione del Master inesistente' using errcode = 'P0002'; end if;
  if v.stato not in ('candidata', 'superata') then raise exception 'seo: si attiva solo una versione candidata o superata (rollback)' using errcode = 'P0001'; end if;
  update public.seo_keyword_master_versioni set stato = 'superata' where stato = 'attiva';
  update public.seo_keyword_master_versioni set stato = 'attiva', attivata_il = now(), attivata_da = public.seo_attore(p_da) where id = p_versione;
end $$;


drop function if exists public.seo_keyword_carica_fonte(text,text,text,text,text,date,text,text,integer,text,text,text[],bytea,text);
-- Caricamento di una esportazione (in attesa): il file resta nel database, mai pubblico.
create or replace function public.seo_keyword_carica_fonte(p_fonte jsonb, p_contenuto bytea, p_da text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  insert into public.seo_keyword_fonti (id, nome_file, checksum_sha256, provenienza, gruppo_ricerca, acquisita_il, periodo_da, periodo_a,
         righe, codifica, separatore, anomalie, stato, caricata_da, meta, contenuto)
  values (p_fonte ->> 'id', p_fonte ->> 'nomeFile', p_fonte ->> 'checksumSha256', p_fonte ->> 'provenienza', p_fonte ->> 'gruppoRicerca',
          (p_fonte ->> 'acquisitaIl')::date, p_fonte -> 'periodo' ->> 'da', p_fonte -> 'periodo' ->> 'a', (p_fonte ->> 'righeDati')::integer,
          p_fonte ->> 'codifica', p_fonte ->> 'separatore', coalesce(array(select jsonb_array_elements_text(p_fonte -> 'anomalie')), '{}'),
          'in_attesa', public.seo_attore(p_da), p_fonte, p_contenuto);
end $$;

create or replace function public.seo_keyword_decidi_fonte(p_id text, p_decisione text, p_da text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  if p_decisione not in ('approvata', 'scartata') then raise exception 'seo: decisione non valida' using errcode = 'P0001'; end if;
  update public.seo_keyword_fonti set stato = p_decisione, deciso_da = public.seo_attore(p_da), deciso_il = now() where id = p_id and stato = 'in_attesa';
  if not found then raise exception 'seo: fonte inesistente o già decisa' using errcode = 'P0001'; end if;
end $$;

-- Una rigenerazione = una versione CANDIDATA con tutte le sue voci, in una transazione. La lista strategica è obbligatoria.
create or replace function public.seo_keyword_crea_versione(p_fonti text[], p_strategiche text, p_motore text, p_conteggi jsonb,
  p_confronto jsonb, p_voci jsonb, p_da text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  perform public.seo_richiedi_admin();
  if p_strategiche is null or p_strategiche !~ '^[0-9a-f]{64}$' then
    raise exception 'seo: rigenerazione senza lista strategica rifiutata' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(p_fonti) f where not exists (select 1 from public.seo_keyword_fonti k where k.id = f and k.stato = 'approvata')) then
    raise exception 'seo: il Master si genera solo da fonti approvate' using errcode = 'P0001';
  end if;
  insert into public.seo_keyword_master_versioni (generata_da, fonti, strategiche_impronta, versione_motore, conteggi, confronto)
  values (public.seo_attore(p_da), p_fonti, p_strategiche, p_motore, p_conteggi, p_confronto) returning id into v;
  insert into public.seo_keyword_voci (versione_id, id, keyword, priorita, cluster, intento, pagina, punteggio, volume, strategica, variazione,
         validazione, ricerca, dati)
  select v, x.id, x.keyword, x.priorita, x.cluster, x.intento, x.pagina, coalesce(x.punteggio, -1), x.volume, coalesce(x.strategica, false),
         x.variazione, x.validazione, coalesce(x.ricerca, ''), x.dati
    from jsonb_to_recordset(p_voci) as x(id text, keyword text, priorita text, cluster text, intento text, pagina text, punteggio integer,
                                          volume integer, strategica boolean, variazione numeric, validazione text, ricerca text, dati jsonb);
  return v;
end $$;

create or replace function public.seo_keyword_scarta_versione(p_versione bigint, p_da text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  update public.seo_keyword_master_versioni set stato = 'scartata' where id = p_versione and stato = 'candidata';
  if not found then raise exception 'seo: si scarta solo una versione candidata' using errcode = 'P0001'; end if;
end $$;

-- ═════════════════════════════ GOOGLE: CACHE E QUOTE ═════════════════════════════
-- Cache condivisa tra le istanze Vercel. «in_corso_fino» = prenotazione (lease) per la deduplicazione concorrente: una sola istanza
-- chiama Google per la stessa chiave; le altre aspettano o restituiscono il dato precedente segnalato come non aggiornato.
create table if not exists public.seo_google_cache (
  chiave text primary key check (char_length(chiave) <= 500),
  api text not null check (api in ('searchAnalytics', 'urlInspection', 'sitemaps', 'ga4')),
  dati jsonb,
  acquisito_il timestamptz,
  scade_il timestamptz,
  in_corso_fino timestamptz,
  ultimo_errore text,
  ultimo_errore_il timestamptz
);
create index if not exists seo_google_cache_scadenza_idx on public.seo_google_cache (scade_il);

-- Contatori INTERNI dei tentativi verso Google (non il consumo globale reale delle quote, che Google non espone qui).
create table if not exists public.seo_google_quote (
  giorno date not null,
  api text not null check (api in ('searchAnalytics', 'urlInspection', 'sitemaps', 'ga4')),
  tentativi integer not null default 0 check (tentativi >= 0),
  primary key (giorno, api)
);

-- Contatore atomico: true = tentativo consentito e contato; false = tetto interno raggiunto (nessuna chiamata).
create or replace function public.seo_google_consuma(p_api text, p_tetto integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  perform public.seo_richiedi_admin();
  insert into public.seo_google_quote (giorno, api, tentativi) values ((now() at time zone 'Europe/Rome')::date, p_api, 0)
  on conflict (giorno, api) do nothing;
  update public.seo_google_quote set tentativi = tentativi + 1
   where giorno = (now() at time zone 'Europe/Rome')::date and api = p_api and tentativi < p_tetto
  returning true into ok;
  return coalesce(ok, false);
end $$;

-- Prenotazione atomica di una chiave della cache (deduplicazione tra istanze): true = questa istanza chiama Google.
create or replace function public.seo_google_prenota(p_chiave text, p_api text, p_secondi integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  perform public.seo_richiedi_admin();
  insert into public.seo_google_cache (chiave, api, in_corso_fino) values (p_chiave, p_api, now() + make_interval(secs => p_secondi))
  on conflict (chiave) do update set in_corso_fino = excluded.in_corso_fino
   where public.seo_google_cache.in_corso_fino is null or public.seo_google_cache.in_corso_fino < now()
  returning true into ok;
  return coalesce(ok, false);
end $$;


create or replace function public.seo_google_scrivi(p_chiave text, p_api text, p_dati jsonb, p_acquisito timestamptz, p_scade timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  insert into public.seo_google_cache (chiave, api, dati, acquisito_il, scade_il) values (p_chiave, p_api, p_dati, p_acquisito, p_scade)
  on conflict (chiave) do update set dati = excluded.dati, acquisito_il = excluded.acquisito_il, scade_il = excluded.scade_il,
     ultimo_errore = null, ultimo_errore_il = null;
end $$;

create or replace function public.seo_google_rilascia(p_chiave text, p_errore text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  update public.seo_google_cache set in_corso_fino = null,
         ultimo_errore = coalesce(left(p_errore, 300), ultimo_errore), ultimo_errore_il = case when p_errore is null then ultimo_errore_il else now() end
   where chiave = p_chiave;
end $$;

-- ═════════════════════════════ STATO DELL'INSTALLAZIONE ═════════════════════════════
-- Per la console (sezione Configurazione), solo amministratori: ambiente dichiarato dal database e presenza di funzioni che in
-- produzione NON devono esistere. Così la verifica dopo il rilascio passa dalle connessioni vere dell'API, non solo dall'editor SQL.
create or replace function public.seo_stato_installazione() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.seo_richiedi_admin();
  return jsonb_build_object(
    'ambiente', nullif(public.seo_ambiente(), ''),
    'pulizia_collaudo_installata', exists (select 1 from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'seo_pulizia_collaudo'),
    'contenuti_collaudo', (select count(*) from public.seo_contenuti c where c.collaudo));
end $$;

-- ═════════════════════════════ SICUREZZA ═════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['seo_contenuti', 'seo_contenuti_versioni', 'seo_contenuti_eventi', 'seo_pubblicazioni', 'seo_keyword_fonti',
                           'seo_keyword_master_versioni', 'seo_keyword_voci', 'seo_google_cache', 'seo_google_quote', 'seo_impostazioni'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);   -- SOLO lettura, filtrata dalla RLS: solo amministratori
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || '_admin', t);
    execute format('drop policy if exists %I on public.%I', t || '_service', t);
    execute format('create policy %I on public.%I for all to service_role using (true) with check (true)', t || '_service', t);
  end loop;
end $$;

-- Funzioni: nessuna esecuzione da public/anon tranne le due letture pubbliche.
do $$
declare f text;
begin
  -- funzioni d'APPOGGIO senza controllo del chiamante: MAI a anon/authenticated (le usano le funzioni del CMS come proprietario)
  foreach f in array array['seo_richiedi_admin()', 'seo_richiedi_umano()', 'seo_blocca(uuid,integer)', 'seo_attore(text)', 'seo_ambiente()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['seo_cms_crea(text,text,jsonb,text,text,text,date,boolean)', 'seo_cms_salva(uuid,integer,jsonb,text,text,text)',
    'seo_cms_passa(uuid,integer,text,text,text)', 'seo_cms_pubblica(uuid,integer,integer,text,text)',
    'seo_cms_ripubblica(uuid,integer,integer,text)', 'seo_cms_ripristina(uuid,integer,integer,text)',
    'seo_cms_archivia(uuid,integer,text,text,text)', 'seo_cms_esito_pubblicazione(bigint,text,text,text,text)',
    'seo_keyword_attiva(bigint,text)', 'seo_google_consuma(text,integer)', 'seo_google_prenota(text,text,integer)',
    'seo_google_scrivi(text,text,jsonb,timestamptz,timestamptz)', 'seo_google_rilascia(text,text)',
    'seo_keyword_carica_fonte(jsonb,bytea,text)',
    'seo_keyword_decidi_fonte(text,text,text)', 'seo_keyword_crea_versione(text[],text,text,jsonb,jsonb,jsonb,text)',
    'seo_keyword_scarta_versione(bigint,text)', 'seo_stato_installazione()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['seo_cms_pubblicato(text)', 'seo_cms_elenco_pubblicati()'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
do $$
declare q text;
begin
  for q in select pg_get_serial_sequence('public.' || t, 'id') from unnest(array['seo_contenuti_eventi', 'seo_pubblicazioni', 'seo_keyword_master_versioni']) t loop
    execute format('revoke all on sequence %s from public, anon, authenticated', q);
    execute format('grant usage, select on sequence %s to service_role', q);
  end loop;
end $$;
revoke all on function public.seo_vieta_modifica() from public, anon, authenticated;
revoke all on function public.seo_impostazioni_bloccate() from public, anon, authenticated;
revoke all on function public.seo_pubblicazioni_solo_esito() from public, anon, authenticated;
