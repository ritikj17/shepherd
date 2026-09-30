# SHEPHERD — Codex Master Prompt

> **How to use this file:** open this file, copy everything from "BEGIN PROMPT" to "END PROMPT" into Codex (or Cursor/Claude Code), run it from the repository root, and let it work phase by phase. It is written to be self-contained. The detailed evidence for every finding is in `docs/AUDIT_FINDINGS.md`; the environment variable guide is in `docs/SETUP_AND_LAUNCH_GUIDE.md`.

---

## BEGIN PROMPT

You are a senior full-stack security engineer, FastAPI architect, Next.js/React engineer, and privacy-by-design reviewer. You are working on **SHEPHERD**, a women's safety intelligence and early-response platform. Your job is to take it from "impressive hackathon prototype" to "safe, reproducible, demo-winning pilot-ready product" without breaking the existing API contracts or the working demo.

Work directly in the repository. Make commits. Add tests. Update docs. Do not stop at analysis; implement and verify.

---

### 1. Repository context

- **Monorepo root:** current working directory.
- **Frontend:** `apps/web` — Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Supabase SSR, Leaflet, Vitest.
- **Core API:** `services/api` — FastAPI, Pydantic v2, Supabase PostgREST, in-memory adapter, pytest.
- **Intelligence API:** `services/intelligence` — FastAPI, Tesseract OCR, deterministic classifier, optional Gemini, pytest.
- **Database:** `supabase/migrations/*.sql`, `supabase/seed.sql`.
- **Docs:** `README.md`, `docs/`, `SHEPHERD_EXPLAINED.md`, `docs/AUDIT_FINDINGS.md`.

**Current baseline (verified):**
- Web: 54 Vitest tests pass, `tsc --noEmit` clean.
- Core API: 60 pytest tests pass after fixing a missing `Any` import in `services/api/app/notifications/service.py`.
- Intelligence: 16 pytest tests pass.
- Local boot works: web `:3000`, core API `:8000`, intelligence `:8001`.
- There is one uncommitted fix already: `from typing import Any, Optional` in `services/api/app/notifications/service.py`. Keep it and commit it.

**Commands:**
```bash
# web
cd apps/web && npm ci && npm run lint && npm run typecheck && npm run test && npm run build

# core API
cd services/api && python3.12 -m venv .venv && ./.venv/bin/pip install -r requirements.txt && ./.venv/bin/pytest -q

# intelligence
cd services/intelligence && python3.12 -m venv .venv && ./.venv/bin/pip install -r requirements.txt && ./.venv/bin/pytest -q
```

---

### 2. Non-negotiable guardrails

1. **Do not invent success.** Never claim a feature works, a test passes, or an integration is verified unless you actually ran it. If credentials are missing, write the code and a skipped integration test with a clear reason, plus a manual verification script.
2. **Do not weaken safety or privacy disclaimers.** SHEPHERD is not an emergency service. Keep "not a substitute for emergency services / not legal advice / AI is informational" visible.
3. **Do not remove demo mode.** It is essential for judging and local development. Make it explicitly opt-in and clearly labelled.
4. **Do not commit secrets.** No `.env`, keys, tokens, phone numbers, or real user data. Add `.env.example` entries only.
5. **Do not break existing API contracts** unless you update `docs/API_CONTRACTS.md`, the backend, and the frontend together. Prefer additive changes.
6. **Do not rewrite the app from scratch.** Improve in place, preserve the design language and working flows.
7. **Do not use destructive migrations.** Add new migrations; never edit applied ones. Keep `0001-0003` and `20261115` history intact.
8. **Do not introduce paid services without a free/local fallback.** The demo must run with zero credentials.
9. **Every phase must leave the repo green:** lint, typecheck, tests, build. If a phase cannot be green, stop and explain.
10. **Work in small commits** with clear messages (`fix(security): ...`, `feat(sentinel): ...`, `test(...): ...`). Use a branch: `hardening/production-readiness`.

---

### 3. Mission and definition of done

Ship a version where:

