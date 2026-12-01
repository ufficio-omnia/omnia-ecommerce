-- 0145 — Tender Intelligence, Fase 2 (sweep TuttoGare, 01/12/2026): la fonte «tuttogare_anteprima» (istanze TuttoGare NUOVE in quarantena,
-- lette con il connettore TuttoGare) nel registro dei giri e nello stato delle fonti.
--
-- PROGETTO, MAI APPLICATO. Numero ASSEGNATO dal coordinamento il 01/12 (ultima su origin/master: 0144). Prima SOLO sullo STAGING, per il
-- collaudo (applicazione = autorizzazione SEPARATA dell'utente); la produzione mai senza di lui. La applica a mano l'utente, mai con la chiave
-- di servizio.
--
-- Decisione D1 dell'utente (01/12): le istanze TuttoGare nuove entrano in una fonte NASCOSTA propria («tuttogare_anteprima», quarantena) e
-- passano alla fonte «tuttogare» visibile una per una, con il via a ogni promozione (spostamento dell'host nell'anagrafica del codice).
--
-- Che cosa fa:
--   1) il vincolo dei valori di radar_esecuzioni.fonte ammette in più 'tuttogare_anteprima'. I valori ammessi si RICAVANO dalla definizione
--      CORRENTE del vincolo (come la 0139 e la 0144): nessun valore aggiunto da un'altra migrazione si perde. Il vincolo si ricrea con lo
--      stesso nome (radar_esecuzioni_fonte_check);
--   2) la riga di 'tuttogare_anteprima' in radar_fonti_stato: SPENTA (attiva = false), NASCOSTA ai clienti (nascosta_ai_clienti = true) e con
--      il SEMAFORO CHIUSO (blocco_fino_a = 2099-01-01, il valore convenzionale del coordinamento: il giro lo apre solo il lanciatore
--      autorizzato). Se la riga c'è già non si tocca.
--   NON tocca il vincolo di radar_procedure.piattaforma_id della 0120: le gare dell'anteprima hanno la chiave
--   «tuttogare_anteprima:<host>:<codice>» e piattaforma_id vuoto, come TuttoGare.
--
-- Regole rispettate:
--   - ADDITIVA e NON distruttiva: nessuna riga esistente toccata (il vincolo nuovo ammette tutti i valori di prima); una riga nuova in
--     radar_fonti_stato; nessuna tabella, colonna, indice, funzione, trigger o regola nuova o tolta; permessi (GRANT) invariati; nessun dato
--     di persone;
--   - IDEMPOTENTE: se il vincolo ammette già il valore non si ricrea; «on conflict do nothing» per la riga; si può rieseguire;
--   - il controllo finale ferma tutto (e annulla la transazione) se il vincolo ricreato non ammette tutti i valori di prima più il nuovo,
--     o se i vincoli sulle fonti non sono esattamente uno.
--
-- CONTROLLO PRIMA (sola lettura):
--   select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.radar_esecuzioni'::regclass and conname = 'radar_esecuzioni_fonte_check';
--   select fonte, attiva, nascosta_ai_clienti, blocco_fino_a from public.radar_fonti_stato where fonte = 'tuttogare_anteprima';
--     → nessuna riga
-- ATTESE dopo l'applicazione (sola lettura, stesse due query):
--     → CHECK ((fonte = ANY (ARRAY[… tutti i valori di prima …, 'tuttogare_anteprima'::text])))
--     → tuttogare_anteprima | false | true | 2099-01-01 00:00:00+00
--
-- RITIRO (solo se serve, e solo PRIMA di qualunque giro): togliere la riga di 'tuttogare_anteprima' da radar_fonti_stato e ricreare il
-- vincolo senza il valore (che riesce solo se in radar_esecuzioni non ci sono righe sue). Non fa parte di questa migrazione.

begin;

do $$
declare
  vincolo record;
  valori text[] := '{}';
  nuovi text[] := array['tuttogare_anteprima'];
  v text;
  elenco text;
  definizione text;
  totale integer;
begin
  -- già fatto: nulla da cambiare (idempotente)
  if exists (
    select 1 from pg_constraint
     where conrelid = 'public.radar_esecuzioni'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%sardegnacat%' and pg_get_constraintdef(oid) like '%''tuttogare_anteprima''%'
  ) then
    return;
  end if;
  -- i valori di OGGI del vincolo sulle fonti (riconosciuto dal valore 'sardegnacat', come nella 0135, nella 0139 e nella 0144), poi il
  -- vincolo si toglie
  for vincolo in
    select conname, pg_get_constraintdef(oid) as d from pg_constraint
     where conrelid = 'public.radar_esecuzioni'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%sardegnacat%'
  loop
    for v in select (regexp_matches(vincolo.d, '''([a-z0-9_]+)''', 'g'))[1] loop
      if not (v = any (valori)) then
        valori := valori || v;
      end if;
    end loop;
    execute format('alter table public.radar_esecuzioni drop constraint %I', vincolo.conname);
  end loop;
  if cardinality(valori) = 0 then
    raise exception '0145: nessun vincolo sulle fonti di radar_esecuzioni trovato: nulla applicato';
  end if;
  foreach v in array nuovi loop
    if not (v = any (valori)) then
      valori := valori || v;
    end if;
  end loop;
  select string_agg(quote_literal(x), ', ' order by n) into elenco from unnest(valori) with ordinality as t(x, n);
  execute format('alter table public.radar_esecuzioni add constraint radar_esecuzioni_fonte_check check (fonte in (%s))', elenco);
  -- controllo: un solo vincolo sulle fonti, con TUTTI i valori di prima più il nuovo
  select count(*), max(pg_get_constraintdef(oid)) into totale, definizione
    from pg_constraint
   where conrelid = 'public.radar_esecuzioni'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%sardegnacat%';
  if totale <> 1 then
    raise exception '0145: vincoli sulle fonti = % (atteso 1): nulla applicato', totale;
  end if;
  foreach v in array valori loop
    if position(quote_literal(v) in definizione) = 0 then
      raise exception '0145: il vincolo ricreato non ammette %: nulla applicato', v;
    end if;
  end loop;
end
$$;

insert into public.radar_fonti_stato (fonte, attiva, nascosta_ai_clienti, blocco_fino_a)
values ('tuttogare_anteprima', false, true, '2099-01-01T00:00:00Z')
on conflict (fonte) do nothing;

commit;

notify pgrst, 'reload schema';
