# SHEPHERD — Independent Audit & Improvement Report

**Repository:** `shreyvirmani/shepherd-redshift`
**Commit audited:** `a802860`
**Audit date:** 2026-12-01
**Auditor:** OpenCode (independent review)
**Scope:** `apps/web`, `services/api`, `services/intelligence`, `supabase/`, docs, CI, deployment readiness

---

## 0. Verification baseline

| Check | Result |
|---|---|
| Web unit tests | 54 passed (6 files) |
| Web TypeScript | `tsc --noEmit` clean |
| Core API tests | 60 passed after fixing a startup-blocking `NameError` |
| Intelligence tests | 16 passed |
| Local boot | Web `:3000` 200, Core API `:8000` healthy, Intelligence `:8001` healthy |
| Live Supabase / Twilio / Gemini | Not verified in this environment |

**Fix already applied but uncommitted:** `services/api/app/notifications/service.py` used `Any` without importing it. Added `from typing import Any, Optional`.

> **Important:** the passing test suite does **not** mean the product is production-ready. Several P0 issues are in SQL policies and deployment configuration that unit tests never exercise.

---

## 1. Executive summary

SHEPHERD is an impressive, unusually complete hackathon prototype: a real FastAPI backend, a real Next.js app, RLS policies, evidence hashing, PDF generation, and a coherent safety narrative. The UI is polished and the core incident/evidence flows are genuinely wired end to end.

However, it is **not safe to put in front of real users or a government partner yet**. The highest-risk problems are:

1. A **public Supabase RLS policy that exposes every active rescue-relay record and live location** to anyone holding the public anon key.
2. The entire Sentinel/live-response backend is **in-memory only**, even in production mode.
3. **Relay links never expire** in the implementation despite claiming a 4-hour TTL.
4. **Demo authentication bypasses are active in production** and the demo cookie is forgeable.
5. **Gemini receives incident text and images automatically**, directly violating the project's own locked AI disclosure requiring explicit consent.
6. An **unauthenticated Next.js route reads `.env.local` from disk and returns map API keys**, and a CARTO key is hardcoded in three files.
7. **No rate limiting** anywhere, including SMS-triggering and public relay endpoints.
8. The public landing page makes **false technical claims** (PyTorch/Transformers/RoBERTa, WhatsApp automation, battery sharing, <1.2 s dispatch) that are not implemented.

Counts: **8 P0**, **23 P1**, **12 P2**.

---

## 2. Severity legend

| Level | Meaning |
|---|---|
| **P0** | Data leak, auth bypass, safety risk, or legal/ethical violation. Fix before any real user. |
| **P1** | Major correctness, reliability, privacy, or production blocker. Fix before pilot. |
| **P2** | Quality, maintainability, UX, or polish. Fix before public launch. |

---

## 3. P0 findings

### P0-1 — Public RLS policy leaks all rescue-relay alerts and live locations

**Evidence:** `supabase/migrations/20261115_sentinel_schema.sql:158-163`

```sql
CREATE POLICY sentinel_relay_select_public ON public.sentinel_relay_tokens FOR SELECT USING (
    expires_at > now()
);
CREATE POLICY sentinel_relay_update_public ON public.sentinel_relay_tokens FOR UPDATE USING (
    expires_at > now()
);
```

**Impact:** The frontend ships the Supabase anon key to every browser. Anyone can call
`GET /rest/v1/sentinel_relay_tokens?select=*` and receive **every unexpired alert for every user**, including display name, reason, live coordinates, and session IDs. The update policy also lets anyone modify or acknowledge any active relay. This is a critical privacy and physical-safety vulnerability.

**Fix:**
- Drop both public table policies.
- Revoke direct `SELECT/UPDATE` on the table from `anon` and `authenticated`.
- Expose two `SECURITY DEFINER` RPCs: `get_relay_by_token(p_token text)` and `acknowledge_relay(p_token text, p_name text, p_note text)` that filter by token **and** `expires_at > now()` **and** status, and return only the fields the relay page needs.
- Grant execute only to `anon`.
- Add a regression test that queries the table with the anon key and expects zero rows / permission denied.

**Acceptance:** Anon-key table select returns no rows or 403; only a valid unexpired token through the RPC returns data; expired token returns `410 Gone`.

---

### P0-2 — Sentinel/live-response data is in-memory only in every environment

**Evidence:** `services/api/app/sentinel/repository.py:350-353`

```python
def get_sentinel_repository(settings: Settings = Depends(get_settings)) -> BaseSentinelRepository:
    """Dependency provider returning in-memory repository for local evaluation."""
    return _in_memory_sentinel_repo
```