- All P0 findings in `docs/AUDIT_FINDINGS.md` are fixed and covered by tests.
- All P1 findings are fixed or explicitly deferred with a written reason and a ticket-style note.
- Sentinel data persists in Supabase and survives restart.
- Relay links expire, are token-scoped, and cannot be enumerated.
- Demo mode is opt-in, labelled, and cannot bypass production auth.
- External AI is opt-in with explicit consent and an audit trail.
- Evidence upload is streaming and size-limited end to end.
- Rate limiting protects auth, relay, SMS, and analysis endpoints.
- CI runs lint/typecheck/tests/build on every PR.
- `docker compose up` brings up the full stack locally.
- The app is usable with keyboard and screen reader, and has a quick-exit/discreet mode.
- The landing page and docs make only true claims.
- A judge can clone, run one command, and see a complete 3-minute demo.
- A government partner can read a clear privacy/security/legal readiness page.

---

### 4. Execution plan

Work in this order. After each phase: run the full test suite, update docs, and write a short `docs/CHANGELOG_CODEX.md` entry.

---

#### Phase 0 — Baseline, reproducibility, and guardrails (0.5 day)

**Tasks**
1. Commit the existing `Any` import fix.
2. Add `.python-version` (`3.12`), `.nvmrc` (`22`), and `engines` in `apps/web/package.json`.
3. Add Python lockfiles (`uv lock` or `pip-compile`) and use them in CI; keep `requirements.txt` for compatibility.
4. Standardize on npm. Remove `apps/web/pnpm-workspace.yaml` or add a real `pnpm-lock.yaml`; do not leave both package managers.
5. Add a root `Makefile` with `make install`, `make dev`, `make test`, `make lint`, `make build`, `make seed`, `make reset`.
6. Add `docker-compose.yml` with:
   - `web` (Node 22, port 3000)
   - `api` (Python 3.12, port 8000)
   - `intelligence` (Python 3.12 + tesseract, port 8001)
   - optional `redis` for rate limiting
   - healthchecks and a shared `.env` file
   Add `Dockerfile` for each service. The demo must work without Supabase by using `USE_IN_MEMORY_ADAPTER=true`.
7. Add `scripts/dev.sh` that starts all three services and waits for health.
8. Add `scripts/smoke_test.sh` that:
   - checks `/health` on 8000 and 8001
   - checks web 200
   - logs in with the demo token (when in-memory)
   - creates an incident, uploads a tiny PNG, requests analysis, starts a Sentinel session, fetches the relay
   - prints PASS/FAIL per step
9. Add `docs/ENVIRONMENT.md` generated from the env matrix (or point to `docs/SETUP_AND_LAUNCH_GUIDE.md`).

**Acceptance**
- `make install && make test` works from a clean clone.
- `docker compose up --build` serves the demo.
- `scripts/smoke_test.sh` passes in demo mode.

---

#### Phase 1 — P0 security fixes (1.5 days)

**Task 1.1 — Fix relay RLS leak**
- Add a new migration `supabase/migrations/20261201_fix_relay_rls.sql`.
- Drop `sentinel_relay_select_public` and `sentinel_relay_update_public`.
- Revoke `SELECT, UPDATE` on `public.sentinel_relay_tokens` from `anon, authenticated`.
- Create `SECURITY DEFINER` functions:
  - `public.get_relay_by_token(p_token text)` returns the relay payload only if `expires_at > now()` and status is `pending`/`acknowledged`.
  - `public.acknowledge_relay(p_token text, p_name text, p_note text)` updates only that token if unexpired, sets `status='acknowledged'`, `acknowledged_at=now()`, and returns the payload.
- `REVOKE ALL ON FUNCTION ... FROM PUBLIC`; `GRANT EXECUTE ... TO anon`.
- Update `services/api/app/sentinel/repository.py` to call the RPCs (or keep the service-role path but add the same filters; the RPC is preferred).
- Add tests: anon table select returns zero/403; valid token returns data; expired token returns 410; invalid token 404; acknowledge is idempotent and token-scoped.
- Update `docs/DATABASE.md` and `docs/API_CONTRACTS.md`.

**Task 1.2 — Enforce relay expiry**
- In both repositories and the RPC, reject `expires_at <= now()` and status `expired`.
- Add a lazy transition to `expired` on read.
- Add a scheduled cleanup job or a Supabase `pg_cron` job (documented; optional).
- Frontend: show an expiry countdown and a clear "expired" state on `/relay/[token]`.

