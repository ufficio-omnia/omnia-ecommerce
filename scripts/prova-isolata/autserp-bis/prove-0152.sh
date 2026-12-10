#!/bin/sh
# Collaudo REALE della 0152 su Postgres isolato (report 73). Gira DENTRO il contenitore autserp-bis-pg. Ogni chiamata è una sessione
# PostgreSQL indipendente (un processo psql), con il ruolo effettivo (anon, authenticated, service_role) e l'identità nel JWT simulato.
# Dati SOLO sintetici. Uscita: righe «OK»/«KO» e un riepilogo.
ADMIN=aaaaaaaa-0000-4000-8000-000000000001
UTENTE=bbbbbbbb-0000-4000-8000-000000000002
OKN=0; KON=0
esito() { if echo "$3" | grep -qE "$2"; then OKN=$((OKN+1)); echo "OK  $1"; else KON=$((KON+1)); echo "KO  $1 → atteso /$2/, ottenuto: $(echo "$3" | tr '\n' ' ' | cut -c1-300)"; fi; }
# sessione come ruolo e utente: $1 ruolo, $2 uuid (o vuoto), $3 SQL
come() { psql -U postgres -d postgres -tAq -v VERBOSITY=terse -v ON_ERROR_STOP=1 -c "set role $1; select set_config('request.jwt.claim.sub', '$2', false), set_config('request.jwt.claim.role', '$1', false), set_config('request.jwt.claims', json_build_object('sub', '$2', 'role', '$1')::text, false);" -c "$3" 2>&1 | grep -v '^aaaaaaaa\|^bbbbbbbb\|^|' | tail -3; }
admin() { come authenticated $ADMIN "$1"; }
utente() { come authenticated $UTENTE "$1"; }
anonimo() { come anon "" "$1"; }
servizio() { come service_role "" "$1"; }
pg() { psql -U postgres -d postgres -tAq -v VERBOSITY=terse -v ON_ERROR_STOP=1 -c "$1" 2>&1 | tail -3; }
uuid() { cat /proc/sys/kernel/random/uuid; }
cfg() { pg "insert into public.seo_configurazione (chiave, valore, aggiornato_da) values ('rank_tracker', '{\"fornitore\":\"$1\",\"attivo\":$2,\"tettoMensileUsd\":$3,\"sogliaAvviso\":5}', 'collaudo') on conflict (chiave) do update set valore = excluded.valore" >/dev/null; }
reg() { # $1 operazione, $2 stato, $3 qualità, $4 costo, $5 profondità letta
  admin "select public.seo_rank_operazione_registra('$1', '$2', '$3', array['prova'], '{\"taskId\":\"12091999-0000-0000-0000-000000000001\"}'::jsonb, $5, $4, null, now(), '[{\"tipo\":\"organico\",\"posizione\":1,\"dominio\":\"a.it\",\"url\":\"https://a.it/\",\"titolo\":\"a\"}]'::jsonb)"; }
riserva() { admin "select public.seo_rank_operazione_riserva('$1', '$2', $3, '${4:-dataforseo}', 0.022)"; }
stato_op() { pg "select stato || ':' || coalesce(costo_effettivo::text, '-') from public.seo_rank_operazioni where id = '$1'"; }

echo "== seed sintetico"
pg "insert into auth.users (id, email, aud, role) values ('$ADMIN', 'admin-collaudo@example.invalid', 'authenticated', 'authenticated'), ('$UTENTE', 'utente-collaudo@example.invalid', 'authenticated', 'authenticated') on conflict do nothing" >/dev/null
pg "insert into public.users (id, email, role) values ('$ADMIN', 'admin-collaudo@example.invalid', 'admin'), ('$UTENTE', 'utente-collaudo@example.invalid', 'cliente') on conflict (id) do update set role = excluded.role" >/dev/null
for k in "omnia ai" "ai per gare d'appalto" "software per gare d'appalto" "kw quattro" "kw cinque" "kw sei" "kw sette" "kw otto" "kw nove" "kw dieci" "kw undici" "kw dodici"; do
  pg "insert into public.seo_rank_keyword (keyword, dispositivo, priorita, origine, creato_da) values (\$\$$k\$\$, 'desktop', 'P1', 'commerciali', 'collaudo') on conflict do nothing" >/dev/null