**Impact:** Sentinel sessions, locations, anomalies, verifications, timeline events, and relay tokens are lost on every restart and are not shared across workers. A production deployment with multiple API instances would show different sessions per request. A user's active safety journey can silently disappear. This defeats the core "proactive guardian" feature.

**Fix:** Implement `SupabaseSentinelRepository` against the existing `sentinel_*` tables and select it when `USE_IN_MEMORY_ADAPTER=false`, mirroring `get_safety_repository`. Cover every abstract method, including relay expiry, timeline ordering, active-session uniqueness, and verification state transitions. Add repository parity tests against the in-memory implementation.

**Acceptance:** With `USE_IN_MEMORY_ADAPTER=false`, a session survives API restart; two API processes see the same session; tests cover create/update/stop/location/anomaly/verification/relay.

---

### P0-3 — Relay token expiry is never enforced

**Evidence:** `services/api/app/sentinel/repository.py:325-329` and `:331-343`; token created with `expires_at = now + 4h` at `services/api/app/sentinel/service.py:376`.

`get_relay_data()` and `acknowledge_relay()` look up the token and return it without checking `expires_at` or `status`. The UI and docs claim "time-limited" links.

**Impact:** A leaked SMS link grants permanent access to the user's last known location and incident reason. This is a direct safety risk and a false security claim.

**Fix:** Enforce `expires_at > now()` and `status != "expired"` in both repositories and in the SQL RPC. Return `410 Gone` for expired tokens. Add a scheduled job or lazy transition to `expired`.

**Acceptance:** An expired token returns 410 on GET and POST; the relay page shows "expired"; a test freezes time and asserts rejection.

---

### P0-4 — Demo authentication bypass is active in production and forgeable

**Evidence:**
- `apps/web/lib/auth/auth-provider.tsx:11-15` — hardcoded demo credentials.
- `:266-290` — `signIn()` accepts `demo@shepherd.app / DemoUser123!` **in all environments**.
- `:249-264` — `enterDemo()` writes a non-HttpOnly cookie.
- `apps/web/proxy.ts:59-60` — treats `shepherd_demo_session=1` as authenticated.
- `apps/web/components/auth/login-form.tsx:112-120` — "1-Click Demo Login" is always visible.

**Impact:** In production, anyone can click "1-Click Demo Login" or set the cookie manually and pass the route gate. The API should still reject the mock token when Supabase is configured, but this is a defense-in-depth failure, creates a confusing mixed state, and can expose demo/local data or bypass onboarding. The cookie is neither signed nor `Secure`.

**Fix:**
- Add `NEXT_PUBLIC_DEMO_MODE` (default `false` in production). Render demo UI and accept demo credentials only when explicitly enabled.
- Never treat the demo cookie as authenticated when Supabase is configured.
- If demo mode must exist in production, use a signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookie and a dedicated `/demo` route with a persistent "DEMO DATA" banner.
- Gate `mock-user-*` token acceptance behind `APP_ENV in ("development","test")`, not just the adapter flag.

**Acceptance:** Production build with Supabase configured has no demo login path and rejects a forged demo cookie; demo mode still works locally.

---

### P0-5 — Gemini receives incident text and images without consent

**Evidence:**
- `services/intelligence/app/api/__init__.py:44` — `classify_with_gemini(text_to_classify)` is called automatically whenever `GEMINI_API_KEY` is set.
- `services/intelligence/app/ocr/ocr.py:135` — falls back to `_gemini_vision_ocr()` automatically.
- `docs/AI_DISCLOSURE.md` §2.3 requires the user to be "clearly informed before data is transmitted" and to "explicitly consent".

**Impact:** Highly sensitive harassment evidence, names, locations, and screenshots can be sent to a third-party model provider without user knowledge. This violates the project's own locked disclosure and creates GDPR/DPDP exposure.

**Fix:**
- Default external AI **off**.
- Add an explicit per-analysis consent flag from the UI (`allow_external_ai: false` by default), with a plain-language notice and a link to the provider's data policy.
- Never send raw images externally without separate consent; prefer on-device/server OCR first.
- Redact obvious PII before transmission and log an audit event (`external_ai_used`, provider, timestamp, user).
- If consent is absent, use the deterministic classifier only.
- Update `AI_DISCLOSURE.md` and the UI disclosure component.

**Acceptance:** With `GEMINI_API_KEY` set but no consent, no outbound Gemini request is made (test with a mock transport); with consent, the request is made and audited.

---

### P0-6 — Unauthenticated route reads `.env.local` and returns map keys; hardcoded CARTO key

**Evidence:**
- `apps/web/app/api/maps/config/route.ts:1-33` — reads `.env.local` from disk at runtime and returns `apiKey`, `mapId`, `cartoKey` to any caller.
- Hardcoded CARTO key `[redacted-provider-key]` in:
  - `apps/web/app/api/maps/config/route.ts:8`
  - `apps/web/components/sentinel/safe-route-map.tsx:56`
  - `apps/web/components/dashboard/safe-route-navigator.tsx:306`