**Task 1.3 — Remove secret-exposing map route and hardcoded keys**
- Delete `apps/web/app/api/maps/config/route.ts` and `apps/web/lib/maps/loader.ts` if Google Maps is unused.
- Replace hardcoded CARTO keys in `safe-route-map.tsx` and `safe-route-navigator.tsx` with `process.env.NEXT_PUBLIC_CARTO_API_KEY`.
- Add `NEXT_PUBLIC_CARTO_API_KEY` and `NEXT_PUBLIC_MAP_TILE_URL` to `.env.example` and `apps/web/.env.example`.
- Remove `@googlemaps/js-api-loader` and `@types/google.maps` if unused; run `npm uninstall`.
- Add a CI grep that fails if `cb1_599f` or `AIza` appears in the repo.
- Document key rotation in `docs/SETUP_AND_LAUNCH_GUIDE.md`.

**Task 1.4 — Gate demo auth**
- Add `NEXT_PUBLIC_DEMO_MODE` (default `false`).
- Show the demo login button and accept demo credentials only when `NEXT_PUBLIC_DEMO_MODE=true`.
- In `proxy.ts`, only trust `shepherd_demo_session` when demo mode is enabled; otherwise require a real Supabase user.
- Set the demo cookie with `HttpOnly; Secure; SameSite=Lax` when in production; ideally sign it or use a server-set cookie.
- Backend: accept `mock-user-*` only when `app_env in ("development","test")` **and** an explicit `ALLOW_MOCK_AUTH=true`.
- Add tests: production config + forged cookie => redirect to login; demo config => access works.

**Task 1.5 — Streaming evidence upload**
- Change `services/api/app/evidence/router.py` to stream `UploadFile` to a `SpooledTemporaryFile`/temp file in chunks, aborting at `max_evidence_upload_bytes`.
- Add a `Content-Length` pre-check and a reverse-proxy limit in `docker-compose`/deployment docs.
- Keep magic-byte validation.
- Add tests: 100 MB rejected with 413 and bounded memory; 9.9 MB valid image accepted; empty file rejected; spoofed MIME rejected.

**Task 1.6 — Rate limiting**
- Add Redis-backed rate limiting (`slowapi` or a small ASGI middleware). Use `REDIS_URL`; fall back to in-memory for local dev with a warning.
- Apply limits:
  - `POST /api/v1/relay/{token}/acknowledge`: 5/min/token + 20/min/IP
  - `GET /api/v1/relay/{token}`: 30/min/IP
  - `POST /api/v1/sentinel/silent-assist`: 3/hour/user
  - `POST /api/v1/sentinel/sessions`: 10/hour/user
  - `POST /api/v1/incidents/{id}/analysis`: 10/hour/user
  - evidence upload: 20/hour/user
  - auth-adjacent endpoints: 5/min/IP (at the web/Supabase layer; document)
- Return `429` with `Retry-After` in the standard error envelope.
- Add Twilio/Fast2SMS spend caps and a per-user daily SMS quota.
- Add tests for the limiter.

**Task 1.7 — External AI consent**
- Add `allow_external_ai: bool = False` to the analysis request schema.
- Pass it through Core API → Intelligence.
- In Intelligence, call Gemini only when `allow_external_ai is True`; otherwise use the deterministic classifier and Tesseract only.
- Never send raw images to Gemini without a separate `allow_external_image_ai` flag; default false.
- Add a UI consent checkbox with plain-language copy and a link to the provider policy; store the consent decision with the analysis record.
- Add an audit event `external_ai_used` (provider, timestamp, user, analysis id) and `external_ai_declined`.
- Update `docs/AI_DISCLOSURE.md` and the UI disclosure component.
- Tests: with key set and consent false => no outbound call (mock transport); consent true => call + audit.

**Acceptance for Phase 1**
- All new tests pass.
- `git grep` finds no hardcoded keys.
- A security note in `docs/SECURITY.md` lists the fixes and residual risks.
- Manual test: expired relay returns 410; anon table select returns no data; 100 MB upload rejected; 429 after limit.

---

#### Phase 2 — Sentinel persistence and reliability (1.5 days)

**Tasks**
1. Implement `SupabaseSentinelRepository` in `services/api/app/sentinel/repository.py` (or a new `supabase_sentinel_repository.py`) implementing every method:
   - sessions (create/get active/update status/stop)
   - locations (append/list)
   - anomalies (create/list active)
   - verifications (create/get pending/respond)
   - timeline events (append/list by incident/session)
   - relay tokens (create/get/acknowledge/expire)
