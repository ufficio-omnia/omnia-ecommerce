-- Offerta dedicata «piattaforma + pacchetti di gare», creata dalla console per un cliente senza abbonamento.
--
--   1. omnia_ai_offerte_piattaforma: l'abbonamento mensile di SOLO ingresso alla piattaforma (opportunità comprese), a un prezzo dedicato.
--      Le funzioni sono quelle del «piano di riferimento» scelto dalla console (starter / professional / enterprise), ma le gare incluse
--      ogni mese sono ZERO: le gare si usano solo dai pacchetti. Una sola offerta aperta per cliente; acquistata = legata all'abbonamento
--      Stripe (stripe_subscription_id), che si rinnova ogni mese al solo prezzo della piattaforma.
--   2. omnia_ai_pacchetti_gare: i pacchetti di gare riservati al cliente (N gare a un prezzo deciso dalla console), quanti se ne vuole.
--      Clausola: il PRIMO abbonamento si attiva solo insieme all'acquisto di un pacchetto (stesso pagamento Stripe). Dopo, il cliente
--      compra da solo il pacchetto che vuole fra quelli aperti. Un pacchetto «ripetibile» resta acquistabile finché la console non lo
--      revoca (o scade); uno «una sola volta» si chiude al primo acquisto.
--   3. Le gare acquistate vanno nel saldo crediti (public.credits, come i pacchetti di listino): non scadono a fine mese, si consumano una
--      per gara, si estinguono alla cessazione dell'abbonamento. Il registro delle ricariche (omnia_ai_credit_purchases) ricorda da quale
--      pacchetto viene l'acquisto.
--
-- Righe mai cancellate (resta la storia di cosa è stato offerto, a chi, da chi). I prezzi li legge il server al momento del pagamento:
-- il browser non li decide.
--
-- PERMESSI. Le legge e le scrive solo il server (chiave di servizio): nessun permesso ai ruoli utente. Additiva e idempotente.
-- Prima di questa migrazione il codice non mostra e non vende offerte dedicate (tutto il resto funziona come prima).

create table if not exists public.omnia_ai_offerte_piattaforma (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  -- le funzioni della piattaforma (copertina, servizi, revisione...) sono quelle di questo piano; le gare incluse sono comunque zero
  piano_base text not null check (piano_base in ('starter', 'professional', 'enterprise')),
  -- canone mensile della sola piattaforma (IVA inclusa), anche ai rinnovi
  prezzo_centesimi integer not null check (prezzo_centesimi between 100 and 10000000),
  -- nota interna della console (mai mostrata al cliente)
  nota text check (nota is null or char_length(nota) <= 500),
  stato text not null default 'attiva' check (stato in ('attiva', 'acquistata', 'revocata')),
  creata_il timestamptz not null default now(),
  creata_da_email text not null,
  chiusa_il timestamptz,
  chiusa_da_email text,
  acquistata_il timestamptz,
  stripe_subscription_id text
);

create unique index if not exists omnia_ai_offerte_piattaforma_una_aperta
  on public.omnia_ai_offerte_piattaforma (user_id)
  where stato = 'attiva';

create index if not exists omnia_ai_offerte_piattaforma_abbonamento_idx
  on public.omnia_ai_offerte_piattaforma (stripe_subscription_id)
  where stripe_subscription_id is not null;

alter table public.omnia_ai_offerte_piattaforma enable row level security;
grant select, insert, update on public.omnia_ai_offerte_piattaforma to service_role;

create table if not exists public.omnia_ai_pacchetti_gare (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  gare integer not null check (gare between 1 and 500),
  -- prezzo totale del pacchetto (IVA inclusa)
  prezzo_centesimi integer not null check (prezzo_centesimi between 100 and 10000000),
  -- true: resta acquistabile dopo ogni acquisto; false: si chiude al primo
  ripetibile boolean not null default true,
  -- ultimo giorno in cui si può comprare (vuoto = senza scadenza)
  scade_il date,
  nota text check (nota is null or char_length(nota) <= 500),
  stato text not null default 'attivo' check (stato in ('attivo', 'acquistato', 'revocato')),
  creato_il timestamptz not null default now(),
  creato_da_email text not null,
  chiuso_il timestamptz,
  chiuso_da_email text,
  acquisti integer not null default 0 check (acquisti >= 0),
  ultimo_acquisto_il timestamptz
);

create index if not exists omnia_ai_pacchetti_gare_utente_idx
  on public.omnia_ai_pacchetti_gare (user_id, stato);

alter table public.omnia_ai_pacchetti_gare enable row level security;
grant select, insert, update on public.omnia_ai_pacchetti_gare to service_role;

-- Registro delle ricariche: un acquisto può venire da un pacchetto dedicato.
alter table public.omnia_ai_credit_purchases
  add column if not exists pacchetto_gare_id uuid references public.omnia_ai_pacchetti_gare (id) on delete set null;

alter table public.omnia_ai_credit_purchases
  drop constraint if exists omnia_ai_credit_purchases_pacchetto_check;
alter table public.omnia_ai_credit_purchases
  add constraint omnia_ai_credit_purchases_pacchetto_check
  check (pacchetto in ('singola', 'pacchetto5', 'dedicato'));

notify pgrst, 'reload schema';
