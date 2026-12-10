#!/usr/bin/env bash
# Collaudo SQL AUT-SERP BIS (report 73): Postgres Supabase isolato (--rm, --network none, nessuna porta né volume), schema di
# origin/master (migrazioni 0001…0150, stub dichiarati dei servizi esterni), poi la 0152 due volte (idempotenza).
set -u
export MSYS_NO_PATHCONV=1
C=autserp-bis-pg
IMG=public.ecr.aws/supabase/postgres:17.11.0.018
docker rm -f $C >/dev/null 2>&1
docker run -d --rm --name $C --network none -e POSTGRES_PASSWORD=collaudo-locale $IMG >/dev/null
for i in $(seq 1 60); do [ "$(docker inspect -f '{{.State.Health.Status}}' $C 2>/dev/null)" = healthy ] && break; sleep 2; done
docker exec -u root $C mkdir -p /collaudo
tar -cf - -C supabase migrations | docker exec -i -u root $C tar -xf - -C /collaudo
tar -cf - -C scripts/prova-isolata autserp-bis | docker exec -i -u root $C tar -xf - -C /collaudo
docker exec -u root $C chmod -R a+rX /collaudo
# primo argomento facoltativo: migrazioni da NON applicare (espressione per grep; predefinita ^0152)
ESCLUSE="${1:-^0152}"
docker exec -e ESCLUSE="$ESCLUSE" $C sh -c '
cd /collaudo/migrations
psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q -f /collaudo/autserp-bis/00-stub-servizi-supabase.sql || exit 1
ok=0; ko=0
for f in $(ls *.sql | grep -v -E "$ESCLUSE"); do
  if psql -U postgres -v ON_ERROR_STOP=1 -q -f $f > /tmp/o.txt 2>&1; then ok=$((ok+1)); else ko=$((ko+1)); echo "ERRORE $f: $(grep -m1 -i error /tmp/o.txt)"; fi
done
echo "migrazioni di origin/master applicate: $ok, con errori: $ko"
'
