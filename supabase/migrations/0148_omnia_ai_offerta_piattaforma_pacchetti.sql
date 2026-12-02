-- Offerta dedicata «piattaforma + pacchetti di gare», creata dalla console per un cliente senza abbonamento.
--
--   1. omnia_ai_offerte_piattaforma: l'abbonamento mensile di SOLO ingresso alla piattaforma (opportunità comprese), a un prezzo dedicato,
--      con ZERO gare incluse ogni mese: le gare si usano solo dai pacchetti. Una sola offerta aperta per cliente; acquistata = legata
--      all'abbonamento Stripe (stripe_subscription_id), che si rinnova ogni mese al solo prezzo della piattaforma.
--   2. omnia_ai_pacchetti_gare: i pacchetti di gare riservati al cliente (N gare a un prezzo deciso dalla console), quanti se ne vuole,
--      ognuno con o senza la copertina della relazione tecnica e il piano di lavoro compresi (N copertine / N piani di lavoro, uno per
--      gara). Clausola: il PRIMO abbonamento si attiva solo insieme all'acquisto di un pacchetto (stesso pagamento Stripe). Dopo, il
--      cliente compra da solo il pacchetto che vuole fra quelli aperti. Un pacchetto «ripetibile» resta acquistabile finché la console
--      non lo revoca (o scade); uno «una sola volta» si chiude al primo acquisto.
--   3. All'acquisto (funzione omnia_ai_pacchetto_gare_accredita, una transazione sola, una volta sola per sessione Stripe):
--      - le gare vanno nel saldo crediti (public.credits, come i pacchetti di listino): non scadono a fine mese, si consumano una per
--        gara, si estinguono alla cessazione dell'abbonamento; il registro delle ricariche (omnia_ai_credit_purchases) ricorda il pacchetto;
--      - copertine e piani di lavoro compresi vanno nei saldi prepagati dei servizi (omnia_ai_pacchetti_saldi, 0104/0130), con un
--        movimento che dice da quale pacchetto vengono: si usano una per gara come le unità di ogni pacchetto di servizi e si estinguono
--        anch'essi alla cessazione.
--
-- Righe mai cancellate (resta la storia di cosa è stato offerto, a chi, da chi). I prezzi li legge il server al momento del pagamento:
-- il browser non li decide.
--
-- PERMESSI. Le legge e le scrive solo il server (chiave di servizio): nessun permesso ai ruoli utente. Additiva e idempotente; richiede
-- le migrazioni 0058 (registro ricariche), 0104 e 0130 (saldi dei servizi con la copertina).
-- Prima di questa migrazione il codice non mostra e non vende offerte dedicate (tutto il resto funziona come prima).

create table if not exists public.omnia_ai_offerte_piattaforma (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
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
  -- servizi compresi: una copertina / un piano di lavoro per ogni gara del pacchetto
  include_copertina boolean not null default false,
  include_piano_lavoro boolean not null default false,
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

-- Accredito di un pacchetto pagato, tutto o niente. Ritorna le gare accreditate; 0 se questa sessione Stripe era già stata accreditata
-- (evento ripetuto); -1 se il pacchetto non è di questo cliente. Gare e servizi compresi si leggono dal pacchetto, mai dal chiamante.
create or replace function public.omnia_ai_pacchetto_gare_accredita(p_user uuid, p_pacchetto uuid, p_sessione text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pac public.omnia_ai_pacchetti_gare%rowtype;
  v_righe integer;
  v_saldo integer;
  v_servizio text;
begin
  select * into v_pac from public.omnia_ai_pacchetti_gare where id = p_pacchetto and user_id = p_user for update;
  if not found then return -1; end if;

  insert into public.omnia_ai_credit_purchases (user_id, pacchetto, crediti, importo_centesimi, stripe_session_id, pacchetto_gare_id)
  values (p_user, 'dedicato', v_pac.gare, v_pac.prezzo_centesimi, p_sessione, v_pac.id)
  on conflict (stripe_session_id) do nothing;
  get diagnostics v_righe = row_count;
  if v_righe = 0 then return 0; end if;

  insert into public.credits as c (user_id, balance)
  values (p_user, v_pac.gare)
  on conflict (user_id) do update set balance = c.balance + excluded.balance, updated_at = now();

  foreach v_servizio in array array['copertina', 'piano_lavoro'] loop
    if (v_servizio = 'copertina' and v_pac.include_copertina) or (v_servizio = 'piano_lavoro' and v_pac.include_piano_lavoro) then
      insert into public.omnia_ai_pacchetti_saldi as s (user_id, servizio, saldo, aggiornato_il)
      values (p_user, v_servizio, v_pac.gare, now())
      on conflict (user_id, servizio) do update set saldo = s.saldo + excluded.saldo, aggiornato_il = now()
      returning s.saldo into v_saldo;

      insert into public.omnia_ai_pacchetti_movimenti (user_id, servizio, tipo, delta, saldo_dopo, motivo, eseguito_da)
      values (p_user, v_servizio, 'rettifica', v_pac.gare, v_saldo, 'Compreso nel pacchetto di ' || v_pac.gare || ' gare', 'pacchetto di gare ' || v_pac.id);
    end if;
  end loop;

  update public.omnia_ai_pacchetti_gare
  set acquisti = acquisti + 1,
      ultimo_acquisto_il = now(),
      stato = case when ripetibile then stato else 'acquistato' end,
      chiuso_il = case when ripetibile then chiuso_il else now() end
  where id = v_pac.id;

  return v_pac.gare;
end;
$$;

revoke all on function public.omnia_ai_pacchetto_gare_accredita(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.omnia_ai_pacchetto_gare_accredita(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