- The route is excluded from the proxy matcher (`apps/web/proxy.ts:95`), so it is public.

**Impact:** API keys are exposed, and the server-side filesystem read is a dangerous pattern (path/config disclosure if the regex is ever broadened). The hardcoded key is already public in git history and must be treated as compromised.

**Fix:**
- Delete `/api/maps/config` and `apps/web/lib/maps/loader.ts` if Google Maps is no longer used.
- Use only build-time `NEXT_PUBLIC_CARTO_API_KEY` / `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` values.
- Rotate the CARTO key and restrict it by HTTP referrer and API scope.
- Remove `@googlemaps/js-api-loader` and `@types/google.maps` if unused.
- Add the CARTO variable to `.env.example` files.

**Acceptance:** No route returns secrets; no hardcoded keys remain (`git grep cb1_599f` is empty); map tiles load from env config.

---

### P0-7 — Evidence upload reads the entire body into memory before enforcing size

**Evidence:** `services/api/app/evidence/router.py:39`

```python
content = await file.read()
```

The 10 MB limit is enforced later inside the repository (`services/api/app/database/supabase_client.py:230`).

**Impact:** An attacker can upload a multi-gigabyte file and exhaust API memory before the limit is checked. Combined with no rate limiting, this is a cheap denial-of-service.

**Fix:**
- Stream `UploadFile` to a temporary file in chunks, aborting as soon as `max_evidence_upload_bytes` is exceeded.
- Enforce a body-size limit at the reverse proxy/ASGI layer (e.g., Uvicorn/nginx `client_max_body_size`, Cloudflare).
- Keep magic-byte validation after the size check.
- Delete temp files in `finally`.

**Acceptance:** A 100 MB upload is rejected with 413 without high memory use; a 9.9 MB valid image succeeds.

---

### P0-8 — No rate limiting on auth, relay, SMS, or analysis endpoints

**Evidence:** No `slowapi`, limiter, or rate-limit middleware in `services/api/app` or `services/intelligence/app` (grep returned nothing). Twilio/Fast2SMS dispatch is triggered by `silent-assist`, session start, check-ins, and relay acknowledgement.

**Impact:**
- SMS/cost abuse: a script can trigger thousands of paid messages.
- Brute force and enumeration on relay tokens and auth-adjacent endpoints.
- OCR/analysis CPU exhaustion.
- Public relay endpoints can be hammered.

**Fix:**
- Add Redis-backed rate limiting (SlowAPI or a small middleware) keyed by user ID for authenticated routes and IP for public routes.
- Suggested limits: auth 5/min/IP, relay GET 30/min/IP, relay ack 5/min/token, silent assist 3/hour/user, analysis 10/hour/user, upload 20/hour/user.
- Add Twilio spend caps and alerting; add idempotency keys for alert dispatch.
- Add CAPTCHA/Turnstile to signup/login if public.

**Acceptance:** Exceeding a limit returns `429` with `Retry-After`; SMS dispatch is capped per user; tests cover the limiter.

---

## 4. P1 findings

### P1-1 — Demo/mock banners are disabled, contradicting the docs

**Evidence:** `apps/web/components/shared/demo-notices.tsx:17-23`

```tsx
export function MockDataBadge(...) { return null; }
export function DemoModeBanner() { return null; }
```

The README claims a banner identifies synthetic data and the local demo session. It does not. Some individual views label mock data, but the global banner and badge are no-ops.

**Fix:** Restore a visible, dismissible banner when `isMockApiEnabled || isDemoSession`, with a link to reset demo data. Keep it out of the way but persistent.

---

### P1-2 — Public presentation deck makes false technical claims

**Evidence:**
- `apps/web/app/page.tsx:29` — "INTELLIGENCE: PyTorch · Transformers · RoBERTa / DistilBERT".
- `:23` — "Live location, battery & route" and "Tokenized SMS / WhatsApp portal".
- `:27` — "<1.2s dispatch".
- `SHEPHERD_EXPLAINED.md:28,35,216` — "fails over 80% of the time", "tamper-proof", "stand up in a court of law", PyTorch architecture.

**Reality:** Intelligence is a deterministic keyword/rule classifier plus optional Gemini. There is no PyTorch, Transformers, RoBERTa, or DistilBERT. Battery is not in `ContactRelayData`. WhatsApp is a manual `wa.me` link, not automated dispatch. Dispatch latency is not measured. Evidence hashes prove integrity, not admissibility.

**Impact:** False claims in a safety product are a credibility and legal risk, especially with government partners.

