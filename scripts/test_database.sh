#!/usr/bin/env bash
# Disposable substitute for the Supabase platform schemas. No configured database is accessed.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d /opt/homebrew/opt/postgresql@16/bin ]]; then export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"; fi
tmpdb=$(mktemp -d)
pgport=$(python3.12 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')
restport=$(python3.12 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')
cleanup() {
  if [[ -n "${rest_pid:-}" ]]; then kill "$rest_pid" 2>/dev/null || true; fi
  pg_ctl -D "$tmpdb/data" stop -m fast >/dev/null 2>&1 || true
  rm -rf "$tmpdb"
}
trap cleanup EXIT
initdb -D "$tmpdb/data" --no-locale --encoding=UTF8 -A trust >"$tmpdb/init.log"
pg_ctl -D "$tmpdb/data" -l "$tmpdb/db.log" -o "-h '' -k $tmpdb -p $pgport" start >/dev/null
export SHEPHERD_TEST_DSN="postgresql:///postgres?host=$tmpdb&port=$pgport"
psql "$SHEPHERD_TEST_DSN" -q -v ON_ERROR_STOP=1 <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid,name text,bucket_id text);
create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
SQL
for migration in supabase/migrations/*.sql; do psql "$SHEPHERD_TEST_DSN" -q -v ON_ERROR_STOP=1 -f "$migration"; done
for migration in supabase/migrations/202612*.sql; do psql "$SHEPHERD_TEST_DSN" -q -v ON_ERROR_STOP=1 -f "$migration"; done
export PGRST_DB_URI="$SHEPHERD_TEST_DSN" PGRST_DB_ANON_ROLE=anon PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT="$restport"
export PGRST_JWT_SECRET
PGRST_JWT_SECRET=$(openssl rand -hex 32)
export SHEPHERD_TEST_SERVICE_TOKEN
SHEPHERD_TEST_SERVICE_TOKEN=$(services/api/.venv/bin/python -c 'import os,jwt,time;print(jwt.encode({"role":"service_role","exp":int(time.time())+300},os.environ["PGRST_JWT_SECRET"]))')
export SHEPHERD_TEST_REST="http://127.0.0.1:$restport"
# The API normally talks through Kong, which strips /rest/v1.
export PGRST_SERVER_PROXY_URI="$SHEPHERD_TEST_REST"
postgrest >"$tmpdb/rest.log" 2>&1 &
rest_pid=$!
for i in {1..40}; do curl -fsS "$SHEPHERD_TEST_REST/" >/dev/null 2>&1 && break; sleep .25; done
(cd services/api && .venv/bin/pytest -q tests/test_postgres.py tests/test_partner_integration.py)
