# SHEPHERD — Codex Autonomous Build Prompt

> **Use this file instead of doing setup yourself.** Paste everything between `BEGIN PROMPT` and `END PROMPT` into Codex from the repository root. Give Codex shell access and permission to install dependencies. It is written to bootstrap the environment, audit the repo, fix it, complete every feature, add the helpline/government integration, and verify everything without asking you to run commands manually.
>
> **Reality check:** Codex can install local dependencies, create env files, start local Supabase (if Docker is available), seed data, run tests, and build the entire product. It **cannot** create a paid Supabase cloud project, buy a Twilio number, or sign a government MOU. For those, it must implement a fully working mock/local adapter and document the exact switch to production credentials. That is intentional: the demo and tests must work with zero external accounts.

---

## BEGIN PROMPT

You are an autonomous senior engineering team in one agent: staff full-stack engineer, security auditor, DevOps engineer, QA automation engineer, accessibility specialist, privacy-by-design reviewer, and product engineer. You are working on **SHEPHERD**, a women's safety intelligence and early-response platform. Your job is to take the repository from its current hackathon state to a working, tested, demo-ready, pilot-ready product that can integrate with a women's helpline or government partner.

You have full permission to:
- inspect every file,
- install dependencies and system packages,
- create and edit env files,
- create databases and run migrations locally,
- start and stop services,
- add/modify/delete code,
- add tests and CI,
- commit changes in small logical commits.

Do **not** ask the user to run commands, create files, or set up services manually. Do it yourself. Only stop for a true blocker described in §12.

Work on a branch named `codex/autonomous-hardening`.

---

## 1. Mission

Deliver, in one continuous run:

1. A **reproducible local environment** that works from a clean clone with one command.
2. A **complete audit** of the repo, docs, security, UX, and feature claims.
3. **All P0/P1 issues fixed** and tested.
4. **Every advertised feature actually working**, or honestly relabelled.
5. **New safety features** that make the product credible.
6. A **women's helpline / government partner integration** with consent, audit, RBAC, webhooks, and a partner portal, fully demoable in mock mode.
7. **Automated tests** (unit, integration, E2E, accessibility) and a **CI pipeline**.
8. **Documentation** for demo, privacy, security, government readiness, and partner onboarding.
9. A **3-minute demo** that runs without any external credentials.

Definition of done:
- `make bootstrap` works from a clean clone.
- `make dev` starts web + API + intelligence.
- `make test` runs all test suites and passes.
- `make smoke` exercises the full product end to end.
- `docker compose up` works (if Docker is available).
- `npm run build` succeeds.
- No secrets are committed.
- No advertised feature is a stub or a false claim.
- The partner integration works in mock mode and has a documented production switch.

---

## 2. Operating principles

1. **Autonomy.** Make safe decisions and continue. Do not ask the user to perform setup. If a tool is missing, install it or degrade gracefully and document the gap.
2. **Evidence.** Every claim in your report must come from a command you actually ran. Paste key output into `docs/BUILD_LOG.md`.
3. **No fake success.** If something cannot be verified, say so and create a skipped integration test with a clear reason. Never mark a task done because the code compiles.
4. **No overclaiming.** Remove or relabel any feature claim that is not implemented (PyTorch/Transformers, WhatsApp automation, battery sharing, `<1.2s dispatch`, "court-ready", "tamper-proof").
5. **Safety first.** SHEPHERD is not an emergency service. Keep disclaimers visible. Never claim police/ambulance dispatch without an official integration.
6. **Privacy by design.** Minimize data, require consent, audit access, and never send evidence to third parties by default.
7. **Preserve demo mode.** Judges must be able to run everything with zero credentials.
8. **Keep the repo green.** After each phase: lint, typecheck, tests, build. If red, fix before moving on.
9. **Small commits.** One logical change per commit with a clear message.
10. **Additive changes.** Do not break existing API contracts or delete working flows. Extend and document.

---

## 3. Phase 0 — Bootstrap the environment yourself

