-- Sospensione di un account OMNIA AI dalla console.
--
-- Una riga = una sospensione del cliente (il TITOLARE dell'abbonamento), con il motivo scritto dall'amministratore.
-- Finché la riga è «in corso» (riattivato_il vuoto) il titolare e TUTTI i suoi Uffici Gare, entrando nell'area
-- riservata, vedono soltanto una pagina con il motivo; al titolare resta aperta solo la pagina «Abbonamento».
-- La sospensione non si cancella: si chiude con la riattivazione (riattivato_il), così resta traccia di chi
-- l'ha messa, perché, e di chi l'ha tolta. Al più UNA sospensione in corso per cliente (indice unico parziale).
--
-- Migrazione ADDITIVA e idempotente: una tabella nuova, nessun dato toccato. Leggibile e scrivibile solo dalla
-- chiave di servizio (console e server): il cliente non la legge direttamente, riceve solo il motivo dal server.
-- Il codice nuovo, se la tabella manca, si comporta come prima (nessuno è sospeso): si può eseguire prima o dopo
-- il deploy, ma la console può sospendere solo DOPO averla eseguita.

create table if not exists public.omnia_ai_sospensioni (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  motivo text not null check (char_length(btrim(motivo)) between 1 and 1000),
  sospeso_il timestamptz not null default now(),
  sospeso_da_email text not null,
  riattivato_il timestamptz,
  riattivato_da_email text,
  constraint omnia_ai_sospensioni_riattivazione check ((riattivato_il is null) = (riattivato_da_email is null)),
  constraint omnia_ai_sospensioni_date check (riattivato_il is null or riattivato_il >= sospeso_il)
);

-- una sola sospensione in corso per cliente: due clic contemporanei sulla console non ne creano due
create unique index if not exists omnia_ai_sospensioni_una_in_corso on public.omnia_ai_sospensioni (user_id) where riattivato_il is null;
create index if not exists omnia_ai_sospensioni_utente_idx on public.omnia_ai_sospensioni (user_id, sospeso_il desc);

alter table public.omnia_ai_sospensioni enable row level security;
-- nessuna regola per anon/authenticated: la tabella è solo del server
revoke all on public.omnia_ai_sospensioni from anon, authenticated;
grant select, insert, update on public.omnia_ai_sospensioni to service_role;

comment on table public.omnia_ai_sospensioni is
  'Sospensioni degli account OMNIA AI decise dalla console: con riattivato_il vuoto il titolare e i suoi Uffici Gare vedono solo il motivo (il titolare anche la pagina Abbonamento).';
