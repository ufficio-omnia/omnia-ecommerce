#!/bin/sh
# Prova della proposta di sanificazione su dati SINTETICI (contenitore isolato, 0152 applicata dopo il seme). Token finti «FINTO…».
q() { psql -U postgres -tAq -v ON_ERROR_STOP=1 "$@"; }
R=/collaudo/autserp-bis/rilascio
q -f "$R/seme-prima.sql"
# una seconda rilevazione (altra keyword) con un URL di reindirizzamento: NON deve essere toccata
q -c "insert into public.seo_rank_rilevazioni (id, keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, rilevata_il, avviata_da) select '00000000-0000-4000-8000-000000000072', id, 'dataforseo', 'completata', 100, 100, 0.02, '2026-12-09 15:30:00+00', 'collaudo' from public.seo_rank_keyword where keyword = 'ai per gare d''appalto'"
q -c "insert into public.seo_rank_risultati (rilevazione_id, tipo, posizione, dominio, url, titolo) values ('00000000-0000-4000-8000-000000000072', 'organico', 1, 'google.it', 'https://google.it/goto?url=https://altro.it/&gsessionid=FINTOALTRO', 'z'), ('00000000-0000-4000-8000-000000000071', 'organico', 3, 'google.it', 'https://www.google.it/url?sa=t&url=https%3A%2F%2Fomnia-ai.it%2F&ved=FINTO789&usg=FINTOABC', 'w')"
q -f /collaudo/migrations/0152_seo_rank_affidabilita.sql 2>&1 | grep -v NOTICE
impronta() { q -c "select md5(string_agg(rilevazione_id::text || tipo || posizione || dominio || url || coalesce(titolo, ''), ',' order by rilevazione_id, tipo, posizione)) from public.seo_rank_risultati"; }
I0=$(impronta)
echo "--- esecuzione così com'è (termina con ROLLBACK)"
q -f "$R/04-proposta-sanificazione-token.sql"
[ "$(impronta)" = "$I0" ] && echo "OK  con ROLLBACK nessuna riga cambiata"
echo "--- esecuzione con COMMIT (solo nel contenitore)"
sed 's/^rollback; --.*/commit;/' "$R/04-proposta-sanificazione-token.sql" > /tmp/sanifica-commit.sql
q -f /tmp/sanifica-commit.sql
echo "--- stato finale (contenitore, dati finti)"
q -c "select rilevazione_id::text || ' #' || posizione || ' ' || url from public.seo_rank_risultati order by rilevazione_id, posizione"
echo "--- seconda esecuzione: nulla da cambiare (idempotente)"
I1=$(impronta); q -f /tmp/sanifica-commit.sql >/dev/null; [ "$(impronta)" = "$I1" ] && echo "OK  seconda esecuzione senza effetti"
echo "--- con zero o più righe bersaglio la proposta si ferma"
q -c "update public.seo_rank_rilevazioni set rilevata_il = rilevata_il - interval '1 day' where id = '00000000-0000-4000-8000-000000000071'"
q -f "$R/04-proposta-sanificazione-token.sql" 2>&1 | grep -o "sanificazione ferma[^,]*"