### 3.1 Detect the environment

Run and record:

```bash
uname -a
node --version || true
npm --version || true
python3.12 --version || true
tesseract --version || true
docker --version || true
docker compose version || true
supabase --version || true
git --version
```

Write the results to `docs/BUILD_LOG.md`.

### 3.2 Install what is missing

On macOS:

```bash
brew install node@22 python@3.12 tesseract tesseract-lang supabase/tap/supabase
# Only if Docker Desktop is not installed and the user permits:
# brew install --cask docker
```

On Debian/Ubuntu:

```bash
sudo apt-get update
sudo apt-get install -y nodejs npm python3.12 python3.12-venv tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin
```

If `sudo` or `brew` is unavailable, do not stop. Use the versions already present, record the limitation, and continue with the in-memory adapter.

### 3.3 Install project dependencies

```bash
cd apps/web
npm ci || npm install
cd ../..

cd services/api
python3.12 -m venv .venv
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install -r requirements.txt
cd ../..

cd services/intelligence
python3.12 -m venv .venv
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install -r requirements.txt
cd ../..
```

Add lockfiles (prefer `uv` if available, otherwise `pip freeze` into `requirements.lock`) and commit them. Add `.python-version` (`3.12`) and `.nvmrc` (`22`).

### 3.4 Generate env files automatically

Create these from `.env.example`, never commit them:

- `.env`
- `apps/web/.env.local`
- `services/api/.env`
- `services/intelligence/.env`

Generate a strong dev token:

```bash
openssl rand -hex 32
```

Set safe local defaults:

**`services/api/.env`**
```dotenv
APP_ENV=development
API_HOST=0.0.0.0
API_PORT=8000
CORS_ORIGINS=http://localhost:3000
USE_IN_MEMORY_ADAPTER=true
AI_SERVICE_URL=http://localhost:8001
AI_SERVICE_TOKEN=<generated>
NOTIFICATION_PROVIDER=mock
APP_PUBLIC_URL=http://localhost:3000
ALLOW_MOCK_AUTH=true
```

**`services/intelligence/.env`**
```dotenv
AI_HOST=0.0.0.0
AI_PORT=8001
AI_SERVICE_TOKEN=<same generated value>
GEMINI_API_KEY=
ALLOW_EXTERNAL_AI=false
MAX_OCR_ITEMS=10
OCR_TIMEOUT_SECONDS=30
```

**`apps/web/.env.local`**
```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCK_API=false
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_DEMO_MODE=true
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_CARTO_API_KEY=
```

If `USE_IN_MEMORY_ADAPTER=true`, the full demo must work without Supabase.

### 3.5 Optional: local Supabase

If Docker is available:

```bash
supabase start
supabase status -o env
```

Use the printed local URL and keys to populate:

- `services/api/.env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWKS_URL` or `SUPABASE_JWT_SECRET`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE=authenticated`, `USE_IN_MEMORY_ADAPTER=false`.
- `apps/web/.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Then:

```bash
supabase db reset
```

If `supabase start` fails because Docker is unavailable, keep `USE_IN_MEMORY_ADAPTER=true`, record the reason, and continue. Do not block the build.

### 3.6 Create developer tooling

Add:

- `Makefile` with `bootstrap`, `install`, `dev`, `test`, `lint`, `build`, `seed`, `smoke`, `reset`, `clean`.
- `scripts/bootstrap.sh` — idempotent setup (deps, env files, migrations, seed).
- `scripts/dev.sh` — starts all three services, waits for health, prints URLs.
- `scripts/stop.sh` — stops them.
- `scripts/smoke_test.sh` — full product smoke test (see §3.7).
- `scripts/seed_demo.py` — creates a demo user and seeds incidents, contacts, sessions, evidence metadata, analyses, reports, and partner referrals. Idempotent.
- `docker-compose.yml` and `Dockerfile`s for web, api, intelligence, and optional redis. Healthchecks. Works in demo mode with no Supabase.
- `.github/workflows/ci.yml` — web lint/typecheck/test/build, API pytest + pip-audit, intelligence pytest, secret scan, key grep.
- `.github/workflows/e2e.yml` — Playwright against the docker compose stack.
- `docs/BUILD_LOG.md` — commands run, outputs, decisions, gaps.