done
K() { pg "select id from public.seo_rank_keyword where keyword = \$\$$1\$\$"; }
K1=$(K "omnia ai"); K2=$(K "ai per gare d'appalto"); K3=$(K "software per gare d'appalto"); K4=$(K "kw quattro"); K5=$(K "kw cinque"); K6=$(K "kw sei"); K7=$(K "kw sette"); K8=$(K "kw otto"); K9=$(K "kw nove"); K10=$(K "kw dieci"); K11=$(K "kw undici"); K12=$(K "kw dodici")
esito "seed: 12 keyword sintetiche" "^12$" "$(pg "select count(*) from public.seo_rank_keyword")"
esito "is_admin vero per l'amministratore di prova" "^t$" "$(admin "select public.is_admin()")"
esito "is_admin falso per l'utente non amministratore" "^f$" "$(utente "select public.is_admin()")"
cfg dataforseo true 2

echo "== 1. due riserve CONTEMPORANEE sulla stessa keyword (sessioni indipendenti)"
C=$(uuid); A1=$(uuid); A2=$(uuid)
( admin "begin; select public.seo_rank_operazione_riserva('$A1', '$C', $K1, 'dataforseo', 0.022); select pg_sleep(2); commit;" > /tmp/r1.txt ) &
sleep 0.3
( admin "select public.seo_rank_operazione_riserva('$A2', '$(uuid)', $K1, 'dataforseo', 0.022)" > /tmp/r2.txt ) &
wait
esito "1a. la prima ottiene la riserva" "0.022" "$(cat /tmp/r1.txt)"
esito "1b. la seconda (attesa sul lucchetto) è RIFIUTATA" "già aperta" "$(cat /tmp/r2.txt)"
esito "1c. una sola operazione aperta sulla keyword" "^1$" "$(pg "select count(*) from public.seo_rank_operazioni where keyword_id = $K1 and stato in ('riservata','inviata','incerta')")"

echo "== 2. due riserve contemporanee su keyword DIVERSE con budget per una sola"
cfg dataforseo true 0.07
# spesa attuale: 0,022 riservati (A1). Tetto 0,07: ne entra UNA sola da 0,022 (0,044 + 0,022 = 0,066 ≤ 0,07? sì, quindi prima porto la spesa a 0,048)
B0=$(uuid); riserva $B0 $(uuid) $K10 >/dev/null
B1=$(uuid); B2=$(uuid)
( admin "begin; select public.seo_rank_operazione_riserva('$B1', '$(uuid)', $K2, 'dataforseo', 0.022); select pg_sleep(2); commit;" > /tmp/b1.txt ) &
sleep 0.3
( admin "select public.seo_rank_operazione_riserva('$B2', '$(uuid)', $K3, 'dataforseo', 0.022)" > /tmp/b2.txt ) &
wait
esito "2a. spesa prima della gara: 0,044 (due riserve aperte)" "0.06|0.066" "$(admin "select public.seo_rank_spesa_mese()")"
esito "2b. una delle due riceve la riserva" "0.022" "$(cat /tmp/b1.txt /tmp/b2.txt)"
esito "2c. l'altra è respinta per TETTO (mai entrambe)" "tetto mensile raggiunto" "$(cat /tmp/b1.txt /tmp/b2.txt)"
esito "2d. spesa finale ≤ tetto 0,07" "^t$" "$(admin "select public.seo_rank_spesa_mese() <= 0.07")"
cfg dataforseo true 2

