-- Registro dei download dell'anteprima gratuita della Relazione Tecnica (pagina /offerta-tecnica-gare-appalto-pulizia
-- di app.omniaitalia.com), richiesta del 30/11/2026: in console, sezione «Anteprima gratuita», si vede chi l'ha
-- scaricata e quando. Prima di questa migrazione ogni download produceva solo un'email a info@omniaitalia.com.
--
-- Provenienza di una riga:
--   - 'sito'            → scritta dal modulo della pagina al momento del download;
--   - 'storico_resend'  → recuperata dalla console dalle email di notifica ancora conservate da Resend
--                         (resend_id unico: rieseguire il recupero non crea doppioni);
--   - 'importazione'    → incollata a mano dalla console (download vecchi presi dalla casella info@).
--
-- Accesso: SOLO dal server con la service role (azione pubblica del modulo e console amministrativa).
-- RLS attiva senza policy = nessun accesso con le chiavi anon/authenticated; i GRANT vanno solo a service_role.
--
-- Idempotente: si può rieseguire. Nessun dato esistente viene toccato. Si può eseguire PRIMA del deploy: il codice
-- attuale non legge né scrive questa tabella.

create table if not exists public.anteprima_download (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) between 3 and 320),
  azienda text check (azienda is null or length(azienda) <= 300),
  gara text check (gara is null or length(gara) <= 1000),
  -- null = non noto (righe importate a mano senza questa informazione)
  consenso_commerciale boolean,
  scaricato_il timestamptz not null default now(),
  provenienza text not null default 'sito' check (provenienza in ('sito', 'storico_resend', 'importazione')),
  resend_id text unique,
  creato_il timestamptz not null default now()
);

create index if not exists anteprima_download_scaricato_il_idx on public.anteprima_download (scaricato_il desc);
create index if not exists anteprima_download_email_idx on public.anteprima_download (email);

alter table public.anteprima_download enable row level security;

revoke all on public.anteprima_download from anon, authenticated;
grant select, insert, delete on public.anteprima_download to service_role;