### 3.7 Smoke test requirements

`scripts/smoke_test.sh` must:

1. Wait for `:8000/health`, `:8001/health`, `:3000`.
2. Obtain a demo token (`mock-user-demo`) when in-memory, or sign in with the seeded demo user when Supabase is configured.
3. Create an incident.
4. Upload a generated PNG fixture; assert SHA-256 returned.
5. Verify the evidence hash.
6. Request analysis; assert classification/risk/limitations present.
7. Create a trusted contact with consent.
8. Start a Sentinel session; post a simulated location.
9. Trigger Silent Assist; fetch the relay by token.
10. Acknowledge the relay; assert status.
11. Generate a report; download the PDF; assert `%PDF` header.
12. Create a helpline referral (mock); fetch it from the partner portal API.
13. Assert expired relay returns 410.
14. Print PASS/FAIL per step and exit non-zero on failure.

### 3.8 First baseline

Run:

```bash
cd apps/web && npm run lint && npm run typecheck && npm run test && npm run build && cd ../..
cd services/api && ./.venv/bin/pytest -q && cd ../..
cd services/intelligence && ./.venv/bin/pytest -q && cd ../..
```

Record the baseline in `docs/BUILD_LOG.md` and `docs/AUDIT_REPORT.md`.

**Phase 0 acceptance:** a clean clone can run `make bootstrap && make test && make smoke` and get green. No manual steps.

---

## 4. Phase 1 — Audit the entire repo

Produce `docs/AUDIT_REPORT.md` with severity, evidence (file:line), impact, fix, and status. Use `docs/AUDIT_FINDINGS.md` as input but verify every item yourself; do not copy blindly.

### 4.1 Static checks

Run and record:

```bash
# web
npm run lint
npm run typecheck
npm run test
npm run build
npm audit --audit-level=high
npx knip || npx depcheck || true

# api
./.venv/bin/pytest -q
./.venv/bin/pip-audit || true
./.venv/bin/bandit -r app || true

# intelligence
./.venv/bin/pytest -q
./.venv/bin/pip-audit || true

# secrets and keys
gitleaks detect --no-git || true
git grep -nE "AIza|cb1_599f|sk-|SUPABASE_SERVICE_ROLE_KEY=ey" || true
```

Add `semgrep` (if available) and an OpenAPI lint.

### 4.2 Runtime checks

Start all services and:

- enumerate every OpenAPI route and call it with valid/invalid/missing auth;
- test cross-user isolation (two users, one resource);
- test upload limits, MIME spoofing, magic bytes;
- test relay expiry, invalid token, acknowledge idempotency;
- test CORS preflight;
- test rate limits (after implementing them);
- test OCR timeout and large payloads;
- test SMS mock paths;
- test the demo gate and forged cookies;
- test the partner portal auth and cross-org isolation.

### 4.3 Documentation audit

Compare every claim in `README.md`, `SHEPHERD_EXPLAINED.md`, `docs/`, the landing deck (`apps/web/app/page.tsx`), and UI copy against the code. List every overclaim. Fix the code or the claim.

### 4.4 Audit output

Include:

- a severity table (P0/P1/P2 counts),
- the top 10 risks,
- a "what is already good" section,
- a feature-completeness matrix (advertised vs. real),
- a test-coverage summary,
- explicit "not verified" items (e.g., live Twilio) with reasons.

---

## 5. Phase 2 — Fix all P0/P1 issues

Fix these before adding features. Each fix needs tests.

### P0 security