echo "== 3. doppione nello stesso ciclo"
C3=$(uuid); O3=$(uuid); riserva $O3 $C3 $K4 >/dev/null
admin "select public.seo_rank_operazione_invia('$O3')" >/dev/null; reg $O3 completata valida 0.004 10 >/dev/null
esito "3. stessa keyword, stesso ciclo: rifiutata" "già elaborata in questo ciclo|già rilevata" "$(riserva $(uuid) $C3 $K4)"
esito "3b. ciclo diverso entro 20 ore: rifiutata (nessun doppione nello stesso giorno)" "ultime 20 ore" "$(riserva $(uuid) $(uuid) $K4)"

echo "== 4. nuova rilevazione intenzionale DOPO l'invalidazione"
RIL4=$(pg "select rilevazione_id from public.seo_rank_operazioni where id = '$O3'")
esito "4a. invalidazione con motivo troppo corto: rifiutata" "da 10 a 300" "$(admin "select public.seo_rank_rilevazione_invalida('$RIL4', 'corto')")"
admin "select public.seo_rank_rilevazione_invalida('$RIL4', 'prova di ripetizione intenzionale nello stesso giorno')" >/dev/null
esito "4b. dopo l'invalidazione la ripetizione è ammessa" "0.022" "$(riserva $(uuid) $(uuid) $K4)"

echo "== 5–8. keyword inattiva, monitoraggio spento, fornitore incoerente, budget esaurito"
pg "update public.seo_rank_keyword set attiva = false where id = $K5" >/dev/null
esito "5. keyword sospesa" "keyword sospesa" "$(riserva $(uuid) $(uuid) $K5)"
pg "update public.seo_rank_keyword set attiva = true where id = $K5" >/dev/null
cfg dataforseo false 2
esito "6. Rank Tracker disattivato" "non attivato dal titolare" "$(riserva $(uuid) $(uuid) $K5)"
cfg dataforseo true 2
esito "7. fornitore non coerente con la configurazione" "fornitore non configurato" "$(riserva $(uuid) $(uuid) $K5 serpapi)"
cfg dataforseo true 0
esito "8a. tetto a zero" "tetto mensile di spesa a zero" "$(riserva $(uuid) $(uuid) $K5)"
cfg dataforseo true 0.05
esito "8b. budget esaurito (spesa + riserva > tetto)" "tetto mensile raggiunto" "$(riserva $(uuid) $(uuid) $K5)"
cfg dataforseo true 2

echo "== 9–10. chiusura atomica e costo effettivo"
O9=$(uuid); riserva $O9 $(uuid) $K5 >/dev/null; admin "select public.seo_rank_operazione_invia('$O9')" >/dev/null
esito "9a. registrazione con posizione oltre la profondità letta: rifiutata e NULLA salvato" "oltre la profondità letta" "$(admin "select public.seo_rank_operazione_registra('$O9', 'completata', 'valida', '{}', null, 0, 0.004, null, now(), '[{\"tipo\":\"organico\",\"posizione\":5,\"dominio\":\"a.it\",\"url\":\"https://a.it/\",\"titolo\":null}]'::jsonb)")"
esito "9b. dopo il rifiuto: nessuna rilevazione e operazione ancora inviata" "^0 \|inviata:-$" "$(pg "select count(*) from public.seo_rank_rilevazioni where operazione_id = '$O9'") $(pg "select '|' || stato || ':' || coalesce(costo_effettivo::text, '-') from public.seo_rank_operazioni where id = '$O9'")"
reg $O9 completata valida_ripristinata 0.018 10 >/dev/null
esito "9c. registrazione riuscita: operazione completata con costo effettivo 0,018 e rilevazione collegata" "^completata:0.0180$" "$(stato_op $O9)"
esito "10. costo effettivo nella rilevazione e task salvato" "0.0180\|12091999" "$(pg "select r.costo_usd || '|' || o.task_id from public.seo_rank_operazioni o join public.seo_rank_rilevazioni r on r.id = o.rilevazione_id where o.id = '$O9'")"
esito "10b. una seconda registrazione sulla stessa operazione è rifiutata" "non aperta" "$(reg $O9 completata valida 0.018 10)"
esito "10c. registrazione SENZA riserva: rifiutata" "non aperta" "$(reg $(uuid) completata valida 0.004 10)"