2. Select it in `get_sentinel_repository` when `not use_in_memory_adapter and supabase_url and service_role_key`.
3. Add DB constraints/indexes if missing: one active session per user (partial unique index), relay token expiry index, timeline ordering.
4. Add repository parity tests: run the same scenario against in-memory and a mocked Supabase client; assert identical behavior.
5. Add a restart test (integration, skipped without Supabase): create session, restart app, fetch active session.
6. Ensure the frontend handles a missing/expired session gracefully.
7. Update `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.

**Acceptance**
- With Supabase configured, sessions persist across restart.
- Two API processes see the same session.
- All existing Sentinel tests pass.
- New parity tests pass.

---

#### Phase 3 — Feature completion: make every advertised feature real or clearly labelled (3–4 days)

For each feature below, either **implement it** or **relabel/remove the claim**. Do not leave a half-truth.

1. **Intelligence graph**
   - Remove the empty `/graph/{incident_id}` stub, or implement deterministic link suggestions:
     - same location (fuzzy), same time window, same category, shared vehicle/description keywords.
     - return nodes/edges with `reason`, `confidence_type: "heuristic_not_probability"`.
   - Add tests and a UI legend that explains the heuristic.

2. **OCR performance**
   - Run Tesseract via `anyio.to_thread.run_sync` or a process pool.
   - Cap evidence items per request (10) and add a timeout (30 s).
   - Return per-item statuses and a partial-success response.
   - Add a load test or a benchmark note.

3. **Email notifications**
   - Implement an email provider (Resend/SES/Postmark) behind `NOTIFICATION_PROVIDER=email` and `EMAIL_API_KEY`.
   - Or reject email contacts at creation with a clear message.
   - Add delivery status, retries, and tests.

4. **Safe route**
   - If keeping the demo corridor, rename it "Demo corridor preview" and add a visible label.
   - If implementing real routing, integrate OSRM/Valhalla, a safety dataset, provenance timestamps, and a "why this route" panel.
   - Never claim "safest route" without data provenance.

5. **Route deviation**
   - Compare against the planned polyline, not a straight line.
   - Add a configurable threshold and a learning period.
   - Add tests with a curved route to prove no false positive.

6. **Live relay**
   - Add last-updated freshness, accuracy radius, ETA, and a "call emergency services" button with the local number.
   - Add battery only if you actually collect it; otherwise remove the claim.
   - Replace the third-party static map with a self-hosted/privacy-respecting map or add a disclosure.

7. **Evidence lifecycle**
   - Add `DELETE /api/v1/evidence/{id}` (soft delete + storage purge + audit).
   - Add account deletion and data export.
   - Add a chain-of-custody manifest and an IT Act §65B-style certificate template (clearly labelled draft, not legal advice).
   - Add a verification page/QR that explains how to re-hash.

8. **Trusted contacts**
   - Add double opt-in verification (SMS/email) before a contact can receive alerts.
   - Add per-contact escalation delay and channel preference.
   - Add STOP/opt-out handling and an audit log.

9. **Notifications**
   - Add idempotency keys for dispatch.
   - Add delivery webhooks for Twilio/Fast2SMS.
   - Add a per-user daily quota and a global spend cap.
   - Remove the hardcoded "Shrey's phone" log line.

10. **Demo data**
    - Replace `supabase/seed.sql` with `scripts/seed_demo.py` that:
      - creates/uses a demo auth user via the Supabase Admin API,
      - seeds incidents, contacts, sessions, evidence metadata, analyses, and reports,
      - is idempotent and safe to re-run,
      - prints the demo credentials.
    - Add `make seed` and document it.

**Acceptance**
- No advertised feature is a stub or a false claim.
- Each new feature has tests and docs.
- The 3-minute demo flow works end to end with seeded data.

---

#### Phase 4 — UX, accessibility, and safety features (2–3 days)

1. **Quick Exit**
   - Add a floating "Quick Exit" button and a triple-Esc shortcut.
   - Replace the page with a neutral site (weather/news) and clear sensitive UI state.
   - Add a setting to choose the destination and whether to clear local drafts.
2. **Discreet mode**
   - Neutral app title/favicon, no notification previews, silent haptics, optional calculator-style lock screen.
   - Document web limitations; design for the native wrapper.
3. **App lock**
   - PIN/biometric on resume; auto-lock after 30 s; "panic" path still works.
4. **Demo banner**
   - Restore `DemoModeBanner` and `MockDataBadge` (they currently `return null`).
   - Show when `isMockApiEnabled || isDemoSession`; add "Reset demo data".
5. **Landing page**
   - Replace `/` with a real landing page and a prominent "Open SHEPHERD" / "Try demo" CTA.
   - Move the pitch deck to `/presentation`; remove false claims (PyTorch/Transformers, WhatsApp automation, battery, <1.2 s dispatch) or implement them.
6. **Accessibility**
   - Add `@axe-core/playwright` and keyboard tests for login, incident form, evidence upload, and relay page.
   - Add visible focus styles, form error summaries, `aria-live` for async states, and 44px touch targets.
   - Add a global `prefers-reduced-motion` block.
7. **Localization**
   - Add `next-intl`, extract strings, ship Hindi + 2 regional languages (e.g., Marathi, Tamil), and add `dir` support.
   - Translate the safety disclaimers and consent copy first.
8. **Mobile**
   - Add a bottom navigation for small screens; test one-handed use.
9. **Open redirect**
   - Fix `safeNextPath` in `login-form.tsx` using `new URL` and origin check; add a test.
10. **Privacy center**
    - Add pages for "What we store", "Who can see it", "How long", "Export", "Delete", "Consent".
11. **Trust copy**
    - Add "This is not an emergency service" at the point of action, not only in docs.
    - Add "What happens when I press this?" explainers for Silent Assist and relay.

**Acceptance**
- axe reports no critical/serious issues on key pages.
- Keyboard-only flows work.
- Quick Exit and discreet mode work and are documented.
- Demo banner is visible in demo mode.

---

#### Phase 5 — Infrastructure, CI, and observability (1–2 days)

1. **GitHub Actions**
   - `web`: install, lint, typecheck, test, build.
   - `api`: install, pytest, `pip-audit`.
   - `intelligence`: install (with tesseract), pytest.
   - `security`: `npm audit --audit-level=high`, `pip-audit`, secret scan (gitleaks), key grep.
   - `migrations`: start Supabase locally (if feasible) or lint SQL.
2. **Observability**
   - Structured JSON logs with request IDs.
   - Sentry (or OTel) for web and both APIs; scrub PII.
   - `/ready` endpoint that checks DB, storage, and intelligence connectivity.
   - Audit events table + write path for sensitive actions.
3. **Security headers**
   - Add CSP (Report-Only first), HSTS in production, and verify with `securityheaders.com`.
   - Fail closed on empty `CORS_ORIGINS` in staging/production.
4. **Backups/DR**
   - Document Supabase PITR, backup restore drill, RPO/RTO.
5. **Secrets**
   - Document a secrets manager; add a pre-commit hook (gitleaks).
6. **Dependency hygiene**
   - Remove unused Google Maps deps; run `knip`/`depcheck`; add Dependabot.

**Acceptance**
- CI is green on a fresh PR.
- `/ready` reflects dependency health.
- No secrets in the repo (gitleaks clean).

---

#### Phase 6 — Government / pilot readiness (2–3 days, mostly docs + guardrails)

Create `docs/GOVERNMENT_READINESS.md` covering:

1. **Legal (India):** DPDP Act 2023 consent notice, purpose limitation, data-principal rights, breach notification, children's data, DPO, cross-border transfers, DPIA template.
2. **Evidence:** IT Act §65B-style certificate template, timestamping/TSA, hash manifest, chain-of-custody, audit trail, retention/legal hold. Clearly state that integrity ≠ admissibility and that legal review is required.
3. **Emergency boundary:** no police/ambulance dispatch without an official integration/MOU; list the official channels (ERSS 112, 181, local police, one-stop centres) and the exact wording used in the UI.
4. **Security:** CERT-In empanelled audit, VAPT, ISO 27001/SOC 2 roadmap, data residency (Mumbai region), encryption, key management, incident response.
5. **Accessibility/localization:** WCAG 2.2 AA, RPwD Act, languages, low-bandwidth mode.
6. **Pilot design:** one city/district, 100–500 users, success metrics (time-to-help, check-in completion, evidence completeness, false-alarm rate, trust), feedback loop, ethics/advisory board.
7. **Data sharing:** MOU template outline, roles, retention, deletion, transparency report.
8. **What not to claim:** no "predictive policing", no "guaranteed safety", no "court-ready", no "AI accuracy" without calibration.

**Acceptance**
- A government partner can read one document and understand exactly what is ready, what is not, and what is required next.
- Every claim in the UI and deck is consistent with this document.

---

#### Phase 7 — Hackathon-winning polish (1–2 days)

1. **One-command demo:** `docker compose up` or `make demo`; seeded data; demo credentials printed.
2. **3-minute demo script** in `docs/DEMO_SCRIPT.md`:
   - 0:00–0:30 problem + promise
   - 0:30–1:15 Sentinel journey + anomaly + empathetic check-in
   - 1:15–1:50 Silent Assist + relay on a phone (no app)
   - 1:50–2:25 evidence hash + verification + JusticeBridge PDF
   - 2:25–2:45 privacy/consent/audit + government readiness
   - 2:45–3:00 ask + roadmap
3. **Judge-facing README:** architecture diagram, feature matrix, "what is real vs. planned", setup in 3 commands, screenshots/GIFs, impact metrics.
4. **Visual polish:** consistent tokens, dark mode, mobile screenshots, empty states, loading states.
5. **Reliability:** run the demo 10 times; fix flaky steps; add a reset button.
6. **Pitch assets:** one-slide architecture, one-slide privacy model, one-slide government pilot, one-slide roadmap.
7. **Accessibility and safety demo:** show Quick Exit, discreet mode, and the consent center.

**Acceptance**
- A judge can run the demo without help.
- The demo never depends on a live third-party key.
- The story is honest and the differentiators are obvious.

---

### 5. Testing matrix

Add/extend tests for:

| Area | Tests |
|---|---|
| Relay security | anon table denied, token scoped, expiry 410, acknowledge idempotent, enumeration blocked |
| Demo auth | production rejects demo, demo mode works, cookie flags |
| Upload | size limit, streaming, magic bytes, empty, spoofed MIME |
| Rate limits | 429 + Retry-After, per-user/per-IP, SMS quota |
| AI consent | no call without consent, call with consent, audit event |
| Sentinel persistence | restart survival, multi-process, parity with in-memory |
| OCR | timeout, item cap, partial success, thread pool |
| Notifications | email provider, retries, STOP, quota, idempotency |
| Evidence lifecycle | delete + storage purge, export, account delete |
| Auth | open redirect, session expiry, RLS cross-user |
| Accessibility | axe on login, dashboard, incident form, relay |
| E2E | demo journey: login → incident → evidence → analysis → sentinel → relay → report |

---

### 6. Environment setup (summary)

Use `docs/SETUP_AND_LAUNCH_GUIDE.md` for the full guide. Minimum for local demo:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
cp services/api/.env.example services/api/.env
cp services/intelligence/.env.example services/intelligence/.env
```

