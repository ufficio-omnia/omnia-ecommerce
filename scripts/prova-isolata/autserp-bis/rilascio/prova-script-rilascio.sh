#!/bin/sh
# Prova degli script PRIMA / DOPO / ritorno indietro sul Postgres isolato (dentro il contenitore autserp-bis-pg, base origin/master SENZA 0152).
q() { psql -U postgres -tAq -v ON_ERROR_STOP=1 "$@"; }
R=/collaudo/autserp-bis/rilascio
q -f "$R/seme-prima.sql"
echo "--- PRIMA"; q -f "$R/01-verifica-prima-0152.sql" | tee /tmp/prima.txt
q -f /collaudo/migrations/0152_seo_rank_affidabilita.sql 2>&1 | grep -v NOTICE
echo "--- DOPO"; q -f "$R/02-verifica-dopo-0152.sql" | tee /tmp/dopo.txt
echo "--- confronto impronte"
grep IMPRONTA /tmp/prima.txt | cut -d'|' -f1,2 > /tmp/prima.imp
grep IMPRONTA /tmp/dopo.txt | cut -d'|' -f1,2 > /tmp/dopo.imp
diff /tmp/prima.imp /tmp/dopo.imp && echo "IMPRONTE PRIMA = DOPO"
echo "--- RITORNO INDIETRO"; q -f "$R/03-ritorno-indietro-0152.sql" 2>&1 | grep -v NOTICE
q -f "$R/01-verifica-prima-0152.sql" > /tmp/ritorno.txt
echo "esiti OK dopo il ritorno: $(grep -c '|OK|' /tmp/ritorno.txt)"; grep FERMO /tmp/ritorno.txt
grep IMPRONTA /tmp/ritorno.txt | cut -d'|' -f1,2 > /tmp/rit.imp
diff /tmp/prima.imp /tmp/rit.imp && echo "IMPRONTE DOPO IL RITORNO = PRIMA"
echo "registrazione diretta di nuovo eseguibile da authenticated: $(q -c "select has_function_privilege('authenticated', 'public.seo_rank_rilevazione_registra(bigint,text,text,integer,integer,numeric,text,timestamptz,jsonb)', 'execute')")"
echo "--- riapplico la 0152 dopo il ritorno"
q -f /collaudo/migrations/0152_seo_rank_affidabilita.sql 2>&1 | grep -v NOTICE
echo "esiti OK del DOPO: $(q -f "$R/02-verifica-dopo-0152.sql" | grep -c '|OK|')"
echo "--- il ritorno indietro si FERMA se esistono dati prodotti dopo la 0152"
q -c "update public.seo_rank_rilevazioni set qualita = 'valida'" >/dev/null
q -f "$R/03-ritorno-indietro-0152.sql" 2>&1 | grep -o "ritorno indietro fermo[^.]*"
echo "tabella operazioni ancora presente: $(q -c "select to_regclass('public.seo_rank_operazioni') is not null")"