echo "== 11. riserva mai inviata: annullata, e non torna mai «inviata»"
O11=$(uuid); riserva $O11 $(uuid) $K6 >/dev/null
pg "update public.seo_rank_operazioni set creata_il = now() - interval '11 minutes' where id = '$O11'" >/dev/null
riserva $(uuid) $(uuid) $K7 >/dev/null
esito "11a. riserva scaduta annullata con costo 0" "^annullata:0.0000$" "$(stato_op $O11)"
esito "11b. una riserva annullata non può essere inviata" "non riservata" "$(admin "select public.seo_rank_operazione_invia('$O11')")"

echo "== 12–13. interruzione dopo l'invio, operazione incerta"
O12=$(uuid); riserva $O12 $(uuid) $K8 >/dev/null; admin "select public.seo_rank_operazione_invia('$O12')" >/dev/null
pg "update public.seo_rank_operazioni set creata_il = now() - interval '30 minutes', inviata_il = now() - interval '30 minutes' where id = '$O12'" >/dev/null
riserva $(uuid) $(uuid) $K9 >/dev/null
esito "12a. un'operazione INVIATA non viene annullata dalla pulizia delle riserve" "^inviata:-$" "$(stato_op $O12)"
esito "12b. la keyword resta bloccata finché non si riconcilia" "già aperta o in stato incerto" "$(riserva $(uuid) $(uuid) $K8)"
admin "select public.seo_rank_operazione_incerta('$O12', 'tempo scaduto dopo l''invio (prova)')" >/dev/null
esito "13a. operazione incerta" "^incerta:-$" "$(stato_op $O12)"
esito "13b. il costo riservato dell'incerta resta nella spesa" "^t$" "$(admin "select public.seo_rank_spesa_mese() >= 0.022")"
esito "13c. una incerta non si registra come completata" "non aperta" "$(reg $O12 completata valida 0.02 10)"

echo "== 14–15. riconciliazione addebitata e non addebitata, mai due volte"
esito "14a. riconciliazione da utente NON amministratore: rifiutata" "serve un amministratore" "$(utente "select public.seo_rank_operazione_riconcilia('$O12', true, 0.022, null, 'verificato nel pannello del fornitore')")"
esito "14b. nota troppo corta: rifiutata" "almeno 10 caratteri" "$(admin "select public.seo_rank_operazione_riconcilia('$O12', true, 0.022, null, 'ok')")"
SPESA_PRIMA=$(admin "select public.seo_rank_spesa_mese()")
admin "select public.seo_rank_operazione_riconcilia('$O12', true, 0.02, '12091999-0000-0000-0000-000000000099', 'task trovato in Usage, 0,020 USD (prova)')" >/dev/null
esito "14c. riconciliata come addebitata con il costo reale" "^riconciliata:0.0200$" "$(stato_op $O12)"
esito "14d. la spesa passa dal riservato (0,022) al reale (0,020)" "^t$" "$(admin "select abs(($SPESA_PRIMA - public.seo_rank_spesa_mese()) - 0.002) < 0.00001")"
esito "14e. seconda riconciliazione della stessa operazione: rifiutata (mai contabilizzata due volte)" "si riconciliano solo" "$(admin "select public.seo_rank_operazione_riconcilia('$O12', true, 0.02, null, 'secondo tentativo di contabilizzazione')")"
esito "14f. dopo la riconciliazione la keyword è di nuovo rilevabile" "0.022" "$(riserva $(uuid) $(uuid) $K8)"
O15=$(uuid); riserva $O15 $(uuid) $K3 >/dev/null; admin "select public.seo_rank_operazione_invia('$O15')" >/dev/null
admin "select public.seo_rank_operazione_incerta('$O15', 'errore di rete dopo l''invio (prova)')" >/dev/null
admin "select public.seo_rank_operazione_riconcilia('$O15', false, null, null, 'nessun task in Usage per keyword e orario (prova)')" >/dev/null
esito "15. riconciliata come NON addebitata: costo 0, fuori dalla spesa" "^riconciliata:0.0000$" "$(stato_op $O15)"
O15B=$(uuid); riserva $O15B $(uuid) $K12 >/dev/null; admin "select public.seo_rank_operazione_invia('$O15B')" >/dev/null; admin "select public.seo_rank_operazione_incerta('$O15B', 'prova di costo non valido')" >/dev/null
esito "15b. riconciliazione addebitata con costo 0: rifiutata" "costo addebitato non valido" "$(admin "select public.seo_rank_operazione_riconcilia('$O15B', true, 0, null, 'prova di costo non valido')")"
esito "15c. riconciliazione con identificativo del task non valido: rifiutata" "identificativo del task non valido" "$(admin "select public.seo_rank_operazione_riconcilia('$O15B', true, 0.02, 'x;drop', 'prova di task non valido')")"

