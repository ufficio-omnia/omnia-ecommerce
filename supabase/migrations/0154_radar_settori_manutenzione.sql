-- 0154 — Tender Intelligence: i quattro settori della MANUTENZIONE (fase B5), 10/12/2026.
-- (Numero assegnato dal coordinamento il 10/12/2026: la 0152 è del lavoro SEO, la 0153 è il verde, già applicata in produzione il 10/12.)
--
-- PROGETTO, NON APPLICATO. Scritto con il ramo feat/radar-b5-manutenzione; l'esecuzione sul database vero la decide l'utente, con
-- l'autorizzazione registrata (nessuna scrittura è stata fatta su alcun database con questo ramo).
--
-- Che cosa fa: i settori ammessi stanno in DUE vincoli CHECK, e il codice nuovo può scrivere i quattro settori nuovi in entrambi:
--   1. public.radar_classificazioni.settore (0121, allargato dalla 0153 col verde): la classificazione di una gara per settore;
--   2. public.omnia_ai_radar_profili.settori (0122, allargato dalla 0153): i settori che il cliente segue nel suo profilo; il tetto del
--      numero di settori sale da 7 a 11 (uno per settore).
--   Settori nuovi: manutenzione_elettrica, manutenzione_idraulica, manutenzione_edile, manutenzione_integrata.
-- Senza questa migrazione, con l'interruttore RADAR_SETTORI_MANUTENZIONE acceso una gara della manutenzione non si può salvare e un profilo
-- con un settore della manutenzione viene rifiutato dal database. Con l'interruttore spento il codice non li scrive mai.
--
-- Regole rispettate:
--   - il vincolo si ALLARGA soltanto: ogni riga che c'è oggi lo rispetta anche dopo (nessun dato cambia, nessuna tabella nuova, nessun
--     permesso nuovo, nessuna policy toccata). Un vincolo CHECK non si può modificare: si toglie e si rimette più largo, nella stessa
--     transazione, con lo stesso nome di prima;
--   - idempotente: i vincoli da sostituire si riconoscono dalla DEFINIZIONE (elencano «ausiliariato»), qualunque nome abbiano; rilanciata
--     toglie e rimette lo stesso vincolo. Contiene anche il verde, quindi il risultato è lo stesso anche se la 0153 non fosse stata applicata
--     (l'ordine giusto resta 0153 e poi 0154);
--   - se una delle due tabelle non esiste ancora (0121 o 0122 non applicate in quell'ambiente) quel pezzo viene saltato, con un avviso.
--
-- ORDINE DI DEPLOY: 0153, poi questa, PRIMA del codice nuovo e comunque prima di accendere l'interruttore.
--
-- Ritorno indietro (solo se nessuna riga usa i settori della manutenzione): rieseguire la 0153 (sette settori, «cardinality(settori) <= 7»).

do $$
declare
  v record;
begin
  -- 1. radar_classificazioni.settore
  if to_regclass('public.radar_classificazioni') is null then
    raise notice '0154: public.radar_classificazioni non esiste in questo ambiente (0121 non applicata): pezzo saltato';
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
      check (settore in (
        'pulizia', 'ristorazione', 'vigilanza_portierato', 'facchinaggio', 'multiservizi', 'ausiliariato', 'verde',
        'manutenzione_elettrica', 'manutenzione_idraulica', 'manutenzione_edile', 'manutenzione_integrata'));
  end if;

  -- 2. omnia_ai_radar_profili.settori (anche il tetto, da 7 a 11)
  if to_regclass('public.omnia_ai_radar_profili') is null then
    raise notice '0154: public.omnia_ai_radar_profili non esiste in questo ambiente (0122 non applicata): pezzo saltato';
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
        cardinality(settori) <= 11 and array_position(settori, null) is null
        and settori <@ array[
          'pulizia', 'ristorazione', 'vigilanza_portierato', 'facchinaggio', 'multiservizi', 'ausiliariato', 'verde',
          'manutenzione_elettrica', 'manutenzione_idraulica', 'manutenzione_edile', 'manutenzione_integrata']::text[]);
  end if;
end
$$;
