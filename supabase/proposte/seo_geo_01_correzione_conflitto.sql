-- PROPOSTA di correzione (FASE 08 TER) — NON applicata, da usare SOLO se la diagnosi sullo staging conferma l'ipotesi.
-- Problema: il conflitto di concorrenza ottimistica usa SQLSTATE 40001, che PostgREST restituisce con HTTP 500; attraverso il gateway
-- dello staging il codice non arriva al client, che mostra «archivio non disponibile» invece di «conflitto» (la scrittura resta RIFIUTATA).
-- Correzione: SQLSTATE «PT409», che PostgREST traduce in HTTP 409 Conflict (codici PTxyz = stato HTTP personalizzato); il client
-- riconosce sia PT409 sia 40001. Ridefinisce SOLO public.seo_blocca: stessa firma, stesso proprietario, stessi privilegi (create or replace
-- conserva le concessioni), search_path vuoto. Idempotente.
-- Staging: applicata a mano dall'utente il 01/12 (FASE 08 TER). Produzione: GIÀ INCORPORATA nella 0147 definitiva (FASE 08 RELEASE): NON applicarla.
create or replace function public.seo_blocca(p_id uuid, p_revisione integer) returns public.seo_contenuti language plpgsql security definer set search_path = '' as $$
declare c public.seo_contenuti;
begin
  select * into c from public.seo_contenuti where id = p_id for update;
  if not found then raise exception 'seo: contenuto inesistente' using errcode = 'P0002'; end if;
  if c.revisione <> p_revisione then
    raise exception 'seo: conflitto (il contenuto è stato modificato da un''altra operazione: ricarica)' using errcode = 'PT409';
  end if;
  return c;
end $$;

-- SICUREZZA (trovato nel collaudo 08 TER): seo_blocca è una funzione d'APPOGGIO senza controllo del chiamante e restituisce la riga intera
-- di seo_contenuti; era eseguibile da qualunque utente autenticato (un cliente con l'id di un contenuto ne leggeva i metadati, bozze
-- comprese). Le funzioni del CMS la chiamano come proprietario (security definer): la concessione ad authenticated non serve.
-- Stesso trattamento, per prudenza, per le due funzioni di controllo interne.
revoke all on function public.seo_blocca(uuid, integer) from public, anon, authenticated;
revoke all on function public.seo_richiedi_admin() from public, anon, authenticated;
revoke all on function public.seo_richiedi_umano() from public, anon, authenticated;
grant execute on function public.seo_blocca(uuid, integer) to service_role;
grant execute on function public.seo_richiedi_admin() to service_role;
grant execute on function public.seo_richiedi_umano() to service_role;