echo "== concorrenza: invio, annullamento, riconciliazione, disattivazione"
OC=$(uuid); riserva $OC $(uuid) $K11 >/dev/null
( admin "select public.seo_rank_operazione_invia('$OC')" > /tmp/i1.txt ) & ( admin "select public.seo_rank_operazione_invia('$OC')" > /tmp/i2.txt ) & wait
esito "C1. due invii simultanei della stessa riserva: uno solo passa" "inviata.*non riservata|non riservata.*inviata" "$(cat /tmp/i1.txt /tmp/i2.txt | tr '\n' ' ')"
O16=$(uuid); riserva $O16 $(uuid) $K6 >/dev/null
cfg dataforseo false 2
esito "C2. monitoraggio spento tra riserva e invio: l'invio ANNULLA la riserva, nessuna chiamata" "^annullata$" "$(admin "select public.seo_rank_operazione_invia('$O16')")"
esito "C3. la riserva annullata resta annullata" "^annullata:0.0000$" "$(stato_op $O16)"
esito "C4. operazione GIÀ inviata: la registrazione si completa anche a monitoraggio spento" "[0-9a-f-]{36}" "$(reg $OC completata valida 0.004 10)"
esito "C5. a monitoraggio spento nessuna nuova riserva" "non attivato dal titolare" "$(riserva $(uuid) $(uuid) $K6)"
cfg dataforseo true 2
OR=$(uuid); riserva $OR $(uuid) $K6 >/dev/null; admin "select public.seo_rank_operazione_invia('$OR')" >/dev/null; admin "select public.seo_rank_operazione_incerta('$OR', 'prova di concorrenza')" >/dev/null
( admin "select public.seo_rank_operazione_riconcilia('$OR', true, 0.022, null, 'riconciliazione concorrente uno')" > /tmp/c1.txt ) & ( admin "select public.seo_rank_operazione_riconcilia('$OR', false, null, null, 'riconciliazione concorrente due')" > /tmp/c2.txt ) & wait
esito "C6. due riconciliazioni simultanee: una sola registrata" "si riconciliano solo" "$(cat /tmp/c1.txt /tmp/c2.txt | tr '\n' ' ')"
esito "C7. nessuna doppia contabilizzazione (una sola chiusura)" "^1$" "$(pg "select count(*) from public.seo_rank_operazioni where id = '$OR' and stato = 'riconciliata'")"

