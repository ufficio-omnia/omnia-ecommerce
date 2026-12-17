-- 0155 — Gestione Demo: promemoria delle demo prenotate su Google Calendar e registro verificabile delle cinque comunicazioni.
--
-- NON ESEGUITA. Numero da confermare prima del rilascio (ultima numerata sul ramo principale: 0154). Da applicare prima allo staging e
-- poi alla produzione SOLO con l'approvazione esplicita del titolare. È puramente ADDITIVA: nuove tabelle con prefisso demo_pm_, un
-- bucket privato, tre funzioni. Non tocca le tabelle del tracciamento (demo_leads, demo_prenotazioni, demo_sync_stato, …) né altro.
--
-- Sicurezza: RLS attiva su tutte le tabelle e NESSUNA policy; permessi solo a service_role (la console legge e scrive dal server, dopo il
-- controllo dell'amministratore). I registri (versioni, eventi, evidenze, audit) sono SOLO-AGGIUNTE: un trigger rifiuta ogni modifica e
-- ogni cancellazione, salvo la procedura di conservazione demo_pm_conservazione() (che lo dichiara nella transazione e lascia traccia).
-- Nelle comunicazioni il contenuto trasmesso, gli identificativi del provider e gli orari di invio, una volta scritti, non cambiano più;
-- e una comunicazione già inoltrata a Resend non può tornare «programmata» (nessun secondo invio, anche oltre le 24 ore della chiave
-- di idempotenza del provider).

-- ── Impostazioni (una riga) ─────────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.demo_pm_impostazioni (
  id smallint primary key default 1 check (id = 1),
  modulo_attivo boolean not null default false,
  invii_attivi boolean not null default false,
  dry_run boolean not null default true,
  arresto_emergenza boolean not null default false,
  solo_destinatari_autorizzati boolean not null default true,
  identificazione_verificata boolean not null default false,
  promemoria_per_prenotazioni_dal timestamptz,
  conservazione_mesi integer not null default 24 check (conservazione_mesi between 6 and 120),
  aggiornate_il timestamptz,
  aggiornate_da text
);
insert into public.demo_pm_impostazioni (id) values (1) on conflict (id) do nothing;

-- ── Stato della sincronizzazione e blocco del cron (una riga) ───────────────────────────────────────────────────────────────────
create table if not exists public.demo_pm_stato (
  id smallint primary key default 1 check (id = 1),
  sync_token text,
  ultima_sync_il timestamptz,
  ultima_sync_riuscita_il timestamptz,
  ultimo_errore text,
  blocco_fino_a timestamptz,
  ultimo_giro_il timestamptz,
  ultimo_giro_esito jsonb,
  ultima_verifica_google_il timestamptz
);
insert into public.demo_pm_stato (id) values (1) on conflict (id) do nothing;

-- ── Appuntamenti (uno per evento del calendario) ────────────────────────────────────────────────────────────────────────────────
create table if not exists public.demo_pm_appuntamenti (
  id uuid primary key default gen_random_uuid(),
  calendar_id text not null,
  calendar_event_id text not null,
  stato text not null check (stato in ('confermato', 'annullato')),
  versione integer not null default 1 check (versione >= 1),
  inizio timestamptz not null,
  fine timestamptz,
  durata_minuti integer,
  titolo text,
  meet_link text,
  problema_meet text,
  destinatario_email text,
  destinatario_nome text,
  problema_destinatario text,
  prenotato_il timestamptz,
  aggiornato_google_il timestamptz,
  origine text not null check (origine in ('sincronizzazione', 'storico')),
  prova boolean not null default false,
  esito_commerciale text not null default 'da_definire' check (esito_commerciale in ('da_definire', 'effettuata', 'mancata_presentazione', 'annullata', 'da_riprogrammare')),
  esito_aggiornato_il timestamptz,
  esito_aggiornato_da text,
  note_interne text check (char_length(note_interne) <= 4000),
  acquisito_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now(),
  unique (calendar_id, calendar_event_id),
  check (meet_link is null or meet_link like 'https://meet.google.com/%')
);
create index if not exists demo_pm_appuntamenti_inizio on public.demo_pm_appuntamenti (inizio);

-- ── Versioni dell'appuntamento (solo aggiunte): orario, link e destinatario di ogni versione ──────────────────────────────────────
create table if not exists public.demo_pm_versioni (
  id bigserial primary key,
  appuntamento_id uuid not null references public.demo_pm_appuntamenti (id) on delete cascade,
  versione integer not null,
  stato text not null,
  inizio timestamptz,
  fine timestamptz,
  meet_link text,
  destinatario_email text,
  destinatario_nome text,
  motivo text not null,
  rilevata_il timestamptz not null default now(),
  unique (appuntamento_id, versione)
);

-- ── Comunicazioni: le cinque per ogni versione (01 conferma Google, 02-05 promemoria) + gli invii di prova dei modelli ────────────
create table if not exists public.demo_pm_comunicazioni (
  id uuid primary key default gen_random_uuid(),
  appuntamento_id uuid references public.demo_pm_appuntamenti (id) on delete cascade,
  versione integer not null default 1,
  tipo text not null check (tipo in ('conferma_google', 'promemoria_24h', 'promemoria_12h', 'promemoria_3h', 'promemoria_15m')),
  sistema text not null check (sistema in ('google_calendar', 'resend')),
  mittente text,
  destinatario_email text,
  destinatario_nome text,
  programmata_per timestamptz,
  finestra_fino timestamptz,
  stato text not null check (stato in ('programmata', 'sospesa', 'in_invio', 'accettata', 'inviata', 'consegnata', 'non_recapitata', 'rifiutata', 'incerta', 'annullata', 'non_applicabile', 'non_inviata', 'simulata', 'gestita_da_google')),
  motivo text,
  tentativi integer not null default 0 check (tentativi >= 0 and tentativi <= 20),
  chiave_idempotenza text unique,
  oggetto text,
  html text,
  testo text,
  meet_link text,
  primo_tentativo_il timestamptz,
  ultimo_tentativo_il timestamptz,
  accettata_il timestamptz,
  inviata_il timestamptz,
  consegnata_il timestamptz,
  ritardo_segnalato_il timestamptz,
  esito_finale_il timestamptz,
  resend_id text unique,
  message_id text,
  ultimo_errore text,
  livello_evidenza text not null default 'nessuna' check (livello_evidenza in ('webhook_provider', 'registro_provider', 'risposta_api', 'audit_google', 'manuale', 'nessuna')),
  prova boolean not null default false,
  simulata boolean not null default false,
  creata_il timestamptz not null default now(),
  aggiornata_il timestamptz not null default now(),
  -- una sola comunicazione per tipo e versione dello stesso appuntamento (vincolo che impedisce i doppioni di pianificazione)
  unique (appuntamento_id, versione, tipo),
  check (appuntamento_id is not null or prova),
  check ((tipo = 'conferma_google') = (sistema = 'google_calendar')),
  check (sistema = 'resend' or stato in ('gestita_da_google', 'non_applicabile')),
  check (meet_link is null or meet_link like 'https://meet.google.com/%')
);
create index if not exists demo_pm_comunicazioni_dovute on public.demo_pm_comunicazioni (programmata_per) where stato in ('programmata', 'sospesa');
create index if not exists demo_pm_comunicazioni_appuntamento on public.demo_pm_comunicazioni (appuntamento_id);

create or replace function public.demo_pm_comunicazioni_regole() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('omnia.demo_pm_conservazione', true), '') = 'on' then return old; end if;
    raise exception 'demo_pm_comunicazioni: le comunicazioni non si cancellano (solo con la procedura di conservazione)';
  end if;
  if new.id <> old.id or new.appuntamento_id is distinct from old.appuntamento_id or new.versione <> old.versione or new.tipo <> old.tipo
     or new.sistema <> old.sistema or new.programmata_per is distinct from old.programmata_per or new.prova <> old.prova then
    raise exception 'demo_pm_comunicazioni: identità della comunicazione immutabile';
  end if;
  -- contenuto e destinatario congelati dal momento in cui sono stati scritti (riserva dell'invio)
  if old.html is not null and (new.html is distinct from old.html or new.testo is distinct from old.testo or new.oggetto is distinct from old.oggetto
     or new.meet_link is distinct from old.meet_link or new.destinatario_email is distinct from old.destinatario_email or new.mittente is distinct from old.mittente) then
    raise exception 'demo_pm_comunicazioni: il contenuto trasmesso non si modifica';
  end if;
  if old.chiave_idempotenza is not null and new.chiave_idempotenza is distinct from old.chiave_idempotenza then
    raise exception 'demo_pm_comunicazioni: chiave di idempotenza immutabile';
  end if;
  if (old.resend_id is not null and new.resend_id is distinct from old.resend_id)
     or (old.message_id is not null and new.message_id is distinct from old.message_id)
     or (old.accettata_il is not null and new.accettata_il is distinct from old.accettata_il)
     or (old.inviata_il is not null and new.inviata_il is distinct from old.inviata_il)
     or (old.consegnata_il is not null and new.consegnata_il is distinct from old.consegnata_il)
     or (old.primo_tentativo_il is not null and new.primo_tentativo_il is distinct from old.primo_tentativo_il) then
    raise exception 'demo_pm_comunicazioni: identificativi e orari del provider immutabili';
  end if;
  -- una comunicazione già inoltrata (o forse inoltrata) a Resend non torna mai in attesa: nessun secondo invio
  if old.stato in ('in_invio', 'accettata', 'inviata', 'consegnata', 'non_recapitata', 'incerta') and new.stato in ('programmata', 'sospesa') then
    raise exception 'demo_pm_comunicazioni: una comunicazione inoltrata non torna in attesa';
  end if;
  -- gli stati conclusivi senza invio restano tali
  if old.stato in ('annullata', 'non_applicabile', 'non_inviata', 'simulata', 'rifiutata', 'gestita_da_google') and new.stato <> old.stato then
    raise exception 'demo_pm_comunicazioni: stato conclusivo immutabile';
  end if;
  if new.tentativi < old.tentativi then raise exception 'demo_pm_comunicazioni: il numero di tentativi non diminuisce'; end if;
  new.aggiornata_il := now();
  return new;
end $$;
drop trigger if exists demo_pm_comunicazioni_regole on public.demo_pm_comunicazioni;
create trigger demo_pm_comunicazioni_regole before update or delete on public.demo_pm_comunicazioni for each row execute function public.demo_pm_comunicazioni_regole();

-- ── Registro degli eventi (solo aggiunte): tentativi, risposte API, webhook, consultazioni, audit Google, annullamenti ──────────────
create table if not exists public.demo_pm_eventi (
  id bigserial primary key,
  comunicazione_id uuid references public.demo_pm_comunicazioni (id) on delete cascade,
  appuntamento_id uuid references public.demo_pm_appuntamenti (id) on delete cascade,
  tipo text not null,
  fonte text not null check (fonte in ('sistema', 'resend_api', 'resend_webhook', 'resend_registro', 'google_calendar', 'google_reports', 'amministratore')),
  id_esterno text unique, -- svix-id del webhook di Resend, o identificativo univoco dell'attività di audit Google: nessun doppione
  dati jsonb not null default '{}'::jsonb,
  occorso_il timestamptz not null,
  registrato_il timestamptz not null default now(),
  registrato_da text,
  impronta text not null
);
create index if not exists demo_pm_eventi_comunicazione on public.demo_pm_eventi (comunicazione_id);

-- ── Evidenze documentali (solo aggiunte): file o identificativi caricati dall'amministratore ─────────────────────────────────────
create table if not exists public.demo_pm_evidenze (
  id uuid primary key default gen_random_uuid(),
  comunicazione_id uuid not null references public.demo_pm_comunicazioni (id) on delete cascade,
  tipo text not null check (tipo in ('eml', 'screenshot', 'esportazione_log', 'message_id', 'documento', 'altro')),
  descrizione text not null check (char_length(descrizione) between 3 and 2000),
  provenienza text not null check (char_length(provenienza) between 3 and 500),
  identificativo_messaggio text check (char_length(identificativo_messaggio) <= 500),
  percorso_file text,
  nome_file text,
  mime text,
  dimensione integer,
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  caricata_da_id uuid,
  caricata_da_email text not null,
  caricata_il timestamptz not null default now(),
  manuale boolean not null default true,
  check (percorso_file is not null or identificativo_messaggio is not null)
);

-- ── Audit delle operazioni amministrative (solo aggiunte) ─────────────────────────────────────────────────────────────────────────
create table if not exists public.demo_pm_audit (
  id bigserial primary key,
  quando timestamptz not null default now(),
  chi_id uuid,
  chi_email text not null,
  azione text not null,
  dettagli jsonb not null default '{}'::jsonb
);

create or replace function public.demo_pm_solo_aggiunte() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('omnia.demo_pm_conservazione', true), '') = 'on' then return old; end if;
  raise exception '%: registro solo-aggiunte (né modifiche né cancellazioni)', tg_table_name;
