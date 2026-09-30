# Build log

## 2 December 2026

| Command | Observed output or decision |
|---|---|
| `uname -a` | Darwin 27.2.0, arm64 |
| `node --version`, `npm --version` | v26.12.1, 11.20.0 at baseline. Homebrew Node 22 installed for builds. |
| `python3.12 --version`, `tesseract --version`, `git --version` | Python 3.12.16, Tesseract 5.5.4, Git 2.54.0 |
| `docker --version`, `docker compose version` | Command unavailable. Local services used virtual environments and Node. |
| `supabase --version` | Initially missing. Installed CLI reported 3.5.0. |
| `git switch -c codex/autonomous-hardening` | Switched to a new branch. Preserved existing working-tree changes. |
| Baseline `npm run lint`, `npm test`, `npm run typecheck` | 17 errors and 62 warnings at baseline. Unit tests 54 passed. TypeScript passed. |
| Baseline API and intelligence `.venv/bin/pytest -q` | 60 and 16 passed respectively. |
| `npm audit --audit-level=high`, then `npm audit fix` | Initial 7 moderate and 1 critical advisory. After lockfile update npm reported zero known vulnerabilities. |
| `pip-audit -r requirements.lock --no-deps --disable-pip` | No known vulnerabilities for either service at that checkpoint, before the PostgreSQL driver addition. |
| `npx knip` | Flagged unused exports and three potentially unused files, including the runtime-registered service worker. |
| `bandit -qr services/api/app` | Three low and one medium result at the initial checkpoint. |
| `gitleaks git --redact` | One historical test JWT fixture in commit 826ee9ee. Replaced the current fixture with a per-run secret and recorded the historical finding by exact fingerprint. |
| `make dev` | Actual HTTP smoke completed from PNG upload through report and partner case acknowledgement, including expired relay HTTP 410. |
| `make build` | Initial Turbopack CSS worker socket operation failed. Webpack compiled and generated all 20 routes at the first successful build. |
| `scripts/test_database.sh` | Full application migrations applied to a disposable PostgreSQL cluster with minimal Supabase platform schemas. Native restart test and partner lifecycle passed after selecting UTF-8 instead of SQL_ASCII. |
| `npx playwright test` | First run 4 passed, 3 accessibility failures. Second run 6 passed, 1 dashboard contrast failure. |

## Handoff verification

The first clean clone at cd192d2 installed all locked dependencies into fresh local environments. `make lint test build smoke e2e` passed: 56 web, 66 core (2 skipped), 19 intelligence and 7 browser cases. The full smoke reached “PASS Expired relay”. The checkout used no external service keys.

After adding camera upload comparison, local QR verification, opt-in regression cases, a signed retry test and the shared quota exercise, `make lint test` reported “0 errors, 47 warnings”, “56 passed”, “70 passed, 2 skipped”, “22 passed”, “10 passed” (Playwright) and “3 passed” (native database). The following `make build` and `make smoke` exited successfully. Native test uses a disposable cluster and Unix-socket Valkey for the shared quota test in the core suite. `npm audit --audit-level=high` reported “found 0 vulnerabilities”. Both `pip-audit -r requirements.lock --no-deps --disable-pip` runs reported “No known vulnerabilities found”. OpenAPI validation reported “8000 53 operations valid” and “8001 7 operations valid”. See the [test report](TEST_REPORT.md) for timings and limitations.

## Final release candidate

A new clone of `fab4db7` ran `make bootstrap`, `make lint`, `make build`, `make test` and `make smoke` with empty provider credentials. Production build included the confirmation, password recovery and public verification routes. Output excerpts:

```text
0 errors, 47 warnings
Tests 56 passed (56)
73 passed, 2 skipped
23 passed, 1 warning
13 passed (35.1s)
3 passed in 0.16s
PASS Stored bytes verified
PASS Contact acknowledgement
PASS PDF download
PASS Scoped referral and partner acknowledgement
PASS Expired relay
```

The 3-test database target ran after the 13 browser tests. The core suite included its separate Unix-socket Valkey test and a worker recovery test that observed HTTP 503 during a transient store outage and HTTP 200 on recovery. The real hosted Supabase anon-key check remained conditional. After the clean-clone smoke, the original local stack was restarted and seeded.