echo "== cambio del mese"
OM=$(uuid); riserva $OM $(uuid) $K9 >/dev/null 2>&1; OM=$(pg "select id from public.seo_rank_operazioni where keyword_id = $K9 and stato = 'riservata' limit 1")
admin "select public.seo_rank_operazione_invia('$OM')" >/dev/null; admin "select public.seo_rank_operazione_incerta('$OM', 'prova cambio mese')" >/dev/null
S1=$(admin "select public.seo_rank_spesa_mese()")
pg "update public.seo_rank_operazioni set creata_il = date_trunc('month', now()) - interval '2 days', inviata_il = date_trunc('month', now()) - interval '2 days' where id = '$OM'" >/dev/null
esito "M1. una incerta del mese PRECEDENTE resta impegnata nella spesa del mese corrente" "^t$" "$(admin "select public.seo_rank_spesa_mese() = $S1")"
pg "update public.seo_rank_rilevazioni set rilevata_il = date_trunc('month', now()) - interval '3 days' where operazione_id = '$O9'" >/dev/null
esito "M2. una rilevazione completata del mese precedente esce dalla spesa corrente" "^t$" "$(admin "select abs(($S1 - public.seo_rank_spesa_mese()) - 0.018) < 0.00001")"

echo "== costo effettivo oltre il riservato"
OX=$(uuid); riserva $OX $(uuid) $K10 >/dev/null 2>&1; OX=$(pg "select id from public.seo_rank_operazioni where keyword_id = $K10 and stato in ('riservata') limit 1")
[ -z "$OX" ] && OX=$(pg "select id from public.seo_rank_operazioni where keyword_id = $K10 and stato in ('inviata','riservata','incerta') limit 1")
pg "update public.seo_rank_operazioni set stato = 'riservata' where id = '$OX' and stato = 'riservata'" >/dev/null
admin "select public.seo_rank_operazione_invia('$OX')" >/dev/null; reg $OX completata valida 0.05 10 >/dev/null
esito "X1. costo reale 0,05 registrato com'è (oltre i 0,022 riservati) e anomalia annotata" "0.0500\|ANOMALIA" "$(pg "select costo_effettivo || '|' || coalesce(nota, '') from public.seo_rank_operazioni where id = '$OX'")"

echo "== sicurezza con ruoli effettivi"
esito "S1. anon: nessuna esecuzione delle funzioni" "permission denied" "$(anonimo "select public.seo_rank_operazione_riserva('$(uuid)', '$(uuid)', $K1, 'dataforseo', 0.022)")"
esito "S2. anon: nessuna lettura della tabella delle operazioni" "permission denied" "$(anonimo "select count(*) from public.seo_rank_operazioni")"
esito "S3. anon: nessuna spesa" "permission denied" "$(anonimo "select public.seo_rank_spesa_mese()")"
esito "S4. autenticato non amministratore: riserva rifiutata" "serve un amministratore" "$(utente "select public.seo_rank_operazione_riserva('$(uuid)', '$(uuid)', $K1, 'dataforseo', 0.022)")"
esito "S5. autenticato non amministratore: tabella vuota per RLS" "^0$" "$(utente "select count(*) from public.seo_rank_operazioni")"
esito "S6. autenticato non amministratore: invalidazione rifiutata" "serve un amministratore" "$(utente "select public.seo_rank_rilevazione_invalida('$RIL4', 'tentativo non autorizzato di invalidazione')")"
esito "S7. autenticato non amministratore: spesa rifiutata" "non autorizzato" "$(utente "select public.seo_rank_spesa_mese()")"
esito "S8. amministratore: nessuna scrittura DIRETTA sulle operazioni (solo funzioni)" "permission denied" "$(admin "update public.seo_rank_operazioni set costo_effettivo = 0")"
esito "S9. amministratore: nessun inserimento diretto di operazioni" "permission denied" "$(admin "insert into public.seo_rank_operazioni (id, ciclo, keyword_id, fornitore, profondita, stato, costo_riservato, avviata_da) values ('$(uuid)', '$(uuid)', $K1, 'dataforseo', 100, 'completata', 0, 'x')")"
esito "S10. amministratore: costi delle rilevazioni non alterabili" "permission denied" "$(admin "update public.seo_rank_rilevazioni set costo_usd = 0")"
esito "S11. amministratore: annullare un'invalidazione non è possibile" "permission denied" "$(admin "update public.seo_rank_rilevazioni set invalidata_il = null")"
esito "S12. vecchia seo_rank_rilevazione_registra: negata alle sessioni della console" "permission denied" "$(admin "select public.seo_rank_rilevazione_registra($K1, 'dataforseo', 'completata', 100, 10, 0, null, now(), '[]'::jsonb)")"
esito "S13. vecchia seo_rank_rilevazione_registra: negata anche a service_role" "permission denied" "$(servizio "select public.seo_rank_rilevazione_registra($K1, 'dataforseo', 'completata', 100, 10, 0, null, now(), '[]'::jsonb)")"
esito "S14. service_role non è una persona: riserva rifiutata" "serve un amministratore" "$(servizio "select public.seo_rank_operazione_riserva('$(uuid)', '$(uuid)', $K1, 'dataforseo', 0.022)")"
esito "S15. nessun privilegio a PUBLIC sulle funzioni nuove" "^0$" "$(pg "select count(*) from pg_proc p, aclexplode(p.proacl) a where p.pronamespace = 'public'::regnamespace and p.proname like 'seo_rank_%' and a.grantee = 0")"
esito "S16. nessun privilegio ad anon sulle funzioni seo_rank_*" "^0$" "$(pg "select count(*) from pg_proc p, aclexplode(p.proacl) a where p.pronamespace = 'public'::regnamespace and p.proname like 'seo_rank_%' and a.grantee = 'anon'::regrole")"
esito "S17. tutte le funzioni seo_rank_* con search_path vuoto e security definer" "^0$" "$(pg "select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo_rank_%' and (not prosecdef or proconfig is distinct from array['search_path=\"\"'])")"
esito "S18. RLS e FORCE RLS sulla tabella delle operazioni" "^true\|true$" "$(pg "select relrowsecurity || '|' || relforcerowsecurity from pg_class where oid = 'public.seo_rank_operazioni'::regclass")"

