-- AUT-SERP BIS · collaudo SQL locale (report 73). STUB DICHIARATI dei servizi Supabase esterni al database.
-- L'immagine public.ecr.aws/supabase/postgres contiene ruoli (anon, authenticated, service_role), schemi auth/storage e auth.uid()/role(),
-- ma le tabelle complete di Storage e le colonne recenti di auth.users le creano i servizi storage-api e gotrue, assenti nel contenitore
-- isolato. Questi stub riproducono SOLO le colonne usate dalle migrazioni del progetto, per poterle applicare in ordine. Nessun dato reale.
alter table auth.users add column if not exists email_confirmed_at timestamptz;
alter table auth.users add column if not exists banned_until timestamptz;
alter table auth.users add column if not exists deleted_at timestamptz;
alter table auth.users add column if not exists raw_user_meta_data jsonb;
alter table auth.users add column if not exists raw_app_meta_data jsonb;
alter table auth.users add column if not exists last_sign_in_at timestamptz;
alter table auth.users add column if not exists phone text;
alter table auth.users add column if not exists confirmed_at timestamptz;
alter table auth.users add column if not exists is_anonymous boolean default false;

create table if not exists storage.buckets (
  id text primary key, name text not null, owner uuid, public boolean default false, avif_autodetection boolean default false,
  file_size_limit bigint, allowed_mime_types text[], owner_id text, created_at timestamptz default now(), updated_at timestamptz default now()
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner uuid, owner_id text,
  metadata jsonb, user_metadata jsonb, path_tokens text[] generated always as (string_to_array(name, '/')) stored, version text,
  created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz default now()
);
alter table storage.objects enable row level security;
alter table storage.buckets enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create or replace function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
create or replace function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name), '.', 1)) $$;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to authenticated, service_role;