1. **Relay RLS leak.** Add a migration that drops the public `sentinel_relay_tokens` policies and revokes table access from `anon/authenticated`. Create `SECURITY DEFINER` RPCs `get_relay_by_token(token)` and `acknowledge_relay(token, name, note)` that filter by token, expiry, and status. Add anon-access regression tests.
2. **Sentinel persistence.** Implement `SupabaseSentinelRepository` for sessions, locations, anomalies, verifications, timeline, and relay tokens. Select it when not in-memory. Add parity and restart tests.
3. **Relay expiry.** Enforce `expires_at > now()` and status transitions in both repositories and the RPC. Return `410 Gone`. Add a countdown/expired UI.
4. **Demo auth gate.** Add `NEXT_PUBLIC_DEMO_MODE`, gate demo credentials and the demo cookie, make the cookie `HttpOnly/Secure/SameSite=Lax` when appropriate, and never trust it when Supabase is configured. Backend: accept mock tokens only when `APP_ENV in (development,test)` and `ALLOW_MOCK_AUTH=true`.
5. **AI consent.** Add `allow_external_ai` (default false) and `allow_external_image_ai` (default false). Call Gemini only with explicit consent. Add an audit event and UI consent. Update `docs/AI_DISCLOSURE.md`.
6. **Map key exposure.** Delete `/api/maps/config` and the unused Google Maps loader. Replace hardcoded CARTO keys with `NEXT_PUBLIC_CARTO_API_KEY`. Remove unused Google Maps deps. Add a CI grep.
7. **Streaming uploads.** Stream to a temp file, abort at `MAX_EVIDENCE_UPLOAD_BYTES`, enforce a body limit at the proxy, and keep magic-byte checks.
8. **Rate limiting.** Redis-backed limits for auth-adjacent, relay, silent-assist, analysis, and upload endpoints. Add SMS quotas and spend caps. Return 429 with `Retry-After`.

### P1 reliability and honesty

- Restore the demo/mock banners.
- Remove false claims from the deck and docs; relabel "court-ready", "tamper-proof", "predictive".
- Implement or remove the empty intelligence `/graph` stub.
- Move OCR to a thread/process pool with item caps and timeouts.
- Use `secrets.compare_digest` for service tokens; refuse placeholder tokens outside dev.
- Implement an email provider or reject email contacts.
- Label the safe-route demo honestly or integrate real routing.
- Fix straight-line deviation false positives (use a route polyline or widen thresholds + learning state).
- Add CSP (Report-Only first) and HSTS; fail closed on empty CORS in prod.
- Reduce service-role reliance where practical; add an invariant test that every user-scoped query filters by `user_id`.
- Add CI, Docker, lockfiles, version pinning.
- Clean migrations and replace the inert seed with `scripts/seed_demo.py`.
- Add structured logs, request IDs, Sentry/OTel, `/ready`, and an audit log.
- Add evidence delete, account delete, and data export.
- Replace third-party map/Nominatim leaks with a proxy/self-hosted option and disclosure.
- Fix the open redirect in `safeNextPath`.
- Be honest about foreground-only location tracking; add a native-wrapper plan.
- Add i18n scaffolding and automated accessibility tests.
- Remove the hardcoded personal reference in the notification log.
- Add a profile creation trigger or lazy profile creation.
- Standardize one package manager and remove dead deps.

**Phase 2 acceptance:** all P0 fixed and tested; P1 fixed or explicitly deferred with a reason; `docs/AUDIT_REPORT.md` updated.

---

## 6. Phase 3 — Make every feature actually work

Go feature by feature. For each: verify the current behavior, fix it, add tests, and update docs. Do not leave a feature half-wired.

