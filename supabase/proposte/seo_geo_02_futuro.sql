-- PROPOSTA SEO & GEO · MODULI FUTURI (FASE 08 BIS) — NON APPLICATA, NEMMENO NECESSARIA ADESSO.
-- Separata di proposito dalla parte operativa (seo_geo_01_operativa.sql): GEO Intelligence, Competitor Intelligence e motore
-- multiagente sono solo contratti (src/lib/seo-console/futuro.ts) e non hanno ancora né dati né processi. Si applicherà solo
-- quando uno di questi moduli verrà autorizzato, con il suo budget. Collaudata sintatticamente sul Supabase locale isolato.
-- Stesse regole: RLS forzata, solo amministratori (is_admin) e service_role, nessuna FK sulle colonne di audit, nessun cron.

create table if not exists public.seo_job_agenti (
  id uuid primary key default gen_random_uuid(),
  agente text not null,
  contenuto_id uuid references public.seo_contenuti (id) on delete restrict,
  ingresso jsonb not null,
  uscita jsonb,
  stato text not null check (stato in ('in_coda', 'in_esecuzione', 'completato', 'fallito', 'annullato', 'in_attesa_di_revisione')),
  tentativi integer not null default 0,
  errore text,
  costo_stimato_usd numeric(10, 4) not null default 0,
  costo_effettivo_usd numeric(10, 4),
  versione_agente text not null,
  creato_da text not null,
  creato_il timestamptz not null default now()
);
create index if not exists seo_job_agenti_coda_idx on public.seo_job_agenti (stato, creato_il);

create table if not exists public.seo_geo_osservazioni (
  id uuid primary key default gen_random_uuid(),
  domanda text not null,
  motore text not null,
  modello text,
  il timestamptz not null,
  testo_risposta text not null,
  cita_omnia boolean not null,
  url_citati text[] not null default '{}',
  concorrenti_citati text[] not null default '{}',
  contesto text not null
);

create table if not exists public.seo_concorrenti (
  id text primary key,
  nome text not null,
  domini text[] not null,
  note text,
  rilevato_il date not null
);
create table if not exists public.seo_concorrenti_rilevazioni (
  id bigint generated always as identity primary key,
  concorrente_id text not null references public.seo_concorrenti (id) on delete restrict,
  fonte text not null check (fonte in ('sitemap pubblica', 'pagina pubblica')),
  url text not null,
  famiglia text,
  rilevato_il timestamptz not null
);

do $$
declare t text;
begin
  foreach t in array array['seo_job_agenti', 'seo_geo_osservazioni', 'seo_concorrenti', 'seo_concorrenti_rilevazioni'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);   -- sola lettura (scritture future solo tramite funzioni)
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_admin())', t || '_admin', t);
    execute format('drop policy if exists %I on public.%I', t || '_service', t);
    execute format('create policy %I on public.%I for all to service_role using (true) with check (true)', t || '_service', t);
  end loop;
end $$;
revoke all on sequence public.seo_concorrenti_rilevazioni_id_seq from public, anon, authenticated;
grant usage, select on sequence public.seo_concorrenti_rilevazioni_id_seq to service_role;