end $$;
drop trigger if exists demo_pm_versioni_solo_aggiunte on public.demo_pm_versioni;
create trigger demo_pm_versioni_solo_aggiunte before update or delete on public.demo_pm_versioni for each row execute function public.demo_pm_solo_aggiunte();
drop trigger if exists demo_pm_eventi_solo_aggiunte on public.demo_pm_eventi;
create trigger demo_pm_eventi_solo_aggiunte before update or delete on public.demo_pm_eventi for each row execute function public.demo_pm_solo_aggiunte();
drop trigger if exists demo_pm_evidenze_solo_aggiunte on public.demo_pm_evidenze;
create trigger demo_pm_evidenze_solo_aggiunte before update or delete on public.demo_pm_evidenze for each row execute function public.demo_pm_solo_aggiunte();
drop trigger if exists demo_pm_audit_solo_aggiunte on public.demo_pm_audit;
create trigger demo_pm_audit_solo_aggiunte before update or delete on public.demo_pm_audit for each row execute function public.demo_pm_solo_aggiunte();

-- Gli appuntamenti si cancellano solo con la procedura di conservazione (le cancellazioni a cascata porterebbero via il registro).
create or replace function public.demo_pm_appuntamenti_no_delete() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('omnia.demo_pm_conservazione', true), '') = 'on' then return old; end if;
  raise exception 'demo_pm_appuntamenti: gli appuntamenti non si cancellano (solo con la procedura di conservazione)';