**Fix:** Replace claims with what is implemented, or implement them. Label the deck as a concept/vision where appropriate. Remove "court-ready" and "tamper-proof"; use "integrity-verifiable" and "informational". Add a "What is real vs. planned" slide.

---

### P1-3 — Intelligence graph endpoint is a stub

**Evidence:** `services/intelligence/app/api/__init__.py:70-73`

```python
async def get_graph(incident_id):
    graph = build_incident_graph([])
    return GraphResponse(incident_id=incident_id, nodes=graph["nodes"], edges=graph["edges"])
```

It always returns an empty graph. The Core API falls back to repository links (`analysis_router.py`), so the user sees *something*, but the "AI relationship detection" claim is not implemented.

**Fix:** Either remove the endpoint and document that PatternGraph is deterministic link visualization, or implement real link suggestions with explainable reasons and tests.

---

### P1-4 — OCR runs synchronously inside async handlers, with no per-request limits

**Evidence:** `services/intelligence/app/api/__init__.py:26-37` loops over every evidence item and calls `perform_ocr()` (pytesseract, CPU-bound) directly in the event loop. `ocr/ocr.py:21` limits each image to 5 MB but there is no limit on the number of images.

**Impact:** One request with many images blocks all other requests; a malicious request can exhaust CPU. Tesseract is also a subprocess per image.

**Fix:** Run OCR in a thread/process pool (`anyio.to_thread.run_sync` or `ProcessPoolExecutor`), cap `len(evidence)` (e.g., 10), add a per-request timeout, and return partial results with clear statuses. Consider a queue for large jobs.

---

### P1-5 — Service-to-service token is static, shared, and compared non-constant-time

**Evidence:** `services/intelligence/app/dependencies.py:17-19` uses `token != expected_token`; the token is a single env value (`AI_SERVICE_TOKEN`) shared by every caller; `.env.example` ships a placeholder.

**Impact:** Timing side-channel (low), no rotation, no caller identity, and a leaked token grants full intelligence access. If the placeholder is deployed, it is trivially guessable.

**Fix:** Use `secrets.compare_digest`, per-service credentials or mTLS, rotate tokens, refuse to start with the placeholder in staging/production, and add an audit log per call.

---

### P1-6 — Email notifications can never succeed with real providers

**Evidence:** `services/api/app/notifications/service.py` maps `contact_method == "email"` to channel `"email"`. `TwilioNotificationProvider.dispatch()` and `Fast2SMSNotificationProvider.dispatch()` return `failed` for any channel other than `sms` (`provider.py:80-84`, `:128-132`).

**Impact:** A user who adds an email contact sees a failed alert. In a safety product, silent failure is unacceptable.

**Fix:** Implement an email provider (Resend/SES/Postmark) or reject email contacts at creation with a clear message. Add delivery status and retry.

---

### P1-7 — "Safe route" is hardcoded demo data, not real routing

**Evidence:** `apps/web/components/dashboard/safe-route-navigator.tsx` contains hardcoded corridors, hazards, and havens (lines ~96-260). No routing engine (OSRM/Valhalla/GraphHopper) is called. The only external geo call is Nominatim autocomplete.

**Impact:** The product implies it computes safer routes based on lighting, incidents, and havens. It does not. This is misleading and unsafe if trusted.

**Fix:** Either label it "demo corridor preview" or integrate a real routing engine plus a vetted safety dataset (municipal lighting, open incident data, verified havens) with provenance and freshness timestamps.

---

### P1-8 — Route-deviation logic uses a straight line between start and destination

**Evidence:** `services/api/app/sentinel/rules.py:88-105` computes cross-track distance from the straight start→destination line.

**Impact:** Any legitimate road route that curves will exceed the 200 m threshold and trigger false "route deviation" alerts, eroding trust and causing alert fatigue.

**Fix:** Compare against the planned route polyline (from a routing engine), not a straight line. Until then, use a much larger threshold and a "learning" state, and label the signal as heuristic.

---

### P1-9 — No Content-Security-Policy or HSTS

**Evidence:** `apps/web/next.config.ts:3-12` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and COOP. It does not set CSP, HSTS, or `X-XSS-Protection` (deprecated but harmless).

**Impact:** Without CSP, any XSS (e.g., via user-controlled incident text rendered unsafely) can exfiltrate tokens or data. The README acknowledges the omission; for production it is a blocker.

**Fix:** Add a nonce-based CSP compatible with Next.js 16 and Supabase, plus `Strict-Transport-Security` in production. Test with Report-Only first.

---

### P1-10 — CORS fails open to `*` with credentials

**Evidence:** `services/api/app/main.py:46-51`

```python
allow_origins=origins if origins else ["*"],
allow_credentials=True,
```

**Impact:** A misconfigured deployment silently allows any origin. Browsers reject `*` + credentials, but the intent is unsafe and can break in subtle ways.