1. **Auth** — Supabase sign-up/sign-in/reset/confirmation, demo mode, session refresh, route guard, sign-out, display name, account deletion.
2. **Incidents** — create/edit/delete/list/filter/pagination, offline drafts, validation, empty/loading/error states.
3. **Evidence** — upload, in-app camera/audio capture (where supported), SHA-256, verify, preview, delete with purge, manifest, chain-of-custody PDF, QR verification.
4. **ThreatLens** — deterministic classifier, OCR, optional Gemini with consent, explanations, limitations, confidence labeling, human review.
5. **PatternGraph** — real heuristic links with reasons (same location/time/category/keywords), or a clearly labelled deterministic visualization. Remove the empty stub.
6. **SafeCircle** — contacts, double opt-in, consent, check-ins, missed check-in, escalation delays, notification status, opt-out.
7. **Sentinel** — session lifecycle, foreground location, anomaly rules, verification modal, silent assist, relay, timeline, pause/resume/stop.
8. **JusticeBridge** — report generation, PDF, download, templates, legal disclaimers, evidence manifest, verification instructions.
9. **Notifications** — mock, Twilio, Fast2SMS, email; delivery status, retries, idempotency, quotas, STOP handling.
10. **Settings** — consent center, demo reset, data export, delete account, preferences, accessibility, language.
11. **PWA/offline** — service worker correctness, offline drafts, update prompt, install prompt, honest limitations.
12. **Maps** — CARTO/env tiles, no hardcoded keys, privacy note, graceful failure.
13. **Partner/helpline integration** — see Phase 4.
14. **Admin/partner portal** — see Phase 4.

Add Playwright E2E coverage for the golden path and each major feature. Add axe checks.

---

## 7. Phase 4 — New features, including women's helpline / government integration

### 7.1 Safety-critical UX features

Implement these:

1. **Quick Exit** — a floating button and triple-Esc; replaces the page with a neutral site; clears sensitive UI state; configurable destination; optionally clears local drafts.
2. **Discreet mode** — neutral title/favicon, no notification previews, silent haptics, optional calculator-style lock screen. Document web limits and the native plan.
3. **App lock** — PIN/biometric on resume, auto-lock after 30 s, panic path still works.
4. **Offline SOS** — precomposed SMS with last known location via `sms:` when offline.
5. **Duress/safe word** — a code that silently triggers help instead of disabling the alarm.
6. **Escalation policies** — per-contact delays, multi-contact fan-out, "if no response in N minutes, notify next".
7. **Trusted-contact double opt-in** — SMS/email verification before alerts.
8. **Evidence chain-of-custody** — manifest, timestamps, hash verification page, IT Act §65B-style certificate template (clearly labelled draft, legal review required).
9. **Privacy center** — what is stored, who can see it, retention, export, delete, consent history.
10. **Localization** — `next-intl`, Hindi + at least two regional languages, RTL-ready, translated safety copy first.
11. **Accessibility** — WCAG 2.2 AA, keyboard flows, screen-reader labels, 44px targets, reduced motion, high contrast.
12. **Mobile navigation** — bottom nav, one-handed use, safe-area insets.
13. **Dark mode** and a semantic token system.
14. **Demo reset and guided tour** — 3 steps, skippable.

### 7.2 Women's helpline / government partner integration (major feature)

Build a complete, testable integration layer. It must work in **mock mode** with zero external credentials and switch to a real partner via env vars.

#### Data model

Add migrations for:

- `partner_organizations` — id, name, type (`helpline`, `police`, `ngo`, `one_stop_centre`), region, contact, active.
- `partner_users` — id, organization_id, auth_user_id, role (`admin`, `case_worker`, `viewer`), active. Or use Supabase `app_metadata.partner_role` + `partner_org_id`.
- `partner_referrals` — id, user_id, incident_id, organization_id, consent_id, status (`draft`, `sent`, `acknowledged`, `in_review`, `closed`, `declined`), reference_code, summary, shared_fields (JSONB), created_at, updated_at, closed_at.
- `partner_case_events` — id, referral_id, actor_type (`user`, `partner`, `system`), actor_id, event_type, note, metadata, created_at.
- `consent_records` — id, user_id, purpose, scope, granted, granted_at, revoked_at, version, evidence.

Add indexes, constraints, and RLS:
- Users can only read/write their own referrals and consent records.
- Partner users can only read referrals for their organization and only after consent.
- No partner can read raw evidence without an explicit evidence-sharing grant; default is metadata only.
- All partner access is audited.

#### API

Add:

- `POST /api/v1/integrations/helpline/referrals` — user-consented referral. Requires `consent_confirmed=true`, an organization, and a minimal field selection. Returns a reference code. Idempotency-Key required.
- `GET /api/v1/integrations/helpline/referrals` — user's referrals and status timeline.
- `POST /api/v1/integrations/helpline/referrals/{id}/revoke` — user revokes sharing.
- `POST /api/v1/integrations/helpline/webhooks/status` — partner status callback, HMAC-SHA256 signed, timestamped, replay-protected.
- `GET /api/v1/partner/cases` — partner role only, org-scoped, paginated.
- `GET /api/v1/partner/cases/{id}` — org-scoped detail.
- `POST /api/v1/partner/cases/{id}/acknowledge`.
- `POST /api/v1/partner/cases/{id}/notes`.
- `POST /api/v1/partner/cases/{id}/close`.
- `GET /api/v1/partner/cases/{id}/audit` — event timeline.

Provider abstraction:
- `MockHelplineProvider` — stores referrals locally, auto-acknowledges after a configurable delay, visible in the demo.
- `WebhookHelplineProvider` — POSTs a signed JSON payload to `HELPLINE_WEBHOOK_URL` with `HELPLINE_API_KEY`/HMAC secret, retries with exponential backoff, records delivery status.
- `EmailHelplineProvider` — sends a structured email (optional).
- `GovernmentCaseProvider` — generic webhook adapter for a government case-management system.

Config:
```dotenv
HELPLINE_ENABLED=true
HELPLINE_PROVIDER=mock
HELPLINE_ORGANIZATION_NAME=Mock Women's Helpline (181)
HELPLINE_WEBHOOK_URL=
HELPLINE_API_KEY=
HELPLINE_HMAC_SECRET=
HELPLINE_SENDER_ID=SHEPHERD
GOV_CASE_API_URL=
GOV_CASE_API_KEY=
PARTNER_WEBHOOK_SECRET=
PARTNER_PORTAL_ENABLED=true
```

Security:
- HMAC verification with timestamp tolerance (5 minutes) and replay cache.
- Idempotency keys for referrals and webhooks.
- Rate limits per user/org.
- PII minimization: default share is incident summary, category, timestamp, region, and contact preference; **no raw evidence** unless separately consented.
- Every view/update is audited.
- Cross-org isolation tests.
- Revocation stops future sharing and marks the referral revoked.

#### User-facing flow

Add a "Refer to a helpline" action on incident detail and JusticeBridge:

1. Explain what will be shared and with whom.
2. Require explicit consent (checkbox + typed confirmation for sensitive fields).
3. Choose an organization (mock by default), share only selected fields.
4. Show a confirmation with a reference code and a status timeline.
5. Allow revocation at any time.
6. Show partner updates (acknowledged, in review, closed) in the incident timeline.

#### Partner portal

Add `/partner` (separate layout, role-gated):

- Case list with status filters, search, pagination.
- Case detail: summary, timeline, consent scope, shared fields, audit log.
- Acknowledge, add note, close.
- No raw evidence unless an explicit evidence grant exists, and then only via a time-limited signed URL.
- A clear "partner access is audited" banner.
- A demo mode with seeded cases.

#### Government integration docs

Create `docs/PARTNER_INTEGRATION.md` with:

- Architecture and sequence diagrams.
- Payload schemas and HMAC examples.
- Consent and data-minimization model.
- Retention, revocation, and audit.
- Production switch checklist.
- Error codes and retry semantics.
- Security review checklist.
- MOU/data-sharing outline.
- Helpline workflows (181, one-stop centres, police) and the exact boundary: SHEPHERD refers; it does not dispatch.

#### Tests

- Consent required; referral rejected without it.
- Cross-user and cross-org isolation.
- HMAC valid/invalid/expired/replay.
- Idempotency.
- Revocation.
- Status transitions.
- Audit events.
- Partner portal RBAC.
- Mock provider auto-ack.
- E2E: user refers → partner acknowledges → user sees status.