end $$;
drop trigger if exists demo_pm_appuntamenti_no_delete on public.demo_pm_appuntamenti;
create trigger demo_pm_appuntamenti_no_delete before delete on public.demo_pm_appuntamenti for each row execute function public.demo_pm_appuntamenti_no_delete();

-- ── Conservazione: cancella gli appuntamenti conclusi da più di N mesi (impostazione) con tutto il loro registro ──────────────────
-- Unico modo di cancellare. Lascia una riga di audit con il numero di righe tolte. I file del bucket li toglie il server (elenco restituito).
create or replace function public.demo_pm_conservazione(p_chi_email text, p_adesso timestamptz default now())
returns table (appuntamenti integer, percorsi_file text[])
language plpgsql security definer set search_path = public as $$
declare
  v_mesi integer;
  v_limite timestamptz;
  v_ids uuid[];
  v_file text[];
begin
  select conservazione_mesi into v_mesi from public.demo_pm_impostazioni where id = 1;
  v_limite := p_adesso - make_interval(months => coalesce(v_mesi, 24));
  select coalesce(array_agg(id), '{}') into v_ids from public.demo_pm_appuntamenti where inizio < v_limite;
  -- file delle evidenze che spariscono: quelle degli appuntamenti tolti e quelle degli invii di prova oltre il limite
  select coalesce(array_agg(e.percorso_file) filter (where e.percorso_file is not null), '{}') into v_file
    from public.demo_pm_evidenze e join public.demo_pm_comunicazioni c on c.id = e.comunicazione_id
    where c.appuntamento_id = any (v_ids) or (c.appuntamento_id is null and c.creata_il < v_limite);
  perform set_config('omnia.demo_pm_conservazione', 'on', true);
  delete from public.demo_pm_appuntamenti where id = any (v_ids);
  -- invii di prova dei modelli (senza appuntamento) oltre il limite
  delete from public.demo_pm_comunicazioni where appuntamento_id is null and creata_il < v_limite;
  perform set_config('omnia.demo_pm_conservazione', 'off', true);
  insert into public.demo_pm_audit (chi_email, azione, dettagli)
    values (p_chi_email, 'conservazione', jsonb_build_object('limite', v_limite, 'mesi', v_mesi, 'appuntamenti', coalesce(array_length(v_ids, 1), 0), 'file', coalesce(array_length(v_file, 1), 0)));
  return query select coalesce(array_length(v_ids, 1), 0), v_file;
