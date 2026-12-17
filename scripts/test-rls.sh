#!/bin/sh
# Прогоняет миграцию и проверки RLS на временном PostgreSQL. Нужны initdb/pg_ctl/psql в PATH (или PGBIN).
set -eu
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-$(dirname "$(command -v pg_ctl)")}
DIR=$(mktemp -d)
trap '"$PGBIN/pg_ctl" -D "$DIR/data" stop -m immediate >/dev/null 2>&1; rm -rf "$DIR"' EXIT
"$PGBIN/initdb" -D "$DIR/data" -U postgres >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
run() { PGOPTIONS='--client-min-messages=notice' "$PGBIN/psql" -h "$DIR" -U postgres -d postgres -q -v ON_ERROR_STOP=1 -o /dev/null -f "$1"; }
run supabase/tests/stubs.sql
for f in supabase/migrations/*.sql; do run "$f"; done
run supabase/tests/fixtures.sql
run supabase/tests/rls.sql
echo "RLS: все проверки пройдены"
