-- 0144 — Tender Intelligence, Fase 2 (cantiere TuttoGare/AF, fase 1): le fonti «giada» (GIADA, AreaCom Abruzzo, connettore AF Soluzioni)
-- e «asmecomm» (ASMECOMM di ASMEL, stesso software di TuttoGare, letto con il connettore TuttoGare) nel registro dei giri e nello stato
-- delle fonti (01/12/2026).
--
-- PROGETTO, MAI APPLICATO. Numero ASSEGNATO dal coordinamento il 01/12 (ultima su origin/master: 0143). Prima SOLO sullo STAGING, per il
-- collaudo (applicazione = autorizzazione SEPARATA dell'utente); la produzione mai senza di lui. La applica a mano l'utente, mai con la chiave
-- di servizio.
--
-- Che cosa fa:
--   1) il vincolo dei valori di radar_esecuzioni.fonte (0128, ricreato dalle migrazioni delle fonti della Fase 2) ammette in più 'giada' e
--      'asmecomm'. I valori ammessi si RICAVANO dalla definizione CORRENTE del vincolo (come la 0139): nessun valore aggiunto da un'altra
--      migrazione si perde. Il vincolo si ricrea con lo stesso nome (radar_esecuzioni_fonte_check);
--   2) le righe di 'giada' e 'asmecomm' in radar_fonti_stato: SPENTE (attiva = false), NASCOSTE ai clienti (nascosta_ai_clienti = true) e con
--      il SEMAFORO CHIUSO (blocco_fino_a = 2099-01-01, il valore convenzionale del coordinamento: il giro lo apre solo il lanciatore
--      autorizzato). Se una riga c'è già non si tocca.
--   NON tocca il vincolo di radar_procedure.piattaforma_id della 0120: «giada:<IdMsg>» lo rispetta già (IdMsg numerico); le gare di
--   ASMECOMM hanno la chiave «asmecomm:<codice>» e piattaforma_id vuoto, come TuttoGare.
--
-- Regole rispettate:
--   - ADDITIVA e NON distruttiva: nessuna riga esistente toccata (il vincolo nuovo ammette tutti i valori di prima); due righe nuove in
--     radar_fonti_stato; nessuna tabella, colonna, indice, funzione, trigger o regola nuova o tolta; permessi (GRANT) invariati; nessun dato
--     di persone;
--   - IDEMPOTENTE: se il vincolo ammette già entrambi i valori non si ricrea; «on conflict do nothing» per le righe; si può rieseguire;
--   - il controllo finale ferma tutto (e annulla la transazione) se il vincolo ricreato non ammette tutti i valori di prima più i due nuovi,
--     o se i vincoli sulle fonti non sono esattamente uno.
--
-- CONTROLLO PRIMA (sola lettura):
--   select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.radar_esecuzioni'::regclass and conname = 'radar_esecuzioni_fonte_check';
--   select fonte, attiva, nascosta_ai_clienti, blocco_fino_a from public.radar_fonti_stato where fonte in ('giada', 'asmecomm');
--     → nessuna riga
-- ATTESE dopo l'applicazione (sola lettura, stesse due query):
--     → CHECK ((fonte = ANY (ARRAY[… tutti i valori di prima …, 'giada'::text, 'asmecomm'::text])))
--     → asmecomm | false | true | 2099-01-01 00:00:00+00   e   giada | false | true | 2099-01-01 00:00:00+00
--
-- RITIRO (solo se serve, e solo PRIMA di qualunque giro): togliere le righe di 'giada' e 'asmecomm' da radar_fonti_stato e ricreare il
-- vincolo senza i due valori (che riesce solo se in radar_esecuzioni non ci sono righe loro). Non fa parte di questa migrazione.

begin;

do $$
declare
  vincolo record;
  valori text[] := '{}';
  nuovi text[] := array['giada', 'asmecomm'];
  v text;
  elenco text;
  definizione text;
  totale integer;
begin
  -- già fatto: nulla da cambiare (idempotente)
  if exists (
    select 1 from pg_constraint
     where conrelid = 'public.radar_esecuzioni'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%sardegnacat%' and pg_get_constraintdef(oid) like '%''giada''%' and pg_get_constraintdef(oid) like '%''asmecomm''%'
  ) then
    return;
  end if;
  -- i valori di OGGI del vincolo sulle fonti (riconosciuto dal valore 'sardegnacat', come nella 0135 e nella 0139), poi il vincolo si toglie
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
    raise exception '0144: nessun vincolo sulle fonti di radar_esecuzioni trovato: nulla applicato';
  end if;
  foreach v in array nuovi loop
    if not (v = any (valori)) then
      valori := valori || v;
    end if;
  end loop;
  select string_agg(quote_literal(x), ', ' order by n) into elenco from unnest(valori) with ordinality as t(x, n);
  execute format('alter table public.radar_esecuzioni add constraint radar_esecuzioni_fonte_check check (fonte in (%s))', elenco);
  -- controllo: un solo vincolo sulle fonti, con TUTTI i valori di prima più i due nuovi
  select count(*), max(pg_get_constraintdef(oid)) into totale, definizione
    from pg_constraint
   where conrelid = 'public.radar_esecuzioni'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%sardegnacat%';
  if totale <> 1 then
    raise exception '0144: vincoli sulle fonti = % (atteso 1): nulla applicato', totale;
  end if;
  foreach v in array valori loop
    if position(quote_literal(v) in definizione) = 0 then
      raise exception '0144: il vincolo ricreato non ammette %: nulla applicato', v;
    end if;
  end loop;
end
$$;

insert into public.radar_fonti_stato (fonte, attiva, nascosta_ai_clienti, blocco_fino_a)
values ('giada', false, true, '2099-01-01T00:00:00Z'),
       ('asmecomm', false, true, '2099-01-01T00:00:00Z')
on conflict (fonte) do nothing;

commit;

notify pgrst, 'reload schema';