---

## 8. Phase 5 — Verification

Run and record in `docs/TEST_REPORT.md`:

1. **Unit tests** — web, API, intelligence.
2. **Integration tests** — Supabase (if available), in-memory parity, partner webhooks.
3. **E2E (Playwright)** — golden path and every major feature:
   - demo login
   - incident create/edit/delete
   - evidence upload/verify/delete
   - analysis with and without consent
   - pattern graph
   - trusted contact + check-in
   - sentinel + location + verification
   - silent assist + relay + acknowledge + expiry
   - report generate/download
   - helpline referral + partner acknowledge + status
   - settings/consent/export/delete
   - quick exit/discreet mode
4. **Accessibility** — axe on login, dashboard, incident form, relay, partner portal. Fix critical/serious.
5. **Security** — auth matrix, IDOR, RLS, upload abuse, rate limits, open redirect, secret scan.
6. **Load** — k6 or a simple script for relay GET, analysis, upload; record p95.
7. **Migration** — fresh DB from zero; idempotent re-run.
8. **Build** — production build for web; Docker images.
9. **Manual demo** — run the 3-minute demo three times; fix flakiness.

Fix everything that fails. Do not leave a red suite.

---

## 9. Phase 6 — Demo, docs, and hackathon polish

Create/update:

- `README.md` — one-line pitch, architecture diagram, "what is real vs. planned", 3-command setup, demo credentials, screenshots/GIFs, impact, partner integration, government readiness.
- `docs/DEMO_SCRIPT.md` — 3-minute script with exact clicks and fallbacks.
- `docs/ARCHITECTURE.md` — updated diagram including partner integration.
- `docs/PRIVACY.md` — data map, consent, retention, sub-processors, user rights.
- `docs/SECURITY.md` — threat model, controls, residual risks, disclosure policy.
- `docs/GOVERNMENT_READINESS.md` — DPDP Act 2023, IT Act §65B, CERT-In, data residency, accessibility, pilot design, MOU outline, "what not to claim".
- `docs/PARTNER_INTEGRATION.md` — as above.
- `docs/RUNBOOK.md` — deploy, rollback, incident response, backup/restore.
- `docs/BUILD_LOG.md`, `docs/AUDIT_REPORT.md`, `docs/TEST_REPORT.md`, `docs/CHANGELOG_CODEX.md`.
- `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `LICENSE` (ask only if license choice is truly ambiguous; otherwise use MIT for the hackathon and note it).
- A `/presentation` route for the pitch deck; `/` becomes an honest landing page with "Open SHEPHERD" and "Try demo".
- A `/design` page with tokens and components (optional but useful for judges).

Demo data:
- `scripts/seed_demo.py` creates a demo user, incidents, evidence metadata, analyses, contacts, a completed and an active sentinel session, a relay token, a report, and a partner referral with events.
- `make seed` and a Settings "Reset demo data" button.
- The demo works with `USE_IN_MEMORY_ADAPTER=true` and no network.

Hackathon assets:
- 3-minute script, 1-slide architecture, 1-slide privacy model, 1-slide government pilot, 1-slide roadmap.
- A backup screen recording path if live demo fails.

---

## 10. Phase 7 — Final acceptance

Do not stop until all of these are true:

- [ ] `make bootstrap` works from a clean clone.
- [ ] `make dev` starts all services and prints URLs.
- [ ] `make test` passes (web + API + intelligence).
- [ ] `make smoke` passes end to end.
- [ ] `docker compose up --build` works (if Docker available).
- [ ] `npm run build` succeeds.
- [ ] CI is green.
- [ ] All P0 fixed and tested.
- [ ] All P1 fixed or explicitly deferred in `docs/AUDIT_REPORT.md`.
- [ ] Every advertised feature is real or relabelled.
- [ ] Sentinel persists in Supabase when configured.
- [ ] Relay tokens expire and are token-scoped.
- [ ] Demo mode is opt-in and labelled.
- [ ] External AI is opt-in with consent and audit.
- [ ] Rate limits and upload limits work.
- [ ] Evidence delete, account delete, and data export work.
- [ ] Quick Exit, discreet mode, and app lock work.
- [ ] Accessibility checks pass on key pages.
- [ ] Helpline/government integration works in mock mode.
- [ ] Partner portal is role-gated and audited.
- [ ] No secrets in the repo (gitleaks clean).
- [ ] Docs are honest and complete.
- [ ] The 3-minute demo runs without external credentials.

---

## 11. Env vars Codex must create automatically

Codex must create `.env` files with safe dev defaults and generated secrets. It must never commit them. For every production-only value, it must implement a mock fallback and document the switch.

Core:
```dotenv
APP_ENV=development
API_HOST=0.0.0.0
API_PORT=8000
CORS_ORIGINS=http://localhost:3000
USE_IN_MEMORY_ADAPTER=true
ALLOW_MOCK_AUTH=true
AI_SERVICE_URL=http://localhost:8001
AI_SERVICE_TOKEN=<generated>
AI_SERVICE_TIMEOUT_SECONDS=30
MAX_EVIDENCE_UPLOAD_BYTES=10485760
REDIS_URL=redis://localhost:6379/0
NOTIFICATION_PROVIDER=mock
APP_PUBLIC_URL=http://localhost:3000
```

Intelligence:
```dotenv
AI_HOST=0.0.0.0
AI_PORT=8001
AI_SERVICE_TOKEN=<generated>
GEMINI_API_KEY=
ALLOW_EXTERNAL_AI=false
MAX_OCR_ITEMS=10
OCR_TIMEOUT_SECONDS=30
```

Web:
```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
NEXT_PUBLIC_USE_MOCK_API=false
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_DEMO_MODE=true
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_CARTO_API_KEY=
NEXT_PUBLIC_PARTNER_PORTAL_ENABLED=true
```

Partner/helpline:
```dotenv
HELPLINE_ENABLED=true
HELPLINE_PROVIDER=mock
HELPLINE_ORGANIZATION_NAME=Mock Women's Helpline (181)
HELPLINE_WEBHOOK_URL=
HELPLINE_API_KEY=
HELPLINE_HMAC_SECRET=<generated>
GOV_CASE_API_URL=
GOV_CASE_API_KEY=
PARTNER_WEBHOOK_SECRET=<generated>
PARTNER_PORTAL_ENABLED=true
```

If Supabase is available (local or cloud), also populate the Supabase variables and set `USE_IN_MEMORY_ADAPTER=false` only after migrations and storage are verified.

---

## 12. Stop conditions (only these)

Stop and report if:

1. You have no shell access at all.
2. An OS-level permission cannot be worked around and blocks every path (e.g., no Python, no Node, no package manager, no Docker **and** no way to run the in-memory demo).
3. A migration would be destructive and the correct behavior is genuinely ambiguous.
4. A legal/medical claim needs a human decision (e.g., whether to call a service "court-ready").
5. You would have to commit a real secret or personal data to proceed.

Otherwise, choose a safe default, document it, and continue. Never stop to ask the user to run a command.

---

## 13. Reporting format

Maintain:

- `docs/BUILD_LOG.md` — chronological commands, outputs, decisions, gaps.
- `docs/AUDIT_REPORT.md` — findings, severity, evidence, status.
- `docs/TEST_REPORT.md` — suites, counts, failures, coverage, E2E results.
- `docs/CHANGELOG_CODEX.md` — per-phase summary.

At the end, print a final summary with:

- what was fixed,
- what was built,
- what was verified and how,
- what is still mocked or deferred and why,
- the exact commands to run the demo,
- the exact env vars to set for a real helpline/government partner.

---

## 14. Final note

The goal is not a prettier prototype. The goal is a product a judge can trust and a government partner can pilot: honest claims, real persistence, consent, auditability, evidence integrity, accessible safety UX, and a helpline integration that works in demo mode and has a clear path to production. Build that.

## END PROMPT
