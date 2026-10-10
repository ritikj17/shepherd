#!/usr/bin/env bash
set -eu
export AI_SERVICE_TOKEN="$(python -c 'import secrets; print(secrets.token_hex(32))')"
export AI_SERVICE_URL=http://127.0.0.1:8001
(cd /srv/intel && exec env -u SUPABASE_SERVICE_ROLE_KEY -u REDIS_URL /opt/intel/bin/uvicorn app.main:app --host 127.0.0.1 --port 8001 --no-access-log) &
intel=$!
(cd /srv/core && exec /opt/core/bin/uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --no-access-log) &
core=$!
trap 'kill "$core" "$intel" 2>/dev/null || true' EXIT
trap 'exit 0' TERM INT
wait -n "$core" "$intel"
exit 1