end $$;

-- ── Bucket privato delle evidenze caricate a mano ─────────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('demo-evidenze', 'demo-evidenze', false, 10485760)
on conflict (id) do nothing;

-- ── Permessi ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.demo_pm_impostazioni enable row level security;
alter table public.demo_pm_stato enable row level security;
alter table public.demo_pm_appuntamenti enable row level security;
alter table public.demo_pm_versioni enable row level security;
alter table public.demo_pm_comunicazioni enable row level security;
alter table public.demo_pm_eventi enable row level security;
alter table public.demo_pm_evidenze enable row level security;
alter table public.demo_pm_audit enable row level security;

-- Su Supabase i privilegi predefiniti danno TUTTO anche a service_role (compresi delete e truncate, che scavalcherebbe i trigger
-- solo-aggiunte): si toglie tutto a tutti e si concede solo ciò che serve, come nelle migrazioni 0121–0125.
revoke all on public.demo_pm_impostazioni, public.demo_pm_stato, public.demo_pm_appuntamenti, public.demo_pm_versioni, public.demo_pm_comunicazioni,
  public.demo_pm_eventi, public.demo_pm_evidenze, public.demo_pm_audit from public, anon, authenticated, service_role;
revoke all on sequence public.demo_pm_versioni_id_seq, public.demo_pm_eventi_id_seq, public.demo_pm_audit_id_seq from public, anon, authenticated, service_role;

grant select, update on public.demo_pm_impostazioni to service_role;
grant select, update on public.demo_pm_stato to service_role;
grant select, insert, update on public.demo_pm_appuntamenti to service_role;
grant select, insert, update on public.demo_pm_comunicazioni to service_role;
grant select, insert on public.demo_pm_versioni, public.demo_pm_eventi, public.demo_pm_evidenze, public.demo_pm_audit to service_role;
grant usage, select on sequence public.demo_pm_versioni_id_seq, public.demo_pm_eventi_id_seq, public.demo_pm_audit_id_seq to service_role;

revoke all on function public.demo_pm_conservazione(text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.demo_pm_conservazione(text, timestamptz) to service_role;
revoke all on function public.demo_pm_comunicazioni_regole(), public.demo_pm_solo_aggiunte(), public.demo_pm_appuntamenti_no_delete() from public, anon, authenticated, service_role;
