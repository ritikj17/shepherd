SHELL := /bin/bash
ifneq ($(wildcard /opt/homebrew/opt/node@22/bin/node),)
export PATH := /opt/homebrew/opt/node@22/bin:$(PATH)
endif
.PHONY: bootstrap install dev stop test lint build seed smoke reset clean e2e unit database
bootstrap install:
	./scripts/bootstrap.sh
dev:
	./scripts/dev.sh
stop:
	./scripts/stop.sh
test: unit e2e
	@if command -v postgrest >/dev/null && (command -v initdb >/dev/null || test -x /opt/homebrew/opt/postgresql@16/bin/initdb); then $(MAKE) database; else echo "SKIP native database tests (requires PostgreSQL and PostgREST)"; fi
unit:
	cd apps/web && npm test
	cd services/api && .venv/bin/pytest -q
	cd services/intelligence && .venv/bin/pytest -q
lint:
	cd apps/web && npm run lint && npm run typecheck
build:
	cd apps/web && npm run build
seed:
	services/api/.venv/bin/python scripts/seed_demo.py
smoke: dev
	./scripts/smoke_test.sh
reset: stop
	$(MAKE) dev
clean: stop
	python3.12 -c "import shutil; shutil.rmtree('.shepherd', ignore_errors=True)"
database:
	./scripts/test_database.sh
e2e: dev
	@if ! test -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; then cd apps/web && npx playwright install chromium; fi
	cd apps/web && npx playwright test