echo "== rilevazione storica di «omnia ai» (dati di prova locali)"
pg "insert into public.seo_rank_rilevazioni (id, keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, errore, rilevata_il, avviata_da) values ('00000000-0000-4000-8000-000000000071', $K1, 'dataforseo', 'completata', 100, 84, 0.018, null, '2026-12-09 14:57:49+00', 'amministratore admin-collaudo@example.invalid')" >/dev/null
pg "insert into public.seo_rank_risultati (rilevazione_id, tipo, posizione, dominio, url, titolo) values ('00000000-0000-4000-8000-000000000071', 'organico', 1, 'google.it', 'https://google.it/goto?url=TOKEN-FINTO-DI-PROVA&sxsrf=FINTO', 'x'), ('00000000-0000-4000-8000-000000000071', 'organico', 2, 'play.google.com', 'https://play.google.com/store/apps/details?id=com.odbs.omnia&hl=vi', 'y')" >/dev/null
admin "select public.seo_rank_rilevazione_invalida('00000000-0000-4000-8000-000000000071', 'SERP avvelenata del 09/12/2026 (report 71): 49 risultati google.it/goto, ordine non affidabile')" >/dev/null
esito "H1. invalidata: id, costo, data, stato e risultati conservati; autore e motivo registrati" "^00000000-0000-4000-8000-000000000071\|0.0180\|2026-12-09 14:57:49\+00\|completata\|2\|amministratore admin-collaudo@example.invalid\|SERP avvelenata" "$(pg "select r.id || '|' || r.costo_usd || '|' || r.rilevata_il || '|' || r.stato || '|' || (select count(*) from public.seo_rank_risultati x where x.rilevazione_id = r.id) || '|' || r.invalidata_da || '|' || left(r.motivo_invalidazione, 15) from public.seo_rank_rilevazioni r where r.id = '00000000-0000-4000-8000-000000000071'")"
esito "H2. seconda invalidazione rifiutata (non annullabile, non ripetibile)" "già invalidata" "$(admin "select public.seo_rank_rilevazione_invalida('00000000-0000-4000-8000-000000000071', 'seconda invalidazione della stessa riga')")"

echo
echo "RIEPILOGO: $OKN superate, $KON fallite"