**Fix:** Fail closed in staging/production if `CORS_ORIGINS` is empty; validate that origins are absolute HTTPS URLs; never use `*` with credentials.

---

### P1-11 — Service-role key bypasses RLS for all user-scoped queries

**Evidence:** `services/api/app/database/supabase_client.py` uses `SUPABASE_SERVICE_ROLE_KEY` for all PostgREST calls. Authorization relies on explicit `user_id=eq.{user_id}` filters.

**Impact:** One missing filter becomes a cross-tenant data leak. RLS is the real boundary, but the service role ignores it.

**Fix:** Use the caller's JWT for user-scoped reads/writes so RLS applies, and reserve the service role for admin/background jobs. If that is too large a change, add a repository-level invariant test that every user-scoped query includes `user_id`, and consider a Postgres function/RPC layer.

---

### P1-12 — No CI, no Docker, no lockfiles for Python, no version pinning

**Evidence:** `.github/` contains only `pull_request_template.md`. No `Dockerfile`, `docker-compose.yml`, `Makefile`, `.python-version`, `.nvmrc`, or Python lockfile. `requirements.txt` uses `>=` only. `package.json` has no `engines`.

**Impact:** "Works on my machine" is guaranteed. A new contributor or judge cannot reproduce the stack reliably. Government procurement will ask for a reproducible build.

**Fix:** Add GitHub Actions (lint, typecheck, tests, build, pip-audit/npm audit), `uv`/`pip-tools` lockfiles, `.python-version` (3.12), `.nvmrc` (Node 22 LTS), Dockerfiles, `docker-compose.yml` for local full stack, and a `Makefile` with `make dev/test/lint`.

---

### P1-13 — Migrations are duplicated and the seed is inert on a fresh project

**Evidence:**
- Canonical: `0001_initial_schema.sql`, `0002_rls_policies.sql`, `0003_storage_buckets.sql`.
- Redundant/conflicting: `20231113_create_incidents.sql`, `20231113_create_evidence.sql`, `20231113_create_incident_links.sql`, `20231113_create_threat_analyses.sql` (different column names, no RLS).
- Sentinel schema in a separate `20261115_sentinel_schema.sql`.
- `supabase/seed.sql:11` only inserts if `auth.users` already contains `00000000-0000-4000-8000-000000000001`.

**Impact:** Fresh environments get a confusing schema history; the demo seed silently does nothing unless a specific auth user exists. This is a bad first-run experience and a migration hazard.