Set:
- `services/api/.env`: `USE_IN_MEMORY_ADAPTER=true`, `APP_ENV=development`, `AI_SERVICE_TOKEN=dev-secret`, `AI_SERVICE_URL=http://localhost:8001`.
- `services/intelligence/.env`: `AI_SERVICE_TOKEN=dev-secret`, `GEMINI_API_KEY=` (blank).
- `apps/web/.env.local`: `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1`, `NEXT_PUBLIC_USE_MOCK_API=false`, `NEXT_PUBLIC_DEMO_MODE=true`, `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.
- Leave Supabase blank for demo mode.

For full stack, see the guide. Never commit `.env`.

---

### 7. Reporting format

At the end of each phase, write `docs/CHANGELOG_CODEX.md` with:

```md
## Phase N — <name> — <date>
### Fixed
- ...
### Added
- ...
### Tests
- `npm run test` — X passed
- `pytest` — Y passed
### Manual verification
- ...
### Deferred
- ... (reason + follow-up)
```

Also update `docs/AUDIT_FINDINGS.md` by marking each finding `FIXED`, `DEFERRED`, or `WONTFIX` with a commit link.

---

### 8. Stop conditions

Stop and ask for a decision if:

- A fix requires a paid service or a credential you do not have.
- A migration would be destructive or ambiguous.
- A contract change would break the frontend and cannot be made additive.
- A legal/medical claim needs review by a human.
- A test cannot be made deterministic.

Otherwise, proceed autonomously and keep the repo green.

---

### 9. Final deliverable checklist

- [ ] P0 findings fixed and tested
- [ ] P1 findings fixed or documented
- [ ] Sentinel persists in Supabase
- [ ] Relay tokens expire and are token-scoped
- [ ] Demo mode is opt-in and labelled
- [ ] External AI is opt-in with consent + audit
- [ ] Streaming uploads + rate limits
- [ ] CI green; Docker compose works
- [ ] Quick Exit, discreet mode, app lock
- [ ] Accessibility + localization baseline
- [ ] Honest landing page and deck
- [ ] Government readiness document
- [ ] 3-minute demo script + seeded data
- [ ] `docs/CHANGELOG_CODEX.md` complete

## END PROMPT
