#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d /opt/homebrew/opt/node@22/bin ]]; then export PATH="/opt/homebrew/opt/node@22/bin:$PATH"; fi
python3.12 scripts/configure_demo.py
(cd apps/web && npm ci --no-fund)
for service in services/api services/intelligence; do
  python3.12 -m venv "$service/.venv"
  "$service/.venv/bin/python" -m pip install --disable-pip-version-check -r "$service/requirements.lock"
done
echo "Demo configuration ready. The in-memory database is seeded when the services start."