**Fix:** Archive the `20231113_*` files, squash to a clean baseline for new projects, add a migration lint step, and replace `seed.sql` with a script that creates a demo auth user via the Admin API (or uses a real signed-up user's UUID) and then seeds incidents, contacts, sessions, and evidence metadata.

---

### P1-14 — No observability, request IDs, or audit log

**Evidence:** `services/api/app/core/logging.py` configures basic logging only. The unexpected-exception handler (`exceptions.py:127-134`) returns 500 without logging the exception. No Sentry/OpenTelemetry, no request ID, no audit trail for evidence access, relay views, or alert dispatch.

**Impact:** You cannot investigate an incident, prove who accessed evidence, or measure availability. Government partners will require audit logs.

**Fix:** Add structured JSON logs with request IDs, Sentry (or OTel), and an append-only `audit_events` table for sensitive actions (evidence upload/view/download/delete, relay create/view/ack, alert dispatch, login, consent changes). Never log PII, tokens, or raw evidence.

---

### P1-15 — No evidence delete, account delete, or data export

**Evidence:** Evidence router has upload/list/verify only. There is no `DELETE /evidence/{id}`, no account deletion endpoint, and no data export. The docs acknowledge missing evidence deletion.

**Impact:** Users cannot exercise erasure/portability rights (DPDP/GDPR). A safety product holding sensitive evidence without a deletion path is a legal liability.

**Fix:** Add soft-delete + purge job for evidence (and storage object), account deletion with cascade and confirmation, and a machine-readable export (JSON + evidence manifest). Document retention.

---

### P1-16 — Precise location leaks to third parties

**Evidence:**
- `apps/web/app/relay/[token]/page.tsx` builds a `staticmap.openstreetmap.de` URL with exact coordinates, plus Google Maps links.
- `apps/web/components/sentinel/destination-autocomplete.tsx:47` sends the user's typed destination to Nominatim directly from the browser.

**Impact:** A responder's view of a victim's live location is shared with third-party tile/search providers, often without disclosure. Nominatim usage policy also requires caching and a valid identifying header; browser calls may be blocked.

**Fix:** Self-host tiles (MapTiler/Protomaps/MapLibre) or use a privacy-respecting provider; proxy Nominatim server-side with caching and rate limits; add a disclosure; make third-party map links opt-in.

---

### P1-17 — Open redirect via `next` parameter

**Evidence:** `apps/web/components/auth/login-form.tsx:16-20`

```ts
if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard";
```

Then `window.location.href = nextPath`. Browsers normalize `/\evil.com` like `//evil.com` in some cases.

**Fix:** Parse with `new URL(value, window.location.origin)`, require `url.origin === window.location.origin`, and reject backslashes. Use `router.replace`.

---

### P1-18 — Location monitoring is foreground-only

**Evidence:** `apps/web/components/sentinel/monitoring-view.tsx:136-215` uses `navigator.geolocation.watchPosition` while the page is open. Browsers throttle/suspend this in background tabs and when the screen locks.

**Impact:** The core promise ("we watch your journey") fails exactly when the user puts the phone in a pocket or locks it. This is a fundamental product limitation, not a bug.

**Fix:** Be explicit in the UI ("keep this tab open"). For real background tracking, ship a native wrapper (Capacitor/React Native) with background location permissions and a persistent notification, or use periodic background sync where supported. Do not claim background monitoring until implemented.

---

### P1-19 — No localization and no automated accessibility testing

**Evidence:** UI strings are hardcoded English. No `next-intl`/i18n. No axe/Playwright accessibility tests. Only `presentation.css` respects `prefers-reduced-motion`; the app itself does not.

**Impact:** For an Indian government deployment, English-only is a blocker. WCAG 2.2 AA is typically required. Hardcoded strings make translation expensive later.

**Fix:** Introduce `next-intl`, extract strings, add Hindi + 2-3 regional languages, add `dir` support, add axe checks and keyboard/screen-reader tests, and add a global reduced-motion block.

---

### P1-20 — Unprofessional hardcoded copy in logs

**Evidence:** `services/api/app/notifications/provider.py:47-50` logs "To send real carrier SMS to Shrey's phone...".

**Impact:** Embarrassing in a demo or government review; hints at personal test data in the codebase.

**Fix:** Remove personal references; use neutral operational copy.

---

### P1-21 — Mock token can be issued while Supabase is configured

**Evidence:** `apps/web/lib/auth/auth-provider.tsx:144-164` returns `"mock-user-demo"` if a demo session exists, even when `isSupabaseConfigured` is true. The backend accepts `mock-user-*` whenever `USE_IN_MEMORY_ADAPTER=true` (`services/api/app/auth/verifier.py:29-38`).

**Impact:** If a production deployment accidentally enables the in-memory adapter, a forged demo session becomes an authenticated API identity. The production validator blocks this only if `APP_ENV=production`; a mis-set env bypasses it.

**Fix:** Gate mock tokens on `app_env in ("development","test")` and require an explicit `ALLOW_MOCK_AUTH=true`. Never issue a mock token when Supabase is configured.

---

### P1-22 — No profile row is created on signup

**Evidence:** `supabase/migrations/0001_initial_schema.sql:26` only adds an `updated_at` trigger. There is no `auth.users` → `public.profiles` insert trigger. The app does not currently read `profiles`, but any future profile feature will break.

**Fix:** Add a `handle_new_user()` trigger on `auth.users` or create the profile lazily in the API. Document it.

---

### P1-23 — Mixed package managers and dead dependencies

**Evidence:** `apps/web/pnpm-workspace.yaml` exists alongside `package-lock.json`; `@googlemaps/js-api-loader` and `@types/google.maps` are still dependencies; `apps/web/lib/maps/loader.ts` is unused; `app/api/maps/config` is a dead-end.

**Impact:** Confusing installs, larger dependency surface, and dead code that hides the real map implementation.

**Fix:** Standardize on npm (or pnpm) with one lockfile, remove unused Google Maps code/deps, and add `depcheck`/`knip` to CI.

---

## 5. P2 findings

| ID | Finding | Evidence | Recommendation |
|---|---|---|---|
| P2-1 | 900-line client components | `safecircle-view.tsx` 914, `safe-route-navigator.tsx` 768, `justicebridge-view.tsx` 739 | Split into container + presentational + hooks; add Storybook or component tests |
| P2-2 | Hardcoded hex colors throughout | e.g. `sidebar.tsx`, `login-form.tsx`, views | Use the existing CSS tokens (`bg-primary`, `text-muted-foreground`) consistently |
| P2-3 | No dark-mode toggle | `layout.tsx` sets `colorScheme: "light"` while many `dark:` classes exist | Add a theme provider + toggle or remove dead dark classes |
| P2-4 | Reduced motion only on the deck | `presentation.css:44` | Add a global `@media (prefers-reduced-motion: reduce)` block |
| P2-5 | No PWA install prompt / update UX beyond a toast | `service-worker-register.tsx` | Add `beforeinstallprompt`, offline-ready state, and a version indicator |
| P2-6 | No idempotency keys | incident create, report generate, alert dispatch | Accept `Idempotency-Key` and dedupe for 24h |
| P2-7 | No malware scan on uploads | evidence upload | Add ClamAV or a managed scanning step; quarantine on detection |
| P2-8 | No privacy-preserving analytics | none | Add consent-gated, aggregate metrics (no PII) |
| P2-9 | No error boundaries | app router | Add `error.tsx`, `global-error.tsx`, and per-route boundaries |
| P2-10 | Docs are bloated and inconsistent | 2,179 lines in `docs/reviews`, test counts drift | Consolidate to a short `docs/` set; archive internal reviews |
| P2-11 | No LICENSE / SECURITY / CONTRIBUTING / CODE_OF_CONDUCT | repo root | Add standard open-source/government-collaboration files |
| P2-12 | No uptime/readiness checks | `/health` only checks process | Add `/ready` that checks DB, storage, and intelligence connectivity |

---

## 6. Feature and UI/UX improvements

### 6.1 Safety-critical features to add

1. **Quick Exit** — triple-Esc or a floating button that instantly replaces the page with a neutral site (weather/news), clears sensitive UI, and optionally locks the session. Essential for a safety app.
2. **Discreet mode** — neutral app name/icon, no notification previews, silent haptics, and a calculator-style lock screen.
3. **App lock** — PIN/biometric on resume; auto-lock after 30 s.
4. **Offline SOS fallback** — precomposed SMS to trusted contacts with last known location, sent via `sms:` when offline.
5. **Background location** — native wrapper or documented limitation; persistent notification; battery-aware sampling.
6. **Escalation policies** — per-contact delays, multi-contact fan-out, "if no response in N minutes, notify next".
7. **Check-in grace period** — a calm prompt before escalation; one-tap "I'm safe"; snooze with reason.
8. **Live relay improvements** — self-hosted map, ETA, last-updated freshness, accuracy circle, battery (actually implement), "call 112" button, responder instructions, and an expiry countdown.
9. **Evidence capture** — in-app camera/audio recorder, automatic hash + timestamp, chain-of-custody manifest, QR verification, and an IT Act §65B-style certificate template (clearly labelled as a draft, not legal advice).
10. **Evidence delete + account delete + export** — with confirmation and audit trail.
11. **Consent center** — granular toggles for external AI, SMS, location sharing, analytics; revocation; audit log.
12. **Trusted contact verification** — double opt-in SMS/email so a wrong number never receives alerts.
13. **Safe word / duress code** — a code that silently triggers help instead of disabling the alarm.
14. **Voice/hardware trigger** — "Hey SHEPHERD" or volume-button pattern (native only; be honest about web limits).
15. **Incident templates** — stalking, harassment, sextortion, doxxing, image-based abuse, with jurisdiction-aware guidance and legal-aid links.
16. **Case handoff** — generate a police-ready packet with a manifest, hashes, timeline, and a verification instructions page.
17. **Admin/police portal** — separate app with RBAC, case assignment, audit logs, and no access to raw evidence without a warrant/consent workflow.
18. **Localization** — Hindi, Marathi, Tamil, Telugu, Bengali, Kannada, Malayalam, Gujarati; RTL-ready.
19. **Accessibility** — WCAG 2.2 AA, 44px touch targets, screen-reader labels, keyboard flows, high contrast, reduced motion.
20. **Onboarding** — a 3-step safety plan: contacts, permissions, check-in preferences; skip-friendly; no dark patterns.

### 6.2 UX improvements

- Replace the public pitch deck at `/` with a clear landing page and a prominent "Open SHEPHERD" / "Try demo" CTA; move the deck to `/presentation`.
- Restore the global demo/synthetic-data banner.
- Add a persistent "Demo data — reset" control in Settings.
- Add a mobile bottom navigation; the current sidebar is desktop-first.
- Add inline validation and error summaries to all forms; preserve entered data on failure.
- Add optimistic updates with rollback for check-ins and contact edits.
- Add skeleton/empty/error states consistently (some views already do this well).
- Add a "last updated" timestamp and freshness indicator to all live data.
- Add a "What happens when I press this?" explainer for Silent Assist and relay.
- Add a clear "This is not an emergency service" notice at the point of action, not only in docs.
- Add a privacy center: what is stored, where, for how long, who can see it.
- Add a "Download my data" and "Delete my account" flow.
- Add a "panic-safe" browser title/favicon that can be neutralized.
- Add a "safe browsing" mode that hides thumbnails/previews of evidence.

### 6.3 UI polish

- Replace hardcoded hex values with semantic tokens; add a token lint rule.
- Add dark mode and test contrast in both themes.
- Reduce the 900-line components; extract `useSafeCircle`, `useSentinel`, `useEvidence` hooks.
- Add a design-system page (`/design`) for judges and contributors.
- Add meaningful illustrations/empty states instead of generic icons.
- Add motion with `prefers-reduced-motion` fallbacks.
- Add a first-run tour (3 steps) that can be skipped.

---

## 7. Production and government-readiness gaps

### 7.1 Legal / policy (India focus)

- **DPDP Act 2023:** consent notice in clear language and local languages, purpose limitation, data-principal rights (access, correction, erasure, grievance), breach notification, children's data safeguards, DPO/contact, cross-border transfer review.
- **IT Act 2000 / Bharatiya Sakshya Adhiniyam:** evidence integrity is not admissibility. Provide a §65B-style certificate template, hash manifest, timestamping (TSA), and chain-of-custody; get legal review before claiming court readiness.
- **CERT-In directions:** incident reporting, log retention (180 days), security audit, and breach response.
- **RPwD Act / WCAG 2.2 AA:** accessibility conformance.
- **Emergency-services boundary:** never claim police/ambulance dispatch unless integrated through an official API/MOU (ERSS 112, 181 helpline, local police CAD). Keep the disclaimer visible.
- **Data residency:** prefer an India region (Supabase Mumbai) and document sub-processors (Twilio, Google, CARTO, hosting).
- **DPIA:** complete a Data Protection Impact Assessment before pilot; publish a summary.

### 7.2 Security / operations

- Independent VAPT and a CERT-In empanelled audit before pilot.
- Secrets manager (AWS Secrets Manager/Vault/Doppler), no `.env` on servers.
- Key rotation, least-privilege IAM, separate staging/production projects.
- WAF + DDoS protection (Cloudflare), rate limits, bot protection.
- Encrypted backups, restore drills, DR runbook, RPO/RTO targets.
- Uptime monitoring, on-call, incident response plan, status page.
- Audit logs with retention and tamper-evidence.
- Dependency scanning (Dependabot, `pip-audit`, `npm audit`), SBOM.
- Pen-test the relay flow specifically (token entropy, expiry, enumeration, replay).

### 7.3 Government collaboration

- Start with a **pilot MOU** with one city/district or a women's safety department; define scope, data sharing, roles, and evaluation metrics.
- Offer a **privacy-preserving dashboard** for aggregate insights, not individual surveillance.
- Integrate only through official channels: ERSS 112, 181, local police, one-stop centres, legal-aid clinics.
- Publish a **transparency report** and a **survivor-centered design** statement.
- Establish an ethics/advisory board with survivors, lawyers, and privacy experts.
- Define **case handoff** with consent, warrant/court-order workflow, and audit.
- Run a **small pilot** (100–500 users) with a clear success metric: time-to-help, check-in completion, evidence completeness, false-alarm rate, user trust.
- Do not sell data; do not share with advertisers; document retention.

---

## 8. What is already good (keep it)

- Clean separation of web/API/intelligence and typed API layer.
- Bearer-token auth, no tokens in localStorage, `cache: "no-store"`.
- Good baseline security headers and PWA cache policy.
- Magic-byte validation, SHA-256 evidence hashing, private storage buckets.
- RLS on the core tables is thoughtfully written (except the relay policy).
- Clear AI disclaimers in the PDF builder and several UI components.
- Honest prototype-limitations section in the web README.
- Good empty/loading/error states in many views.
- The core incident, evidence, analysis, graph, SafeCircle, and report flows are genuinely wired.
- Test suites exist and pass; the code is readable and well-structured for a hackathon.

---

## 9. Suggested fix order

1. **Day 1:** P0-1 (relay RLS), P0-3 (expiry), P0-6 (map keys), P0-4 (demo gate).
2. **Day 2:** P0-2 (Sentinel persistence), P0-7 (upload streaming), P0-8 (rate limits).
3. **Day 3:** P0-5 (AI consent), P1-1 (demo banner), P1-2 (claims), P1-3 (graph stub).
4. **Week 1:** P1-4..P1-23, CI/Docker, observability, evidence/account deletion.
5. **Week 2:** localization, accessibility, quick exit/discreet mode, e2e tests, VAPT prep.
6. **Week 3+:** government pilot package, DPIA, legal review, native background location.

---

## 10. Bottom line

The project has the bones of a genuinely differentiated safety product: no-app relay, evidence integrity, explainable risk, and a calm UX. The fastest path to a hackathon win is to **stop overclaiming, fix the P0 security issues, make Sentinel persistent, and demo one flawless end-to-end journey**. The fastest path to a government pilot is to **treat privacy, consent, auditability, and evidence handling as product features, not paperwork**.
