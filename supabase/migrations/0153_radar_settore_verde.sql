-- 0153 — Tender Intelligence: nuovo settore «verde» (manutenzione del verde), 09/12/2026.
-- (Numero 0153 dal 10/12: la 0151 e la 0152 sono riservate al lavoro SEO. Il contenuto non cambia: era la «0151» della PR #32.)
--
-- PROGETTO, NON APPLICATO. Scritto con la PR «radar verde e near-miss dei CPV» (ramo feat/radar-verde-cpv-nearmiss); l'esecuzione sul database
-- vero la decide l'utente, con l'autorizzazione registrata (nessuna scrittura è stata fatta su alcun database con questa PR).
--
-- Che cosa fa: i settori ammessi stanno in DUE vincoli CHECK, e il codice nuovo scrive «verde» in entrambi:
--   1. public.radar_classificazioni.settore (0121): la classificazione di una gara per settore;
--   2. public.omnia_ai_radar_profili.settori (0122): i settori che il cliente segue nel suo profilo. Il vincolo limitava anche il numero di
--      settori a 6 (uno per settore di prima): con il settimo sale a 7.
-- Senza questa migrazione, una gara classificata «verde» non si può salvare e un profilo con il verde viene rifiutato dal database.
--
-- Regole rispettate:
--   - il vincolo si ALLARGA soltanto: ogni riga che c'è oggi lo rispetta anche dopo (nessun dato cambia, nessuna tabella nuova, nessun
--     permesso nuovo). Un vincolo CHECK non si può modificare: si toglie e si rimette più largo, nella stessa transazione, con lo stesso nome
--     di prima (quello che Postgres dà ai vincoli di colonna senza nome: <tabella>_<colonna>_check);
--   - idempotente: i vincoli da sostituire si riconoscono dalla DEFINIZIONE (elencano «ausiliariato»), qualunque nome abbiano; rilanciata
--     dopo l'esecuzione toglie e rimette lo stesso vincolo;
--   - se una delle due tabelle non esiste ancora (0121 o 0122 non applicate in quell'ambiente) quel pezzo viene saltato, con un avviso: va
--     rieseguita dopo averla creata.
--
-- ORDINE DI DEPLOY: questa migrazione PRIMA del codice nuovo. Il codice nuovo scrive «verde» appena un importatore riconosce una gara del
-- verde: senza la migrazione quella scrittura verrebbe rifiutata dal database (e con essa la riga della gara).
--
-- Ritorno indietro (solo se nessuna riga usa «verde»): rimettere i vincoli di 0121 e 0122 con i sei settori di prima e «cardinality(settori) <= 6».

do $$
declare
  v record;
begin
  -- 1. radar_classificazioni.settore
  if to_regclass('public.radar_classificazioni') is null then
    raise notice '0153: public.radar_classificazioni non esiste in questo ambiente (0121 non applicata): pezzo saltato';
  else
    for v in
      select c.conname
        from pg_constraint c
       where c.conrelid = 'public.radar_classificazioni'::regclass
         and c.contype = 'c'
         and pg_get_constraintdef(c.oid) like '%ausiliariato%'
    loop
      execute format('alter table public.radar_classificazioni drop constraint %I', v.conname);
    end loop;
    alter table public.radar_classificazioni
      add constraint radar_classificazioni_settore_check
      check (settore in ('pulizia', 'ristorazione', 'vigilanza_portierato', 'facchinaggio', 'multiservizi', 'ausiliariato', 'verde'));
  end if;

  -- 2. omnia_ai_radar_profili.settori (anche il tetto di 6 settori, ora 7)
  if to_regclass('public.omnia_ai_radar_profili') is null then
    raise notice '0153: public.omnia_ai_radar_profili non esiste in questo ambiente (0122 non applicata): pezzo saltato';
  else
    for v in
      select c.conname
        from pg_constraint c
       where c.conrelid = 'public.omnia_ai_radar_profili'::regclass
         and c.contype = 'c'
         and pg_get_constraintdef(c.oid) like '%ausiliariato%'
    loop
      execute format('alter table public.omnia_ai_radar_profili drop constraint %I', v.conname);
    end loop;
    alter table public.omnia_ai_radar_profili
      add constraint omnia_ai_radar_profili_settori_check
      check (
        cardinality(settori) <= 7 and array_position(settori, null) is null
        and settori <@ array['pulizia', 'ristorazione', 'vigilanza_portierato', 'facchinaggio', 'multiservizi', 'ausiliariato', 'verde']::text[]);
  end if;
end
$$;
