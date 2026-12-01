-- PROPOSTA (FASE 08, 01/12/2026) — NON APPLICATA. Da esaminare prima di qualsiasi esecuzione.
-- Volutamente FUORI da supabase/migrations/: nessuno strumento la applica per errore. Se approvata, diventerà una migrazione numerata
-- (e andrà aggiunta alle liste delle verifiche delle migrazioni del sito, come le altre).
--
-- Schema della sezione SEO & GEO della console (tabelle public.seo_*: nessuno schema nuovo da esporre in PostgREST): CMS (contenuti, versioni, eventi), archivio delle keyword, cache dei dati Google,
-- motore multiagente (job), GEO e concorrenti. Principi:
--  * RLS attiva su tutto e NESSUNA policy per anon/authenticated: si legge e si scrive solo con la service role dalle azioni del server
--    della console, dopo richiediAdminAzione() (regola di accesso della console). I clienti non vedono mai queste tabelle.
--  * GRANT espliciti solo a service_role (memoria di progetto: le tabelle RLS nuove richiedono GRANT espliciti).
--  * Niente FK su colonne di audit (memoria di progetto: FK ambigue rompono gli embed di PostgREST).
--  * Indici per le letture paginate della console; nessun trigger costoso; nessuna scrittura automatica (nessun cron).


-- ───── CMS ─────
create table if not exists public.seo_contenuti (
  id text primary key,
  url text not null unique check (url ~ '^/[a-z0-9-]+(/[a-z0-9-]+)*$'),
  tipo text not null,
  cluster text not null,
  keyword_principale text not null,
  keyword_secondarie text[] not null default '{}',
  intento text not null,
  title text not null,
  description text not null,
  h1 text not null,
  canonical text not null,
  genitore text,
  priorita text not null check (priorita in ('P1','P2','P3')),
  navigazione jsonb,
  collegamenti text[] not null default '{}',
  fonti jsonb not null default '[]',
  contenuto jsonb not null,               -- blocchi strutturati, mai HTML (sanitizza.ts)
  stato text not null check (stato in ('pianificato','bozza','verifica','in_approvazione','approvato','pubblicato','da_aggiornare','archiviato')),
  data_prevista date,
  versione integer not null default 1,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now(),
  pubblicato_il date
);
create index if not exists seo_contenuti_stato_idx on public.seo_contenuti (stato, aggiornato_il desc);

create table if not exists public.seo_contenuti_versioni (
  contenuto_id text not null references public.seo_contenuti(id) on delete cascade,
  numero integer not null,
  il timestamptz not null default now(),
  da text not null,                        -- «amministratore <email>» o «agente <id>»: testo di audit, senza FK
  stato text not null,
  motivo text not null,
  dati jsonb not null,
  primary key (contenuto_id, numero)
);

create table if not exists public.seo_contenuti_eventi (
  id bigint generated always as identity primary key,
  contenuto_id text not null references public.seo_contenuti(id) on delete cascade,
  il timestamptz not null default now(),
  da text not null,
  azione text not null,
  da_stato text,
  a_stato text,
  nota text
);
create index if not exists seo_contenuti_eventi_idx on public.seo_contenuti_eventi (contenuto_id, il desc);

-- ───── Keyword (archivio a regime: oggi è la cartella SEO_GEO_GROWTH_ENGINE/keyword-intelligence) ─────
create table if not exists public.seo_keyword_fonti (
  id text primary key,                     -- es. kp-2026-11-30-01
  nome_file text not null,
  checksum_sha256 text not null unique,    -- nessun file importato due volte
  provenienza text not null,
  gruppo_ricerca text not null,
  acquisita_il date not null,
  periodo_da text, periodo_a text,
  righe integer not null,
  codifica text, separatore text,
  anomalie text[] not null default '{}',
  stato text not null check (stato in ('in_attesa','approvata','scartata')),
  deciso_da text, deciso_il timestamptz
);
create table if not exists public.seo_keyword_master (
  id text primary key,
  keyword text not null,
  dati jsonb not null,                     -- scheda completa del motore (varianti con volumi propri, MAI sommati)
  priorita text not null, cluster text not null, intento text not null,
  pagina_associata text, punteggio integer,
  generato_il timestamptz not null
);
create index if not exists seo_keyword_master_filtri_idx on public.seo_keyword_master (priorita, cluster, intento);

-- ───── Cache dei dati Google (aggiornata solo a mano dalla console) ─────
create table if not exists public.seo_cache_google (
  chiave text primary key,                 -- es. gsc:sa:<proprietà>:<da>:<a>:<dimensioni>
  api text not null check (api in ('searchAnalytics','urlInspection','sitemaps','ga4')),
  dati jsonb not null,
  acquisito_il timestamptz not null,
  scade_il timestamptz not null
);
create table if not exists public.seo_quote_google (
  giorno date not null, api text not null, chiamate integer not null default 0,
  primary key (giorno, api)
);

-- ───── Motore multiagente, GEO, concorrenti (predisposti, inattivi) ─────
create table if not exists public.seo_job_agenti (
  id text primary key, agente text not null, contenuto_id text,
  ingresso jsonb not null, uscita jsonb,
  stato text not null check (stato in ('in_coda','in_esecuzione','completato','fallito','annullato','in_attesa_di_revisione')),
  tentativi integer not null default 0, errore text,
  costo_stimato_usd numeric(10,4) not null default 0, costo_effettivo_usd numeric(10,4),
  versione_agente text not null, creato_da text not null, creato_il timestamptz not null default now()
);
create table if not exists public.seo_geo_osservazioni (
  id text primary key, prompt text not null, motore text not null, modello text, il timestamptz not null,
  testo_risposta text not null, cita_omnia boolean not null, url_citati text[] not null default '{}',
  concorrenti_citati text[] not null default '{}', contesto text not null
);
create table if not exists public.seo_concorrenti (
  id text primary key, nome text not null, domini text[] not null, note text, rilevato_il date not null
);
create table if not exists public.seo_concorrenti_rilevazioni (
  id bigint generated always as identity primary key, concorrente_id text not null references public.seo_concorrenti(id),
  fonte text not null check (fonte in ('sitemap pubblica','pagina pubblica')), url text not null, famiglia text, rilevato_il timestamptz not null
);

-- ───── Sicurezza ─────
do $$
declare t text;
begin
  foreach t in array array['seo_contenuti','seo_contenuti_versioni','seo_contenuti_eventi','seo_keyword_fonti','seo_keyword_master','seo_cache_google','seo_quote_google','seo_job_agenti','seo_geo_osservazioni','seo_concorrenti','seo_concorrenti_rilevazioni'] loop
    execute format('alter table public.seo_%I enable row level security', t);
    execute format('revoke all on public.seo_%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.seo_%I to service_role', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role; -- già concesso di norma; ripetuto per chiarezza
